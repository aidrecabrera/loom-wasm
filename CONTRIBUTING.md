# Contributing

## Requirements

- Git
- Node.js 20 or newer
- Docker or Podman
- GNU Make

The compiler runs inside the pinned Emscripten container. Do not require a host Emscripten installation.

## Before changing code

Read `toolchain.lock`. The LOOM revision, submodule revisions and Emscripten version are deliberate release inputs.

Compatibility changes to upstream LOOM belong in `build/patches/`. Do not add source-mutating `sed` commands to the build. Each patch must apply with `git apply --check` before it is applied.

## Verification

Run:

```bash
make check
make unit
make ci
```

`make ci` is the complete local release gate. It builds native and WebAssembly variants, runs differential and sanitizer checks, tests the package itself and generates the demo artifacts.

Browser and Vite tests need their development tools:

```bash
npm install --no-save --package-lock=false vite@8.2.1 playwright@1.62.1
npx playwright install --with-deps chromium firefox webkit
make vite
make browser
```

## Upstream updates

Do not move the LOOM pin as incidental cleanup. Update the LOOM revision in its own change, refresh the submodule pins, re-evaluate every compatibility patch and run the full release gate.

## Release policy

`loom-wasm` follows Semantic Versioning for its public JavaScript API.

- Patch: compatible bug fix, documentation fix or toolchain refresh with compatible behavior.
- Minor: additive API or newly supported LOOM capability.
- Major: incompatible API, default behavior or output-contract change.

The upstream LOOM commit and Emscripten version are independent build identities and do not determine the npm version by themselves.
