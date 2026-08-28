import { run } from "./runtime.mjs";

export { run };

export function topo(input, args = [], runtime = {}) {
  return run("topo", input, args, runtime);
}

export function loom(input, args = [], runtime = {}) {
  return run("loom", input, args, runtime);
}

export function octi(input, args = [], runtime = {}) {
  return run("octi", input, args, runtime);
}

export function transitmap(input, args = [], runtime = {}) {
  return run("transitmap", input, args, runtime);
}
