#!/usr/bin/env bash
# Switch only after validating the inactive slot. Keep both versions alive.
set -euo pipefail
cd "$(dirname "$0")"
slot=${1:-}
version=${2:?usage: switch.sh blue|green VERSION}
case $slot in
  blue) previous=green ;;
  green) previous=blue ;;
  *) echo 'Expected blue or green' >&2; exit 2 ;;
esac
mkdir .switch-lock || { echo 'Another switch is in progress' >&2; exit 1; }
path=nginx/slot.inc
pending=0
edge() { docker compose exec -T edge nginx "$@"; }
finish() {
  result=$?
  trap - EXIT
  if [[ $pending == 1 ]]; then
    echo 'Verification failed, restoring the previous route' >&2
    mv .switch-lock/old "$path"
    edge -t && edge -s reload || echo 'Reload failed, check Nginx' >&2
  fi
  rm -f .switch-lock/{old,candidate,headers,page,order,invoice}
  rmdir .switch-lock
  exit "$result"
}
trap finish EXIT
trap 'exit 130' INT TERM

address() { printf 'http://%s' "$(docker compose port "$1" 8080)"; }
fetch() { curl --fail --silent --show-error --max-time 8 "$@"; }
header() { tr -d '\r' < .switch-lock/headers | grep -iFxq "$1: $2"; }
check() {
  local url=$1
  fetch -D .switch-lock/headers "$url/readyz" | grep -Fxq ok
  header X-Portal-Version "$version" || { echo 'Unexpected version' >&2; return 1; }
  fetch "$url/" -o .switch-lock/page
  grep -Fq 'Кабинет покупателя' .switch-lock/page
  fetch "$url/api/orders/current" -o .switch-lock/order
  jq -e '.number == "853933" and (.items|length) == 10 and .processedCount == 9
      and .totalKopecks == 13178600
      and ([.items[] | select(.status=="pending" and .lineTotalKopecks==null)]|length) == 1' \
      .switch-lock/order >/dev/null
  fetch "$url/api/orders/current/invoice" -o .switch-lock/invoice
  cmp .switch-lock/invoice ../materials/invoice-demo.pdf
}

check "$(address "$slot")"
gateway=$(address edge)
if [[ -f $path ]]; then cp "$path" .switch-lock/old; else : > .switch-lock/old; fi
printf 'set $current %s;\nset $previous %s;\n' "$slot" "$previous" > .switch-lock/candidate
pending=1
mv .switch-lock/candidate "$path"
edge -t
edge -s reload
for _ in {1..25}; do
  if curl -fsI --max-time 4 "$gateway/readyz" > .switch-lock/headers && header X-Portal-Slot "$slot"; then
    check "$gateway"
    header X-Portal-Slot "$slot"
    pending=0
    echo "Active: $slot ($version)"
    exit 0
  fi
  sleep 0.3
done
exit 1
