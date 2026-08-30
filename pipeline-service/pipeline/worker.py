"""The worker: claim a job from Mongo, run its stages, checkpoint each one.

Two constraints shape this, both consequences of running on a laptop:

1. One job at a time. Two concurrent Demucs runs will not fit in 12GB.
2. One model resident at a time. Each stage releases its model before the
   next loads, so peak memory is the largest single stage rather than the sum.

And one correctness rule the old pipeline broke: a stage that fails, fails the
job. It does not log and continue to a hardcoded 'complete'.
"""

import logging
import signal
import time
from pathlib import Path

from . import config, models
from .stages import composite, separate, synthesize, transcribe, translate
from .store import (PRESENCE_SECONDS, STAGES, WORKER_BUSY, WORKER_IDLE,
                    Heartbeat, JobStore)

log = logging.getLogger(__name__)

POLL_SECONDS = 2.0


class Worker:
    def __init__(self, store: JobStore):
        self.store = store
        self.running = True
        self.current = None
        # The stage in flight. The claimed job document is a snapshot from
        # before any stage started, so its `stage` field cannot say where a
        # failure happened — this can.
        self.stage = None

    def shutdown(self, *_):
        """Stop after the current stage. The job is released back to the queue
        so it resumes immediately rather than waiting out its lease."""
        log.info("shutdown requested; finishing current stage")
        self.running = False

    def loop(self):
        log.info("worker %s ready, polling for jobs", self.store.worker_id)
        # Announce before the first poll, so a freshly started worker shows as
        # online immediately rather than after its first interval.
        self.store.announce(WORKER_IDLE)
        announced = time.monotonic()

        while self.running:
            job = self.store.claim()
            if job is None:
                if time.monotonic() - announced >= PRESENCE_SECONDS:
                    self.store.announce(WORKER_IDLE)
                    announced = time.monotonic()
                time.sleep(POLL_SECONDS)
                continue

            self.store.announce(WORKER_BUSY, job["_id"])
            announced = time.monotonic()

            self.current = job["_id"]
            log.info("claimed job %s (attempt %d)", job["_id"], job.get("attempts", 1))
            try:
                self.run(job)
            except Exception as exc:
                log.exception("job %s failed", job["_id"])
                self.store.fail(job["_id"], self.stage, str(exc))
            finally:
                self.current = None
                self.stage = None
                # Never carry a model between jobs — the next one may need the
                # whole budget for a different stage.
                models.release()

        if self.current:
            self.store.release(self.current)
        # A deliberate stop should read as absent at once, rather than as a
        # crash that takes a staleness window to notice.
        self.store.retire()
        log.info("worker stopped")

    def run(self, job: dict):
        job_id = job["_id"]
        source = Path(job["sourcePath"])
        if not source.exists():
            raise RuntimeError(f"source file is missing: {source}")

        workdir = source.parent
        target = (job.get("language") or "").upper()

        # Validate before spending an hour on separation.
        from . import voices

        voices.resolve(target)

        done = self.store.completed_stages(job)
        if done:
            log.info("resuming job %s, already complete: %s",
                     job_id, ", ".join(sorted(done)))

        total_duration = composite.duration_of(source)
        ctx: dict = {"workdir": workdir, "source": source, "target": target,
                     "total_duration": total_duration}

        with Heartbeat(self.store, job_id, stage=lambda: self.stage) as hb:
            for stage in STAGES:
                if not self.running:
                    self.store.release(job_id)
                    return
                if hb.lost:
                    # Another worker may already have picked this up; writing
                    # further results would race with it.
                    log.warning("abandoning job %s, lease lost", job_id)
                    return

                if stage in done and self._artifacts_present(stage, ctx):
                    log.info("skipping %s (checkpointed)", stage)
                    self._rehydrate(stage, ctx)
                    continue

                self.store.start_stage(job_id, stage)
                self.stage = stage
                started = time.monotonic()
                artifact, metrics = self._run_stage(stage, ctx)
                elapsed = time.monotonic() - started

                self.store.finish_stage(job_id, stage, artifact, elapsed, metrics)
                self.stage = None
                log.info("job %s finished %s in %.1fs", job_id, stage, elapsed)

        self.store.complete(job_id, Path(ctx["output"]), total_duration)
        log.info("job %s complete -> %s", job_id, ctx["output"])

    # -- stage dispatch --------------------------------------------------

    def _run_stage(self, stage: str, ctx: dict) -> tuple[str | None, dict | None]:
        """Run one stage, returning its artifact and anything it measured
        about its own output. Only synthesis has something to report so far."""
        workdir = ctx["workdir"]

        if stage == "separate":
            audio = separate.extract_audio(ctx["source"], workdir / "source.wav")
            stems = separate.run(audio, workdir)
            ctx["stems"] = stems
            return stems["vocals"], None

        if stage == "transcribe":
            result = transcribe.run(Path(ctx["stems"]["vocals"]), workdir)
            _write_json(workdir / "transcript.json", result)
            ctx["transcript"] = result
            models.release("whisper")
            return str(workdir / "transcript.json"), {
                "segments": len(result["segments"]),
                "speakers": len(result["speakers"]),
            }

        if stage == "translate":
            result = translate.run(ctx["transcript"], ctx["target"], workdir)
            _write_json(workdir / "translation.json", result)
            ctx["translation"] = result
            models.release("nllb")
            return str(workdir / "translation.json"), None

        if stage == "synthesize":
            result = synthesize.run(ctx["translation"], workdir, ctx["total_duration"])
            ctx["synth"] = result
            models.release()
            return result["vocals"], {
                "segmentsPlaced": result["segments_placed"],
                "overruns": result["overruns"],
                "voices": len(set(result["voices"].values())),
            }

        if stage == "composite":
            result = composite.run(
                ctx["source"],
                Path(ctx["synth"]["vocals"]),
                ctx["stems"].get("background"),
                workdir,
            )
            ctx["output"] = result["output"]
            return result["output"], {"kind": result["kind"]}

        raise RuntimeError(f"unknown stage {stage!r}")

    # -- resume support --------------------------------------------------

    def _artifacts_present(self, stage: str, ctx: dict) -> bool:
        """A checkpoint is only trustworthy if its artifact is still on disk.
        If someone cleared the directory, redo the stage rather than failing
        further down with a confusing missing-file error."""
        workdir = ctx["workdir"]
        expected = {
            "separate": [workdir / "vocals.wav"],
            "transcribe": [workdir / "transcript.json"],
            "translate": [workdir / "translation.json"],
            "synthesize": [workdir / "dubbed_vocals.wav"],
            "composite": [],
        }[stage]
        return all(p.exists() for p in expected)

    def _rehydrate(self, stage: str, ctx: dict):
        """Load a skipped stage's output back into the context, so later
        stages have what they need without recomputing it."""
        workdir = ctx["workdir"]

        if stage == "separate":
            background = workdir / "background.wav"
            ctx["stems"] = {
                "vocals": str(workdir / "vocals.wav"),
                "background": str(background) if background.exists() else None,
            }
        elif stage == "transcribe":
            ctx["transcript"] = _read_json(workdir / "transcript.json")
        elif stage == "translate":
            ctx["translation"] = _read_json(workdir / "translation.json")
        elif stage == "synthesize":
            ctx["synth"] = {
                "vocals": str(workdir / "dubbed_vocals.wav"),
                "voice": "",
                "overruns": 0,
            }


def _write_json(path: Path, data) -> None:
    import json

    path.write_text(json.dumps(data, indent=2, default=str))


def _read_json(path: Path):
    import json

    return json.loads(path.read_text())


def main():
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )
    config.apply_env()
    config.ensure_dirs()

    store = JobStore(config.MONGO_URI)
    store.ping()
    store.ensure_indexes()

    worker = Worker(store)
    signal.signal(signal.SIGINT, worker.shutdown)
    signal.signal(signal.SIGTERM, worker.shutdown)
    worker.loop()


if __name__ == "__main__":
    main()
