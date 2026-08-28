import test from "node:test";
import assert from "node:assert/strict";
import { splitArgs } from "../../demo/args.mjs";

test("splitArgs preserves quoted and escaped arguments", () => {
  assert.deepEqual(splitArgs(`--name "Central Station" --path a\\ b ''`), [
    "--name",
    "Central Station",
    "--path",
    "a b",
  ]);
});
