import {
  LoomAbortError,
  LoomExecutionError,
  LoomInputError,
  LoomTimeoutError,
  LoomUnsupportedFeatureError,
} from "./errors.mjs";
import { DEFAULT_TIMEOUT_MS } from "./constants.mjs";
let nextId = 1;

function errorFromWorker(payload) {
  if (!payload) return new LoomExecutionError("Worker failed without an error payload");
  const details = {
    stage: payload.stage,
    exitCode: payload.exitCode,
    stderr: payload.stderr,
  };
  if (payload.name === "LoomInputError") return new LoomInputError(payload.message, details);
  if (payload.name === "LoomUnsupportedFeatureError")
    return new LoomUnsupportedFeatureError(payload.message, details);
  return new LoomExecutionError(payload.message, details);
}

function positiveTimeout(value) {
  if (!Number.isFinite(value) || value <= 0)
    throw new LoomInputError("timeoutMs must be a positive number");
  return value;
}

export function createLoom(defaults = {}) {
  const WorkerConstructor = globalThis.Worker;
  if (WorkerConstructor === undefined) {
    throw new LoomUnsupportedFeatureError("Web Workers are not available in this environment");
  }

  let defaultTimeoutMs = DEFAULT_TIMEOUT_MS;
  if (defaults.timeoutMs !== undefined) defaultTimeoutMs = positiveTimeout(defaults.timeoutMs);
  const defaultMaxInputBytes = defaults.maxInputBytes;

  return Object.freeze({
    generate(input, options = {}, runtime = {}) {
      let timeoutMs = defaultTimeoutMs;
      if (runtime.timeoutMs !== undefined) timeoutMs = positiveTimeout(runtime.timeoutMs);
      const signal = runtime.signal;
      if (signal?.aborted)
        return Promise.reject(new LoomAbortError("Generation aborted before start"));

      return new Promise((resolve, reject) => {
        const id = nextId;
        nextId += 1;
        const worker = new WorkerConstructor(new URL("./worker-runtime.mjs", import.meta.url), {
          type: "module",
        });
        let settled = false;

        const finish = (fn) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          signal?.removeEventListener("abort", onAbort);
          worker.terminate();
          fn();
        };

        const onAbort = () => {
          finish(() => reject(new LoomAbortError("Generation aborted")));
        };

        const timer = setTimeout(() => {
          finish(() => reject(new LoomTimeoutError(`Generation exceeded ${timeoutMs} ms`)));
        }, timeoutMs);

        worker.onmessage = (event) => {
          const payload = event.data;
          if (payload.id !== id) return;
          if (!payload.ok) {
            finish(() => reject(errorFromWorker(payload.error)));
            return;
          }
          finish(() => resolve(payload.svg));
        };

        worker.onerror = (event) => {
          finish(() => reject(new LoomExecutionError(event.message || "LOOM worker failed")));
        };

        signal?.addEventListener("abort", onAbort, { once: true });
        try {
          worker.postMessage({
            id,
            input,
            options,
            runtime: { maxInputBytes: runtime.maxInputBytes ?? defaultMaxInputBytes },
          });
        } catch (cause) {
          finish(() =>
            reject(
              new LoomInputError("Input could not be transferred to the LOOM worker", { cause }),
            ),
          );
        }
      });
    },
  });
}
