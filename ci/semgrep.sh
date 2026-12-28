#!/usr/bin/env bash
set -euo pipefail

mkdir -p reports
image=semgrep/semgrep@sha256:2408c330d17e5454690bb878ecbe48161ca20dca131c763128f0dc4b01e27d40
docker run --rm -v "$PWD:/src:ro" -v "$PWD/reports:/reports" "$image" \
  semgrep scan --metrics=off --disable-version-check --error --strict \
  --config p/ci --config p/golang --config p/typescript --config p/react \
  --exclude web/coverage --exclude reports --exclude web/dist --exclude web/node_modules \
  --sarif-output /reports/semgrep.sarif .
