import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { Script, createContext } from "node:vm";
import { bundleThree } from "../04_internal_engine/bundle-three.mjs";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("Bundled Three.js is r180 and exposes every API the engine uses", () => {
  const bundle = bundleThree(
    read("04_internal_engine/vendor/three.core.min.js"),
    read("04_internal_engine/vendor/three.module.min.js"),
  );
  const context = createContext({
    console, AbortController, URL, TextEncoder, TextDecoder, setTimeout, clearTimeout,
  });
  context.window = context;
  context.self = context;
  new Script(bundle + "\nglobalThis.__THREE = THREE;").runInContext(context);
  const THREE = context.__THREE;
  assert.equal(THREE.REVISION, "180");
  const dir = new URL("../04_internal_engine/src/", import.meta.url);
  const used = new Set();
  for (const name of readdirSync(dir, { recursive: true }))
    if (name.endsWith(".js"))
      for (const [, api] of read("04_internal_engine/src/" + name).matchAll(/\bTHREE\.(\w+)/g))
        used.add(api);
  assert.ok(used.size >= 30);
  for (const api of used) assert.ok(api in THREE, "THREE." + api + " missing in r180");
});

test("Built map is a single self-contained file", () => {
  const html = read("01_map_3d/assur-3d-map-verified.html");
  assert.doesNotMatch(html, /<script src=/);
  assert.match(html, /Three\.js r180/);
});
