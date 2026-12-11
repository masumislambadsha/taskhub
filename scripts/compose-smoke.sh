#!/usr/bin/env bash
# Smoke test for the docker compose stack, through Nginx on port 80 (BASE_URL to change it).
# Waits for /api/health/ready to answer 200 (web instances, Mongo and Redis), then checks the landing page,
# a public API call that reads MongoDB, and that Nginx hides /api/metrics. Exits non-zero on the first failure.
set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost}"
WAIT_SECONDS="${WAIT_SECONDS:-180}"

fail() { echo "SMOKE FAIL: $*" >&2; exit 1; }

status() { curl -s -o /dev/null -w '%{http_code}' --max-time 10 "$1" || true; }

echo "Waiting up to ${WAIT_SECONDS}s for ${BASE_URL}/api/health/ready"
deadline=$((SECONDS + WAIT_SECONDS))
until [ "$(status "${BASE_URL}/api/health/ready")" = "200" ]; do
  [ "$SECONDS" -lt "$deadline" ] || fail "readiness did not reach 200 in ${WAIT_SECONDS}s"
  sleep 3
done
echo "ok  readiness 200"

body=$(curl -fsS --max-time 10 "${BASE_URL}/api/health") || fail "GET /api/health"
echo "$body" | grep -q '"status":"ok"' || fail "/api/health body: $body"
echo "ok  /api/health $body"

code=$(status "${BASE_URL}/")
[ "$code" = "200" ] || fail "landing page returned $code"
echo "ok  landing page 200"

body=$(curl -fsS --max-time 10 "${BASE_URL}/api/v1/categories") || fail "GET /api/v1/categories"
echo "$body" | grep -q '"categories"' || fail "/api/v1/categories body: $body"
echo "ok  GET /api/v1/categories (reads MongoDB)"

code=$(status "${BASE_URL}/api/metrics")
[ "$code" = "404" ] || fail "/api/metrics through Nginx returned $code, expected 404"
echo "ok  /api/metrics hidden by Nginx"

echo "Smoke test passed"
