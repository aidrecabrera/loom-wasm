export interface JsonObject {
  [key: string]: JsonValue;
}

export interface JsonArray extends Array<JsonValue> {}

export type JsonValue = string | number | boolean | null | JsonObject | JsonArray;
export type JsonInput = string | JsonObject | JsonArray;
export type LoomOptimizer =
  | "comb-no-ilp"
  | "exhaust"
  | "hillc"
  | "hillc-random"
  | "anneal"
  | "anneal-random"
  | "greedy"
  | "greedy-lookahead"
  | "null";
export type BaseGraph =
  | "ortholinear"
  | "octilinear"
  | "hexalinear"
  | "chulloctilinear"
  | "porthoradial"
  | "orthoradial"
  | "pseudoorthoradial"
  | "quadtree"
  | "octihanan";
export type EdgeOrder =
  | "num-lines"
  | "length"
  | "adj-nd-deg"
  | "adj-nd-ldeg"
  | "growth-deg"
  | "growth-ldeg"
  | "all";

export interface TopologyOptions {
  maxAggregateDistance?: number;
  inferRestrictions?: boolean;
  writeStats?: boolean;
  maxLengthDeviation?: number;
  inferRestrictionMaxDistance?: number;
  writeComponents?: boolean;
  fullTurnPenalty?: number;
  randomColors?: boolean;
  sampleDistance?: number;
  maxComponentDistance?: number;
  smooth?: number;
  fullTurnAngle?: number;
  aggregateStats?: boolean;
}

export interface OrderingOptions {
  optimizer?: LoomOptimizer;
  untangle?: boolean;
  prune?: boolean;
  sameSegmentCrossPenalty?: number;
  differentSegmentCrossPenalty?: number;
  stationSameSegmentCrossPenalty?: number;
  stationDifferentSegmentCrossPenalty?: number;
  separationPenalty?: number;
  stationSeparationPenalty?: number;
  writeStats?: boolean;
}

export interface SchematicOptions {
  optimizationMode?: "heur";
  gridSize?: string | number;
  baseGraph?: BaseGraph;
  retryOnError?: boolean;
  skipOnError?: boolean;
  writeStats?: boolean;
  degree2Heuristic?: boolean;
  geoPenalty?: number;
  maxGridDistance?: number;
  restrictLocalSearch?: boolean;
  edgeOrder?: EdgeOrder;
  densityPenalty?: number;
  hananIterations?: number;
  localSearchIterations?: number;
  verticalPenalty?: number;
  horizontalPenalty?: number;
  diagonalPenalty?: number;
  penalty180?: number;
  penalty135?: number;
  penalty90?: number;
  penalty45?: number;
  nodeMovePenalty?: number;
  abortAfter?: number;
}

export interface RenderOptions {
  engine?: "svg";
  lineWidth?: number;
  lineSpacing?: number;
  outlineWidth?: number;
  directionMarkers?: boolean;
  labels?: boolean;
  lineLabelTextSize?: number;
  stationLabelTextSize?: number;
  labelDegree2?: boolean;
  padding?: number;
  smoothing?: number;
  randomColors?: boolean;
  tightStations?: boolean;
  renderStations?: boolean;
  renderNodeConnections?: boolean;
  renderNodeFronts?: boolean;
  resolution?: number;
  printStats?: boolean;
}

export interface GenerateOptions {
  topology?: TopologyOptions;
  ordering?: OrderingOptions;
  schematic?: SchematicOptions;
  render?: RenderOptions;
  raw?: {
    topology?: string[];
    ordering?: string[];
    schematic?: string[];
    render?: string[];
  };
}

export interface DirectRuntimeOptions {
  maxInputBytes?: number;
}

export interface WorkerRuntimeOptions extends DirectRuntimeOptions {
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface LoomClient {
  generate(
    input: JsonInput,
    options?: GenerateOptions,
    runtime?: WorkerRuntimeOptions,
  ): Promise<string>;
}

export interface BuildInfo {
  version: string;
  loomRepository: string;
  loomCommit: string;
  utilCommit: string;
  cppgtfsCommit: string;
  emscriptenVersion: string;
  emscriptenImage: string;
  emscriptenImageDigest: string | null;
  threading: false;
  ilp: false;
  builtAt: string;
  initialMemoryBytes: number;
  maximumMemoryBytes: number;
}

export class LoomError extends Error {
  stage: string | null;
  exitCode: number | null;
  stderr: string;
}
export class LoomInputError extends LoomError {}
export class LoomExecutionError extends LoomError {}
export class LoomTimeoutError extends LoomError {}
export class LoomAbortError extends LoomError {}
export class LoomUnsupportedFeatureError extends LoomError {}

export const LOOM_OPTIMIZERS: readonly LoomOptimizer[];
export const BASE_GRAPHS: readonly BaseGraph[];
export const EDGE_ORDERS: readonly EdgeOrder[];
export const DEFAULT_MAX_INPUT_BYTES: number;
export const DEFAULT_TIMEOUT_MS: number;
export const buildInfo: Readonly<BuildInfo>;

export function run(
  tool: string,
  input: JsonInput,
  args?: string[],
  runtime?: DirectRuntimeOptions,
): Promise<string>;
export function topo(
  input: JsonInput,
  args?: string[],
  runtime?: DirectRuntimeOptions,
): Promise<string>;
export function loom(
  input: JsonInput,
  args?: string[],
  runtime?: DirectRuntimeOptions,
): Promise<string>;
export function octi(
  input: JsonInput,
  args?: string[],
  runtime?: DirectRuntimeOptions,
): Promise<string>;
export function transitmap(
  input: JsonInput,
  args?: string[],
  runtime?: DirectRuntimeOptions,
): Promise<string>;
export function generate(
  input: JsonInput,
  options?: GenerateOptions,
  runtime?: DirectRuntimeOptions,
): Promise<string>;
export function octilinearSvg(
  input: JsonInput,
  options?:
    | GenerateOptions
    | { topo?: string[]; loom?: string[]; octi?: string[]; transitmap?: string[] },
  runtime?: DirectRuntimeOptions,
): Promise<string>;
export function createLoom(defaults?: { timeoutMs?: number; maxInputBytes?: number }): LoomClient;
