import { topo, loom, octi, transitmap } from "./raw.mjs";
import { topologyArgs, orderingArgs, schematicArgs, renderArgs } from "./options.mjs";

const legacyKeys = [
  ["topo", "topology"],
  ["loom", "ordering"],
  ["octi", "schematic"],
  ["transitmap", "render"],
];

function sectionRaw(options, key) {
  return options.raw?.[key] || [];
}

function hasLegacyOptions(options) {
  return legacyKeys.some(([key]) => Array.isArray(options?.[key]));
}

function convertLegacyOptions(options) {
  const raw = {};
  for (const [key, stage] of legacyKeys) raw[stage] = options[key] ?? [];
  return { raw };
}

export async function generate(input, options = {}, runtime = {}) {
  let graph = await topo(
    input,
    topologyArgs(options.topology, sectionRaw(options, "topology")),
    runtime,
  );
  graph = await loom(
    graph,
    orderingArgs(options.ordering, sectionRaw(options, "ordering")),
    runtime,
  );
  graph = await octi(
    graph,
    schematicArgs(options.schematic, sectionRaw(options, "schematic")),
    runtime,
  );
  return transitmap(graph, renderArgs(options.render, sectionRaw(options, "render")), runtime);
}

export async function octilinearSvg(input, options = {}, runtime = {}) {
  return generate(
    input,
    hasLegacyOptions(options) ? convertLegacyOptions(options) : options,
    runtime,
  );
}
