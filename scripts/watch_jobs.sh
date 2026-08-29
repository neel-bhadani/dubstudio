#!/usr/bin/env bash
# Live view of the job queue. Refreshes until interrupted.
#
#   scripts/watch_jobs.sh
#
# Reads Mongo directly rather than the API, so it works without a token and
# shows the queue bookkeeping the API does not expose — lease, attempts, and
# which stages have checkpointed.

set -uo pipefail
INTERVAL="${INTERVAL:-3}"

read -r -d '' QUERY <<'JS'
const now = new Date();
const jobs = db.episodes.find({}, {
  title: 1, status: 1, stage: 1, progress: 1, language: 1,
  attempts: 1, leaseUntil: 1, errorMessage: 1, stages: 1, createdAt: 1,
}).sort({ createdAt: -1 }).limit(12).toArray();

if (!jobs.length) { print("  (no jobs yet)"); }

for (const j of jobs) {
  const pct = Math.round((j.progress || 0) * 100);
  const done = Object.entries(j.stages || {})
    .filter(([, v]) => v.status === "complete").map(([k]) => k);
  // A lease in the future means a worker currently holds this job.
  const held = j.leaseUntil && j.leaseUntil > now
    ? Math.round((j.leaseUntil - now) / 1000) + "s left" : "-";

  print(`  ${String(j._id).slice(-6)}  ${(j.status || "?").padEnd(9)}` +
        `${(j.stage || "-").padEnd(11)}${String(pct + "%").padStart(4)}  ` +
        `${(j.language || "?").padEnd(3)} try=${j.attempts || 0} lease=${held}`);
  print(`          ${j.title || "(untitled)"}`);
  if (done.length) print(`          done: ${done.join(", ")}`);
  if (j.errorMessage) print(`          error: ${j.errorMessage.slice(0, 70)}`);
}
JS

while :; do
  clear
  printf '  DubStudio job queue — %s   (Ctrl-C to stop)\n\n' "$(date +%H:%M:%S)"
  docker compose exec -T mongo mongosh dubstudio --quiet --eval "$QUERY" 2>/dev/null \
    || { echo "  cannot reach mongo — is the stack up?"; exit 1; }
  printf '\n  worker: '
  docker compose logs worker --no-log-prefix --tail 40 2>/dev/null \
    | grep -vE "Could not set|Continuing without|WARNING huggingface|httpx" \
    | tail -1 | cut -c1-110
  sleep "$INTERVAL"
done
