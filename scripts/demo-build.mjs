import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const site = path.join(root, "site");
const testOutput = path.join(root, "test-output");

await rm(site, { recursive: true, force: true });
await mkdir(site, { recursive: true });
for (const file of ["index.html", "styles.css", "app.mjs"]) {
  await cp(path.join(root, "demo", file), path.join(site, file));
}
for (const directory of ["generated", "samples", "intermediate"]) {
  await cp(path.join(testOutput, directory), path.join(site, directory), { recursive: true });
}
await cp(path.join(testOutput, "manifest.json"), path.join(site, "manifest.json"));
const manifest = JSON.parse(await readFile(path.join(site, "manifest.json"), "utf8"));
if (manifest.result.fail !== 0)
  throw new Error("refusing to publish a demo for a failing test run");
await writeFile(
  path.join(site, "VERIFIED"),
  `${manifest.result.pass} PASS / ${manifest.result.skip} SKIP\n`,
);
console.log(`Demo assembled: ${site}`);
