import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { captureProcessOutput } from "./process-output.mjs";

const loomRoot = process.env.LOOM_SOURCE_ROOT;
if (!loomRoot) throw new Error("LOOM_SOURCE_ROOT is required");
const nativeBuild = path.join(loomRoot, "build-native");
const wasmBuild = path.join(loomRoot, "build-wasm");
const encoder = new TextEncoder();
const decoder = new TextDecoder();

async function native(tool, input, args = []) {
  return new Promise((resolve, reject) => {
    const child = spawn(path.join(nativeBuild, tool), args, { stdio: ["pipe", "pipe", "pipe"] });
    const { stdout, stderr } = captureProcessOutput(child);
    child.on("error", reject);
    child.on("close", (code) => {
      const out = Buffer.concat(stdout).toString("utf8");
      const err = Buffer.concat(stderr).toString("utf8");
      if (Number.isFinite(code) && code !== 0) {
        reject(new Error(`${tool} native exited ${code}\n${err}`));
        return;
      }
      resolve(out);
    });
    child.stdin.end(input);
  });
}

async function wasm(tool, input, args = []) {
  const url = pathToFileURL(path.join(wasmBuild, `${tool}.mjs`));
  const imported = await import(url.href);
  const createModule = imported.default;
  const bytes = encoder.encode(input);
  const stdout = [];
  const stderr = [];
  let offset = 0;
  const module = await createModule({
    locateFile(file) {
      return pathToFileURL(path.join(wasmBuild, file)).href;
    },
    stdin() {
      if (offset >= bytes.length) return null;
      const byte = bytes[offset];
      offset += 1;
      return byte;
    },
    stdout(byte) {
      if (byte !== null) stdout.push(byte);
    },
    stderr(byte) {
      if (byte !== null) stderr.push(byte);
    },
  });
  const code = module.callMain(args);
  if (Number.isFinite(code) && code !== 0) {
    const err = decoder.decode(Uint8Array.from(stderr));
    throw new Error(`${tool} wasm exited ${code}\n${err}`);
  }
  return decoder.decode(Uint8Array.from(stdout));
}

function sameNumber(a, b) {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  const scale = Math.max(1, Math.abs(a), Math.abs(b));
  return Math.abs(a - b) <= 1e-7 * scale;
}

function isObject(value) {
  return value !== null && Object.prototype.toString.call(value) === "[object Object]";
}

function isNumberPair(a, b) {
  return (
    Object.prototype.toString.call(a) === "[object Number]" &&
    Object.prototype.toString.call(b) === "[object Number]"
  );
}

function isArrayPair(a, b) {
  return Array.isArray(a) || Array.isArray(b);
}

function isObjectPair(a, b) {
  return isObject(a) && isObject(b);
}

function compareNumbers(a, b, location) {
  if (!sameNumber(a, b)) throw new Error(`${location}: ${a} != ${b}`);
}

function assertSameArrayLength(a, b, location) {
  if (!Array.isArray(a) || !Array.isArray(b)) throw new Error(`${location}: array mismatch`);
  if (a.length !== b.length) throw new Error(`${location}: length ${a.length} != ${b.length}`);
}

function compareArrays(a, b, location) {
  assertSameArrayLength(a, b, location);
  for (let index = 0; index < a.length; index += 1)
    equivalent(a[index], b[index], `${location}[${index}]`);
}

function sameObjectKeys(a, b, location) {
  const ak = Object.keys(a).sort();
  const bk = Object.keys(b).sort();
  if (ak.join("\0") !== bk.join("\0")) throw new Error(`${location}: object keys differ`);
  return ak;
}

function compareObjects(a, b, location) {
  for (const key of sameObjectKeys(a, b, location))
    equivalent(a[key], b[key], `${location}.${key}`);
}

function compareValues(a, b, location) {
  if (a !== b) throw new Error(`${location}: ${String(a)} != ${String(b)}`);
}

function equivalent(a, b, location = "$") {
  if (isNumberPair(a, b)) return compareNumbers(a, b, location);
  if (isArrayPair(a, b)) return compareArrays(a, b, location);
  if (isObjectPair(a, b)) return compareObjects(a, b, location);
  return compareValues(a, b, location);
}

function svgFingerprint(svg) {
  const tags = ["path", "circle", "text", "line", "polyline", "polygon", "rect"];
  const counts = Object.fromEntries(
    tags.map((tag) => [tag, svg.match(new RegExp(`<${tag}(?:\\s|>)`, "g"))?.length ?? 0]),
  );
  const viewBox = svg.match(/viewBox="([^"]+)"/i)?.[1] ?? null;
  return { counts, viewBox };
}

function equivalentSvg(a, b) {
  const af = svgFingerprint(a);
  const bf = svgFingerprint(b);
  equivalent(af.counts, bf.counts, "$.svg.counts");
  if (af.viewBox === bf.viewBox) return;
  if (!af.viewBox || !bf.viewBox) throw new Error("SVG viewBox mismatch");
  const av = af.viewBox.trim().split(/\s+/).map(Number);
  const bv = bf.viewBox.trim().split(/\s+/).map(Number);
  equivalent(av, bv, "$.svg.viewBox");
}

const input = await readFile(path.join(loomRoot, "examples", "freiburg.json"), "utf8");
let stageInput = input;
for (const tool of ["topo", "loom", "octi"]) {
  const nativeOutput = await native(tool, stageInput);
  const wasmOutput = await wasm(tool, stageInput);
  equivalent(JSON.parse(nativeOutput), JSON.parse(wasmOutput), `$.${tool}`);
  console.log(`DIFF PASS ${tool}`);
  stageInput = nativeOutput;
}

const nativeSvg = await native("transitmap", stageInput, ["--render-engine=svg"]);
const wasmSvg = await wasm("transitmap", stageInput, ["--render-engine=svg"]);
equivalentSvg(nativeSvg, wasmSvg);
console.log("DIFF PASS transitmap");
console.log("LOOM native/WASM differential test: PASS");
