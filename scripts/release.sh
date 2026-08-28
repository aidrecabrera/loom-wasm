#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
VERSION="$(node -p "require('./package.json').version")"
rm -rf release
mkdir -p release
npm pack ./package --pack-destination release >/dev/null
"$ROOT/scripts/source-bundle.sh" >/dev/null
node "$ROOT/scripts/sbom.mjs" >/dev/null
(
  cd release
  find . -maxdepth 1 -type f ! -name SHA256SUMS -printf '%f\n' | sort | xargs sha256sum > SHA256SUMS
)
printf 'Release artifacts ready: %s/release\n' "$ROOT"
printf 'Version: %s\n' "$VERSION"
