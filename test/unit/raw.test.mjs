import test from "node:test";
import assert from "node:assert/strict";
import { run } from "../../src/raw.mjs";
import { LoomInputError, LoomUnsupportedFeatureError } from "../../src/errors.mjs";

test("raw API rejects unknown tools before loading WASM", async () => {
  await assert.rejects(run("unknown", "{}"), LoomUnsupportedFeatureError);
});

test("raw API enforces input byte limits before loading WASM", async () => {
  await assert.rejects(run("topo", "{}", [], { maxInputBytes: 1 }), LoomInputError);
});

test("raw API rejects invalid resource limits before loading WASM", async () => {
  await assert.rejects(run("topo", "{}", [], { maxInputBytes: 0 }), LoomInputError);
});
