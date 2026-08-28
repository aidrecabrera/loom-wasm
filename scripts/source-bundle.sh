#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck disable=SC1090
source "$ROOT/toolchain.lock"
VERSION="$(node -p "require('$ROOT/package.json').version")"
PROVENANCE="$ROOT/.build/provenance.json"
[[ -f "$PROVENANCE" ]] || { echo 'Run make build first.' >&2; exit 1; }
WORK="$(mktemp -d "${TMPDIR:-/tmp}/loom-wasm-source.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT INT TERM
BUNDLE="$WORK/loom-wasm-${VERSION}-source"
mkdir -p "$BUNDLE/wrapper" "$BUNDLE/upstream/loom"

printf '==> Fetching exact LOOM corresponding source\n'
git -C "$BUNDLE/upstream/loom" init --quiet
git -C "$BUNDLE/upstream/loom" remote add origin "$LOOM_REPO"
GIT_TERMINAL_PROMPT=0 git -C "$BUNDLE/upstream/loom" fetch --quiet --depth=1 origin "$LOOM_COMMIT"
git -C "$BUNDLE/upstream/loom" checkout --quiet --detach FETCH_HEAD
GIT_TERMINAL_PROMPT=0 git -C "$BUNDLE/upstream/loom" submodule update --quiet --init --recursive --depth=1

ACTUAL="$(git -C "$BUNDLE/upstream/loom" rev-parse HEAD)"
UTIL="$(git -C "$BUNDLE/upstream/loom/src/util" rev-parse HEAD)"
CPPGTFS="$(git -C "$BUNDLE/upstream/loom/src/cppgtfs" rev-parse HEAD)"
[[ "$ACTUAL" == "$LOOM_COMMIT" ]] || { echo "LOOM source mismatch: $ACTUAL" >&2; exit 1; }
[[ "$UTIL" == "$LOOM_UTIL_COMMIT" ]] || { echo "util source mismatch: $UTIL" >&2; exit 1; }
[[ "$CPPGTFS" == "$LOOM_CPPGTFS_COMMIT" ]] || { echo "cppgtfs source mismatch: $CPPGTFS" >&2; exit 1; }

for patch in "$ROOT"/build/patches/*.patch; do
  git -C "$BUNDLE/upstream/loom" apply --check "$patch"
  git -C "$BUNDLE/upstream/loom" apply "$patch"
done

# Remove repository metadata, not corresponding source.
find "$BUNDLE/upstream/loom" -name .git -type d -prune -exec rm -rf {} + 2>/dev/null || true
find "$BUNDLE/upstream/loom" -name .git -type f -delete 2>/dev/null || true

for path in src build scripts test demo .github Makefile package.json toolchain.lock README.md CHANGELOG.md SECURITY.md CONTRIBUTING.md NOTICE.md LICENSE .gitignore .editorconfig; do
  cp -a "$ROOT/$path" "$BUNDLE/wrapper/"
done
cp "$PROVENANCE" "$BUNDLE/PROVENANCE.json"
cat > "$BUNDLE/README.txt" <<TXT
loom-wasm ${VERSION} corresponding source

wrapper/ contains the loom-wasm source, audited compatibility patches, tests and build scripts.
upstream/loom/ contains the exact recursive LOOM source tree used by this release with the release compatibility patches already applied.
PROVENANCE.json records the source and toolchain identities used for the binary build.

Rebuild from wrapper/ with: make build
TXT

SOURCE_EPOCH="$(node -p "Math.floor(new Date(require('$PROVENANCE').builtAt).getTime()/1000)")"
mkdir -p "$ROOT/release"
tar --sort=name --mtime="@$SOURCE_EPOCH" --owner=0 --group=0 --numeric-owner -C "$WORK" -czf "$ROOT/release/loom-wasm-${VERSION}-source.tar.gz" "loom-wasm-${VERSION}-source"
printf '%s\n' "$ROOT/release/loom-wasm-${VERSION}-source.tar.gz"
