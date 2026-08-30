"""MongoDB-backed job queue — the worker's half of the contract.

The document shape here must stay in step with the Go side
(backend-go/internal/models/models.go). Both read and write the same
`episodes` collection; neither owns it alone.

Why Mongo and not a real broker: a durable queue needs exactly one primitive,
an atomic find-and-claim, and Mongo has it. Adding Redis would buy throughput
that a single-job-at-a-time worker cannot use.
"""

import logging
import os
import socket
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from pymongo import ASCENDING, DESCENDING, MongoClient, ReturnDocument

log = logging.getLogger(__name__)

QUEUED = "queued"
RUNNING = "running"
COMPLETE = "complete"
FAILED = "failed"

STAGES = ["separate", "transcribe", "translate", "synthesize", "composite"]

# Must match jobs.LeaseDuration in Go. The worker renews at a third of this,
# so two heartbeats can be missed before the job is considered abandoned.
LEASE_SECONDS = 90
HEARTBEAT_SECONDS = 30

MAX_ATTEMPTS = 3

# Worker presence. The API reads these to answer "is anything processing?" —
# without it, a stack running with no worker accepts uploads, charges credits
# and leaves every job queued forever with nothing to say so.
#
# Status values and the collection name are shared with the Go side; see
# models.WorkerIdle / WorkerBusy and models.ColWorkers.
WORKERS = "workers"
WORKER_IDLE = "idle"
WORKER_BUSY = "busy"

# How often presence is written while idle. Must divide well into the API's
# WorkerStaleAfter so a single slow write is not read as a crash —
# scripts/check_contract.py enforces the margin.
PRESENCE_SECONDS = 15


def _now() -> datetime:
    # Mongo stores naive UTC; mixing tz-aware and naive datetimes in a query
    # silently compares wrong, so everything here is normalised on the way in.
    return datetime.now(timezone.utc).replace(tzinfo=None)


class JobStore:
    def __init__(self, uri: str, worker_id: str | None = None):
        self.client = MongoClient(uri, serverSelectionTimeoutMS=5000)
        db_name = uri.rsplit("/", 1)[-1].split("?")[0]
        if not db_name:
            raise ValueError("MONGO_URI must include a database name")
        self.db = self.client[db_name]
        self.jobs = self.db["episodes"]
        self.workers = self.db[WORKERS]
        self.worker_id = worker_id or f"{socket.gethostname()}:{os.getpid()}"

    def ping(self):
        self.client.admin.command("ping")

    def ensure_indexes(self):
        """The index the claim query rides on. Without it every poll is a
        collection scan."""
        self.jobs.create_index(
            [("status", ASCENDING), ("leaseUntil", ASCENDING),
             ("priority", DESCENDING), ("createdAt", ASCENDING)],
            name="queue_claim",
        )

    # -- presence --------------------------------------------------------

    def announce(self, status: str, job_id=None, stage: str | None = None):
        """Record that this worker is alive, and what it is doing.

        Keyed on the worker's own id, so a restarted worker replaces its
        record rather than leaving a ghost beside the new one. The API decides
        what counts as recent; this only writes the timestamp.
        """
        now = _now()
        self.workers.update_one(
            {"_id": self.worker_id},
            {
                "$set": {
                    "status": status,
                    "jobId": str(job_id) if job_id else "",
                    "stage": stage or "",
                    "lastSeenAt": now,
                },
                "$setOnInsert": {"startedAt": now},
            },
            upsert=True,
        )

    def retire(self):
        """Drop this worker's presence on a clean shutdown, so a deliberate
        stop reads as absent immediately rather than as a crash that takes a
        lease to expire."""
        try:
            self.workers.delete_one({"_id": self.worker_id})
        except Exception as exc:  # shutting down anyway; never mask the exit
            log.warning("could not retire worker record: %s", exc)

    # -- claiming --------------------------------------------------------

    def claim(self) -> dict[str, Any] | None:
        """Atomically take the next available job, or return None.

        Two workers racing cannot both win: find_one_and_update is atomic per
        document, so the loser simply sees no match and polls again.

        The `leaseUntil < now` term covers both cases at once — a fresh job
        (zero time, long past) and a job whose worker died (lease lapsed).
        """
        now = _now()
        return self.jobs.find_one_and_update(
            {
                "status": QUEUED,
                "leaseUntil": {"$lt": now},
                "attempts": {"$lt": MAX_ATTEMPTS},
            },
            {
                "$set": {
                    "status": RUNNING,
                    "workerId": self.worker_id,
                    "leaseUntil": now + timedelta(seconds=LEASE_SECONDS),
                    "startedAt": now,
                    "updatedAt": now,
                },
                "$inc": {"attempts": 1},
            },
            sort=[("priority", DESCENDING), ("createdAt", ASCENDING)],
            return_document=ReturnDocument.AFTER,
        )

    def heartbeat(self, job_id) -> bool:
        """Extend the lease. Returns False if we no longer hold the job —
        which means the reaper took it back and we should stop working on it.
        """
        now = _now()
        res = self.jobs.update_one(
            {"_id": job_id, "workerId": self.worker_id, "status": RUNNING},
            {"$set": {
                "leaseUntil": now + timedelta(seconds=LEASE_SECONDS),
                "updatedAt": now,
            }},
        )
        return res.matched_count == 1

    # -- progress --------------------------------------------------------

    def start_stage(self, job_id, stage: str):
        index = STAGES.index(stage)
        self.jobs.update_one(
            {"_id": job_id},
            {"$set": {
                "stage": stage,
                "progress": round(index / len(STAGES), 2),
                "updatedAt": _now(),
            }},
        )

    def finish_stage(self, job_id, stage: str, artifact: str | None, seconds: float,
                     metrics: dict[str, Any] | None = None):
        """Checkpoint a completed stage so a retry resumes instead of
        restarting an hour of separation.

        `metrics` is whatever the stage learned about its own output — how many
        lines it placed, how many overran. It used to be logged and dropped,
        which meant a rushed dub and a clean one were indistinguishable
        afterwards from anything but listening to them.
        """
        now = _now()
        state: dict[str, Any] = {
            "status": COMPLETE,
            "artifact": artifact or "",
            "completedAt": now,
            "seconds": round(seconds, 2),
        }
        if metrics:
            state["metrics"] = metrics

        self.jobs.update_one(
            {"_id": job_id},
            {"$set": {
                f"stages.{stage}": state,
                "progress": round((STAGES.index(stage) + 1) / len(STAGES), 2),
                "updatedAt": now,
            }},
        )

    def complete(self, job_id, output_path: Path, duration: float):
        now = _now()
        self.jobs.update_one(
            {"_id": job_id},
            {"$set": {
                "status": COMPLETE,
                "outputPath": str(output_path),
                "durationSeconds": round(duration, 2),
                "progress": 1.0,
                "stage": "",
                "workerId": "",
                "finishedAt": now,
                "updatedAt": now,
            }},
        )

    def fail(self, job_id, stage: str | None, message: str):
        """Record a failure against the job.

        The old pipeline caught each stage's exception, logged it, and still
        wrote status 'complete' — so a job where every stage failed looked
        successful. A failure here is terminal and names the stage.
        """
        now = _now()
        update: dict[str, Any] = {
            "status": FAILED,
            "errorMessage": message[:1000],
            "workerId": "",
            "finishedAt": now,
            "updatedAt": now,
        }
        if stage:
            update[f"stages.{stage}"] = {"status": FAILED, "error": message[:500]}
        self.jobs.update_one({"_id": job_id}, {"$set": update})

    def release(self, job_id):
        """Hand a job back to the queue without consuming its failure budget.
        Used on a clean shutdown so an interrupted job resumes promptly rather
        than waiting out its lease."""
        now = _now()
        self.jobs.update_one(
            {"_id": job_id, "workerId": self.worker_id},
            {"$set": {
                "status": QUEUED,
                "workerId": "",
                "leaseUntil": datetime(1970, 1, 1),
                "updatedAt": now,
            }},
        )

    @staticmethod
    def completed_stages(job: dict[str, Any]) -> set[str]:
        stages = job.get("stages") or {}
        return {
            name for name, state in stages.items()
            if isinstance(state, dict) and state.get("status") == COMPLETE
        }


class Heartbeat:
    """Renews a job's lease on a background thread for as long as the stage
    runs. Demucs can hold the CPU for many minutes without yielding, so the
    renewal cannot live on the main thread.

    It carries worker presence too, for the same reason: the main loop is
    inside a stage for minutes at a time and cannot announce anything, so a
    busy worker would otherwise look dead exactly when it is working hardest.
    """

    def __init__(self, store: JobStore, job_id, stage=None):
        self.store = store
        self.job_id = job_id
        # A callable, not a string: the stage changes while this thread runs.
        self.stage = stage
        self._stop = False
        self._thread = None
        self.lost = False

    def __enter__(self):
        import threading

        def beat():
            while not self._stop:
                if not self.store.heartbeat(self.job_id):
                    # The reaper reclaimed this job — most likely our previous
                    # renewal was too late. Flag it so the runner can bail.
                    log.warning("lost lease on job %s", self.job_id)
                    self.lost = True
                    return
                self.store.announce(
                    WORKER_BUSY, self.job_id,
                    self.stage() if self.stage else None,
                )
                for _ in range(HEARTBEAT_SECONDS):
                    if self._stop:
                        return
                    time.sleep(1)

        self._thread = threading.Thread(target=beat, daemon=True)
        self._thread.start()
        return self

    def __exit__(self, *exc):
        self._stop = True
        if self._thread:
            self._thread.join(timeout=2)
        return False
