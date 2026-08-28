export class LoomError extends Error {
  constructor(message, details = {}) {
    super(message, { cause: details.cause });
    this.name = new.target.name;
    this.stage = details.stage ?? null;
    this.exitCode = details.exitCode ?? null;
    this.stderr = details.stderr ?? "";
  }
}

export class LoomInputError extends LoomError {}
export class LoomExecutionError extends LoomError {}
export class LoomTimeoutError extends LoomError {}
export class LoomAbortError extends LoomError {}
export class LoomUnsupportedFeatureError extends LoomError {}
