#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
LOCK="$ROOT/toolchain.lock"
BUILD_ROOT="$ROOT/.build"
WASM_OUT="$BUILD_ROOT/wasm"
FIXTURE_OUT="$BUILD_ROOT/fixtures"
TOOLS=(topo loom octi transitmap)

fail() {
  printf 'error: %s\n' "$*" >&2
  exit 1
}

need() {
  command -v "$1" >/dev/null 2>&1 || fail "required command not found: $1"
}

[[ -f "$LOCK" ]] || fail "missing $LOCK"
# shellcheck disable=SC1090
source "$LOCK"

need git
need node

ENGINE=""
if command -v podman >/dev/null 2>&1; then
  if ! command -v docker >/dev/null 2>&1 || docker --version 2>&1 | grep -qi podman; then
    ENGINE="podman"
  fi
fi
if [[ -z "$ENGINE" ]] && command -v docker >/dev/null 2>&1; then ENGINE="docker"; fi
if [[ -z "$ENGINE" ]] && command -v podman >/dev/null 2>&1; then ENGINE="podman"; fi
[[ -n "$ENGINE" ]] || fail 'Docker or Podman is required'

ARCH="$(uname -m)"
case "$ARCH" in
  x86_64|amd64)
    EMSDK_IMAGE="$EMSDK_IMAGE_AMD64"
    EXPECTED_DIGEST_PREFIX="$EMSDK_DIGEST_PREFIX_AMD64"
    ;;
  aarch64|arm64)
    EMSDK_IMAGE="$EMSDK_IMAGE_ARM64"
    EXPECTED_DIGEST_PREFIX="$EMSDK_DIGEST_PREFIX_ARM64"
    ;;
  *) fail "unsupported host architecture: $ARCH" ;;
esac

if [[ -n "${EMSDK_IMAGE_OVERRIDE:-}" ]]; then EMSDK_IMAGE="$EMSDK_IMAGE_OVERRIDE"; fi
PINNED_BUILD=1
BUILD_LOOM_COMMIT="$LOOM_COMMIT"
if [[ -n "${LOOM_COMMIT_OVERRIDE:-}" ]]; then
  BUILD_LOOM_COMMIT="$LOOM_COMMIT_OVERRIDE"
  PINNED_BUILD=0
fi

WORK="$(mktemp -d "${TMPDIR:-/tmp}/loom-wasm.XXXXXX")"
SRC="$WORK/loom"
cleanup() { rm -rf "$WORK"; }
trap cleanup EXIT INT TERM

printf '==> Container engine: %s\n' "$ENGINE"
printf '==> Emscripten image: %s\n' "$EMSDK_IMAGE"
"$ENGINE" pull "$EMSDK_IMAGE" >/dev/null

IMAGE_DIGEST="$("$ENGINE" image inspect --format '{{range .RepoDigests}}{{println .}}{{end}}' "$EMSDK_IMAGE" 2>/dev/null | head -n 1 || true)"
if [[ -n "$IMAGE_DIGEST" ]]; then
  printf '==> Resolved image: %s\n' "$IMAGE_DIGEST"
  if [[ "$IMAGE_DIGEST" != *"$EXPECTED_DIGEST_PREFIX"* ]]; then
    fail "Emscripten image digest changed; expected prefix $EXPECTED_DIGEST_PREFIX, got $IMAGE_DIGEST"
  fi
else
  if [[ "${LOOM_REQUIRE_IMAGE_DIGEST:-0}" == "1" ]]; then
    fail 'container engine did not expose an immutable Emscripten RepoDigest'
  fi
  printf 'warning: container engine did not expose RepoDigests; provenance will record the tag only\n' >&2
fi

# Once the tag resolves, execute every build step through the immutable RepoDigest.
RUN_IMAGE="$EMSDK_IMAGE"
if [[ -n "$IMAGE_DIGEST" ]]; then RUN_IMAGE="$IMAGE_DIGEST"; fi

EMCC_VERSION="$("$ENGINE" run --rm "$RUN_IMAGE" emcc --version | head -n 1)"
printf '==> %s\n' "$EMCC_VERSION"
[[ "$EMCC_VERSION" == *"$EMSDK_VERSION"* ]] || fail "expected Emscripten $EMSDK_VERSION, got: $EMCC_VERSION"

printf '==> Fetching LOOM %s\n' "$BUILD_LOOM_COMMIT"
mkdir -p "$SRC"
git -C "$SRC" init --quiet
git -C "$SRC" remote add origin "$LOOM_REPO"
GIT_TERMINAL_PROMPT=0 git -C "$SRC" fetch --quiet --depth=1 origin "$BUILD_LOOM_COMMIT"
git -C "$SRC" checkout --quiet --detach FETCH_HEAD
GIT_TERMINAL_PROMPT=0 git -C "$SRC" submodule update --quiet --init --recursive --depth=1

ACTUAL_COMMIT="$(git -C "$SRC" rev-parse HEAD)"
[[ "$ACTUAL_COMMIT" == "$BUILD_LOOM_COMMIT" ]] || fail "LOOM commit mismatch: $ACTUAL_COMMIT"
UTIL_COMMIT="$(git -C "$SRC/src/util" rev-parse HEAD)"
CPPGTFS_COMMIT="$(git -C "$SRC/src/cppgtfs" rev-parse HEAD)"

if [[ "$PINNED_BUILD" -eq 1 ]]; then
  [[ "$UTIL_COMMIT" == "$LOOM_UTIL_COMMIT" ]] || fail "util submodule mismatch: $UTIL_COMMIT"
  [[ "$CPPGTFS_COMMIT" == "$LOOM_CPPGTFS_COMMIT" ]] || fail "cppgtfs submodule mismatch: $CPPGTFS_COMMIT"
fi

printf '==> Applying audited compatibility patches\n'
for patch in "$ROOT"/build/patches/*.patch; do
  git -C "$SRC" apply --check "$patch" || fail "patch no longer applies cleanly: $patch"
  git -C "$SRC" apply "$patch"
done

rm -rf "$BUILD_ROOT"
mkdir -p "$WASM_OUT" "$FIXTURE_OUT/examples"
cp "$SRC/examples/freiburg.json" "$FIXTURE_OUT/examples/"
for fixture in berlin chicago stuttgart sydney wien; do
  if [[ -f "$SRC/examples/$fixture.json" ]]; then cp "$SRC/examples/$fixture.json" "$FIXTURE_OUT/examples/"; fi
done
cp "$SRC/src/loom/tests/datasets/dog-bone-splitting-partial-5.json" "$FIXTURE_OUT/loom-small.json"

cp "$ROOT/test/differential-build.mjs" "$WORK/differential-build.mjs"
cp "$ROOT/test/native-sanitize.sh" "$WORK/native-sanitize.sh"

RUN_ARGS=(run --rm)
if [[ "$ENGINE" == "podman" ]]; then
  if [[ "$(id -u)" -ne 0 ]]; then RUN_ARGS+=(--userns=keep-id); fi
  RUN_ARGS+=(--volume "$WORK:/work:Z")
else
  RUN_ARGS+=(--user "$(id -u):$(id -g)" --volume "$WORK:/work")
fi
RUN_ARGS+=(--workdir /work/loom "$RUN_IMAGE")

ASSERTIONS_FLAG=''
if [[ "${LOOM_ASSERTIONS:-0}" == "1" ]]; then ASSERTIONS_FLAG='-sASSERTIONS=2'; fi
SANITIZE="${LOOM_SANITIZERS:-0}"

printf '==> Building native reference and WebAssembly targets\n'
"$ENGINE" "${RUN_ARGS[@]}" bash -lc "
  set -euo pipefail
  cmake -S . -B build-native \\
    -DCMAKE_BUILD_TYPE=Release \\
    -DCMAKE_DISABLE_FIND_PACKAGE_OpenMP=TRUE \\
    -DCMAKE_DISABLE_FIND_PACKAGE_GLPK=TRUE \\
    -DCMAKE_DISABLE_FIND_PACKAGE_Gurobi=TRUE \\
    -DCMAKE_DISABLE_FIND_PACKAGE_COIN=TRUE \\
    -DCMAKE_DISABLE_FIND_PACKAGE_LibZip=TRUE
  cmake --build build-native --parallel --target topo loom octi transitmap
  ctest --test-dir build-native --output-on-failure

  emcc --check
  emcmake cmake -S . -B build-wasm \\
    -DCMAKE_BUILD_TYPE=Release \\
    -DCMAKE_DISABLE_FIND_PACKAGE_OpenMP=TRUE \\
    -DCMAKE_DISABLE_FIND_PACKAGE_GLPK=TRUE \\
    -DCMAKE_DISABLE_FIND_PACKAGE_Gurobi=TRUE \\
    -DCMAKE_DISABLE_FIND_PACKAGE_COIN=TRUE \\
    -DCMAKE_DISABLE_FIND_PACKAGE_LibZip=TRUE \\
    -DCMAKE_EXE_LINKER_FLAGS=\"-O3 -sMODULARIZE=1 -sEXPORT_ES6=1 -sENVIRONMENT=web,worker,node -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=$WASM_INITIAL_MEMORY_BYTES -sMAXIMUM_MEMORY=$WASM_MAXIMUM_MEMORY_BYTES -sINVOKE_RUN=0 -sEXIT_RUNTIME=1 -sFORCE_FILESYSTEM=1 -sEXPORTED_RUNTIME_METHODS=callMain -sINCOMING_MODULE_JS_API=locateFile,stdin,stdout,stderr $ASSERTIONS_FLAG\"
  cmake --build build-wasm --parallel --target topo loom octi transitmap

  LOOM_SOURCE_ROOT=/work/loom node /work/differential-build.mjs

  if [[ '$SANITIZE' == '1' ]]; then
    cmake -S . -B build-sanitize \\
      -DCMAKE_BUILD_TYPE=RelWithDebInfo \\
      -DCMAKE_DISABLE_FIND_PACKAGE_OpenMP=TRUE \\
      -DCMAKE_DISABLE_FIND_PACKAGE_GLPK=TRUE \\
      -DCMAKE_DISABLE_FIND_PACKAGE_Gurobi=TRUE \\
      -DCMAKE_DISABLE_FIND_PACKAGE_COIN=TRUE \\
      -DCMAKE_DISABLE_FIND_PACKAGE_LibZip=TRUE \\
      -DLOOM_WASM_SANITIZE=ON
    cmake --build build-sanitize --parallel --target topo loom octi transitmap
    LOOM_SOURCE_ROOT=/work/loom /work/native-sanitize.sh
  fi
"

for tool in "${TOOLS[@]}"; do
  for extension in mjs wasm; do
    file="$SRC/build-wasm/$tool.$extension"
    [[ -s "$file" ]] || fail "missing build output: $file"
    cp "$file" "$WASM_OUT/"
  done
done

SOURCE_EPOCH="$(git -C "$SRC" show -s --format=%ct HEAD)"
BUILT_AT="$(node -e 'console.log(new Date(Number(process.argv[1])*1000).toISOString())' "$SOURCE_EPOCH")"
WRAPPER_COMMIT=""
if git -C "$ROOT" rev-parse HEAD >/dev/null 2>&1; then WRAPPER_COMMIT="$(git -C "$ROOT" rev-parse HEAD)"; fi
WRAPPER_REPOSITORY="${LOOM_WASM_SOURCE_URL:-}"
if [[ -z "$WRAPPER_REPOSITORY" ]] && git -C "$ROOT" remote get-url origin >/dev/null 2>&1; then
  WRAPPER_REPOSITORY="$(git -C "$ROOT" remote get-url origin)"
fi

PROV_LOOM_REPO="$LOOM_REPO" \
PROV_LOOM_COMMIT="$ACTUAL_COMMIT" \
PROV_UTIL_COMMIT="$UTIL_COMMIT" \
PROV_CPPGTFS_COMMIT="$CPPGTFS_COMMIT" \
PROV_EMSDK_VERSION="$EMSDK_VERSION" \
PROV_EMSDK_IMAGE="$EMSDK_IMAGE" \
PROV_EMSDK_DIGEST="$IMAGE_DIGEST" \
PROV_BUILT_AT="$BUILT_AT" \
PROV_WRAPPER_COMMIT="$WRAPPER_COMMIT" \
PROV_WRAPPER_REPOSITORY="$WRAPPER_REPOSITORY" \
PROV_INITIAL_MEMORY="$WASM_INITIAL_MEMORY_BYTES" \
PROV_MAXIMUM_MEMORY="$WASM_MAXIMUM_MEMORY_BYTES" \
node - "$BUILD_ROOT/provenance.json" <<'EOF_NODE'
import { writeFile } from 'node:fs/promises';
const output = process.argv[2];
const provenance = {
  loomRepository: process.env.PROV_LOOM_REPO,
  loomCommit: process.env.PROV_LOOM_COMMIT,
  utilCommit: process.env.PROV_UTIL_COMMIT,
  cppgtfsCommit: process.env.PROV_CPPGTFS_COMMIT,
  emscriptenVersion: process.env.PROV_EMSDK_VERSION,
  emscriptenImage: process.env.PROV_EMSDK_IMAGE,
  emscriptenImageDigest: process.env.PROV_EMSDK_DIGEST || null,
  wrapperCommit: process.env.PROV_WRAPPER_COMMIT || null,
  wrapperRepository: process.env.PROV_WRAPPER_REPOSITORY || null,
  builtAt: process.env.PROV_BUILT_AT,
  initialMemoryBytes: Number(process.env.PROV_INITIAL_MEMORY),
  maximumMemoryBytes: Number(process.env.PROV_MAXIMUM_MEMORY),
  threading: false,
  ilp: false,
};
await writeFile(output, `${JSON.stringify(provenance, null, 2)}\n`);
EOF_NODE

node "$ROOT/scripts/package.mjs"
printf '==> Build complete: %s\n' "$ROOT/package"
