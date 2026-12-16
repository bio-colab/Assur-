import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => JSON.parse(readFileSync(new URL("../" + p, import.meta.url), "utf8"));
const kb = read("02_knowledge_base/assur-knowledge-base.json");
const chrono = read("02_knowledge_base/chronology.json");

test("Every monument has a valid era span derived from its record", () => {
  assert.equal(chrono.eras.length, 7);
  assert.deepEqual(
    Object.keys(chrono.monuments).sort(),
    kb.monuments.map((m) => m.id).sort(),
  );
  for (const [id, span] of Object.entries(chrono.monuments)) {
    assert.ok(Number.isInteger(span.from) && Number.isInteger(span.to), id);
    assert.ok(span.from >= 0 && span.from <= span.to && span.to < chrono.eras.length, id);
  }
});

test("Era populations match the dated records", () => {
  const count = (era) =>
    Object.values(chrono.monuments).filter((s) => era >= s.from && era <= s.to).length;
  // Early Dynastic: Ashur temple, Ishtar temple only.
  assert.equal(count(0), 2);
  // Empire era is the fullest ancient city; excavation era is sparse.
  assert.ok(count(4) > count(2) && count(2) > count(0));
  assert.equal(count(6), 2); // Andrae house + Dittmann sounding
  // Nothing ancient leaks into the excavation era and vice versa.
  assert.equal(chrono.monuments.and.from, 6);
  assert.ok(chrono.monuments.ashur.to < 5);
});

test("Built map carries the time slider and certainty mode", () => {
  const html = readFileSync(
    new URL("../01_map_3d/assur-3d-map-verified.html", import.meta.url),
    "utf8",
  );
  for (const marker of ["era-range", "era-label", "btn-certainty", "certainty-legend", "CHRONO"])
    assert.ok(html.includes(marker), marker);
});
