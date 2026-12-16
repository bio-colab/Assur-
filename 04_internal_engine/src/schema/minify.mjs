// Zero-dependency conservative minifier for the bundled inline JS/CSS.
// JS: strips comments with a string/template/regex-aware scanner, keeps
// every newline (ASI-safe), collapses blank lines and trailing space.
// It never renames, never joins lines, never touches string contents —
// Arabic text and template literals pass through byte-identical.
// Output is parse-checked by the build (node:vm Script) before writing.
export function minifyJs(src) {
  let out = "";
  let i = 0;
  let prev = ""; // last significant emitted char
  const regexAllowed = () =>
    prev === "" || "(=,:[!&|?{};+-*%<>^~".includes(prev) ||
    /(?:return|typeof|case|in|of)$/.test(out.slice(-8).trimEnd());
  while (i < src.length) {
    const c = src[i], n = src[i + 1];
    if (c === "/" && n === "/") { while (i < src.length && src[i] !== "\n") i++; continue; }
    if (c === "/" && n === "*") {
      i += 2;
      while (i < src.length && !(src[i] === "*" && src[i + 1] === "/")) {
        if (src[i] === "\n") out += "\n";
        i++;
      }
      i += 2;
      continue;
    }
    if (c === "'" || c === '"' || c === "`") {
      const q = c;
      out += c; i++;
      while (i < src.length) {
        const ch = src[i];
        out += ch; i++;
        if (ch === "\\") { if (i < src.length) { out += src[i]; i++; } continue; }
        if (ch === q) break;
        if (q === "`" && ch === "$" && src[i] === "{") {
          // copy interpolation verbatim with brace counting
          let depth = 0;
          while (i < src.length) {
            const d = src[i]; out += d; i++;
            if (d === "{") depth++;
            if (d === "}" && --depth === 0) break;
          }
        }
      }
      prev = q;
      continue;
    }
    if (c === "/" && regexAllowed()) {
      out += c; i++;
      let inClass = false;
      while (i < src.length) {
        const ch = src[i]; out += ch; i++;
        if (ch === "\\") { if (i < src.length) { out += src[i]; i++; } continue; }
        if (ch === "[") inClass = true;
        if (ch === "]") inClass = false;
        if (ch === "/" && !inClass) break;
        if (ch === "\n") break;
      }
      while (i < src.length && /[a-z]/i.test(src[i])) { out += src[i]; i++; }
      prev = "/";
      continue;
    }
    out += c;
    if (!/\s/.test(c)) prev = c;
    i++;
  }
  return out
    .split("\n")
    .map((l) => l.replace(/[ \t]+$/, ""))
    .filter((l, idx, a) => l.trim() !== "" || (idx > 0 && a[idx - 1].trim() !== ""))
    .join("\n");
}
export function minifyCss(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n").map((l) => l.trim()).filter(Boolean).join("\n");
}
