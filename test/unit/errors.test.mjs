import test from "node:test";
import assert from "node:assert/strict";
import { LoomError, LoomExecutionError, LoomUnsupportedFeatureError } from "../../src/errors.mjs";
import { createLoom } from "../../src/client.mjs";

test("LOOM errors preserve stage metadata and cause", () => {
  const cause = new Error("native");
  const error = new LoomExecutionError("failed", {
    stage: "octi",
    exitCode: 2,
    stderr: "bad",
    cause,
  });
  assert.equal(error.name, "LoomExecutionError");
  assert.equal(error.stage, "octi");
  assert.equal(error.exitCode, 2);
  assert.equal(error.stderr, "bad");
  assert.equal(error.cause, cause);
  assert.ok(error instanceof LoomError);
});

test("createLoom fails clearly when browser workers are unavailable", () => {
  assert.throws(() => createLoom(), LoomUnsupportedFeatureError);
});
