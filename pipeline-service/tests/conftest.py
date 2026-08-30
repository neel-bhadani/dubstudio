"""Shared fixtures.

Two of the five test modules need something the machine may not have — ffmpeg
on PATH, or a MongoDB to talk to. Both degrade to a skip rather than a failure,
so `pytest` is always runnable, and the gate is `pytest` reporting no skips on
a machine that has both.
"""

import os
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent.parent


def _have(tool: str) -> bool:
    return shutil.which(tool) is not None


needs_ffmpeg = pytest.mark.skipif(
    not (_have("ffmpeg") and _have("ffprobe")),
    reason="ffmpeg/ffprobe not on PATH",
)


@pytest.fixture
def work(tmp_path: Path) -> Path:
    """A job workspace, the way the worker lays one out."""
    d = tmp_path / "job"
    d.mkdir()
    return d


@pytest.fixture
def tone():
    """Build a WAV of a given frequency and length. Real audio, no fixtures
    checked into the repo."""

    def _tone(dest: Path, freq: int = 440, seconds: float = 2.0) -> Path:
        subprocess.run(
            ["ffmpeg", "-y", "-f", "lavfi",
             "-i", f"sine=frequency={freq}:duration={seconds}", str(dest)],
            check=True, capture_output=True,
        )
        return dest

    return _tone


@pytest.fixture
def silent_video():
    """A tiny video with an audio track, for the composite stage's other branch."""

    def _video(dest: Path, seconds: float = 2.0) -> Path:
        subprocess.run(
            ["ffmpeg", "-y",
             "-f", "lavfi", "-i", f"testsrc=duration={seconds}:size=160x120:rate=10",
             "-f", "lavfi", "-i", f"sine=frequency=330:duration={seconds}",
             "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p",
             "-c:a", "aac", "-shortest", str(dest)],
            check=True, capture_output=True,
        )
        return dest

    return _video


@pytest.fixture
def mongo_uri():
    """The throwaway database the queue tests run against.

    Same convention as the Go suite: without it there is nothing meaningful to
    assert about an atomic claim, so the tests skip rather than pass vacuously.
    """
    uri = os.getenv("MONGO_TEST_URI")
    if not uri:
        pytest.skip("MONGO_TEST_URI not set; skipping queue tests")
    return uri


# ── the queue ─────────────────────────────────────────────────────────────

@pytest.fixture
def store(mongo_uri):
    """A JobStore on a database of its own, dropped afterwards, so tests
    cannot make each other fail for the wrong reason."""
    from bson import ObjectId

    from pipeline.store import JobStore

    db_name = f"dubstudio_pytest_{ObjectId()}"
    s = JobStore(f"{mongo_uri}/{db_name}", worker_id="worker-a")
    s.ping()
    s.ensure_indexes()
    yield s
    s.client.drop_database(db_name)
    s.client.close()


@pytest.fixture
def queue_job(store):
    """Insert a job the way the API does: queued, with a lease long past."""
    from datetime import datetime

    from bson import ObjectId

    from pipeline.store import QUEUED

    def _queue(**overrides):
        doc = {
            "_id": ObjectId(),
            "status": QUEUED,
            "leaseUntil": datetime(1970, 1, 1),
            "attempts": 0,
            "priority": 0,
            "createdAt": datetime.utcnow(),
            "stages": {},
        }
        doc.update(overrides)
        store.jobs.insert_one(doc)
        return doc["_id"]

    return _queue


@pytest.fixture
def reload(store):
    def _reload(job_id):
        return store.jobs.find_one({"_id": job_id})

    return _reload
