import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { project } from "../04_internal_engine/data.mjs";
import { validate, overlap } from "../04_internal_engine/validate.mjs";
const read = (name) => readFileSync(new URL("../" + name, import.meta.url), "utf8");
const kb = JSON.parse(read("02_knowledge_base/assur-knowledge-base.json"));
test("Web output matches the complete data projection", () => {
  const html = read("01_map_3d/assur-3d-map-verified.html");
  const data = JSON.parse(html.split("const DATA = ")[1].split(";\n")[0]);
  assert.deepEqual(data, project(kb));
  assert.equal(data.MONUMENTS.length, kb.monuments.length);
  assert.equal(data.GEOGRAPHY.length, kb.geography_and_topography.fixed_features.length);
  assert.ok(html.includes('<span class="atlas-count">' + (data.MONUMENTS.length + data.GEOGRAPHY.length) + "</span>"));
  assert.doesNotMatch(html, /<script src="https?:|__INJECT_|\{\{[A-Z_]+\}\}/);
});
test("SAT permits contact and detects penetration", () => {
  const square = (x) => [
    [x, 0],
    [x + 1, 0],
    [x + 1, 1],
    [x, 1],
  ];
  assert.equal(overlap(square(0), square(1)), false);
  assert.equal(overlap(square(0), square(0.9)), true);
});
for (const [label, pattern, mutate] of [
  ["duplicate IDs", /duplicate/, (k) => (k.monuments[1].id = k.monuments[0].id)],
  ["invalid grid", /grid/, (k) => (k.monuments[0].andrae_grid = "j9")],
  ["zero dimension", /width_m/, (k) => (k.monuments[0].dimensions_meters.width_m = 0)],
  ["missing source", /sources/, (k) => (k.monuments[0].source_urls = [])],
  [
    "missing material",
    /material/,
    (k) => (k.monuments[0].architecture_and_materials.primary_block = "missing"),
  ],
  [
    "invalid coordinates",
    /coordinates/,
    (k) => (k.geography_and_topography.fixed_features[0].coordinates_engine_1u_10m.x = null),
  ],
  [
    "invalid wall",
    /outer_wall/,
    (k) => (k.fortifications_and_infrastructure.outer_wall_salhu.vertices_engine_1u_10m = []),
  ],
  ["stack cycle", /stacked_on/, (k) => (k.monuments[0].stacked_on = k.monuments[0].id)],
  [
    "unapproved collision",
    /REV-07/,
    (k) => delete k.monuments.find((m) => m.id === "west_residential_terrace").stacked_on,
  ],
])
  test("Reject " + label, () => {
    const k = structuredClone(kb);
    mutate(k);
    assert.throws(() => validate(k), pattern);
  });
