import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { captureProcessOutput } from "./process-output.mjs";

const root = process.cwd();
const pkg = path.join(root, "package");
const outDir = path.join(root, "test-output");
const generatedDir = path.join(outDir, "generated");
const samplesDir = path.join(outDir, "samples");
const intermediateDir = path.join(outDir, "intermediate");
const moduleUrl = pathToFileURL(path.join(pkg, "index.mjs")).href;
const fixtureRoot = path.join(root, ".build", "fixtures");
const exampleRoot = path.join(fixtureRoot, "examples");
const provenance = JSON.parse(await readFile(path.join(root, ".build", "provenance.json"), "utf8"));
const commit = provenance.loomCommit;
const TIMEOUT = 120_000;

await Promise.all([
  mkdir(generatedDir, { recursive: true }),
  mkdir(samplesDir, { recursive: true }),
  mkdir(intermediateDir, { recursive: true }),
]);

const counts = { PASS: 0, FAIL: 0, SKIP: 0 };
const tests = [];
const groups = new Map();
const samples = [];

function group(id, title, description) {
  if (!groups.has(id)) groups.set(id, { id, title, description, items: [] });
  return groups.get(id);
}

function gallery(id, title, description, label, file, note = "") {
  group(id, title, description).items.push({ label, file: `generated/${file}`, note });
}

function report(status, name, detail = "") {
  counts[status]++;
  tests.push({ status, name, detail });
  let suffix = "";
  if (detail) suffix = ` — ${detail}`;
  console.log(`${status.padEnd(4)} ${name}${suffix}`);
}

function errorDetail(error) {
  return error?.message || String(error);
}

async function test(name, fn) {
  try {
    report("PASS", name, (await fn()) || "");
  } catch (error) {
    report("FAIL", name, errorDetail(error));
  }
}

function parseJson(text) {
  const value = JSON.parse(text);
  if (value === null || Object(value) !== value) throw new Error("not a JSON object");
  return value;
}

function assertSvg(text) {
  if (!/<svg[\s>]/i.test(text) || !/<\/svg>/i.test(text)) throw new Error("invalid SVG output");
}

function hasStationLabel(feature) {
  return feature?.properties?.station_label;
}

function hostileFixture() {
  const hostile = JSON.parse(freiburg);
  const station = hostile.features.find(hasStationLabel);
  if (!station) throw new Error("fixture has no station label");
  station.properties.station_label = '"><script>alert(1)</script>&';
  return hostile;
}

function assertEscapedSvg(svg) {
  assertSvg(svg);
  for (const [pattern, message] of [
    [/<script[\s>]/i, "raw script element reached SVG output"],
    [/on(?:load|error)\s*=/i, "event-handler attribute reached SVG output"],
  ]) {
    if (pattern.test(svg)) throw new Error(message);
  }
  if (!svg.includes("&lt;script&gt;"))
    throw new Error("hostile label was not XML escaped as expected");
}

const CHILD = String.raw`
let raw = '';
for await (const chunk of process.stdin) raw += chunk;
const payload = JSON.parse(raw);
const api = await import(process.env.LOOM_MODULE_URL);
const apiFunction = api[payload.fn];
if (!(apiFunction instanceof Function)) throw new Error('missing export: ' + payload.fn);
const result = await apiFunction(payload.input, payload.args);
let output = JSON.stringify(result);
if (Object.prototype.toString.call(result) === '[object String]') output = result;
process.stdout.write(output);
`;

function run(fn, input, args = [], timeout = TIMEOUT) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--input-type=module", "-e", CHILD], {
      cwd: root,
      env: { ...process.env, LOOM_MODULE_URL: moduleUrl },
      stdio: ["pipe", "pipe", "pipe"],
    });
    const { stdout, stderr } = captureProcessOutput(child);
    let settled = false;
    const finish = (callback) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      callback();
    };
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      finish(() => reject(new Error(`timeout after ${timeout} ms`)));
    }, timeout);
    child.on("error", (error) => finish(() => reject(error)));
    child.on("close", (code, signal) =>
      finish(() => {
        const out = Buffer.concat(stdout).toString("utf8");
        const err = Buffer.concat(stderr).toString("utf8").trim();
        if (code !== 0) {
          reject(new Error(err || `child exited ${code ?? signal}`));
          return;
        }
        resolve(out);
      }),
    );
    child.stdin.end(JSON.stringify({ fn, input, args }));
  });
}

async function fixture(name) {
  const source = path.join(exampleRoot, `${name}.json`);
  const file = path.join(samplesDir, `${name}.json`);
  const text = await readFile(source, "utf8");
  parseJson(text);
  await writeFile(file, text);
  if (!samples.some((item) => item.name === name))
    samples.push({ name, file: `samples/${name}.json` });
  return text;
}

async function saveSvg(file, svg) {
  assertSvg(svg);
  await writeFile(path.join(generatedDir, file), svg);
  return `${svg.length} chars`;
}

const api = await import(moduleUrl);

await test("buildInfo matches provenance", async () => {
  if (api.buildInfo.loomCommit !== provenance.loomCommit) throw new Error("LOOM commit mismatch");
  if (api.buildInfo.utilCommit !== provenance.utilCommit) throw new Error("util commit mismatch");
  if (api.buildInfo.cppgtfsCommit !== provenance.cppgtfsCommit)
    throw new Error("cppgtfs commit mismatch");
});

console.log("\n=== INDIVIDUAL STAGES + VISUAL PIPELINE ===");
const freiburg = await fixture("freiburg");
let topoGraph;
let loomGraph;
let octiGraph;

await test("render raw geographic input", async () => {
  const svg = await run("transitmap", freiburg, ["--render-engine=svg"]);
  const detail = await saveSvg("stage-00-input.svg", svg);
  gallery(
    "stages",
    "Pipeline stages",
    "The same Freiburg network as it moves through the browser pipeline.",
    "00 · Input geometry",
    "stage-00-input.svg",
    "Direct transitmap render before topology/order/schematicization.",
  );
  return detail;
});

await test("topo default", async () => {
  topoGraph = await run("topo", freiburg);
  parseJson(topoGraph);
  await writeFile(path.join(intermediateDir, "01-topo.json"), topoGraph);
  const svg = await run("transitmap", topoGraph, ["--render-engine=svg"]);
  await saveSvg("stage-01-topo.svg", svg);
  gallery(
    "stages",
    "Pipeline stages",
    "The same Freiburg network as it moves through the browser pipeline.",
    "01 · Topology",
    "stage-01-topo.svg",
    "After topo.",
  );
});

await test("loom default", async () => {
  loomGraph = await run("loom", topoGraph);
  parseJson(loomGraph);
  await writeFile(path.join(intermediateDir, "02-loom.json"), loomGraph);
  const svg = await run("transitmap", loomGraph, ["--render-engine=svg"]);
  await saveSvg("stage-02-loom.svg", svg);
  gallery(
    "stages",
    "Pipeline stages",
    "The same Freiburg network as it moves through the browser pipeline.",
    "02 · Line ordering",
    "stage-02-loom.svg",
    "After LOOM line ordering.",
  );
});

await test("octi default", async () => {
  octiGraph = await run("octi", loomGraph);
  parseJson(octiGraph);
  await writeFile(path.join(intermediateDir, "03-octi.json"), octiGraph);
  const svg = await run("transitmap", octiGraph, ["--render-engine=svg"]);
  await saveSvg("stage-03-octi.svg", svg);
  gallery(
    "stages",
    "Pipeline stages",
    "The same Freiburg network as it moves through the browser pipeline.",
    "03 · Octilinear",
    "stage-03-octi.svg",
    "Default schematic output.",
  );
});

await test("octilinearSvg AIO", async () => {
  const svg = await run("octilinearSvg", freiburg);
  const detail = await saveSvg("stage-04-aio.svg", svg);
  gallery(
    "stages",
    "Pipeline stages",
    "The same Freiburg network as it moves through the browser pipeline.",
    "04 · AIO helper",
    "stage-04-aio.svg",
    "topo → loom → octi → transitmap through octilinearSvg().",
  );
  return detail;
});

console.log("\n=== ALL UPSTREAM EXAMPLE NETWORKS ===");
for (const name of ["freiburg", "berlin", "stuttgart", "sydney", "wien", "chicago"]) {
  await test(`pipeline ${name}`, async () => {
    const input = await fixture(name);
    const svg = await run("octilinearSvg", input, {}, 180_000);
    const file = `example-${name}.svg`;
    const detail = await saveSvg(file, svg);
    gallery(
      "examples",
      "Upstream example networks",
      "Full browser/WASM pipeline on LOOM’s shipped example data.",
      name[0].toUpperCase() + name.slice(1),
      file,
      "Default octilinear pipeline.",
    );
    return detail;
  });
}

await test("renderer labels change SVG output", async () => {
  const plain = await run("transitmap", octiGraph, ["--render-engine=svg"]);
  const labeled = await run("transitmap", octiGraph, ["--render-engine=svg", "--labels"]);
  assertSvg(plain);
  assertSvg(labeled);
  assert.notEqual(labeled, plain, "--labels had no observable effect");
});

console.log("\n=== RUNTIME ISOLATION ===");
await test("deterministic default pipeline", async () => {
  const first = await run("octilinearSvg", freiburg, {}, 180_000);
  const second = await run("octilinearSvg", freiburg, {}, 180_000);
  if (first !== second) throw new Error("default SVG output changed between identical runs");
});
await test("parallel isolated pipelines", async () => {
  const inputs = [freiburg, await fixture("berlin")];
  const sequential = [];
  for (const input of inputs) sequential.push(await run("octilinearSvg", input, {}, 180_000));
  const parallel = await Promise.all(
    inputs.map((input) => run("octilinearSvg", input, {}, 180_000)),
  );
  for (const svg of sequential) assertSvg(svg);
  assert.deepEqual(parallel, sequential, "parallel output differed from sequential baseline");
});

console.log("\n=== MVT ===");
report(
  "SKIP",
  "transitmap MVT execution",
  "MVT writes files into Emscripten FS; current wrapper does not expose/provision that output path. SVG path is fully verified.",
);

console.log("\n=== ERROR HANDLING ===");
await test("unknown tool rejected", async () => {
  await assert.rejects(
    () => api.run("does-not-exist", "{}"),
    (error) =>
      error instanceof api.LoomUnsupportedFeatureError &&
      error.message === "Unknown LOOM tool: does-not-exist" &&
      error.stage === "does-not-exist",
  );
});
await test("invalid JSON rejected", async () => {
  await assert.rejects(
    () => api.run("topo", "{ definitely not JSON"),
    (error) =>
      error instanceof api.LoomInputError &&
      error.message === "Input is not valid JSON" &&
      error.stage === "topo",
  );
});
await test("SVG renderer escapes hostile station labels", async () => {
  const hostile = hostileFixture();
  const svg = await run(
    "octilinearSvg",
    JSON.stringify(hostile),
    { render: { labels: true } },
    180_000,
  );
  assertEscapedSvg(svg);
});

console.log("\n=== INTENTIONAL SKIPS / CURRENT WRAPPER LIMITS ===");
report("SKIP", "octi --obstacles", "external obstacle file injection is not exposed by index.mjs");
report("SKIP", "topo --write-components-path", "filesystem output is not exposed by index.mjs");
report("SKIP", "MVT tile retrieval", "filesystem output is not exposed by index.mjs");
report("SKIP", "DOT input modes", "browser convenience API is GeoJSON-first");
report("SKIP", "gtfs2graph", "not included in this four-tool browser package");

const manifest = {
  generatedAt: new Date().toISOString(),
  loomCommit: commit,
  result: { pass: counts.PASS, fail: counts.FAIL, skip: counts.SKIP },
  tests,
  groups: [...groups.values()],
  samples,
  limits: [
    "ILP modes are omitted because GLPK/CBC/Gurobi are intentionally compiled out.",
    "MVT, component-file output, and obstacle-file input require explicit Emscripten filesystem plumbing and are not exposed by this package.",
    "The live playground runs CPU-heavy conversion in a Web Worker so the page stays responsive.",
  ],
};
await writeFile(path.join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2));

console.log("\n==============================");
console.log(`RESULT: ${counts.PASS} PASS / ${counts.FAIL} FAIL / ${counts.SKIP} SKIP`);
console.log(`OUTPUT: ${outDir}`);
console.log("==============================");
if (counts.FAIL) process.exitCode = 1;
