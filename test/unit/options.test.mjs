import test from "node:test";
import assert from "node:assert/strict";
import { topologyArgs, orderingArgs, schematicArgs, renderArgs } from "../../src/options.mjs";
import { LoomInputError, LoomUnsupportedFeatureError } from "../../src/errors.mjs";

test("topology options map to LOOM CLI flags", () => {
  assert.deepEqual(
    topologyArgs({ maxAggregateDistance: 25, inferRestrictions: false, writeStats: true }),
    ["--max-aggr-dist", "25", "--no-infer-restrs", "--write-stats"],
  );
});

test("ordering rejects unsupported optimizer names", () => {
  assert.throws(() => orderingArgs({ optimizer: "magic" }), LoomInputError);
});

test("schematic supports every browser base graph", () => {
  assert.deepEqual(
    schematicArgs({ baseGraph: "octihanan", edgeOrder: "growth-deg", retryOnError: true }),
    ["--base-graph", "octihanan", "--retry-on-error", "--edge-order", "growth-deg"],
  );
});

test("schematic rejects ILP mode", () => {
  assert.throws(() => schematicArgs({ optimizationMode: "ilp" }), LoomUnsupportedFeatureError);
});

test("renderer is SVG-only in the typed API", () => {
  assert.throws(() => renderArgs({ engine: "mvt" }), LoomUnsupportedFeatureError);
  assert.deepEqual(renderArgs({ labels: true, lineWidth: 14 }), [
    "--render-engine=svg",
    "--line-width",
    "14",
    "--labels",
  ]);
});

test("raw arguments append after typed arguments", () => {
  assert.deepEqual(renderArgs({ labels: true }, ["--padding", "30"]), [
    "--render-engine=svg",
    "--labels",
    "--padding",
    "30",
  ]);
});

test("typed raw escape hatch rejects filesystem and solver-only modes", () => {
  assert.throws(
    () => topologyArgs({}, ["--write-components-path", "/tmp/out"]),
    LoomUnsupportedFeatureError,
  );
  assert.throws(() => orderingArgs({}, ["--optim-method", "ilp"]), LoomUnsupportedFeatureError);
  assert.throws(
    () => schematicArgs({}, ["--obstacles", "obstacles.json"]),
    LoomUnsupportedFeatureError,
  );
  assert.throws(() => renderArgs({}, ["--render-engine=mvt"]), LoomUnsupportedFeatureError);
});

test("typed raw escape hatch keeps supported CLI arguments", () => {
  assert.deepEqual(orderingArgs({}, ["--optim-method=greedy"]), ["--optim-method=greedy"]);
  assert.deepEqual(schematicArgs({}, ["--grid-size=75%"]), ["--grid-size=75%"]);
});
