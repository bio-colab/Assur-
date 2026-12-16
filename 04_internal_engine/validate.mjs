export const gates = ["tab", "west_gate", "tigris_gate", "south_inner_gate", "mushlalu_gate"];
export const grading = ["aki", "and"];
const confidence = [
  "verified_excavation",
  "verified_satellite_and_field",
  "reconstructed_andrae",
  "provisional_needs_review",
];
const walls = {
  outer_wall_salhu: 0.45,
  inner_wall_duru_rabiu: 0.72,
  northern_cliff_wall: 0.45,
  stone_quay_wall: 0,
  outer_rock_cut_moat: 0,
};
const numeric = Number.isFinite;
function check(ok, message) {
  if (!ok) throw new Error(message);
}
function inGrid(label, x, z) {
  const match = /^([a-z])(\d+)(?:\s*[-–—]\s*([a-z])(\d+))?(?:\s*\(.*\))?$/.exec(label?.trim());
  if (!match) return false;
  const [, a, b, c = a, d = b] = match;
  const columns = "yzabcdefghiklmn";
  const left = columns.indexOf(a),
    right = columns.indexOf(c);
  if (Math.min(left, right) < 0 || Math.min(b, d) < 1 || Math.max(b, d) > 12) return false;
  // Original review tolerance in engine units.
  const within = (value, i, j) =>
    value >= 10 * Math.min(i, j) - 3.5 && value <= 10 * Math.max(i, j) + 13.5;
  return within(x + 70, left, right) && within(z + 60, b - 1, d - 1);
}
// Separating axis theorem. Touching edges are allowed.
export function overlap(a, b) {
  for (const poly of [a, b]) {
    for (const [i, [x, z]] of poly.entries()) {
      const [u, v] = poly[(i + 1) % poly.length];
      const project = (points) => points.map(([px, pz]) => px * (z - v) + pz * (u - x));
      const p = project(a),
        q = project(b);
      if (Math.max(...p) <= Math.min(...q) + 1e-6 || Math.max(...q) <= Math.min(...p) + 1e-6)
        return false;
    }
  }
  return true;
}
function footprint(m) {
  const { x, z } = m.coordinates_engine_1u_10m;
  const angle = (-m.geometry_and_orientation.azimuth_deg * Math.PI) / 180;
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  const w = m.dimensions_meters.width_m / 20 + (m.id === "ashur" ? 1.2 : 0),
    d = m.dimensions_meters.depth_m / 20;
  return [
    [-w, -d],
    [w, -d],
    [w, d],
    [-w, d],
  ].map(([u, v]) => [x + u * cos + v * sin, z - u * sin + v * cos]);
}
export function validate(k) {
  check(
    k.site_metadata?.coordinate_and_grid_system?.scale_meters_per_unit === 10,
    "scale must be 10 m/unit",
  );
  const ms = k.monuments,
    geo = k.geography_and_topography?.fixed_features,
    f = k.fortifications_and_infrastructure;
  check(Array.isArray(ms) && ms.length >= 16, "monuments missing");
  check(Array.isArray(geo) && geo.length >= 8, "fixed_features missing");
  const ids = new Set();
  for (const item of [...ms, ...geo]) {
    const id = item?.id;
    check(
      typeof id === "string" && /^[a-z][a-z0-9_]*$/.test(id) && !ids.has(id),
      "Invalid or duplicate id: " + id,
    );
    ids.add(id);
    const pos = item.coordinates_engine_1u_10m;
    check(numeric(pos?.x) && numeric(pos?.z), id + " coordinates");
    check(confidence.includes(item.confidence_level), id + " confidence");
    check(
      Array.isArray(item.source_urls) &&
        item.source_urls.length &&
        item.source_urls.every((s) => typeof s === "string" && s.trim()),
      id + " sources",
    );
    check(item.name_ar && item.code, id + " name/code");
  }
  const index = new Map(ms.map((m) => [m.id, m]));
  for (const id of [...gates, ...grading]) check(index.has(id), "Missing " + id);
  for (const m of ms) {
    const {
      id,
      geometry_and_orientation: g,
      coordinates_engine_1u_10m: { x, z },
    } = m;
    check(inGrid(m.andrae_grid, x, z), id + " grid " + m.andrae_grid);
    for (const key of ["width_m", "depth_m", "height_m"]) {
      const value = m.dimensions_meters?.[key];
      check(numeric(value) && value > 0, id + " " + key);
    }
    check(
      numeric(g?.azimuth_deg) &&
        Math.abs(g.azimuth_deg) <= 180 &&
        g.plan_shape_ar &&
        g.facing_direction_ar,
      id + " orientation",
    );
    check(
      Object.hasOwn(k.materials_and_blocks ?? {}, m.architecture_and_materials?.primary_block),
      id + " material",
    );
    const parents = new Set([id]);
    for (let p = m.stacked_on; p; p = index.get(p).stacked_on) {
      check(index.has(p) && !parents.has(p), id + " stacked_on");
      parents.add(p);
    }
  }
  for (const id of gates) {
    const g = index.get(id).geometry_and_orientation;
    const expected = {
      tab: ["junction"],
      west_gate: ["inner", "outer"],
      south_inner_gate: ["inner"],
      tigris_gate: ["inner"],
      mushlalu_gate: ["north"],
    }[id];
    check(
      numeric(g.passage_width_m) &&
        g.passage_width_m > 0 &&
        g.passage_width_m < index.get(id).dimensions_meters.width_m,
      id + " passage",
    );
    check(
      g.portals?.length === expected.length &&
        g.portals.every((p, i) => p.wall === expected[i] && numeric(p.x) && numeric(p.z)),
      id + " portals",
    );
  }
  const boxes = ms.map(footprint);
  for (const [i, a] of ms.entries())
    for (let j = 0; j < i; j++) {
      const b = ms[j];
      if (a.stacked_on !== b.id && b.stacked_on !== a.id)
        check(!overlap(boxes[i], boxes[j]), "REV-07 " + a.id + " / " + b.id);
    }
  for (const key of ["promontory_polygon_meters", "northern_terrace_polygon_meters"]) {
    const points = f?.[key];
    check(
      Array.isArray(points) &&
        points.length >= 3 &&
        points.every((p) => numeric(p?.x_m) && numeric(p?.z_m)),
      key,
    );
  }
  for (const [key, width] of Object.entries(walls)) {
    const path = f?.[key]?.vertices_engine_1u_10m;
    check(
      Array.isArray(path) &&
        path.length >= 2 &&
        path.every((p) => Array.isArray(p) && p.length === 2 && p.every(numeric)),
      key,
    );
    if (!width) continue;
    for (const field of [
      "thickness_m",
      "height_reconstructed_m",
      ...(key === "northern_cliff_wall" ? [] : ["bastion_spacing_m"]),
    ]) {
      check(numeric(f[key][field]) && f[key][field] > 0, key + " " + field);
    }
    for (let i = 1; i < path.length; i++) {
      const [x, z] = path[i - 1],
        [u, v] = path[i],
        len = Math.hypot(u - x, v - z);
      check(len > 0, key + " zero length segment " + i);
      const dx = ((z - v) * width) / (2 * len),
        dz = ((u - x) * width) / (2 * len);
      const wall = [
        [x + dx, z + dz],
        [u + dx, v + dz],
        [u - dx, v - dz],
        [x - dx, z - dz],
      ];
      ms.forEach(({ id }, j) => {
        if (!gates.includes(id)) check(!overlap(wall, boxes[j]), "REV-07 " + id + " / " + key + " " + i);
      });
    }
  }
}
