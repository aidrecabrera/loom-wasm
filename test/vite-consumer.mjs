import { execFile, spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { chromium } from "playwright";
import { capturePageErrors } from "./page-errors.mjs";

const exec = promisify(execFile);
const root = process.cwd();
const viteBin = path.join(root, "node_modules", "vite", "bin", "vite.js");
const packDir = path.join(root, ".build", "pack-vite");

async function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => resolve(address.port));
    });
  });
}

async function waitFor(url, timeoutMs = 30_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Vite preview did not become ready: ${url}`);
}

await rm(packDir, { recursive: true, force: true });
await mkdir(packDir, { recursive: true });
const packed = JSON.parse(
  (await exec("npm", ["pack", "./package", "--json", "--pack-destination", packDir], { cwd: root }))
    .stdout,
);
const tarball = path.join(packDir, packed[0].filename);
const temp = await mkdtemp(path.join(os.tmpdir(), "loom-wasm-vite-"));
let preview;
let browser;

try {
  await mkdir(path.join(temp, "public"));
  await writeFile(path.join(temp, "package.json"), '{"private":true,"type":"module"}\n');
  await exec("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", tarball], {
    cwd: temp,
  });
  await writeFile(
    path.join(temp, "public", "fixture.json"),
    await readFile(path.join(root, ".build", "fixtures", "examples", "freiburg.json")),
  );
  await writeFile(
    path.join(temp, "index.html"),
    '<main><div id="app">Loading</div><div id="output"></div></main><script type="module" src="/src.js"></script>\n',
  );
  await writeFile(
    path.join(temp, "src.js"),
    `
import { buildInfo, createLoom } from 'loom-wasm';
const input = await fetch('/fixture.json').then((response) => response.text());
const client = createLoom({ timeoutMs: 180000 });
try {
  const svg = await client.generate(input);
  document.querySelector('#app').textContent = 'PASS ' + buildInfo.loomCommit.slice(0, 8);
  document.querySelector('#output').innerHTML = svg;
} catch (error) {
  document.querySelector('#app').textContent = 'FAIL ' + (error?.stack || String(error));
}
`,
  );

  await exec(process.execPath, [viteBin, "build"], { cwd: temp, maxBuffer: 16 * 1024 * 1024 });
  const html = await readFile(path.join(temp, "dist", "index.html"), "utf8");
  if (!html.includes("script")) throw new Error("Vite output missing script");

  const port = await freePort();
  preview = spawn(
    process.execPath,
    [viteBin, "preview", "--host", "127.0.0.1", "--port", String(port), "--strictPort"],
    {
      cwd: temp,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  const previewErrors = [];
  preview.stderr.on("data", (chunk) => previewErrors.push(chunk));
  await waitFor(`http://127.0.0.1:${port}/`);

  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const consoleErrors = capturePageErrors(page);
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "networkidle" });
  await page.waitForFunction(
    () => /^(PASS|FAIL) /.test(document.querySelector("#app")?.textContent || ""),
    undefined,
    { timeout: 180_000 },
  );
  const status = await page.locator("#app").textContent();
  if (!status?.startsWith("PASS "))
    throw new Error(status || "Vite consumer failed without status");
  await page.locator("#output svg").waitFor({ state: "visible", timeout: 10_000 });
  if (consoleErrors.length)
    throw new Error(`Vite browser console errors:\n${consoleErrors.join("\n")}`);
  console.log("VITE PACKED CONSUMER PASS");
} finally {
  if (browser) await browser.close();
  if (preview && preview.exitCode === null) {
    preview.kill("SIGTERM");
    await new Promise((resolve) => preview.once("close", resolve));
  }
  await rm(temp, { recursive: true, force: true });
}
