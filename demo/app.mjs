import { createLoom } from "../package/index.mjs";
import { splitArgs } from "./args.mjs";

const manifest = await fetch("./manifest.json").then((response) => response.json());
const $ = (id) => document.getElementById(id);
const client = createLoom({ timeoutMs: 180_000 });
let liveObjectUrl = null;

$("summary").textContent =
  `${manifest.result.pass} PASS · ${manifest.result.fail} FAIL · ${manifest.result.skip} SKIP · LOOM ${manifest.loomCommit.slice(0, 8)}`;
if (manifest.result.fail) {
  $("runtime").className = "status fail";
  $("runtime").textContent = "Verification failed";
} else {
  $("runtime").className = "status pass";
  $("runtime").textContent = "Verified build";
}

for (const sample of manifest.samples) {
  const option = document.createElement("option");
  option.value = sample.file;
  option.textContent = sample.name;
  $("sample").append(option);
}

function escapeHtml(value) {
  const replacements = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(value).replace(/[&<>"']/g, (character) => replacements[character]);
}

const galleryRoot = $("galleryRoot");
for (const galleryGroup of manifest.groups) {
  const section = document.createElement("section");
  section.className = "gallery-group";
  section.innerHTML = `<h2>${escapeHtml(galleryGroup.title)}</h2><p>${escapeHtml(galleryGroup.description || "")}</p>`;
  const grid = document.createElement("div");
  grid.className = "grid";
  for (const item of galleryGroup.items) {
    const card = document.createElement("article");
    card.className = "card";
    card.innerHTML = `
      <div class="card-head">
        <div><div class="card-title">${escapeHtml(item.label)}</div><div class="card-note">${escapeHtml(item.note || "")}</div></div>
        <a href="./${encodeURI(item.file)}" target="_blank" rel="noreferrer">Open SVG</a>
      </div>
      <div class="preview"><img loading="lazy" src="./${encodeURI(item.file)}" alt="${escapeHtml(item.label)}"></div>`;
    grid.append(card);
  }
  section.append(grid);
  galleryRoot.append(section);
}

const limits = $("limits");
for (const text of manifest.limits) {
  const element = document.createElement("div");
  element.textContent = `• ${text}`;
  limits.append(element);
}

function renderTests() {
  const filter = $("testFilter").value;
  $("testTable").replaceChildren();
  const rows = manifest.tests.filter((row) => filter === "ALL" || row.status === filter);
  for (const row of rows) {
    const element = document.createElement("div");
    element.className = "test-row";
    element.innerHTML = `<div><span class="badge ${row.status}">${row.status}</span></div><div>${escapeHtml(row.name)}</div><div class="detail">${escapeHtml(row.detail || "")}</div>`;
    $("testTable").append(element);
  }
}
$("testFilter").addEventListener("change", renderTests);
renderTests();

async function currentInput() {
  const file = $("file").files[0];
  if (file) return file.text();
  const response = await fetch(`./${$("sample").value}`);
  if (!response.ok) throw new Error(`Sample fetch failed: ${response.status}`);
  return response.text();
}

function generationOptions() {
  return {
    ordering: { optimizer: $("optimizer").value },
    schematic: {
      baseGraph: $("base").value,
      edgeOrder: $("order").value,
      gridSize: $("grid").value,
      retryOnError: true,
    },
    render: {
      lineWidth: Number($("lineWidth").value),
      lineSpacing: Number($("lineSpacing").value),
      outlineWidth: Number($("outlineWidth").value),
      labels: $("labels").checked,
      directionMarkers: $("direction").checked,
      tightStations: $("tight").checked,
      renderStations: !$("noStations").checked,
      renderNodeFronts: $("nodeFronts").checked,
    },
    raw: {
      topology: splitArgs($("topoExtra").value),
      ordering: splitArgs($("loomExtra").value),
      schematic: splitArgs($("octiExtra").value),
      render: splitArgs($("renderExtra").value),
    },
  };
}

async function renderGeneratedMap(start) {
  const input = await currentInput();
  JSON.parse(input);
  const svg = await client.generate(input, generationOptions());
  const elapsed = Math.round(performance.now() - start);
  $("runtime").className = "status pass";
  $("runtime").textContent = `Generated · ${elapsed} ms`;
  if (liveObjectUrl) URL.revokeObjectURL(liveObjectUrl);
  const blob = new Blob([svg], { type: "image/svg+xml" });
  liveObjectUrl = URL.createObjectURL(blob);
  const image = document.createElement("img");
  image.alt = "Generated LOOM transit map";
  image.src = liveObjectUrl;
  $("liveOutput").replaceChildren(image);
  $("download").href = liveObjectUrl;
  $("download").hidden = false;
}

function showGenerationError(error) {
  $("runtime").className = "status fail";
  $("runtime").textContent = "Generation failed";
  $("error").hidden = false;
  $("error").textContent = error?.stack || String(error);
}

$("generate").addEventListener("click", async () => {
  $("error").hidden = true;
  $("download").hidden = true;
  $("runtime").className = "status neutral";
  $("runtime").textContent = "Generating…";
  $("generate").disabled = true;
  $("playground").setAttribute("aria-busy", "true");
  const start = performance.now();
  try {
    await renderGeneratedMap(start);
  } catch (error) {
    showGenerationError(error);
  } finally {
    $("generate").disabled = false;
    $("playground").removeAttribute("aria-busy");
  }
});
