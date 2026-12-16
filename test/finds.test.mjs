import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const finds = JSON.parse(read("02_knowledge_base/finds.json"));
const kb = JSON.parse(read("02_knowledge_base/assur-knowledge-base.json"));
const recordIds = new Set(kb.monuments.map((m) => m.id));
const registryIds = new Set(kb.sources_registry.map((s) => s.id));
const ALLOW_HOSTS = new Set([
  "cdli.earth",
  "oracc.ub.uni-muenchen.de",
  "oracc.museum.upenn.edu",
]);

test("finds declares record-only epistemics", () => {
  assert.match(finds.note_ar, /سجل المعلم نفسه/);
  assert.match(finds.note_ar, /غيابه صدق/);
});

test("every finds entry references a real monument and registered sources", () => {
  assert.ok(finds.entries.length >= 10);
  for (const e of finds.entries) {
    assert.ok(recordIds.has(e.monument_id), e.monument_id);
    assert.ok(e.kind_ar && e.summary_ar, e.monument_id);
    assert.ok(e.source_ids.length >= 1, e.monument_id);
    for (const id of e.source_ids) assert.ok(registryIds.has(id), id);
  }
});

test("finds links are http(s) and host-allowlisted", () => {
  for (const e of finds.entries)
    for (const link of e.links || []) {
      const url = new URL(link.url);
      assert.ok(url.protocol === "https:" || url.protocol === "http:", link.url);
      assert.ok(ALLOW_HOSTS.has(url.hostname), url.hostname);
    }
});

test("N4 library entry exists with record count and honest CDLI scope", () => {
  const n4 = finds.entries.filter((e) => e.monument_id === "n4");
  assert.equal(n4.length, 1);
  assert.equal(n4[0].count, 1242);
  assert.match(n4[0].summary_ar, /KAR 44/);
  assert.match(n4[0].summary_ar, /لا يضم بالضرورة الألواح كلها/);
  assert.ok(
    n4[0].links.some((l) => l.url === "https://cdli.earth/search?archive=%2FAssur+N4%2F"),
  );
});

test("no finds entry where the record documents none; counts only as recorded", () => {
  // sin (Sin-Shamash temple) record documents no finds or texts.
  assert.ok(!finds.entries.some((e) => e.monument_id === "sin"));
  assert.ok(!finds.entries.some((e) => e.monument_id === "zig"));
  const counted = finds.entries.filter((e) => e.count !== undefined);
  assert.deepEqual(
    counted.map((e) => [e.monument_id, e.count]).sort(),
    [
      ["n4", 1242],
      ["nt1_tomb", 3],
      ["stela", 140],
    ],
  );
  for (const e of counted) assert.match(e.count_note_ar, /بحسب/);
});
