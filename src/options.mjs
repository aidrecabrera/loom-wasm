import { LoomInputError, LoomUnsupportedFeatureError } from "./errors.mjs";

export const LOOM_OPTIMIZERS = Object.freeze([
  "comb-no-ilp",
  "exhaust",
  "hillc",
  "hillc-random",
  "anneal",
  "anneal-random",
  "greedy",
  "greedy-lookahead",
  "null",
]);

export const BASE_GRAPHS = Object.freeze([
  "ortholinear",
  "octilinear",
  "hexalinear",
  "chulloctilinear",
  "porthoradial",
  "orthoradial",
  "pseudoorthoradial",
  "quadtree",
  "octihanan",
]);

export const EDGE_ORDERS = Object.freeze([
  "num-lines",
  "length",
  "adj-nd-deg",
  "adj-nd-ldeg",
  "growth-deg",
  "growth-ldeg",
  "all",
]);

function has(value) {
  return value !== undefined && value !== null;
}

function pushValue(args, flag, value) {
  if (!has(value)) return;
  args.push(flag, String(value));
}

function assertEnum(name, value, allowed) {
  if (!has(value)) return;
  if (allowed.includes(value)) return;
  throw new LoomInputError(`${name} must be one of: ${allowed.join(", ")}`);
}

function rawTokenMatches(value, flag) {
  const token = String(value);
  return token === flag || token.startsWith(`${flag}=`);
}

function rawValue(raw, flag) {
  const index = raw.findIndex((value) => rawTokenMatches(value, flag));
  if (index < 0) return null;
  const token = String(raw[index]);
  if (token === flag) return String(raw[index + 1] ?? "");
  return token.slice(flag.length + 1);
}

function rejectRawFlag(stage, raw, flags, reason) {
  for (const value of raw) {
    const flag = flags.find((candidate) => rawTokenMatches(value, candidate));
    if (flag) {
      throw new LoomUnsupportedFeatureError(
        `${stage} raw argument ${flag} is not supported: ${reason}`,
      );
    }
  }
}

const commonRawRules = [[["-D", "--from-dot"], "the package input contract is JSON"]];
const rawRules = {
  topology: {
    blocked: [[["--write-components-path"], "filesystem outputs are not exposed"]],
    enums: [],
  },
  ordering: {
    blocked: [
      [["--ilp-solver", "--ilp-num-threads", "--ilp-time-limit"], "ILP solvers are not included"],
    ],
    enums: [
      ["--optim-method", LOOM_OPTIMIZERS, "ordering optimizer VALUE is not included in this build"],
    ],
  },
  schematic: {
    blocked: [
      [
        [
          "--obstacles",
          "--ilp-solver",
          "--ilp-num-threads",
          "--ilp-time-limit",
          "--ilp-cache-dir",
          "--ilp-cache-threshold",
        ],
        "filesystem or ILP support is not included",
      ],
    ],
    enums: [["--optim-mode", ["heur"], "octi ILP mode is not included in this build"]],
  },
  render: {
    blocked: [[["--mvt-path", "--zoom", "-z"], "MVT filesystem output is not exposed"]],
    enums: [["--render-engine", ["svg"], "MVT output is not exposed by this package"]],
  },
};

function normalizeRaw(raw) {
  if (!raw) return [];
  if (!Array.isArray(raw)) throw new LoomInputError("raw CLI arguments must be an array");
  return raw;
}

function rejectRawRules(stage, raw, rules) {
  for (const [flags, reason] of rules) rejectRawFlag(stage, raw, flags, reason);
}

function validateRawEnums(raw, enums) {
  for (const [flag, allowed, message] of enums) {
    const value = rawValue(raw, flag);
    if (!value || allowed.includes(value)) continue;
    throw new LoomUnsupportedFeatureError(message.replace("VALUE", value));
  }
}

function validateRaw(stage, raw) {
  const values = normalizeRaw(raw);
  const rules = rawRules[stage] ?? { blocked: [], enums: [] };
  rejectRawRules(stage, values, [...commonRawRules, ...rules.blocked]);
  validateRawEnums(values, rules.enums);
  return values.map(String);
}

function appendRaw(stage, args, raw) {
  for (const value of validateRaw(stage, raw)) args.push(value);
  return args;
}

function appendOptions(args, options, fields) {
  for (const [key, flag, expected] of fields) {
    if (expected === undefined) pushValue(args, flag, options[key]);
    else if (options[key] === expected) args.push(flag);
  }
}

export function topologyArgs(options = {}, raw = []) {
  const args = [];
  appendOptions(args, options, [
    ["maxAggregateDistance", "--max-aggr-dist"],
    ["inferRestrictions", "--no-infer-restrs", false],
    ["writeStats", "--write-stats", true],
    ["maxLengthDeviation", "--max-length-dev"],
    ["inferRestrictionMaxDistance", "--infer-restr-max-dist"],
    ["writeComponents", "--write-components", true],
    ["fullTurnPenalty", "--turn-restr-full-turn-pen"],
    ["randomColors", "--random-colors", true],
    ["sampleDistance", "--sample-dist"],
    ["maxComponentDistance", "--max-comp-dist"],
    ["smooth", "--smooth"],
    ["fullTurnAngle", "--turn-restr-full-turn-angle"],
    ["aggregateStats", "--aggr-stats", true],
  ]);
  return appendRaw("topology", args, raw);
}

export function orderingArgs(options = {}, raw = []) {
  const args = [];
  assertEnum("ordering.optimizer", options.optimizer, LOOM_OPTIMIZERS);
  appendOptions(args, options, [
    ["optimizer", "--optim-method"],
    ["untangle", "--no-untangle", false],
    ["prune", "--no-prune", false],
    ["sameSegmentCrossPenalty", "--same-seg-cross-pen"],
    ["differentSegmentCrossPenalty", "--diff-seg-cross-pen"],
    ["stationSameSegmentCrossPenalty", "--in-stat-cross-pen-same-seg"],
    ["stationDifferentSegmentCrossPenalty", "--in-stat-cross-pen-diff-seg"],
    ["separationPenalty", "--sep-pen"],
    ["stationSeparationPenalty", "--in-stat-sep-pen"],
    ["writeStats", "--write-stats", true],
  ]);
  return appendRaw("ordering", args, raw);
}

export function schematicArgs(options = {}, raw = []) {
  const args = [];
  if (has(options.optimizationMode) && options.optimizationMode !== "heur") {
    throw new LoomUnsupportedFeatureError("octi ILP mode is not included in this build");
  }
  assertEnum("schematic.baseGraph", options.baseGraph, BASE_GRAPHS);
  assertEnum("schematic.edgeOrder", options.edgeOrder, EDGE_ORDERS);
  appendOptions(args, options, [
    ["optimizationMode", "--optim-mode"],
    ["gridSize", "--grid-size"],
    ["baseGraph", "--base-graph"],
    ["retryOnError", "--retry-on-error", true],
    ["skipOnError", "--skip-on-error", true],
    ["writeStats", "--write-stats", true],
    ["degree2Heuristic", "--no-deg2-heur", false],
    ["geoPenalty", "--geo-pen"],
    ["maxGridDistance", "--max-grid-dist"],
    ["restrictLocalSearch", "--restr-loc-search", true],
    ["edgeOrder", "--edge-order"],
    ["densityPenalty", "--density-pen"],
    ["hananIterations", "--hanan-iters"],
    ["localSearchIterations", "--loc-search-max-iters"],
    ["verticalPenalty", "--vert-pen"],
    ["horizontalPenalty", "--hori-pen"],
    ["diagonalPenalty", "--diag-pen"],
    ["penalty180", "--pen-180"],
    ["penalty135", "--pen-135"],
    ["penalty90", "--pen-90"],
    ["penalty45", "--pen-45"],
    ["nodeMovePenalty", "--nd-move-pen"],
    ["abortAfter", "--abort-after"],
  ]);
  return appendRaw("schematic", args, raw);
}

export function renderArgs(options = {}, raw = []) {
  const args = ["--render-engine=svg"];
  if (has(options.engine) && options.engine !== "svg") {
    throw new LoomUnsupportedFeatureError("MVT output is not exposed by this package");
  }
  appendOptions(args, options, [
    ["lineWidth", "--line-width"],
    ["lineSpacing", "--line-spacing"],
    ["outlineWidth", "--outline-width"],
    ["directionMarkers", "--render-dir-markers", true],
    ["labels", "--labels", true],
    ["lineLabelTextSize", "--line-label-textsize"],
    ["stationLabelTextSize", "--station-label-textsize"],
    ["labelDegree2", "--no-deg2-labels", false],
    ["padding", "--padding"],
    ["smoothing", "--smoothing"],
    ["randomColors", "--random-colors", true],
    ["tightStations", "--tight-stations", true],
    ["renderStations", "--no-render-stations", false],
    ["renderNodeConnections", "--no-render-node-connections", false],
    ["renderNodeFronts", "--render-node-fronts", true],
    ["resolution", "--resolution"],
    ["printStats", "--print-stats", true],
  ]);
  return appendRaw("render", args, raw);
}
