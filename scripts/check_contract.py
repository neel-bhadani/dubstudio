#!/usr/bin/env python3
"""Verify the Go API and the Python worker still agree about the job queue.

Both processes read and write the same `episodes` documents, and neither owns
the schema alone. Nothing at compile time catches a change to one side, so
this compares the two sources directly.

Run it before committing a change to either queue implementation:
    python3 scripts/check_contract.py
"""

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GO_JOB = ROOT / "backend/internal/models/job.go"
GO_COLLECTIONS = ROOT / "backend/internal/models/collections.go"
GO_APP = ROOT / "backend/internal/app/app.go"
GO_WORKER = ROOT / "backend/internal/models/worker.go"
PY_STORE = ROOT / "pipeline-service/pipeline/store.py"


def grab(path: Path, pattern: str, group=1, flags=0) -> str:
    if not path.exists():
        raise SystemExit(
            f"{path.relative_to(ROOT)} is missing — this checks the Go API against\n"
            "the Python worker, so both trees have to be present."
        )
    m = re.search(pattern, path.read_text(), flags)
    if not m:
        raise SystemExit(f"could not find /{pattern}/ in {path.relative_to(ROOT)}")
    return m.group(group)


def main() -> int:
    problems: list[str] = []

    def compare(label: str, go, py):
        status = "ok" if go == py else "MISMATCH"
        print(f"  {label:<14} go={go!s:<48} py={py!s:<24} {status}")
        if go != py:
            problems.append(label)

    print("job queue contract")

    go_stages = re.findall(r'"(\w+)"', grab(GO_JOB, r"var Stages = \[\]string\{([^}]*)\}"))
    py_stages = re.findall(r'"(\w+)"', grab(PY_STORE, r"STAGES = \[([^\]]*)\]"))
    compare("stages", go_stages, py_stages)

    # Anchored to the const block so ColJobs = "episodes" isn't mistaken for a
    # Job* status constant.
    go_status = sorted(
        v for _, v in re.findall(r"\bJob(Queued|Running|Complete|Failed)\s*=\s*\"(\w+)\"", GO_JOB.read_text())
    )
    py_status = sorted(
        v for _, v in re.findall(r"^(QUEUED|RUNNING|COMPLETE|FAILED)\s*=\s*\"(\w+)\"", PY_STORE.read_text(), re.M)
    )
    compare("status values", go_status, py_status)

    compare(
        "collection",
        # ColJobs lives in collections.go, not job.go — reading it from the
        # wrong file aborted this check before it ever reached the rest.
        grab(GO_COLLECTIONS, r'ColJobs\s*=\s*"(\w+)"'),
        grab(PY_STORE, r'self\.jobs = self\.db\["(\w+)"\]'),
    )
    compare(
        "max attempts",
        int(grab(GO_JOB, r"MaxAttempts = (\d+)")),
        int(grab(PY_STORE, r"MAX_ATTEMPTS = (\d+)")),
    )

    # The worker must renew several times per lease; one missed beat under load
    # should not hand its job to the reaper.
    lease = int(grab(PY_STORE, r"LEASE_SECONDS = (\d+)"))
    beat = int(grab(PY_STORE, r"HEARTBEAT_SECONDS = (\d+)"))
    ratio = lease / beat
    print(f"  {'heartbeat':<14} {beat}s per {lease}s lease → {ratio:.1f}x margin "
          f"{'ok' if ratio >= 2 else 'TOO TIGHT'}")
    if ratio < 2:
        problems.append("heartbeat margin")

    # Only the worker sets leaseUntil, so there is no Go-side lease constant to
    # compare. What does have to hold across the two is that the API's reaper
    # sweeps at least as often as a lease can lapse — otherwise a crashed
    # worker's job sits unclaimable for longer than the lease implies.
    reaper = int(grab(GO_APP, r"ReaperInterval = (\d+) \* time\.Second"))
    lease = int(grab(PY_STORE, r"LEASE_SECONDS = (\d+)"))
    status = "ok" if reaper <= lease else "TOO SLOW"
    print(f"  {'reaper sweep':<14} go={reaper}s{'':<44} py lease={lease}s{'':<11} {status}")
    if reaper > lease:
        problems.append("reaper interval")

    print()
    print("worker presence contract")

    compare(
        "collection",
        grab(GO_COLLECTIONS, r'ColWorkers\s*=\s*"(\w+)"'),
        grab(PY_STORE, r'^WORKERS = "(\w+)"', flags=re.M),
    )
    go_worker_status = sorted(
        v for _, v in re.findall(r'\bWorker(Idle|Busy)\s*=\s*"(\w+)"', GO_WORKER.read_text())
    )
    py_worker_status = sorted(
        v for _, v in re.findall(r'^WORKER_(IDLE|BUSY) = "(\w+)"', PY_STORE.read_text(), re.M)
    )
    compare("status values", go_worker_status, py_worker_status)

    # The API must not call a working worker dead. The binding interval is the
    # slower of the two announce paths — the heartbeat thread, which is what
    # reports presence during a long stage.
    stale = int(grab(GO_WORKER, r"WorkerStaleAfter = (\d+) \* time\.Second"))
    idle_beat = int(grab(PY_STORE, r"PRESENCE_SECONDS = (\d+)"))
    busy_beat = int(grab(PY_STORE, r"HEARTBEAT_SECONDS = (\d+)"))
    slowest = max(idle_beat, busy_beat)
    margin = stale / slowest
    print(f"  {'announce':<14} every {slowest}s against a {stale}s window "
          f"→ {margin:.1f}x margin {'ok' if margin >= 2 else 'TOO TIGHT'}")
    if margin < 2:
        problems.append("presence margin")

    print()
    if problems:
        print(f"FAILED: {', '.join(problems)}")
        return 1
    print("contract OK — Go and Python agree")
    return 0


if __name__ == "__main__":
    sys.exit(main())
