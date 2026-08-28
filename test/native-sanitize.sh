#!/usr/bin/env bash
set -euo pipefail
root="${LOOM_SOURCE_ROOT:?LOOM_SOURCE_ROOT is required}"
build="$root/build-sanitize"
input="$root/examples/freiburg.json"
export ASAN_OPTIONS=detect_leaks=1
export UBSAN_OPTIONS=print_stacktrace=1
"$build/topo" < "$input" | \
  "$build/loom" | \
  "$build/octi" | \
  "$build/transitmap" --render-engine=svg > /tmp/loom-sanitize.svg
grep -q '<svg' /tmp/loom-sanitize.svg
printf 'LOOM native ASan/UBSan smoke: PASS\n'
