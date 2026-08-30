"""Resume from checkpoint — the claim every README in this repo makes.

"A crashed worker resumes from its last completed stage rather than re-running
an hour of separation." Until now nothing verified it, which is the worst kind
of claim to have: load-bearing, repeated, and unchecked.

The stages themselves are replaced with a recorder. What is under test is the
runner's decision about *which* stages to run, not what they produce — and
that decision is the whole of the resume behaviour.
"""

import json

import pytest

from pipeline import worker as worker_mod
from pipeline.store import COMPLETE, FAILED, STAGES
from pipeline.worker import Worker


@pytest.fixture
def job_dir(tmp_path):
    """A job workspace holding a source file, as the API leaves it."""
    d = tmp_path / "job"
    d.mkdir()
    (d / "source.mp3").write_bytes(b"pretend this is audio")
    return d


@pytest.fixture(autouse=True)
def no_probing(monkeypatch):
    """The runner probes the source's duration before any stage. There is no
    real media here, so answer for it."""
    monkeypatch.setattr(worker_mod.composite, "duration_of", lambda _s: 20.0)


class Stages:
    """Stands in for the five stages, recording which ones actually ran and
    leaving behind the artifacts a later resume would look for."""

    def __init__(self, workdir, fail_on=None):
        self.workdir = workdir
        self.fail_on = fail_on
        self.ran = []

    def __call__(self, stage, ctx):
        self.ran.append(stage)
        if stage == self.fail_on:
            raise RuntimeError(f"{stage} blew up")

        w = self.workdir
        if stage == "separate":
            (w / "vocals.wav").write_bytes(b"v")
            (w / "background.wav").write_bytes(b"b")
            ctx["stems"] = {"vocals": str(w / "vocals.wav"),
                            "background": str(w / "background.wav")}
            return str(w / "vocals.wav"), None
        if stage == "transcribe":
            (w / "transcript.json").write_text(json.dumps({"segments": [], "speakers": []}))
            ctx["transcript"] = {"segments": [], "speakers": []}
            return str(w / "transcript.json"), {"segments": 0, "speakers": 0}
        if stage == "translate":
            (w / "translation.json").write_text(json.dumps({"segments": [], "target": "ES"}))
            ctx["translation"] = {"segments": [], "target": "ES"}
            return str(w / "translation.json"), None
        if stage == "synthesize":
            (w / "dubbed_vocals.wav").write_bytes(b"d")
            ctx["synth"] = {"vocals": str(w / "dubbed_vocals.wav")}
            return str(w / "dubbed_vocals.wav"), {"segmentsPlaced": 3, "overruns": 1}
        if stage == "composite":
            (w / "dubbed.mp3").write_bytes(b"o")
            ctx["output"] = str(w / "dubbed.mp3")
            return str(w / "dubbed.mp3"), {"kind": "audio"}
        raise AssertionError(f"unexpected stage {stage}")


def run_worker(store, job_id, job_dir, fail_on=None):
    """Claim the job and run it, with the stages replaced."""
    w = Worker(store)
    stages = Stages(job_dir, fail_on=fail_on)
    w._run_stage = stages

    claimed = store.claim()
    assert claimed is not None and claimed["_id"] == job_id
    try:
        w.run(claimed)
    except Exception as exc:
        # Exactly what Worker.loop does around this call.
        store.fail(job_id, w.stage, str(exc))
    return stages


def checkpoint(*names):
    return {name: {"status": COMPLETE, "artifact": "x"} for name in names}


# ── the happy path ────────────────────────────────────────────────────────

def test_a_fresh_job_runs_every_stage_in_order(store, queue_job, reload, job_dir):
    job_id = queue_job(sourcePath=str(job_dir / "source.mp3"), language="ES")

    stages = run_worker(store, job_id, job_dir)

    assert stages.ran == STAGES
    doc = reload(job_id)
    assert doc["status"] == COMPLETE
    assert doc["progress"] == 1.0
    assert doc["outputPath"].endswith("dubbed.mp3")


def test_each_stage_is_checkpointed_as_it_finishes(store, queue_job, reload, job_dir):
    job_id = queue_job(sourcePath=str(job_dir / "source.mp3"), language="ES")

    run_worker(store, job_id, job_dir)

    stages = reload(job_id)["stages"]
    assert set(stages) == set(STAGES)
    assert all(s["status"] == COMPLETE for s in stages.values())
    # The metrics the synthesis stage reported survived the checkpoint.
    assert stages["synthesize"]["metrics"] == {"segmentsPlaced": 3, "overruns": 1}


# ── resume ────────────────────────────────────────────────────────────────

def test_a_worker_killed_mid_separation_resumes_at_transcription(
    store, queue_job, reload, job_dir
):
    """The gate criterion. Separation completed and was checkpointed before the
    worker died; the replacement must not redo it."""
    (job_dir / "vocals.wav").write_bytes(b"v")
    (job_dir / "background.wav").write_bytes(b"b")
    job_id = queue_job(
        sourcePath=str(job_dir / "source.mp3"), language="ES",
        stages=checkpoint("separate"), attempts=1,
    )

    stages = run_worker(store, job_id, job_dir)

    assert "separate" not in stages.ran
    assert stages.ran == ["transcribe", "translate", "synthesize", "composite"]
    assert reload(job_id)["status"] == COMPLETE


def test_resuming_late_reruns_only_what_is_left(store, queue_job, reload, job_dir):
    for name, body in [("vocals.wav", b"v"), ("background.wav", b"b"),
                       ("dubbed_vocals.wav", b"d")]:
        (job_dir / name).write_bytes(body)
    (job_dir / "transcript.json").write_text(json.dumps({"segments": [], "speakers": []}))
    (job_dir / "translation.json").write_text(json.dumps({"segments": [], "target": "ES"}))

    job_id = queue_job(
        sourcePath=str(job_dir / "source.mp3"), language="ES",
        stages=checkpoint("separate", "transcribe", "translate", "synthesize"),
        attempts=1,
    )

    stages = run_worker(store, job_id, job_dir)

    assert stages.ran == ["composite"]
    assert reload(job_id)["status"] == COMPLETE


def test_a_checkpoint_whose_artifact_is_gone_is_redone(store, queue_job, reload, job_dir):
    """A checkpoint is only trustworthy if what it produced is still on disk.
    Someone clearing the directory must cost a re-run, not a confusing
    missing-file failure three stages later."""
    job_id = queue_job(
        sourcePath=str(job_dir / "source.mp3"), language="ES",
        stages=checkpoint("separate"), attempts=1,
    )
    assert not (job_dir / "vocals.wav").exists()

    stages = run_worker(store, job_id, job_dir)

    assert stages.ran == STAGES
    assert reload(job_id)["status"] == COMPLETE


def test_a_resumed_stage_hands_its_output_to_the_next_one(store, queue_job, job_dir):
    """Skipping a stage still has to populate the context, or the stage after
    it runs without its input."""
    (job_dir / "vocals.wav").write_bytes(b"v")
    (job_dir / "background.wav").write_bytes(b"b")
    (job_dir / "transcript.json").write_text(json.dumps({"segments": [{"id": 0}], "speakers": ["S0"]}))

    job_id = queue_job(
        sourcePath=str(job_dir / "source.mp3"), language="ES",
        stages=checkpoint("separate", "transcribe"), attempts=1,
    )

    seen = {}
    w = Worker(store)
    inner = Stages(job_dir)

    def spy(stage, ctx):
        if stage == "translate":
            seen["transcript"] = ctx.get("transcript")
        return inner(stage, ctx)

    w._run_stage = spy
    w.run(store.claim())

    # Rehydrated from transcript.json rather than left empty.
    assert seen["transcript"] == {"segments": [{"id": 0}], "speakers": ["S0"]}


# ── failure ───────────────────────────────────────────────────────────────

def test_a_failing_stage_fails_the_job_and_stops_the_run(store, queue_job, reload, job_dir):
    """The old pipeline logged a stage's exception and carried on to write
    'complete'. A failure is terminal and names the stage."""
    job_id = queue_job(sourcePath=str(job_dir / "source.mp3"), language="ES")

    stages = run_worker(store, job_id, job_dir, fail_on="translate")

    assert stages.ran == ["separate", "transcribe", "translate"]
    doc = reload(job_id)
    assert doc["status"] == FAILED
    assert "translate blew up" in doc["errorMessage"]
    assert doc["stages"]["translate"]["status"] == FAILED
    # The two that did succeed keep their checkpoints, so a retry resumes.
    assert doc["stages"]["separate"]["status"] == COMPLETE


def test_an_unspeakable_language_fails_before_any_stage_runs(
    store, queue_job, reload, job_dir
):
    """Validated up front on purpose: discovering it after separation would
    cost an hour to reach a failure a dictionary lookup could have found."""
    job_id = queue_job(sourcePath=str(job_dir / "source.mp3"), language="XX")

    stages = run_worker(store, job_id, job_dir)

    assert stages.ran == []
    assert reload(job_id)["status"] == FAILED


def test_a_missing_source_file_fails_before_any_stage_runs(
    store, queue_job, reload, job_dir
):
    job_id = queue_job(sourcePath=str(job_dir / "gone.mp3"), language="ES")

    stages = run_worker(store, job_id, job_dir)

    assert stages.ran == []
    doc = reload(job_id)
    assert doc["status"] == FAILED
    assert "missing" in doc["errorMessage"]
