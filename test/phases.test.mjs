import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => JSON.parse(readFileSync(new URL("../" + p, import.meta.url), "utf8"));
const kb = read("02_knowledge_base/assur-knowledge-base.json");
const chrono = read("02_knowledge_base/chronology.json");
const phases = read("02_knowledge_base/phases.json");

test("Every monument has phases inside its era span, in order", () => {
  assert.deepEqual(
    Object.keys(phases.monuments).sort(),
    kb.monuments.map((m) => m.id).sort(),
  );
  let total = 0;
  for (const [id, list] of Object.entries(phases.monuments)) {
    assert.ok(list.length >= 1, id);
    const span = chrono.monuments[id];
    let last = -1;
    for (const ph of list) {
      total++;
      assert.ok(ph.era >= span.from && ph.era <= span.to, id);
      assert.ok(ph.era >= last, id + " phases out of order");
      last = ph.era;
      assert.ok(ph.event_ar && ph.label_ar, id);
    }
  }
  assert.ok(total >= 40, "expected a real phase record, got " + total);
});

test("Founding phases exist for the dated foundations", () => {
  const founding = (id) =>
    phases.monuments[id].some((p) => /تأسيس/.test(p.event_ar));
  for (const id of ["ashur", "zig", "ish", "tab", "aki", "mushlalu_gate"])
    assert.ok(founding(id), id);
  // Tabira gate renewal is a distinct later phase.
  assert.ok(phases.monuments.tab.some((p) => p.event_ar === "تجديد" && p.era === 3));
});
