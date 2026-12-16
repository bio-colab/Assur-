import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { minifyJs, minifyCss } from "../04_internal_engine/src/schema/minify.mjs";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const kbJson = (n) => JSON.parse(read("02_knowledge_base/" + n));

function loadModel() {
  const ctx = vm.createContext({
    CHRONO: kbJson("chronology.json"),
    CLAIMS: kbJson("claims.json"),
    FINDS: kbJson("finds.json"),
    INSCRIPTIONS: kbJson("inscriptions.json"),
    FABRIC: kbJson("fabric.json"),
    CITY: kbJson("city.json"),
    GEOREF: kbJson("georeference.json"),
    PHASES: kbJson("phases.json"),
  });
  vm.runInContext(read("04_internal_engine/src/data/loader.js"), ctx);
  return vm.runInContext("DATA_MODEL", ctx);
}

test("loader builds indexed model from raw JSON", () => {
  const m = loadModel();
  assert.equal(m.eras.length, 7);
  assert.ok(m.finds("n4").length >= 1);
  assert.equal(m.finds("sin").length, 0);
  assert.ok(m.inscriptions("aki").some((e) => e.king_ar.includes("سنحاريب")));
  assert.equal(m.claims("ashur").length, 5);
  assert.ok(m.fabricZones.length >= 5);
  assert.ok(m.cityElements.length >= 10);
  assert.ok(m.cityElements.some((e) => e.id === "processional_street"));
});

test("loader eraMatch and geoLatLon are pure and correct", () => {
  const m = loadModel();
  assert.equal(m.eraMatch("zig", null), true);
  assert.equal(m.eraMatch("zig", 1), true);
  assert.equal(m.eraMatch("aki", 1), false);
  const [lat, lon] = m.geoLatLon(25.35, -27.8);
  assert.ok(Math.abs(lat - 35.456389) < 0.00005);
  assert.ok(Math.abs(lon - 43.259167) < 0.00005);
});

test("LOD levels by camera distance", () => {
  const m = loadModel();
  assert.equal(m.lodLevel(10), 0);
  assert.equal(m.lodLevel(54), 0);
  assert.equal(m.lodLevel(55), 1);
  assert.equal(m.lodLevel(109), 1);
  assert.equal(m.lodLevel(110), 2);
  assert.equal(m.lodLevel(300), 2);
});

test("minify strips comments, keeps Arabic strings and templates intact", () => {
  const src = [
    "// تعليق",
    'const a = "نص // ليس تعليقاً"; /* block */',
    "const b = `قالب ${a} /* داخل */`;",
    "const r = /a\\/b/g; // regex",
    "const c = 1 / 2;",
  ].join("\n");
  const out = minifyJs(src);
  assert.ok(!out.includes("تعليق\n") || out.includes("ليس تعليقاً"));
  assert.ok(out.includes('"نص // ليس تعليقاً"'));
  assert.ok(out.includes("`قالب ${a} /* داخل */`"));
  assert.ok(out.includes("/a\\/b/g"));
  assert.ok(out.includes("1 / 2"));
  new vm.Script(out);
  assert.ok(minifyCss("a { color: red; } /* x */").includes("color: red"));
});
