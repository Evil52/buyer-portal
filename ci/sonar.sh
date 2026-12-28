#!/usr/bin/env bash
# Runs against an isolated, local Community Build. CI never needs a long-lived token.
set -euo pipefail

server=sonarqube:26.7.0.124771-community@sha256:d4899d380ad9d7b63ebaa751e047f5a4f064f8902cdf7c1a3c3c96f7d71600ed
scanner=sonarsource/sonar-scanner-cli@sha256:23ca0f137965d9dff2198074043fd48d386280bc5d0ccac8c8349cea4cf096a9
mkdir -p reports
test -s coverage.out && grep -q '^mode:' coverage.out
sed 's|^SF:src/|SF:web/src/|' web/coverage/lcov.info > reports/lcov.info
grep -q '^SF:web/src/' reports/lcov.info

local_instance=${SONAR_LOCAL_CONTAINER:-}
instance=$local_instance
run="buyer-$(openssl rand -hex 8)"
cleanup(){
  if [[ -z $local_instance ]]; then
    docker stop "$instance" >/dev/null
  else
    api -X POST "$base/api/user_tokens/revoke" --data "name=$run" >/dev/null
  fi
}
if [[ -z $local_instance ]]; then
  instance=$(docker run --rm -d -p 127.0.0.1::9000 -e SONAR_ES_BOOTSTRAP_CHECKS_DISABLE=true \
    -e SONAR_TELEMETRY_ENABLE=false "$server")
  trap cleanup EXIT
fi
base=http://$(docker port "$instance" 9000/tcp)
[[ $base == http://127.0.0.1:* ]] || exit 1
for _ in {1..100}; do
  if curl -sf "$base/api/system/status" | jq -e '.status == "UP"' >/dev/null; then break; fi
  sleep 3
done
curl -fsS "$base/api/system/status" | jq -e '.status == "UP"' >/dev/null

if [[ -z $local_instance ]]; then
  password="Aa9!$(openssl rand -hex 32)"
  # Only the fresh, ephemeral image has the vendor's initial admin credentials.
  initial=admin
  printf 'user = "%s:%s"\ndata = "login=admin&previousPassword=%s&password=%s"\n' \
    "$initial" "$initial" "$initial" "$password" | curl -fsS -K - "$base/api/users/change_password"
else
  password=${SONAR_LOCAL_PASSWORD:?set SONAR_LOCAL_PASSWORD}
fi
api(){
  printf 'user = "admin:%s"\n' "$password" | curl -fsS -K - "$@"
}
SONAR_TOKEN=$(api -X POST "$base/api/user_tokens/generate" --data "name=$run" | jq -er .token)
export SONAR_TOKEN
trap cleanup EXIT
revision=$(git rev-parse --short HEAD)
scan_status=0
docker run --rm --platform linux/amd64 --network "container:$instance" \
  -e SONAR_HOST_URL=http://127.0.0.1:9000 -e SONAR_TOKEN \
  -v "$PWD:/usr/src:ro" "$scanner" -Dsonar.working.directory=/tmp/analysis \
  -Dsonar.projectVersion="$revision" || scan_status=$?
# Keep the reports when the scanner reports a failed quality gate.
if ((scan_status != 0 && scan_status != 3)); then exit "$scan_status"; fi

api "$base/api/measures/component?component=buyer-portal&metricKeys=coverage,lines_to_cover,uncovered_lines,bugs,vulnerabilities,code_smells,security_hotspots,duplicated_lines_density,alert_status" > reports/sonar.json
api "$base/api/measures/component_tree?component=buyer-portal&qualifiers=FIL&metricKeys=coverage,lines_to_cover&ps=500" > reports/sonar-files.json
api "$base/api/issues/search?componentKeys=buyer-portal&resolved=false&ps=500" > reports/sonar-issues.json
jq -r '.component.measures[]|[.metric,.value]|@tsv' reports/sonar.json
# A fresh server has no baseline for new code. Check the full project too.
jq -e '[.components[]|select(.measures[]|.metric=="coverage" and (.value|tonumber)>0)|.path] |
  any(endswith(".go")) and any(endswith(".tsx"))' reports/sonar-files.json >/dev/null
jq -e '.component.measures | map({key:.metric,value:.value}) | from_entries |
  .alert_status == "OK" and (.coverage|tonumber) >= 90 and
  .bugs == "0" and .vulnerabilities == "0" and .code_smells == "0" and .security_hotspots == "0"' reports/sonar.json >/dev/null
exit "$scan_status"
