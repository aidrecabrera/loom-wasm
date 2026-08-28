import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const exec = promisify(execFile);
const root = process.cwd();
const packDir = path.join(root, ".build", "pack");
await rm(packDir, { recursive: true, force: true });
await mkdir(packDir, { recursive: true });

const packed = await exec("npm", ["pack", "./package", "--json", "--pack-destination", packDir], {
  cwd: root,
});
const metadata = JSON.parse(packed.stdout);
if (!metadata[0]?.filename) throw new Error("npm pack did not return a tarball");
const tarball = path.join(packDir, metadata[0].filename);
const files = new Set(metadata[0].files.map((entry) => entry.path));
for (const required of [
  "index.mjs",
  "topo.wasm",
  "loom.wasm",
  "octi.wasm",
  "transitmap.wasm",
  "index.d.ts",
  "LICENSE",
  "SOURCE.json",
  "CORRESPONDING_SOURCE.md",
]) {
  if (!files.has(required)) throw new Error(`packed package is missing ${required}`);
}

const temp = await mkdtemp(path.join(os.tmpdir(), "loom-wasm-consumer-"));
try {
  await writeFile(path.join(temp, "package.json"), '{"private":true,"type":"module"}\n');
  await exec("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", tarball], {
    cwd: temp,
  });
  const fixture = path.join(root, ".build", "fixtures", "examples", "freiburg.json");
  await writeFile(path.join(temp, "fixture.json"), await readFile(fixture));
  await writeFile(
    path.join(temp, "test.mjs"),
    `
import { readFile } from 'node:fs/promises';
import { generate, buildInfo } from 'loom-wasm';
const input = await readFile(new URL('./fixture.json', import.meta.url), 'utf8');
const svg = await generate(input);
if (!svg.includes('<svg')) throw new Error('installed package did not generate SVG');
if (!buildInfo.loomCommit) throw new Error('missing build provenance');
console.log('PACKED CONSUMER PASS', svg.length, buildInfo.loomCommit.slice(0, 8));
`,
  );
  const result = await exec(process.execPath, ["test.mjs"], {
    cwd: temp,
    maxBuffer: 16 * 1024 * 1024,
  });
  process.stdout.write(result.stdout);
} finally {
  await rm(temp, { recursive: true, force: true });
}
