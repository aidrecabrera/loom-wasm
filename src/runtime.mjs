import { LoomExecutionError, LoomInputError, LoomUnsupportedFeatureError } from "./errors.mjs";
import { DEFAULT_MAX_INPUT_BYTES } from "./constants.mjs";

const factories = {
  topo: () => import("./topo.mjs").then((module) => module.default),
  loom: () => import("./loom.mjs").then((module) => module.default),
  octi: () => import("./octi.mjs").then((module) => module.default),
  transitmap: () => import("./transitmap.mjs").then((module) => module.default),
};

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function serializeInput(input, stage) {
  if (Object.prototype.toString.call(input) === "[object String]") return input;
  try {
    return JSON.stringify(input);
  } catch (cause) {
    throw new LoomInputError("Input cannot be serialized as JSON", { stage, cause });
  }
}

function parseInput(text, stage) {
  if (!text || !text.trim()) throw new LoomInputError("Input is empty", { stage });
  try {
    JSON.parse(text);
  } catch (cause) {
    throw new LoomInputError("Input is not valid JSON", { stage, cause });
  }
}

function normalizeInput(input, maxInputBytes, stage) {
  const text = serializeInput(input, stage);
  parseInput(text, stage);
  const bytes = encoder.encode(text);
  if (bytes.byteLength > maxInputBytes) {
    throw new LoomInputError(`Input exceeds ${maxInputBytes} bytes`, { stage });
  }
  return bytes;
}

function validateRun(tool, args) {
  const load = factories[tool];
  if (!load) throw new LoomUnsupportedFeatureError(`Unknown LOOM tool: ${tool}`, { stage: tool });
  if (!Array.isArray(args))
    throw new LoomInputError("CLI arguments must be an array", { stage: tool });
  return load;
}

function maxInputBytes(runtime, stage) {
  let maxInputBytes = DEFAULT_MAX_INPUT_BYTES;
  if (runtime.maxInputBytes !== undefined) maxInputBytes = runtime.maxInputBytes;
  if (!Number.isSafeInteger(maxInputBytes) || maxInputBytes <= 0) {
    throw new LoomInputError("maxInputBytes must be a positive safe integer", { stage });
  }
  return maxInputBytes;
}

async function initializeModule(load, tool, bytes, stdout, stderr) {
  let offset = 0;
  let createModule;
  try {
    createModule = await load();
  } catch (cause) {
    throw new LoomExecutionError(`Failed to load ${tool} WebAssembly module`, {
      stage: tool,
      cause,
    });
  }

  try {
    return await createModule({
      locateFile: (file) => new URL(file, import.meta.url).href,
      stdin: () => {
        if (offset >= bytes.length) return null;
        const byte = bytes[offset];
        offset += 1;
        return byte;
      },
      stdout: (byte) => {
        if (byte !== null) stdout.push(byte);
      },
      stderr: (byte) => {
        if (byte !== null) stderr.push(byte);
      },
    });
  } catch (cause) {
    throw new LoomExecutionError(`Failed to initialize ${tool} WebAssembly module`, {
      stage: tool,
      cause,
    });
  }
}

function callMain(module, tool, args, stderr) {
  try {
    return module.callMain(args.map(String));
  } catch (cause) {
    const errorText = decoder.decode(Uint8Array.from(stderr));
    throw new LoomExecutionError(`${tool} aborted`, {
      stage: tool,
      stderr: errorText,
      cause,
    });
  }
}

function assertExitCode(exitCode, tool, stderr) {
  if (Number.isFinite(exitCode) && exitCode !== 0) {
    throw new LoomExecutionError(`${tool} exited with code ${exitCode}`, {
      stage: tool,
      exitCode,
      stderr: decoder.decode(Uint8Array.from(stderr)),
    });
  }
}

export async function run(tool, input, args = [], runtime = {}) {
  const load = validateRun(tool, args);
  const bytes = normalizeInput(input, maxInputBytes(runtime, tool), tool);
  const stdout = [];
  const stderr = [];
  const module = await initializeModule(load, tool, bytes, stdout, stderr);
  assertExitCode(callMain(module, tool, args, stderr), tool, stderr);
  return decoder.decode(Uint8Array.from(stdout));
}
