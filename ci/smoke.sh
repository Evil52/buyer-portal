#!/usr/bin/env bash
# Run only a disposable local container and compare its output with the fixture.
set -euo pipefail
container=$(docker run -d --read-only --cap-drop=ALL --security-opt=no-new-privileges -p 127.0.0.1::8080 "${1:?image name required}")
trap 'docker rm -f "$container" >/dev/null' EXIT
test "$(docker inspect --format '{{index .Config.Healthcheck.Test 2}}' "$container")" = "-healthcheck"
base="http://$(docker port "$container" 8080/tcp)"
curl --retry 5 --retry-connrefused --retry-delay 1 -fsS "$base/readyz" | grep -Fx ok
curl -fsS "$base/" | grep -F 'lang="ru"'
curl -fsS "$base/api/orders/853933" | grep -Fq '"totalKopecks":13178600'
curl -fsS "$base/api/orders/853933/invoice" | cmp - materials/invoice-demo.pdf

for _ in {1..20}; do
  status=$(docker inspect --format '{{.State.Health.Status}}' "$container")
  if [[ $status == healthy ]]; then break; fi
  sleep 1
done
test "$status" = healthy
docker kill --signal TERM "$container" >/dev/null
for _ in {1..25}; do
  code=$(curl -sS -o /dev/null -w '%{http_code}' "$base/readyz")
  if [[ $code == 503 ]]; then break; fi
  sleep 0.1
done
test "$code" = 503
curl -fsS "$base/healthz" | grep -Fx ok
test "$(docker wait "$container")" = 0
