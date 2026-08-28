# Security policy

## Supported versions

Only the latest released minor line is supported before `1.0.0`. After `1.0.0`, the latest major release and any explicitly named maintenance branch are supported.

## Report a vulnerability

Use GitHub private vulnerability reporting for this repository. Do not open a public issue for a vulnerability that could cause denial of service, memory corruption, unsafe generated output or a supply-chain compromise.

Include the `loom-wasm` version, `buildInfo`, input needed to reproduce the issue and the browser or Node version when relevant. Minimize transit data or other user data in the report.

## Security model

`loom-wasm` executes LOOM locally. It has no telemetry and sends no input data to a service. Browser generation runs in a dedicated Web Worker by default so a timed-out or cancelled operation can be terminated without reusing process state.

The package applies input-size and execution-time controls at the JavaScript boundary. CI also exercises the native LOOM build under AddressSanitizer and UndefinedBehaviorSanitizer. These controls reduce risk but do not make arbitrary untrusted input free of denial-of-service risk.
