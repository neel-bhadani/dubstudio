"""The job queue — the worker's half of the contract with the Go API.

These are the tests a fake would not earn: the value is in the atomic
find-and-claim and the lease arithmetic, which only a real MongoDB performs.
Everything here runs against a throwaway database and skips without one.
"""

import time
from datetime import datetime, timedelta

import pytest
from bson import ObjectId

from pipeline.store import (COMPLETE, FAILED, QUEUED, RUNNING, WORKER_BUSY,
                            WORKER_IDLE, Heartbeat, JobStore)


# ── claiming ──────────────────────────────────────────────────────────────

def test_an_empty_queue_yields_nothing(store, queue_job, reload):
    assert store.claim() is None


def test_claiming_takes_the_job_and_starts_its_lease(store, queue_job, reload):
    job_id = queue_job()

    claimed = store.claim()

    assert claimed["_id"] == job_id
    assert claimed["status"] == RUNNING
    assert claimed["workerId"] == "worker-a"
    assert claimed["attempts"] == 1
    assert claimed["leaseUntil"] > datetime.utcnow()


def test_two_workers_racing_cannot_both_win(store, queue_job, mongo_uri):
    """The entire durability argument for using Mongo as the queue rests on
    this being atomic."""
    queue_job()
    other = JobStore(f"{mongo_uri}/{store.db.name}", worker_id="worker-b")

    first, second = store.claim(), other.claim()
    other.client.close()

    assert first is not None
    assert second is None


def test_a_job_held_by_a_live_worker_is_not_claimable(store, queue_job, reload):
    queue_job(status=RUNNING, leaseUntil=datetime.utcnow() + timedelta(seconds=90))
    assert store.claim() is None


def test_a_lapsed_lease_makes_a_job_claimable_again(store, queue_job, reload):
    """This is the whole crash-recovery mechanism: a worker that dies stops
    renewing, and the job falls back into the queue on its own."""
    job_id = queue_job(
        status=QUEUED,
        workerId="worker-that-died",
        leaseUntil=datetime.utcnow() - timedelta(seconds=1),
        attempts=1,
    )

    claimed = store.claim()

    assert claimed["_id"] == job_id
    assert claimed["workerId"] == "worker-a"
    assert claimed["attempts"] == 2


def test_a_job_that_has_exhausted_its_attempts_is_left_alone(store, queue_job, reload):
    """Otherwise a deterministically failing job cycles through the queue
    forever, burning an hour of CPU each time."""
    queue_job(attempts=3)
    assert store.claim() is None


def test_higher_priority_is_claimed_first(store, queue_job, reload):
    queue_job(priority=0, createdAt=datetime(2020, 1, 1))
    urgent = queue_job(priority=5, createdAt=datetime(2024, 1, 1))

    assert store.claim()["_id"] == urgent


# ── the lease ─────────────────────────────────────────────────────────────

def test_a_heartbeat_extends_the_lease(store, queue_job, reload):
    job_id = queue_job()
    store.claim()
    before = reload(job_id)["leaseUntil"]

    assert store.heartbeat(job_id) is True
    assert reload(job_id)["leaseUntil"] >= before


def test_a_heartbeat_fails_once_the_job_has_been_taken_away(store, queue_job, reload):
    """The worker checks this return value to decide whether to abandon the
    job: writing results for a job the reaper has reassigned would race with
    whoever holds it now."""
    job_id = queue_job()
    store.claim()
    store.jobs.update_one({"_id": job_id}, {"$set": {"workerId": "someone-else"}})

    assert store.heartbeat(job_id) is False


# ── checkpoints ───────────────────────────────────────────────────────────

def test_finishing_a_stage_records_a_resumable_checkpoint(store, queue_job, reload):
    job_id = queue_job()
    store.claim()

    store.finish_stage(job_id, "separate", "/data/vocals.wav", 12.345)

    state = reload(job_id)["stages"]["separate"]
    assert state["status"] == COMPLETE
    assert state["artifact"] == "/data/vocals.wav"
    assert state["seconds"] == 12.35
    assert "metrics" not in state


def test_a_stage_may_record_what_it_measured(store, queue_job, reload):
    job_id = queue_job()
    store.claim()

    store.finish_stage(job_id, "synthesize", "/data/dubbed_vocals.wav", 30.0,
                       {"segmentsPlaced": 42, "overruns": 7})

    metrics = reload(job_id)["stages"]["synthesize"]["metrics"]
    assert metrics == {"segmentsPlaced": 42, "overruns": 7}


def test_progress_advances_with_each_completed_stage(store, queue_job, reload):
    job_id = queue_job()
    store.claim()

    store.finish_stage(job_id, "separate", "x", 1.0)
    assert reload(job_id)["progress"] == pytest.approx(0.2)

    store.finish_stage(job_id, "synthesize", "x", 1.0)
    assert reload(job_id)["progress"] == pytest.approx(0.8)


def test_starting_a_stage_reports_it_before_the_work_is_done(store, queue_job, reload):
    job_id = queue_job()
    store.claim()

    store.start_stage(job_id, "translate")

    doc = reload(job_id)
    assert doc["stage"] == "translate"
    assert doc["progress"] == pytest.approx(0.4)


def test_only_complete_stages_count_as_checkpoints(store, queue_job, reload):
    """A stage that failed must be re-run on resume, not skipped."""
    job = {
        "stages": {
            "separate": {"status": COMPLETE},
            "transcribe": {"status": FAILED},
            "translate": "not even a dict",
        }
    }
    assert JobStore.completed_stages(job) == {"separate"}


def test_a_job_with_no_stages_has_no_checkpoints(store, queue_job, reload):
    assert JobStore.completed_stages({}) == set()


# ── terminal states ───────────────────────────────────────────────────────

def test_completing_a_job_records_where_the_output_landed(store, queue_job, reload):
    job_id = queue_job()
    store.claim()

    store.complete(job_id, "/data/jobs/x/dubbed.mp3", 123.456)

    doc = reload(job_id)
    assert doc["status"] == COMPLETE
    assert doc["outputPath"] == "/data/jobs/x/dubbed.mp3"
    assert doc["durationSeconds"] == 123.46
    assert doc["progress"] == 1.0
    # Released, so the reaper doesn't see a finished job as one in flight.
    assert doc["workerId"] == ""


def test_a_failure_is_terminal_and_names_the_stage(store, queue_job, reload):
    """The previous pipeline logged each stage's exception and still wrote
    'complete', so a job where everything failed looked successful."""
    job_id = queue_job()
    store.claim()

    store.fail(job_id, "separate", "demucs ran out of memory")

    doc = reload(job_id)
    assert doc["status"] == FAILED
    assert doc["errorMessage"] == "demucs ran out of memory"
    assert doc["stages"]["separate"]["status"] == FAILED
    assert doc["workerId"] == ""


def test_a_very_long_failure_message_is_truncated(store, queue_job, reload):
    job_id = queue_job()
    store.claim()

    store.fail(job_id, "separate", "x" * 5000)

    doc = reload(job_id)
    assert len(doc["errorMessage"]) == 1000
    assert len(doc["stages"]["separate"]["error"]) == 500


def test_releasing_hands_the_job_back_without_spending_an_attempt(store, queue_job, reload):
    """Used on a clean shutdown: the job should resume immediately rather than
    wait out its lease, and a deliberate stop is not a failure."""
    job_id = queue_job()
    store.claim()
    attempts = reload(job_id)["attempts"]

    store.release(job_id)

    doc = reload(job_id)
    assert doc["status"] == QUEUED
    assert doc["workerId"] == ""
    assert doc["attempts"] == attempts
    assert store.claim()["_id"] == job_id


def test_a_worker_cannot_release_a_job_it_does_not_hold(store, queue_job, reload):
    job_id = queue_job()
    store.claim()
    store.jobs.update_one({"_id": job_id}, {"$set": {"workerId": "someone-else"}})

    store.release(job_id)

    assert reload(job_id)["status"] == RUNNING


# ── presence ──────────────────────────────────────────────────────────────
#
# What the API reads to answer "is anything actually processing?". With no
# worker running, an upload is still accepted and a credit still charged, and
# without these records nothing anywhere says the job will never start.

def presence(store):
    return store.workers.find_one({"_id": store.worker_id})


def test_announcing_registers_the_worker(store):
    store.announce(WORKER_IDLE)

    doc = presence(store)
    assert doc["status"] == WORKER_IDLE
    assert doc["lastSeenAt"] <= datetime.utcnow()
    assert doc["startedAt"] == doc["lastSeenAt"]


def test_announcing_again_updates_the_beat_but_not_the_start(store):
    """A worker that has been up for an hour should say so, rather than
    looking like it restarted on every beat."""
    store.announce(WORKER_IDLE)
    started = presence(store)["startedAt"]
    time.sleep(0.01)

    store.announce(WORKER_IDLE)

    doc = presence(store)
    assert doc["startedAt"] == started
    assert doc["lastSeenAt"] >= started


def test_a_busy_worker_says_what_it_is_working_on(store, queue_job):
    job_id = queue_job()

    store.announce(WORKER_BUSY, job_id, "separate")

    doc = presence(store)
    assert doc["status"] == WORKER_BUSY
    assert doc["jobId"] == str(job_id)
    assert doc["stage"] == "separate"


def test_a_restarted_worker_replaces_its_own_record(store):
    """Keyed on the worker's identity, so a restart does not leave a ghost
    beside the live one and inflate the online count."""
    store.announce(WORKER_IDLE)
    store.announce(WORKER_BUSY, None, "translate")

    assert store.workers.count_documents({}) == 1
    assert presence(store)["status"] == WORKER_BUSY


def test_retiring_removes_the_record(store):
    """A deliberate stop should read as absent at once, rather than as a crash
    that takes a staleness window to notice."""
    store.announce(WORKER_IDLE)

    store.retire()

    assert presence(store) is None


def test_retiring_when_never_announced_is_harmless(store):
    store.retire()  # must not raise on the shutdown path
    assert presence(store) is None


def test_the_heartbeat_thread_carries_presence_while_a_stage_runs(store, queue_job):
    """The main loop is inside a stage for minutes at a time and cannot
    announce anything, so a busy worker would otherwise look dead exactly when
    it is working hardest."""
    job_id = queue_job()
    store.claim()

    with Heartbeat(store, job_id, stage=lambda: "separate"):
        deadline = time.time() + 5
        doc = None
        while time.time() < deadline:
            doc = presence(store)
            if doc:
                break
            time.sleep(0.05)

    assert doc is not None, "the heartbeat thread never announced presence"
    assert doc["status"] == WORKER_BUSY
    assert doc["stage"] == "separate"
    assert doc["jobId"] == str(job_id)
