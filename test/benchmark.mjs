import { performance } from "node:perf_hooks";
import { readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { brotliCompressSync, gzipSync } from "node:zlib";
import { generate } from "../package/index.mjs";

const root = process.cwd();
const budget = JSON.parse(
  await readFile(path.join(root, "test", "performance-budget.json"), "utf8"),
);
const fixture = await readFile(
  path.join(root, ".build", "fixtures", "examples", "freiburg.json"),
  "utf8",
);
const tools = ["topo", "loom", "octi", "transitmap"];
const binaries = {};
let totalWasmBytes = 0;

for (const tool of tools) {
  const file = path.join(root, "package", `${tool}.wasm`);
  const bytes = await readFile(file);
  const info = await stat(file);
  binaries[tool] = {
    bytes: info.size,
    gzipBytes: gzipSync(bytes, { level: 9 }).length,
    brotliBytes: brotliCompressSync(bytes).length,
  };
  totalWasmBytes += info.size;
  if (info.size > budget.maxSingleWasmBytes) {
    throw new Error(`${tool}.wasm exceeds ${budget.maxSingleWasmBytes} bytes: ${info.size}`);
  }
}
if (totalWasmBytes > budget.maxTotalWasmBytes) {
  throw new Error(`total WASM exceeds ${budget.maxTotalWasmBytes} bytes: ${totalWasmBytes}`);
}

const start = performance.now();
const svg = await generate(fixture);
const pipelineMs = performance.now() - start;
if (!svg.includes("<svg")) throw new Error("benchmark generation did not return SVG");
if (pipelineMs > budget.maxFreiburgPipelineMs) {
  throw new Error(
    `Freiburg pipeline exceeded ${budget.maxFreiburgPipelineMs} ms: ${Math.round(pipelineMs)} ms`,
  );
}

const result = {
  node: process.version,
  binaries,
  totalWasmBytes,
  freiburgPipelineMs: Math.round(pipelineMs * 100) / 100,
  svgBytes: Buffer.byteLength(svg),
  budget,
};
await writeFile(
  path.join(root, ".build", "benchmark.json"),
  `${JSON.stringify(result, null, 2)}\n`,
);
console.log("PERFORMANCE BUDGET PASS");
console.log(JSON.stringify(result, null, 2));
