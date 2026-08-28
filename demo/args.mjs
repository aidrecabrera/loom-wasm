function flush(state) {
  if (state.current) state.tokens.push(state.current);
  state.current = "";
}

function consumeQuoted(state, character) {
  if (character === state.quote) state.quote = "";
  else state.current += character;
}

function consumeUnquoted(state, character) {
  if (character === '"' || character === "'") {
    state.quote = character;
    return;
  }
  if (/\s/.test(character)) {
    flush(state);
    return;
  }
  state.current += character;
}

function consume(state, character) {
  if (state.escaped) {
    state.current += character;
    state.escaped = false;
    return;
  }
  if (character === "\\") {
    state.escaped = true;
    return;
  }
  if (state.quote) {
    consumeQuoted(state, character);
    return;
  }
  consumeUnquoted(state, character);
}

export function splitArgs(text) {
  const state = { tokens: [], current: "", quote: "", escaped: false };
  for (const character of text.trim()) consume(state, character);
  flush(state);
  return state.tokens;
}
