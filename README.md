# loom-wasm

University of Freiburg LOOM compiled to WebAssembly for browser and JavaScript use.

`loom-wasm` is a distribution layer, not a JavaScript rewrite. It builds the pinned LOOM C++ source with Emscripten, preserves the native command pipeline and adds a typed JavaScript API, Worker isolation, reproducible release metadata and cross-runtime verification.

This is an independent project. It is not an official University of Freiburg project.

## Pipeline

```text
GeoJSON
  ↓
topo
  ↓
loom
  ↓
octi
  ↓
transitmap
  ↓
SVG
```

The default package intentionally exposes the part of LOOM that is proven in a single-threaded browser build. Unsupported native features fail explicitly rather than silently degrading.

## Install

After publication:

```bash
npm install loom-wasm
```

Until then, build the package locally:

```bash
make build
```

The generated npm package is written to `package/`.

## Browser API

Browser use is Worker-first. Every generation gets a fresh module process so cancellation and timeouts do not depend on reusing CLI process state.

```js
import { createLoom } from "loom-wasm";

const loom = createLoom({ timeoutMs: 120_000 });
const svg = await loom.generate(geojson, {
  schematic: {
    baseGraph: "octilinear",
    gridSize: "80%",
  },
  render: {
    labels: true,
    lineWidth: 20,
  },
});
```

Cancellation terminates the Worker:

```js
const controller = new AbortController();
const task = loom.generate(geojson, {}, { signal: controller.signal });
controller.abort();
await task;
```

## Direct API

Node and advanced browser code can run directly on the calling thread:

```js
import { generate } from "loom-wasm";

const svg = await generate(geojson, {
  ordering: { optimizer: "comb-no-ilp" },
  schematic: { baseGraph: "orthoradial" },
  render: { labels: true },
});
```

Low-level stages are available through `loom-wasm/raw`:

```js
import { topo, loom, octi, transitmap } from "loom-wasm/raw";

let graph = await topo(geojson);
graph = await loom(graph);
graph = await octi(graph, ["--base-graph", "octilinear"]);
const svg = await transitmap(graph, ["--render-engine=svg"]);
```

The raw API is intentionally CLI-shaped. Prefer the typed API for application code.

## Supported capabilities

- `topo`
- non-ILP `loom` optimizers
- heuristic `octi`
- ortholinear, octilinear, hexalinear, convex-hull octilinear, orthoradial, pseudo-orthoradial, quadtree and octihanan base graphs
- SVG rendering
- Node ESM
- browser ESM
- Web Workers
- cancellation and timeouts
- direct GeoJSON input

Not exposed in `0.1.0`:

- MVT filesystem output
- `octi --obstacles`
- `topo --write-components-path`
- GTFS conversion through `gtfs2graph`
- GLPK, CBC or Gurobi ILP modes
- OpenMP or pthread builds

## Errors

Failures are structured:

```js
import {
  LoomInputError,
  LoomExecutionError,
  LoomTimeoutError,
  LoomAbortError,
  LoomUnsupportedFeatureError,
} from "loom-wasm";
```

`LoomExecutionError` carries the failing stage, captured stderr and exit code when one is available.

## Resource controls

The default input limit is 64 MiB and the Worker API defaults to a 120 second execution timeout. Applications should choose limits appropriate to their workload. A timeout terminates the Worker rather than attempting to interrupt C++ in place.

## Build identity

```js
import { buildInfo } from "loom-wasm";
console.log(buildInfo);
```

The object records the `loom-wasm` version, exact LOOM and submodule revisions, Emscripten version, resolved container identity and feature flags.

The release does not use a floating LOOM branch or a floating Emscripten `latest` tag. `toolchain.lock` is the human-readable source of build pins. The resolved container digest is recorded in provenance when the container engine exposes it.

## Verification

```bash
make check
make unit
make ci
```

The build gate performs:

1. native LOOM build from the pinned source
2. WebAssembly build from the same patched source
3. native-to-WASM differential checks for each pipeline stage
4. optional native AddressSanitizer and UndefinedBehaviorSanitizer smoke test
5. comprehensive fixture and option matrix
6. repeated and parallel execution checks
7. npm tarball consumer test using the actual packed package
8. visual gallery generation

Real browser and bundler gates:

```bash
npm install --no-save --package-lock=false vite@8.2.1 playwright@1.62.1
npx playwright install --with-deps chromium firefox webkit
make vite
make browser
```

Browser CI executes the generated package in Chromium, Firefox and WebKit. The local server sends `.wasm` as `application/wasm` and enables cross-origin isolation headers needed by future advanced runtime work.

## Demo

```bash
make view
```

Then open `http://127.0.0.1:8080/site/`.

The demo is also a visual conformance gallery. It shows upstream example networks, schematic bases, edge-order modes, renderer variants, intermediate pipeline output and the test manifest. Its visual design is intentionally kept separate from the runtime contract.

## Release artifacts

`make release-artifacts` creates:

```text
release/
├── loom-wasm-<version>.tgz
├── loom-wasm-<version>-source.tar.gz
├── loom-wasm-<version>.spdx.json
└── SHA256SUMS
```

The source archive contains the exact upstream LOOM tree and recursive submodules used for the build, the applied compatibility changes and the `loom-wasm` build source. This is part of the GPL distribution contract, not an optional convenience.

GitHub release CI is designed for npm trusted publishing with OIDC and artifact attestations. No long-lived npm publish token is required once trusted publishing is configured for the package.

## Privacy

`loom-wasm` has no telemetry. The library does not upload input GeoJSON, generated maps or runtime metrics. The conversion runs locally in the caller's process or browser.

## License

GPL-3.0-only. LOOM is GPLv3 software from the University of Freiburg, Chair of Algorithms and Data Structures. See `LICENSE`, `NOTICE.md` and the release corresponding-source archive.
