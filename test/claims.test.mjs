import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => JSON.parse(readFileSync(new URL("../" + p, import.meta.url), "utf8"));
const kb = read("02_knowledge_base/assur-knowledge-base.json");
const claims = read("02_knowledge_base/claims.json");

test("Every monument carries five sourced claims", () => {
  const registry = new Set(kb.sources_registry.map((s) => s.id));
  assert.deepEqual(
    Object.keys(claims.monuments).sort(),
    kb.monuments.map((m) => m.id).sort(),
  );
  let total = 0;
  for (const [id, list] of Object.entries(claims.monuments)) {
    assert.equal(list.length, 5, id);
    for (const claim of list) {
      total++;
      assert.ok(["documented", "estimated", "inferred"].includes(claim.basis));
      assert.ok(claim.source_ids.length >= 1, id + " " + claim.kind_ar);
      for (const sid of claim.source_ids) assert.ok(registry.has(sid), sid);
    }
  }
  assert.equal(total, 130);
});

test("No monument URL is left unregistered", () => {
  const urls = new Set(kb.sources_registry.map((s) => s.url));
  for (const m of kb.monuments)
    for (const u of m.source_urls) assert.ok(urls.has(u), m.id + " " + u);
  assert.equal(kb.sources_registry.length, 47); // +SRC-44..47 finds/texts externals
});

test("Heights are honestly labelled inferred, except the ziggurat", () => {
  for (const [id, list] of Object.entries(claims.monuments)) {
    const height = list.find((c) => c.kind_ar === "الارتفاع المعروض");
    assert.equal(height.basis, id === "zig" ? "documented" : "inferred", id);
  }
});
