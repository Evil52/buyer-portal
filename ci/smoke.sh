#!/usr/bin/env bash
# Run only a disposable local container and compare its output with the fixture.
set -euo pipefail
container=$(docker run -d --read-only --cap-drop=ALL --security-opt=no-new-privileges -p 127.0.0.1::8080 "${1:?image name required}")
trap 'docker rm -f "$container" >/dev/null' EXIT
base="http://$(docker port "$container" 8080/tcp)"
curl --retry 5 --retry-connrefused --retry-delay 1 -fsS "$base/readyz" | grep -Fx ok
curl -fsS "$base/" | grep -F 'lang="ru"'
curl -fsS "$base/api/orders/853933" | grep -Fq '"totalKopecks":13178600'
curl -fsS "$base/api/orders/853933/invoice" | cmp - materials/invoice-demo.pdf
