import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const rootPackage = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
if (rootPackage.private !== true)
  throw new Error("root package.json must stay private to prevent accidental npm publish");
if (rootPackage.license !== "GPL-3.0-only")
  throw new Error("root license metadata must be GPL-3.0-only");

const lock = await readFile(path.join(root, "toolchain.lock"), "utf8");
for (const key of [
  "LOOM_COMMIT",
  "LOOM_UTIL_COMMIT",
  "LOOM_CPPGTFS_COMMIT",
  "EMSDK_VERSION",
  "WASM_INITIAL_MEMORY_BYTES",
  "WASM_MAXIMUM_MEMORY_BYTES",
]) {
  if (!new RegExp(`^${key}=.+$`, "m").test(lock)) throw new Error(`toolchain.lock missing ${key}`);
}
if (/latest/.test(lock)) throw new Error("toolchain.lock must not use latest tags");

for (const patch of await readdir(path.join(root, "build", "patches"))) {
  if (!patch.endsWith(".patch")) throw new Error(`unexpected patch entry: ${patch}`);
}

async function walk(directory) {
  const output = [];
  for (const entry of await readdir(directory)) {
    const full = path.join(directory, entry);
    const info = await stat(full);
    if (info.isDirectory()) output.push(...(await walk(full)));
    else output.push(full);
  }
  return output;
}

for (const workflow of await walk(path.join(root, ".github", "workflows"))) {
  const text = await readFile(workflow, "utf8");
  for (const match of text.matchAll(/^\s*uses:\s*([^\s#]+).*$/gm)) {
    const ref = match[1];
    if (ref.startsWith("./")) continue;
    if (!/@[0-9a-f]{40}$/.test(ref))
      throw new Error(`${path.relative(root, workflow)} has an unpinned action: ${ref}`);
  }
}

console.log("Repository policy checks: PASS");
