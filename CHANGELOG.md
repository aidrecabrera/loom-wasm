# Changelog

All notable changes are recorded here. Releases follow Semantic Versioning for the `loom-wasm` JavaScript API. The upstream LOOM revision is versioned separately and is always recorded in build metadata.

## 0.1.0

Initial production-oriented release candidate.

- Compile `topo`, `loom`, `octi` and `transitmap` to WebAssembly.
- Provide direct and Web Worker APIs.
- Provide typed option objects and raw CLI-compatible escape hatches.
- Add structured errors, cancellation and execution timeouts.
- Add native-to-WASM differential tests.
- Add sanitizer, fixture, package-consumer, Vite and real-browser test paths.
- Add deterministic source-bundle, SBOM, checksum and provenance generation.
- Add exact source, submodule and Emscripten version tracking.
- Keep MVT, obstacle-file input, GTFS conversion, ILP solvers and pthread builds explicitly unsupported.
