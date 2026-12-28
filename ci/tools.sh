#!/usr/bin/env bash
# Install only checksum-pinned Linux binaries in the temporary CI directory.
set -euo pipefail
out="${RUNNER_TEMP:?}/tools"
mkdir -p "$out"
echo "$out" >> "${GITHUB_PATH:?}"
fetch() {
  local asset="$1" digest="$2" dest="$out/${1##*/}"
  curl -fsSL --retry 3 "https://github.com/$asset" -o "$dest"
  echo "$digest  $dest" | sha256sum --check
}
for tool in "$@"; do
  case "$tool" in
    golangci-lint)
      fetch golangci/golangci-lint/releases/download/v2.16.0/golangci-lint-2.16.0-linux-amd64.tar.gz 9bb2f6f4a1d527a30f4dbf185efcb6435e86578f3bef62eb0a476467ca15e758
      tar -xzf "$out"/golangci-lint-*.tar.gz -C "$out" --strip-components=1 golangci-lint-2.16.0-linux-amd64/golangci-lint ;;
    gitleaks)
      fetch gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_linux_x64.tar.gz 551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb
      tar -xzf "$out"/gitleaks_*.tar.gz -C "$out" gitleaks ;;
    hadolint)
      fetch hadolint/hadolint/releases/download/v2.18.0/hadolint-linux-x86_64 5b4c1223c8490760ac79cc6993233a265c6f939ebd76c6abe86b4780b4753c68
      install -m 755 "$out"/hadolint-linux-x86_64 "$out"/hadolint ;;
    trivy)
      fetch aquasecurity/trivy/releases/download/v0.77.0/trivy_0.77.0_Linux-64bit.tar.gz c9504e6ff8184b91e8e7266c84ad8538f76347f1e5488e07cb083855883cd9a6
      tar -xzf "$out"/trivy_*.tar.gz -C "$out" trivy ;;
    *) echo "Unknown tool: $tool" >&2; exit 1 ;;
  esac
done
