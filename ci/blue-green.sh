#!/usr/bin/env bash
# Isolated test: no public DNS, certificate requests, or live cluster access.
set -euo pipefail
version=${1:?expected image version}
root=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d)
export COMPOSE_PROJECT_NAME="portal-test-$(openssl rand -hex 5)"
export BLUE_IMAGE=buyer-portal:check GREEN_IMAGE=buyer-portal:check
export SITE_ADDRESS=http://localhost BIND_IP=127.0.0.1 HTTP_PORT=0 HTTPS_PORT=0
cd "$tmp"
mkdir -p materials deploy/nginx
cp "$root/materials/invoice-demo.pdf" materials/
cp "$root"/deploy/{compose.yaml,Caddyfile,switch.sh} deploy/
cp "$root"/deploy/nginx/*.conf deploy/nginx/
cd deploy
cleanup() {
  docker compose down -v
  cd "$root"
  rm -rf "${tmp:?}/deploy" "${tmp:?}/materials"
  rmdir "$tmp"
}
trap cleanup EXIT
docker compose up -d --wait --wait-timeout 60
site=http://$(docker compose port web 80)
slot() {
  curl -fsI --max-time 6 -H 'Host: localhost' "$site/readyz" | tr -d '\r' | grep -iq "^X-Portal-Slot: $1$"
}
slot blue
if bash switch.sh green incorrect-version; then exit 1; fi
slot blue
bash switch.sh green "$version"
slot green
curl -fsS -H 'Host: localhost' "$site/api/orders/current/invoice" | cmp - ../materials/invoice-demo.pdf
# Fail only the new slot behind Nginx after the candidate has passed its own probes.
awk '/^    location \/ \{/ {print "    if ($current = blue) { return 503; }"} 1' \
  "$root/deploy/nginx/portal.conf" > nginx/portal.conf
if bash switch.sh blue "$version"; then exit 1; fi
for _ in {1..25}; do
  if slot green; then break; fi
  sleep 0.3
done
slot green
cp "$root/deploy/nginx/portal.conf" nginx/
bash switch.sh blue "$version"
slot blue
echo 'Blue → Green → Blue passed'
