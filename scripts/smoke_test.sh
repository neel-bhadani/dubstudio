#!/usr/bin/env bash
# End-to-end check: does a job actually get from the browser's API to a
# finished file on disk?
#
#   scripts/smoke_test.sh [path/to/clip.mp4] [LANG]
#
# Exercises the real HTTP surface rather than the database, because that is
# what the frontend does: register, pick a plan, upload, then poll the job
# until the worker finishes it or fails it.
#
# Safe to re-run — the account is reused if it already exists.

set -uo pipefail

API="${API:-http://localhost:5000/api}"
CLIP="${1:-testdata/clip20s.mp4}"
LANG_CODE="${2:-ES}"
EMAIL="${SMOKE_EMAIL:-smoke@example.com}"
PASSWORD="${SMOKE_PASSWORD:-SmokeTest123}"
# Separation alone is ~10-20x realtime on CPU, and the first run also downloads
# Whisper and NLLB weights. Generous by necessity.
TIMEOUT="${TIMEOUT:-3600}"

pass() { printf '  \033[32mok\033[0m   %s\n' "$1"; }
fail() { printf '  \033[31mFAIL\033[0m %s\n' "$1"; exit 1; }
info() { printf '  ..   %s\n' "$1"; }

jsonf() { python3 -c 'import json,sys
try: d=json.load(sys.stdin)
except Exception: sys.exit(1)
for k in sys.argv[1].split("."):
    if isinstance(d,dict): d=d.get(k)
    else: sys.exit(1)
print(d if d is not None else "")' "$1" 2>/dev/null; }

[ -f "$CLIP" ] || fail "no clip at $CLIP — pass one as the first argument"

echo "health"
curl -sf "$API/health" >/dev/null || fail "API not reachable at $API (is the stack up?)"
pass "API responding"

echo "auth"
# Register is expected to 409 on a re-run; the login below is what matters.
curl -s -X POST "$API/auth/register" -H 'Content-Type: application/json' \
  -d "{\"firstName\":\"Smoke\",\"lastName\":\"Test\",\"username\":\"smoketest\",\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}" \
  >/dev/null
TOKEN=$(curl -s -X POST "$API/auth/login" -H 'Content-Type: application/json' \
  -d "{\"identifier\":\"$EMAIL\",\"password\":\"$PASSWORD\"}" | jsonf token)
[ -n "$TOKEN" ] || fail "login returned no token"
pass "logged in"

AUTH=(-H "Authorization: Bearer $TOKEN")

echo "catalog"
LANGS=$(curl -s "$API/languages" "${AUTH[@]}" | python3 -c 'import json,sys; print(len(json.load(sys.stdin).get("languages",[])))' 2>/dev/null)
[ "${LANGS:-0}" -gt 0 ] || fail "no languages seeded — run: docker compose exec -T mongo mongosh dubstudio --quiet < scripts/seed.js"
pass "$LANGS languages available"

echo "plan"
curl -s -X POST "$API/billing/change-plan" "${AUTH[@]}" -H 'Content-Type: application/json' \
  -d '{"planKey":"starter"}' >/dev/null
SUB=$(curl -s "$API/billing/subscription" "${AUTH[@]}" | jsonf status)
[ "$SUB" = "active" ] || fail "subscription is '${SUB:-none}', expected active"
pass "starter plan active"

echo "upload"
CREATED=$(curl -s -X POST "$API/jobs" "${AUTH[@]}" \
  -F "file=@$CLIP" -F "title=Smoke Test" -F "language=$LANG_CODE")
JOB=$(echo "$CREATED" | jsonf job._id)
[ -n "$JOB" ] || fail "no job id in response: $(echo "$CREATED" | head -c 200)"
pass "queued $JOB"

echo "pipeline"
START=$(date +%s)
LAST=""
while :; do
  BODY=$(curl -s "$API/jobs/$JOB" "${AUTH[@]}")
  STATUS=$(echo "$BODY" | jsonf job.status)
  STAGE=$(echo "$BODY" | jsonf job.stage)
  [ -z "$STATUS" ] && STATUS=$(echo "$BODY" | jsonf status)

  if [ "$STATUS:$STAGE" != "$LAST" ]; then
    info "$(printf '%4ds' $(( $(date +%s) - START )))  ${STATUS:-?} / ${STAGE:-—}"
    LAST="$STATUS:$STAGE"
  fi

  case "$STATUS" in
    complete) pass "finished in $(( $(date +%s) - START ))s"; break ;;
    failed)   fail "job failed: $(echo "$BODY" | jsonf job.errorMessage)" ;;
  esac

  [ $(( $(date +%s) - START )) -gt "$TIMEOUT" ] && fail "timed out after ${TIMEOUT}s at stage ${STAGE:-?}"
  sleep 5
done

echo "output"
CODE=$(curl -s -o /dev/null -w '%{http_code}' "$API/jobs/$JOB/output" "${AUTH[@]}")
[ "$CODE" = "200" ] || fail "output stream returned $CODE"
pass "output downloadable"

printf '\n\033[32mall checks passed\033[0m — job %s\n' "$JOB"
