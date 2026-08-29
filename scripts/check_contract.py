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
GO_MODELS = ROOT / "backend-go/internal/models/models.go"
GO_QUEUE = ROOT / "backend-go/internal/jobs/queue.go"
PY_STORE = ROOT / "pipeline-service/pipeline/store.py"


def grab(path: Path, pattern: str, group=1, flags=0) -> str:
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

    go_stages = re.findall(r'"(\w+)"', grab(GO_MODELS, r"var Stages = \[\]string\{([^}]*)\}"))
    py_stages = re.findall(r'"(\w+)"', grab(PY_STORE, r"STAGES = \[([^\]]*)\]"))
    compare("stages", go_stages, py_stages)

    # Anchored to the const block so ColJobs = "episodes" isn't mistaken for a
    # Job* status constant.
    go_status = sorted(
        v for _, v in re.findall(r"\bJob(Queued|Running|Complete|Failed)\s*=\s*\"(\w+)\"", GO_MODELS.read_text())
    )
    py_status = sorted(
        v for _, v in re.findall(r"^(QUEUED|RUNNING|COMPLETE|FAILED)\s*=\s*\"(\w+)\"", PY_STORE.read_text(), re.M)
    )
    compare("status values", go_status, py_status)

    compare(
        "collection",
        grab(GO_MODELS, r'ColJobs\s*=\s*"(\w+)"'),
        grab(PY_STORE, r'self\.jobs = self\.db\["(\w+)"\]'),
    )
    compare(
        "lease seconds",
        int(grab(GO_QUEUE, r"LeaseDuration = (\d+) \* time\.Second")),
        int(grab(PY_STORE, r"LEASE_SECONDS = (\d+)")),
    )
    compare(
        "max attempts",
        int(grab(GO_MODELS, r"MaxAttempts = (\d+)")),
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

    print()
    if problems:
        print(f"FAILED: {', '.join(problems)}")
        return 1
    print("contract OK — Go and Python agree")
    return 0


if __name__ == "__main__":
    sys.exit(main())
