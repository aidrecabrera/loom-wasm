import { chromium, firefox, webkit } from "playwright";
import { capturePageErrors } from "./page-errors.mjs";

const browserName = process.env.BROWSER || "chromium";
const baseUrl = process.env.BASE_URL || "http://127.0.0.1:8080";
const engines = { chromium, firefox, webkit };
const engine = engines[browserName];
if (!engine) throw new Error(`unknown browser: ${browserName}`);

const browser = await engine.launch({ headless: true });
try {
  const page = await browser.newPage();
  const consoleErrors = capturePageErrors(page);
  await page.goto(`${baseUrl}/site/`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /generate/i }).click();
  await page.locator("#liveOutput img").waitFor({ state: "visible", timeout: 180_000 });
  const src = await page.locator("#liveOutput img").getAttribute("src");
  if (!src?.startsWith("blob:")) throw new Error("demo did not produce a blob SVG");

  const cancellation = await page.evaluate(async () => {
    const api = await import("/package/index.mjs");
    const input = await fetch("/site/samples/freiburg.json").then((response) => response.text());
    const client = api.createLoom({ timeoutMs: 120000 });
    const controller = new AbortController();
    const pending = client.generate(input, {}, { signal: controller.signal });
    controller.abort();
    try {
      await pending;
      return "not-aborted";
    } catch (error) {
      if (error.name !== "LoomAbortError") return error.name;
    }
    const svg = await client.generate(input);
    if (!svg.includes("<svg")) return "recovery-failed";
    return "PASS";
  });
  if (cancellation !== "PASS") throw new Error(`worker cancellation test failed: ${cancellation}`);
  if (consoleErrors.length) throw new Error(`browser console errors:\n${consoleErrors.join("\n")}`);
  console.log(`BROWSER PASS ${browserName}`);
} finally {
  await browser.close();
}
