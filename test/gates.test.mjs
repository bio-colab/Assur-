import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { project } from "../04_internal_engine/data.mjs";
const read = (name) =>
  JSON.parse(readFileSync(new URL("../02_knowledge_base/" + name + ".json", import.meta.url)));
const kb = read("assur-knowledge-base"),
  data = project(kb),
  { nord } = read("registration");
test("Portal centers reproduce the manually selected ASSUR-NORD pixels", () => {
  const measured = data.GATE_OPENINGS.filter((p) => p.nord);
  assert.equal(measured.length, 4);
  for (const p of measured) {
    const errors = nord.map(([a, b, c], i) => 10 * (a * p.x + b * p.z) + c - p.nord[i]);
    assert.ok(Math.hypot(...errors) < 0.06, p.id);
  }
});
test("Western centerline crosses both openings and inner curtain reaches the quay", () => {
  const [p, q] = data.GATE_OPENINGS.filter((p) => p.id === "west_gate");
  const a = (p.rot * Math.PI) / 180;
  assert.ok(Math.abs((q.x - p.x) * Math.cos(a) + (q.z - p.z) * Math.sin(a)) < 0.001);
  assert.ok((q.x - p.x) * Math.sin(a) - (q.z - p.z) * Math.cos(a) > 4);
  const [x, z] = data.INNER_WALL.at(-1);
  assert.ok(
    data.QUAY_WALL.some(([u, v], i, path) => {
      if (!i) return false;
      const [a, b] = path[i - 1],
        t = (z - b) / (v - b);
      return t >= 0 && t <= 1 && Math.abs(a + t * (u - a) - x) < 0.01;
    }),
  );
  assert.equal(data.GATE_OPENINGS.find((p) => p.id === "tab").span, 0.45);
});
test("Reject a zero bastion step or a portal assigned to another wall", () => {
  const k = structuredClone(kb);
  k.fortifications_and_infrastructure.outer_wall_salhu.bastion_spacing_m = 0;
  assert.throws(() => project(k), /bastion_spacing/);
  const t = structuredClone(kb);
  t.monuments.find((m) => m.id === "west_gate").geometry_and_orientation.portals[1].wall = "inner";
  assert.throws(() => project(t), /portals/);
});
