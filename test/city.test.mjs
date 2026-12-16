import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, cpSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const city = JSON.parse(read("02_knowledge_base/city.json"));
const kb = JSON.parse(read("02_knowledge_base/assur-knowledge-base.json"));
const chrono = JSON.parse(read("02_knowledge_base/chronology.json"));

test("city layer declares itself anchored model, not excavated remains", () => {
  assert.match(city.status_ar, /نموذجية مرسّخة بسجلات/);
  assert.match(city.status_ar, /لا بقايا منقّبة/);
  assert.match(city.omitted_ar, /لا مقبرة عامة/);
  for (const el of city.elements) assert.match(el.basis_ar, /نموذج|معلن/, el.id);
});

test("city regeneration is deterministic and byte-identical", () => {
  const dir = mkdtempSync(join(tmpdir(), "assur-city-"));
  try {
    cpSync(new URL("../02_knowledge_base", import.meta.url), dir, { recursive: true });
    execFileSync("node", [join(dir, "make-city.mjs")]);
    assert.equal(readFileSync(join(dir, "city.json"), "utf8"),
      read("02_knowledge_base/city.json"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("every element anchored to existing records, era within monument anchors", () => {
  const recordIds = new Set(kb.monuments.map((m) => m.id));
  const geoIds = new Set(kb.geography_and_topography.fixed_features.map((f) => f.id));
  const ids = new Set();
  for (const el of city.elements) {
    assert.ok(!ids.has(el.id), "duplicate " + el.id);
    ids.add(el.id);
    assert.ok(el.basis.length >= 1, el.id);
    assert.ok(el.era_from <= el.era_to, el.id);
    for (const id of el.basis) {
      assert.ok(recordIds.has(id) || geoIds.has(id), el.id + " basis " + id);
      if (recordIds.has(id)) {
        const span = chrono.monuments[id];
        assert.ok(el.era_from >= span.from && el.era_to <= span.to,
          `${el.id} era outside ${id} span`);
      }
    }
  }
  // The step's named pieces exist with their documented anchors.
  const byId = new Map(city.elements.map((e) => [e.id, e]));
  assert.deepEqual(byId.get("processional_street").basis, ["tab", "aki"]);
  assert.equal(byId.get("processional_street").era_from, 4);
  assert.ok(byId.get("harbour_quay").basis.includes("prinzen_palast"));
  assert.ok(byId.get("river_ships").items.length >= 3);
  assert.ok(byId.get("east_canal").basis.includes("geo_east_plain"));
  assert.ok(byId.get("west_terrace_burials").basis.includes("west_residential_terrace"));
  assert.ok(byId.get("nt1_burial_ground").basis.includes("nt1_tomb"));
});

test("geometry inside declared bounds; street joins its documented endpoints", () => {
  const tab = kb.monuments.find((m) => m.id === "tab").coordinates_engine_1u_10m;
  const aki = kb.monuments.find((m) => m.id === "aki").coordinates_engine_1u_10m;
  for (const el of city.elements) {
    const pts = [...(el.path || []), ...(el.items || []).map((i) => [i.x, i.z])];
    assert.ok(pts.length >= 1, el.id + " has geometry");
    for (const [x, z] of pts)
      assert.ok(x >= -80 && x <= 160 && z >= -70 && z <= 110, el.id + " bounds");
    if (el.path) assert.ok(el.path.length >= 2, el.id + " path");
  }
  const street = city.elements.find((e) => e.id === "processional_street");
  assert.deepEqual(street.path[0], [tab.x, tab.z]);
  assert.deepEqual(street.path.at(-1), [aki.x, aki.z]);
  assert.equal(street.width, 0.45); // Tabira passage width 4.5 m in its record
});

test("no royal-burial public cemetery was invented from the Old Palace", () => {
  for (const el of city.elements)
    assert.ok(!el.basis.includes("old"), el.id + " must not anchor to old palace burials");
});
