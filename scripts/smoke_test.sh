#!/usr/bin/env bash
# End-to-end check: does a job actually get from the browser's API to a
# finished file on disk?
#
#   scripts/smoke_test.sh [path/to/clip.mp4] [LANG]
#   scripts/smoke_test.sh testdata/clip20s.mp3 ES,FR
#
# Exercises the real HTTP surface rather than the database, because that is
# what the frontend does: register, pick a plan, upload, then poll the job
# until the worker finishes it or fails it.
#
# The mode follows the file. An audio file goes through the audio module —
# /api/dub/audio, one job per language, then /api/dub/status and
# /api/dub/download — which is the path the MP3 deliverable actually takes.
# Anything else goes through /api/jobs as before.
#
# Safe to re-run — the account is reused if it already exists.

set -uo pipefail

API="${API:-http://localhost:5000/api}"
CLIP="${1:-testdata/clip20s.mp4}"

# One job per language in audio mode, so the default exercises the fan-out
# rather than the single-language case the video path already covers.
case "${CLIP,,}" in
  *.mp3|*.wav|*.m4a) MODE=audio; TARGETS="${2:-ES,FR}" ;;
  *)                 MODE=video; TARGETS="${2:-ES}" ;;
esac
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

# The audio module answers with a list of jobs rather than one.
jobids() { python3 -c 'import json,sys
try: d=json.load(sys.stdin)
except Exception: sys.exit(1)
print(" ".join(x["job"]["_id"] for x in d.get("dubs",[])))' 2>/dev/null; }

# Poll one job to a terminal state. $1 label, $2 status URL.
wait_for() {
  local label="$1" url="$2" start last body status stage
  start=$(date +%s); last=""
  while :; do
    body=$(curl -s "$url" "${AUTH[@]}")
    # /api/dub/status answers flat; /api/jobs/{id} nests under "job".
    status=$(echo "$body" | jsonf status); [ -z "$status" ] && status=$(echo "$body" | jsonf job.status)
    stage=$(echo "$body" | jsonf stage);   [ -z "$stage" ]  && stage=$(echo "$body" | jsonf job.stage)

    if [ "$status:$stage" != "$last" ]; then
      info "$(printf '%4ds' $(( $(date +%s) - start )))  $label  ${status:-?} / ${stage:-—}"
      last="$status:$stage"
    fi

    case "$status" in
      complete) pass "$label finished in $(( $(date +%s) - start ))s"; return 0 ;;
      failed)   fail "$label failed: $(echo "$body" | jsonf error)$(echo "$body" | jsonf job.errorMessage)" ;;
    esac

    [ $(( $(date +%s) - start )) -gt "$TIMEOUT" ] && fail "$label timed out after ${TIMEOUT}s at stage ${stage:-?}"
    sleep 5
  done
}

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

if [ "$MODE" = audio ]; then
  echo "upload — audio module, languages: $TARGETS"
  FORM=()
  IFS=',' read -ra CODES <<< "$TARGETS"
  for code in "${CODES[@]}"; do FORM+=(-F "languages=$code"); done

  CREATED=$(curl -s -X POST "$API/dub/audio" "${AUTH[@]}" \
    -F "file=@$CLIP" -F "title=Smoke Test" "${FORM[@]}")
  JOBS=$(echo "$CREATED" | jobids)
  [ -n "$JOBS" ] || fail "no job ids in response: $(echo "$CREATED" | head -c 300)"
  pass "queued $(echo "$JOBS" | wc -w) job(s)"

  echo "pipeline"
  for job in $JOBS; do wait_for "$job" "$API/dub/status/$job"; done

  echo "output"
  for job in $JOBS; do
    HDRS=$(curl -s -D - -o /dev/null "$API/dub/download/$job" "${AUTH[@]}")
    echo "$HDRS" | head -1 | grep -q ' 200' || fail "download for $job: $(echo "$HDRS" | head -1)"
    # The audio module promises an MP3 that lands in the downloads folder.
    echo "$HDRS" | grep -qi 'content-type: audio/mpeg' || fail "$job did not come back as MP3"
    echo "$HDRS" | grep -qi 'content-disposition: attachment' || fail "$job was not served as a download"
    pass "$job downloadable as MP3"

    # The pipeline's own quality signal, and the number the Phase 1 gate
    # records as a baseline.
    STATUS_BODY=$(curl -s "$API/dub/status/$job" "${AUTH[@]}")
    RATE=$(echo "$STATUS_BODY" | jsonf quality.overrunRate)
    PLACED=$(echo "$STATUS_BODY" | jsonf quality.segmentsPlaced)
    OVER=$(echo "$STATUS_BODY" | jsonf quality.overruns)
    [ -n "$PLACED" ] && info "$job placed $PLACED lines, $OVER overran (rate $RATE)"
  done

  printf '\n\033[32mall checks passed\033[0m — jobs %s\n' "$JOBS"
else
  echo "upload"
  CREATED=$(curl -s -X POST "$API/jobs" "${AUTH[@]}" \
    -F "file=@$CLIP" -F "title=Smoke Test" -F "language=$TARGETS")
  JOB=$(echo "$CREATED" | jsonf job._id)
  [ -n "$JOB" ] || fail "no job id in response: $(echo "$CREATED" | head -c 200)"
  pass "queued $JOB"

  echo "pipeline"
  wait_for "$JOB" "$API/jobs/$JOB"

  echo "output"
  CODE=$(curl -s -o /dev/null -w '%{http_code}' "$API/jobs/$JOB/output" "${AUTH[@]}")
  [ "$CODE" = "200" ] || fail "output stream returned $CODE"
  pass "output downloadable"

  printf '\n\033[32mall checks passed\033[0m — job %s\n' "$JOB"
fi
