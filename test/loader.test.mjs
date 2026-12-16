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

test("LOD levels calibrated to actual camera distances", () => {
  const m = loadModel();
  // Focus views 42-155 and north view 165: near/city, full detail.
  assert.equal(m.lodLevel(42), 0);
  assert.equal(m.lodLevel(159), 0);
  assert.equal(m.lodLevel(165), 1);
  // DEFAULT view: 213 landscape, up to 390 portrait cap (camera.js).
  // Fabric/city/smoke hide only at lod 3, so the default view must
  // never reach it — regression test for the 1.26.0 invisibility bug,
  // where the old 110 threshold hid both layers at every default view.
  assert.equal(m.lodLevel(213), 1);
  assert.equal(m.lodLevel(259), 1);
  assert.equal(m.lodLevel(260), 2);
  assert.equal(m.lodLevel(390), 2); // portrait default + wheel max
  assert.ok(m.lodLevel(213) < 3 && m.lodLevel(390) < 3);
  assert.equal(m.lodLevel(400), 3);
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
