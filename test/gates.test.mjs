import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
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
test("Street edge stones never block a gate portal (CI checkPortals geometry)", () => {
  // Regression 1.29.4: the Mushlalu landing path starts at the gate
  // centre, so its east edge stones fell inside the passage
  // (across 0.156/0.174 < span/2 0.25) with tops exactly at the
  // portal-ray height, and the browser portal ray hit one at
  // lateral 0.225. Placement is pure loader geometry; this test
  // owns it locally so the failure cannot be CI-only again.
  const readText = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
  const kbJson = (n) => JSON.parse(readText("02_knowledge_base/" + n));
  const ctx = vm.createContext({
    CHRONO: kbJson("chronology.json"), CLAIMS: kbJson("claims.json"),
    FINDS: kbJson("finds.json"), INSCRIPTIONS: kbJson("inscriptions.json"),
    FABRIC: kbJson("fabric.json"), CITY: kbJson("city.json"),
    GEOREF: kbJson("georeference.json"), PHASES: kbJson("phases.json"),
  });
  vm.runInContext(readText("04_internal_engine/src/data/loader.js"), ctx);
  const model = vm.runInContext("DATA_MODEL", ctx);
  const portals = data.GATE_OPENINGS;
  assert.ok(portals.every((p) => p.d > 0 && p.span > 0), "portals carry depth and span");
  const frame = (p, x, z) => {
    const a = (p.rot * Math.PI) / 180, dx = x - p.x, dz = z - p.z;
    return [dx * Math.sin(a) - dz * Math.cos(a), dx * Math.cos(a) + dz * Math.sin(a)];
  };
  const removed = {};
  for (const el of kbJson("city.json").elements.filter((e) => e.kind === "street")) {
    const all = model.streetEdgeStones(el, []);
    const placed = model.streetEdgeStones(el, portals);
    removed[el.id] = all.length - placed.length;
    assert.ok(placed.length > 0, el.id + " keeps its edge stones");
    for (const s of placed)
      for (const p of portals) {
        const [along, across] = frame(p, s.x, s.z);
        assert.ok(
          Math.abs(along) > p.d / 2 + 0.25 || Math.abs(across) > p.span / 2 + 0.25,
          `${el.id} stone at ${s.x},${s.z} inside ${p.id} clearance along=${along} across=${across}`,
        );
      }
  }
  // The regression stones really existed and are the ones removed.
  assert.ok(removed.mushlalu_landing >= 2, JSON.stringify(removed));
  // Drift guard: the viewer must use this pure placement.
  assert.match(readText("04_internal_engine/src/viewer/city.js"),
    /DATA_MODEL\.streetEdgeStones\(el, GATE_OPENINGS\)/);
});
