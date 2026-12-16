import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { Script, createContext } from "node:vm";
import { validateSchema } from "../04_internal_engine/src/schema/schema.mjs";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const kb = JSON.parse(read("02_knowledge_base/assur-knowledge-base.json"));
const schema = JSON.parse(read("02_knowledge_base/assur-knowledge-base.schema.json"));

test("Record text is escaped as text, never markup", () => {
  const scene = read("04_internal_engine/src/viewer/scene.js");
  const helpers = scene.slice(0, scene.indexOf("const BLOCK_PALETTE"));
  const context = createContext({ URL });
  new Script(helpers + "\nglobalThis.__esc = esc; globalThis.__safeUrl = safeUrl;").runInContext(context);
  assert.equal(
    context.__esc('<img src=x onerror="alert(1)">'),
    "&lt;img src=x onerror=&quot;alert(1)&quot;&gt;",
  );
  assert.equal(context.__esc("آشور & دجلة"), "آشور &amp; دجلة");
  assert.equal(context.__safeUrl("javascript:alert(1)"), null);
  assert.equal(context.__safeUrl("data:text/html,<script>1</script>"), null);
  assert.equal(context.__safeUrl("https://example.org/assur"), "https://example.org/assur");
});

test("No source file inserts record fields into innerHTML unescaped", () => {
  const dir = new URL("../04_internal_engine/src/", import.meta.url);
  for (const name of readdirSync(dir, { recursive: true })) {
    if (!name.endsWith(".js")) continue;
    const src = read("04_internal_engine/src/" + name);
    assert.doesNotMatch(src, /insertAdjacentHTML|outerHTML|document\.write/, name);
    // Bare record-field interpolation: + o.field + / + g.field + where the
    // field is not wrapped in esc(...) and is not a known internal constant.
    const bare = [...src.matchAll(/\+\s*([og])\.(\w+)\s*\+/g)]
      .map((m) => m[0])
      .filter((hit) => !/\.(rot|urls|h|w|d|x|z)\b/.test(hit)); // numeric geometry fields
    assert.deepEqual(bare, [], name + ": " + bare.join(" "));
  }
});

test("Knowledge base satisfies its JSON Schema", () => {
  assert.equal(validateSchema(kb, schema), true);
});

test("Schema rejects corrupted records with a located error", () => {
  const cases = [
    [(k) => (k.monuments[0].confidence_level = "certain"), /confidence_level/],
    [(k) => (k.monuments[0].dimensions_meters.width_m = -5), /width_m/],
    [(k) => (k.monuments[0].source_urls = ["javascript:alert(1)"]), /source_urls/],
    [(k) => delete k.monuments[0].name_ar, /name_ar/],
    [(k) => (k.sources_registry[0].id = "XX-1"), /sources_registry\[0\]\.id/],
    [(k) => (k.monuments[0].geometry_and_orientation.azimuth_deg = 999), /azimuth_deg/],
  ];
  for (const [mutate, pattern] of cases) {
    const copy = structuredClone(kb);
    mutate(copy);
    assert.throws(() => validateSchema(copy, schema), pattern);
  }
});

test("Schema validator refuses keywords it does not implement", () => {
  assert.throws(
    () => validateSchema({}, { type: "object", additionalProperties: false }),
    /unsupported keyword additionalProperties/,
  );
});
