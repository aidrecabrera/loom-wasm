import { generate } from "./direct.mjs";

function errorDetails({ name, message, stage = null, exitCode = null, stderr = "" }) {
  return { name, message, stage, exitCode, stderr };
}

async function handleMessage(payload) {
  try {
    const svg = await generate(payload.input, payload.options, payload.runtime);
    self.postMessage({ id: payload.id, ok: true, svg });
  } catch (error) {
    self.postMessage({
      id: payload.id,
      ok: false,
      error: errorDetails(error),
    });
  }
}

self.onmessage = (event) => handleMessage(event.data);
