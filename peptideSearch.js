// Residue aliases are atomic, including bracketed codes and side-chain modifications.
export const residues = text => text.match(/\[[^\]]+\]|[A-Za-z]\([A-Za-z0-9_,\-]+\)|./gu) ?? [];

// Compile once per query. Never interpret user input as a regular expression.
export function compileSequence(query) {
  const parts = [];
  for (const run of query.trim().split("*").filter(Boolean)) {
    const tokens = residues(run);
    const part = [];
    for (let i = 0; i < tokens.length; i++) {
      if (tokens[i] !== "!") {
        part.push(tokens[i]);
        continue;
      }
      const excluded = tokens[++i];
      if (!excluded || !/^(?:[a-zA-Z](?:\([a-zA-Z0-9_,\-]+\))?|\[[^\[\]!\s]+\])$/.test(excluded)) return null;
      part.push({ excluded });
    }
    parts.push(part);
  }
  return parts;
}

// Each run has a fixed width. Choosing its earliest match leaves the most
// space for subsequent runs separated by zero or more residues (*).
export function findParts(tokens, parts, hasCap = false) {
  const hits = new Set();
  let start = 0;
  for (const part of parts) {
    let found = false;
    for (; start + part.length <= tokens.length; start++) {
      const matches = part.every((term, i) => {
        const pos = start + i;
        if (term === "?") return !(hasCap && pos === 0);
        if (typeof term === "string") return tokens[pos] === term;
        return !(hasCap && pos === 0) && tokens[pos] !== term.excluded;
      });
      if (!matches) continue;
      for (let i = 0; i < part.length; i++) hits.add(start + i);
      found = true;
      if (parts.length > 1) {
        start += part.length;
        break;
      }
      // For one motif, highlight all occurrences, including overlapping ones.
    }
    if (!found) return null;
  }
  return hits;
}
