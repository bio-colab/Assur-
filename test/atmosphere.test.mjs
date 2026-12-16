import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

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

test("smoke sources are deterministic, modest, era-carrying", () => {
  const m = loadModel();
  const a = m.smokeSources();
  const b = loadModel().smokeSources();
  assert.equal(JSON.stringify(a), JSON.stringify(b)); // same data, same smoke
  assert.ok(a.length >= 40 && a.length <= 80, "count " + a.length);
  const houses = a.filter((s) => s.kind === "house");
  const workshops = a.filter((s) => s.kind === "workshop");
  assert.equal(workshops.length, 3); // the copper workshops' kilns
  assert.ok(houses.length >= 40);
  for (const s of a) {
    assert.ok(s.era_from <= s.era_to && s.era_from >= 2, "no smoke before housing eras");
    assert.ok(s.phase >= 0 && s.phase < 1);
    assert.ok(Number.isFinite(s.x) && Number.isFinite(s.z) && s.h > 0);
  }
  // Era filtering the viewer applies: none in Early Dynastic, most in empire.
  const inEra = (era) => a.filter((s) => era >= s.era_from && era <= s.era_to).length;
  assert.equal(inEra(0), 0);
  assert.ok(inEra(4) > inEra(2));
});

test("atmosphere visibility leaves certainty, ruins, plan and far LOD", () => {
  const m = loadModel();
  const base = { certaintyOn: false, historic: false, renderMode: "reconstruct" };
  assert.equal(m.atmosphereVisible(base, 0), true);
  assert.equal(m.atmosphereVisible(base, 1), true);
  assert.equal(m.atmosphereVisible(base, 2), true); // far zoom: smoke stays
  assert.equal(m.atmosphereVisible(base, 3), false); // beyond orbit range
  assert.equal(m.atmosphereVisible({ ...base, certaintyOn: true }, 0), false);
  assert.equal(m.atmosphereVisible({ ...base, historic: true }, 0), false);
  assert.equal(m.atmosphereVisible({ ...base, renderMode: "ruins" }, 0), false);
});

test("midday is the initial light and the golden hour remains available", () => {
  const scene = read("04_internal_engine/src/viewer/scene.js");
  assert.match(scene, /golden: \{\s*\n\s*tag: "licence"/);
  assert.match(scene, /midday: \{\s*\n\s*tag: "licence"/);
  assert.match(scene, /applySunPreset\(UI\.sunPreset\)/);
  assert.match(scene, /sky-gradient-licence/);
  const state = read("04_internal_engine/src/ui/state.js");
  assert.match(state, /sunPreset: "midday"/);
  const materials = read("04_internal_engine/src/viewer/materials.js");
  for (const name of ["riverDeep", "smokeGrey", "skyHorizonGolden", "skyZenith"])
    assert.match(materials, new RegExp(name + ': \\{ hex: 0x[0-9a-f]+, tag: "licence" \\}'), name);
  assert.match(materials, /palmGreen: \{ hex: 0x[0-9a-f]+, tag: "inferred" \}/);
});

test("sun presets genuinely differ: midday brighter/higher, golden fill readable", () => {
  const scene = read("04_internal_engine/src/viewer/scene.js");
  const preset = (name) => {
    const block = scene.match(new RegExp(name + ": \\{([\\s\\S]*?)\\n  \\},"))[1];
    const num = (k) => Number(block.match(new RegExp(k + ": ([0-9.]+)"))[1]);
    return {
      sun: num("sunIntensity"), hemi: num("hemiIntensity"),
      exposure: num("exposure"),
      y: Number(block.match(/sunPos: \[-?\d+, (\d+),/)[1]),
    };
  };
  const g = preset("golden"), m = preset("midday");
  assert.ok(m.sun > g.sun, "midday sun must exceed golden (was weaker: toggle looked inert)");
  assert.ok(m.y > g.y * 2, "midday sun much higher");
  assert.ok(g.hemi >= 0.9 && g.exposure >= 1.15, "golden shadow side readable");
  assert.ok(m.hemi >= 1.0, "midday bright neutral fill");
  // 1.29: midday sun near-white, sky neutral blue-grey (was warm-brown).
  const hex = (name, k) => scene.match(new RegExp(name + ": \\{[\\s\\S]*?" + k + ": 0x([0-9a-f]{6})"))[1];
  assert.equal(hex("midday", "sunColor"), "ffffff");
  const horizon = parseInt(hex("midday", "horizon"), 16);
  assert.ok((horizon & 0xff) >= ((horizon >> 16) & 0xff), "midday horizon blue >= red (neutral)");
});

test("bank greenery and shore boats are anchored, era 4, east stays fields", () => {
  const city = kbJson("city.json");
  const byId = new Map(city.elements.map((e) => [e.id, e]));
  const bank = byId.get("bank_greenery");
  assert.deepEqual(bank.basis, ["prinzen_palast", "geo_tigris"]);
  assert.equal(bank.era_from, 4);
  assert.ok(bank.items.length >= 14);
  // West bank strip only: no planting deep in the east plain.
  for (const p of bank.items) assert.ok(p.x < 72, "bank strip x " + p.x);
  const groves = byId.get("wall_groves");
  assert.deepEqual(groves.basis, ["tab"]);
  assert.ok(groves.items.length >= 10);
  const boats = byId.get("shore_boats");
  assert.deepEqual(boats.basis, ["prinzen_palast"]);
  assert.equal(boats.era_from, 4);
  assert.deepEqual(boats.items.map((i) => i.type), ["quffa", "boat", "quffa", "boat"]);
  const veg = city.elements.filter((e) => e.kind === "vegetation")
    .reduce((n, e) => n + e.items.length, 0);
  const ships = city.elements.filter((e) => e.kind === "ships")
    .reduce((n, e) => n + e.items.length, 0);
  assert.ok(veg >= 40, "vegetation " + veg);
  assert.equal(ships, 7);
  // Fabric density claim unchanged.
  assert.equal(kbJson("fabric.json").blocks.length, 331); // 1.29 southern extension, net count
});

test("DATA.md declares atmosphere licence and the Nineveh warning", () => {
  const data = read("DATA.md");
  assert.match(data, /الأجواء: إضاءة ودخان وخضرة/);
  assert.match(data, /نينوى/);
  assert.match(data, /ليست دليلاً/);
  assert.match(data, /الساعة الذهبية/);
});

test("smoke is distance-compensated and dense enough to read (1.29.1)", () => {
  const atmo = readFileSync(new URL("../04_internal_engine/src/viewer/atmosphere.js", import.meta.url), "utf8");
  assert.match(atmo, /0\.34 \* \(1 - t/, "puff alpha raised from 0.16");
  assert.match(atmo, /DATA_MODEL\.smokeScale/, "viewer applies the pure scale");
  assert.match(atmo, /smokeReducedMotion \? 0\.35/, "reduced motion still gets scaled static smoke");
});

test("smokeScale arithmetic: portrait rd 390 reads, close-up stays thin", () => {
  const m = loadModel();
  // Worst case over the animation cycle for a house column (h 3.0,
  // base opacity 0.88) at the portrait default distance.
  for (let cycle = 0; cycle < 1; cycle += 0.05) {
    const sc = m.smokeScale(390, 3.0, cycle, 0.88);
    assert.ok(sc.h >= 4, "height " + sc.h + " cycle " + cycle);
    assert.ok(sc.w >= 2, "width " + sc.w + " cycle " + cycle);
    assert.ok(sc.opacity >= 0.5, "opacity " + sc.opacity);
  }
  const near = m.smokeScale(60, 3.0, 0.35, 0.88);
  assert.ok(near.h < 3.2 && near.w < 1.9, "thin at close-up " + JSON.stringify(near));
  const far = m.smokeScale(10000, 3.8, 0.35, 0.95);
  assert.ok(far.h < 8, "compensation capped " + far.h);
});
