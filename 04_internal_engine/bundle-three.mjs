// Inline Three.js r180 (three@0.180.0) into the single-file map so it
// still opens from file:// — ES modules cannot load from file://, and
// upstream removed the UMD build and, after 0.180, the minified builds.
// The vendored files are the unmodified npm tarball builds
// (integrity sha512-o+qycAMZrh+TsE01GqWUxUIKR1AL0S8pq7zDkYOQw8GqfX8b8VoCKYUoHbhiX5j+7hr8XsuHDVU6+gkQJQKg9w==);
// this transform only rewrites import/export syntax into IIFE scopes:
//   core body  -> const __core = (() => { ...; return {exports}; })()
//   module     -> imports destructured from __core, re-exports merged,
//                 final export becomes the returned THREE namespace.
// It fails loudly on any shape it does not recognise, so a future
// Three.js upgrade cannot silently produce a broken bundle.
function parseList(text) {
  return text
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => {
      const [local, exported] = item.split(/\s+as\s+/).map((s) => s.trim());
      return { local, exported: exported ?? local };
    });
}

function splitFinalExport(source, label) {
  const at = source.lastIndexOf("export{");
  if (at < 0) throw new Error(label + ": final export not found");
  const tail = source.slice(at + "export{".length).trim();
  if (!tail.endsWith("};")) throw new Error(label + ": unexpected export tail");
  return { body: source.slice(0, at), exports: parseList(tail.slice(0, -2)) };
}

const asObject = (entries) =>
  "{" + entries.map(({ local, exported }) => `${exported}:${local}`).join(",") + "}";

export function bundleThree(coreSource, moduleSource) {
  for (const [label, source] of [["core", coreSource], ["module", moduleSource]])
    if (/<\/script/i.test(source)) throw new Error(label + ": contains </script>");
  const core = splitFinalExport(coreSource, "core");
  const importMatch =
    /^(?:\/\*\*[\s\S]*?\*\/\s*)?import\{([^}]*)\}from"\.\/three\.core\.min\.js";/.exec(moduleSource);
  if (!importMatch) throw new Error("module: core import not recognised");
  let rest = moduleSource.slice(importMatch[0].length);
  const imports = parseList(importMatch[1]);
  // The module re-exports core symbols verbatim right after the import.
  let reexports = [];
  const reexportMatch = /^export\{([^}]*)\}from"\.\/three\.core\.min\.js";/.exec(rest);
  if (reexportMatch) {
    reexports = parseList(reexportMatch[1]);
    rest = rest.slice(reexportMatch[0].length);
  }
  const mod = splitFinalExport(rest, "module");
  if (/\bimport\{|\bexport\{/.test(core.body) || /\bimport\{|\bexport\{/.test(mod.body))
    throw new Error("unhandled import/export remains after transform");
  const namespace = [
    ...mod.exports.map(({ local, exported }) => `${exported}:${local}`),
    ...reexports
      .filter(({ exported }) => !mod.exports.some((e) => e.exported === exported))
      .map(({ local, exported }) => `${exported}:__core.${local}`),
  ];
  return [
    "// Three.js r180 (MIT, see vendor/THREE-LICENSE.txt), inlined by bundle-three.mjs",
    "const THREE = (() => {",
    "const __core = (() => {",
    core.body,
    `return ${asObject(core.exports)};`,
    "})();",
    `const {${imports.map(({ local, exported }) => `${local}:${exported}`).join(",")}} = __core;`,
    mod.body,
    `return {${namespace.join(",")}};`,
    "})();",
  ].join("\n");
}
