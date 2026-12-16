import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, cpSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const fabric = JSON.parse(read("02_knowledge_base/fabric.json"));
const kb = JSON.parse(read("02_knowledge_base/assur-knowledge-base.json"));
const chrono = JSON.parse(read("02_knowledge_base/chronology.json"));

function inPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

test("fabric declares itself a probability density model, not documented houses", () => {
  assert.match(fabric.status_ar, /نموذج كثافة احتمالي/);
  assert.match(fabric.status_ar, /ليس بيوتاً موثقة/);
});

test("fabric regeneration is deterministic and byte-identical", () => {
  const dir = mkdtempSync(join(tmpdir(), "assur-fabric-"));
  try {
    cpSync(new URL("../02_knowledge_base", import.meta.url), dir, { recursive: true });
    execFileSync("node", [join(dir, "make-fabric.mjs")]);
    assert.equal(readFileSync(join(dir, "fabric.json"), "utf8"),
      read("02_knowledge_base/fabric.json"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("every zone and block basis references existing records, eras within anchor spans", () => {
  const ids = new Set(kb.monuments.map((m) => m.id));
  for (const z of fabric.zones) {
    assert.ok(z.basis.length >= 1, z.id);
    for (const id of z.basis) {
      assert.ok(ids.has(id), id);
      const span = chrono.monuments[id];
      assert.ok(z.era_from >= span.from && z.era_to <= span.to,
        `${z.id} era outside ${id} span`);
    }
  }
  const zoneIds = new Set(fabric.zones.map((z) => z.id));
  for (const b of fabric.blocks) {
    assert.ok(zoneIds.has(b.zone), b.zone);
    for (const id of b.basis) assert.ok(ids.has(id), id);
  }
});

test("blocks stay inside declared zones and declared size/height bounds", () => {
  assert.ok(fabric.blocks.length >= 100 && fabric.blocks.length <= 2000);
  const zones = new Map(fabric.zones.map((z) => [z.id, z]));
  for (const b of fabric.blocks) {
    const z = zones.get(b.zone);
    if (z.poly) assert.ok(inPoly(b.x, b.z, z.poly), `${b.zone} block outside polygon`);
    else assert.ok(Math.hypot(b.x - z.centre[0], b.z - z.centre[1]) <= z.radius);
    assert.ok(b.w >= 0.9 && b.w <= 1.8 && b.d >= 0.8 && b.d <= 1.5);
    assert.ok(b.h >= 0.35 && b.h <= 0.75, "height 3.5-7.5 m");
    assert.ok([1, 2].includes(b.storeys));
  }
});

test("no block inside any monument footprint plus 8 m margin", () => {
  for (const b of fabric.blocks) {
    for (const m of kb.monuments) {
      const dx = b.x - m.coordinates_engine_1u_10m.x;
      const dz = b.z - m.coordinates_engine_1u_10m.z;
      const rot = (-m.geometry_and_orientation.azimuth_deg * Math.PI) / 180;
      const lx = dx * Math.cos(-rot) - dz * Math.sin(-rot);
      const lz = dx * Math.sin(-rot) + dz * Math.cos(-rot);
      assert.ok(
        !(Math.abs(lx) < m.dimensions_meters.width_m / 20 + 0.8 &&
          Math.abs(lz) < m.dimensions_meters.depth_m / 20 + 0.8),
        `block in ${m.id} footprint`,
      );
    }
  }
});

test("inner-city zones stay inside the inner wall; south is inhabited (1.29)", () => {
  const f = kb.fortifications_and_infrastructure;
  const enclosure = [
    ...f.inner_wall_duru_rabiu.vertices_engine_1u_10m,
    [56, 0], [45, -20],
    ...[...f.northern_cliff_wall.vertices_engine_1u_10m].reverse(),
  ];
  const zones = new Map(fabric.zones.map((z) => [z.id, z]));
  for (const b of fabric.blocks) {
    if (zones.get(b.zone).inside_inner_wall)
      assert.ok(inPoly(b.x, b.z, enclosure), `${b.zone} block outside inner wall at ${b.x},${b.z}`);
  }
  // Southern inner city (z>30, not New Town) populated, was near-empty.
  const south = fabric.blocks.filter((b) => b.z > 30 && b.zone !== "new_town");
  assert.ok(south.length >= 20, "south inner blocks " + south.length);
  // New Town legitimately outside inner wall, anchored to its records.
  assert.ok(!zones.get("new_town").inside_inner_wall);
});
