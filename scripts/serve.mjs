import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const port = Number(process.env.PORT || 8080);
const mime = new Map([
  [".html", "text/html; charset=utf-8"],
  [".mjs", "text/javascript; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".svg", "image/svg+xml"],
  [".wasm", "application/wasm"],
  [".txt", "text/plain; charset=utf-8"],
  [".md", "text/markdown; charset=utf-8"],
]);

function requestUrl(request) {
  return new URL(request.url, `http://${request.headers.host || "localhost"}`);
}

function redirectRoot(url, response) {
  if (url.pathname !== "/") return false;
  response.writeHead(302, { Location: "/site/" });
  response.end();
  return true;
}

function resolveTarget(url) {
  const target = path.resolve(root, `.${decodeURIComponent(url.pathname)}`);
  if (!target.startsWith(`${root}${path.sep}`) && target !== root) throw new Error("forbidden");
  return target;
}

async function serve(request, response) {
  const url = requestUrl(request);
  if (redirectRoot(url, response)) return;
  let target = resolveTarget(url);
  if ((await stat(target)).isDirectory()) target = path.join(target, "index.html");
  const data = await readFile(target);
  response.writeHead(200, {
    "Content-Type": mime.get(path.extname(target)) || "application/octet-stream",
    "Cache-Control": "no-store",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Embedder-Policy": "require-corp",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(data);
}

function notFound(response) {
  response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  response.end("Not found");
}

const server = http.createServer(async (request, response) => {
  try {
    await serve(request, response);
  } catch {
    notFound(response);
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`loom-wasm demo: http://127.0.0.1:${port}/site/`);
});
