import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
const read = (name) =>
  JSON.parse(readFileSync(new URL("../02_knowledge_base/" + name + ".json", import.meta.url)));
const kb = read("assur-knowledge-base"),
  reg = read("registration"),
  plan = read("historical-plan");
const f = kb.fortifications_and_infrastructure;
const after = f.outer_wall_salhu.vertices_engine_1u_10m.slice(-reg.bounds.length);
const before = kb.changelog.find((v) => v.version === "1.9.0").previous_south_outer;
function inverse([u, v], [[a, b, c], [d, e, f]]) {
  const det = a * e - b * d;
  return [((u - c) * e - (v - f) * b) / det, ((v - f) * a - (u - c) * d) / det];
}
function distance([x, z], path) {
  return Math.min(
    ...path.slice(1).map(([u, v], i) => {
      const [a, b] = path[i].map((n) => n * 10),
        dx = 10 * u - a,
        dz = 10 * v - b;
      const t = Math.min(1, Math.max(0, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz)));
      return Math.hypot(x - a - t * dx, z - b - t * dz);
    }),
  );
}
const rms = (a) => Math.sqrt(a.reduce((s, x) => s + x * x, 0) / a.length);
test("South wall meets quay and follows measured line between vertices", () => {
  assert.deepEqual(after.at(-1), f.stone_quay_wall.vertices_engine_1u_10m.at(-1));
  reg.bounds.forEach((p, i) =>
    assert.ok(Math.hypot(...inverse(p, reg.abb).map((n, j) => n - 10 * after[i][j])) < 0.08),
  );
  const checks = reg.samples
    .filter((p) => !reg.bounds.some((b) => b[1] === p[1]))
    .map((p) => inverse(p, reg.abb));
  const scores = [before, after].map((path) => rms(checks.map((p) => distance(p, path))));
  console.log("South wall, sections and RMS in metres", checks.length, scores);
  assert.equal(checks.length, 11);
  assert.ok(scores[1] < scores[0]);
});
test("Map controls, withheld symbols and historical references", () => {
  for (const control of [true, false]) {
    const rows = reg.residuals.filter((r) => r.control === control);
    assert.equal(rows.length, control ? 9 : 6);
    const errors = rows.map(({ id }) => {
      const p = inverse(reg.anchors[id], reg.color);
      const { x, z } = kb.monuments.find((m) => m.id === id).coordinates_engine_1u_10m;
      return Math.hypot(p[0] - 10 * x, p[1] - 10 * z);
    });
    assert.ok(Math.abs(rms(errors) - (control ? reg.controlRMS : reg.checkRMS)) < 0.01);
  }
  for (const id of [...plan.omit, ...Object.keys(plan.plans)])
    assert.ok(kb.monuments.some((o) => o.id === id));
  for (const [id, o] of Object.entries(plan.plans))
    assert.ok(!plan.omit.includes(id) && (o.fixed || reg.anchors[id]));
});

test("Interior plans have valid openings and no crossings between distinct centerlines", () => {
  const edges = [];
  let count = 0;
  for (const [id, p] of Object.entries(plan.plans)) {
    if (p.source !== "nord") continue;
    for (const [i, j, t, width] of p.doors) {
      const path = p.paths[i];
      assert.ok(path[j + 1] && t > 0 && t < 1 && width > 0, id);
      count++;
    }
    for (const path of p.paths)
      for (let j = 1; j < path.length; j++) {
        const a = path[j - 1],
          b = path[j];
        assert.ok([...a, ...b].every(Number.isFinite));
        assert.notDeepEqual(a, b);
        edges.push({ id, a, b });
      }
  }
  assert.equal(count, 41);
  const side = ([x, y], [u, v], [a, b]) => (u - x) * (b - y) - (v - y) * (a - x);
  for (const [i, p] of edges.entries())
    for (const q of edges.slice(i + 1)) {
      if (p.id === q.id) continue;
      assert.ok(
        side(p.a, p.b, q.a) * side(p.a, p.b, q.b) >= 0 || side(q.a, q.b, p.a) * side(q.a, q.b, p.b) >= 0,
        p.id + " / " + q.id,
      );
    }
});
