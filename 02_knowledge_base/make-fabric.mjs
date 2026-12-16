// Probabilistic housing fabric generator (phase 2, step 1).
//
// EPISTEMIC STATUS: this is a DENSITY MODEL, not documented houses. No block
// below is a real excavated house and none may be cited as one. Zones are
// anchored only to existing records (documented residential areas, the
// georeferenced street plan, the New Town survey); density decays away from
// those anchors, and every monument footprint, wall line, street centreline
// and the northern sacred terrace is kept clear. Deterministic: seeded PRNG,
// rerunning produces byte-identical fabric.json.
//
// Run: node 02_knowledge_base/make-fabric.mjs
import { readFileSync, writeFileSync } from "node:fs";

const here = new URL(".", import.meta.url);
const read = (n) => JSON.parse(readFileSync(new URL(n, here), "utf8"));
const kb = read("assur-knowledge-base.json");
const chrono = read("chronology.json");
const plan = read("historical-plan.json");
const reg = read("registration.json");

// --- seeded PRNG (mulberry32) ---------------------------------------------
let seed = 0xa55a2026;
const rnd = () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const between = (a, b) => a + rnd() * (b - a);
const round2 = (n) => Number(n.toFixed(2));

// --- geometry helpers (engine units, 1u = 10 m) ----------------------------
const distSeg = (px, pz, [ax, az], [bx, bz]) => {
  const dx = bx - ax, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
};
const distPolyline = (px, pz, pts) =>
  Math.min(...pts.slice(1).map((p, i) => distSeg(px, pz, pts[i], p)));
function inPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
// Pixel -> engine units, same affine inverse as src/scene.js mapPoint.
function mapPoint([u, v], [[a, b, c], [d, e, f]]) {
  const det = (a * e - b * d) * 10;
  return [((u - c) * e - (v - f) * b) / det, ((v - f) * a - (u - c) * d) / det];
}
const streets = plan.street.map((path) => path.map((p) => mapPoint(p, reg.color)));

// --- exclusions -------------------------------------------------------------
const MARGIN = 0.8; // 8 m clear around every monument footprint
const monuments = kb.monuments.map((m) => ({
  id: m.id,
  x: m.coordinates_engine_1u_10m.x,
  z: m.coordinates_engine_1u_10m.z,
  hw: m.dimensions_meters.width_m / 20 + MARGIN,
  hd: m.dimensions_meters.depth_m / 20 + MARGIN,
  rot: (-m.geometry_and_orientation.azimuth_deg * Math.PI) / 180,
}));
function hitsMonument(x, z, r) {
  return monuments.some((m) => {
    const dx = x - m.x, dz = z - m.z;
    const c = Math.cos(-m.rot), s = Math.sin(-m.rot);
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    return Math.abs(lx) < m.hw + r && Math.abs(lz) < m.hd + r;
  });
}
const f = kb.fortifications_and_infrastructure;
const wallLines = [
  f.inner_wall_duru_rabiu.vertices_engine_1u_10m,
  f.outer_wall_salhu.vertices_engine_1u_10m,
  f.northern_cliff_wall.vertices_engine_1u_10m,
];
const northTerrace = f.northern_terrace_polygon_meters.map((p) => [p.x_m / 10, p.z_m / 10]);
const promontory = f.promontory_polygon_meters.map((p) => [p.x_m / 10, p.z_m / 10]);
// Inner-city enclosure for fabric containment: inner wall (west→south→
// east) closed along the river bluff to the northern cliff wall. The
// eastern closure is an approximation of the bluff edge, declared here;
// it only bounds the density model, it is not a surveyed wall line.
// The New Town zone is exempt: it legitimately sits south of the inner
// wall inside the outer enclosure (its own records anchor it there).
const innerEnclosure = [
  ...f.inner_wall_duru_rabiu.vertices_engine_1u_10m,
  [56, 0], [45, -20],
  ...[...f.northern_cliff_wall.vertices_engine_1u_10m].reverse(),
];

function clearOfExclusions(x, z, r) {
  if (hitsMonument(x, z, r)) return false;
  if (inPoly(x, z, northTerrace)) return false; // sacred precinct terrace
  // Note: promontory polygon cuts across the New Town (its southern edge
  // follows the bluff, not the walled city), so zone polygons themselves
  // bound the fabric; walls/streets/monuments above keep it honest.
  for (const line of wallLines) if (distPolyline(x, z, line) < 1.2 + r) return false;
  for (const s of streets) if (distPolyline(x, z, s) < 0.55 + r) return false; // streets stay open
  return true;
}

// --- zones: each anchored to named records only -----------------------------
// era span = intersection/union justified per zone in basis_ar; never wider
// than the anchoring records' own chronology spans.
const span = (id) => chrono.monuments[id];
const zones = [
  {
    id: "inner_southwest",
    name_ar: "جنوب غرب المدينة الداخلية حول الشوارع الموثقة",
    basis: ["west_residential_terrace"],
    basis_ar: "كثافة تتدرج مع البعد عن محاور الشوارع المرسومة في المخطط التاريخي المسجل جغرافياً (تصوّر آشوري متأخر)، والسكن في هذا القطاع موثق بسجل المصطبة السكنية الغربية؛ يمتد النطاق جنوباً حتى السور الداخلي بكثافة أخف معلنة لأن القطاع داخل السور ولا دليل على فراغه",
    era_from: span("west_residential_terrace").from,
    era_to: 4, // street plan is late-Assyrian; do not extend into Parthian
    inside_inner_wall: true,
    poly: [[-30, 5], [4, 5], [6, 20], [4, 36], [0, 38.5], [-14, 34], [-20, 30], [-27, 25], [-29, 24]],
    orient_deg: -30,
    density: (x, z) => {
      const d = Math.min(...streets.map((s) => distPolyline(x, z, s)));
      const southFade = z > 30 ? 0.8 : 1; // declared lighter southern density
      return Math.max(z > 22 ? 0.3 : 0.1, (0.97 - d * 0.09) * southFade); // southern floor: inside-wall sector, declared lighter but inhabited
    },
  },
  {
    id: "west_terrace",
    name_ar: "حي مصطبة القصر الغربي",
    basis: ["west_residential_terrace"],
    basis_ar: "نطاق المسح المغناطيسي والتنقيب السكني الموثق في سجل الحي (هكتاران)، كثافة تتناقص من مركز السجل",
    era_from: span("west_residential_terrace").from,
    era_to: span("west_residential_terrace").to,
    inside_inner_wall: true,
    poly: null, centre: [-21, -4.08], radius: 10.5,
    orient_deg: -18, // record azimuth
    density: (x, z) => Math.max(0.15, 0.95 - Math.hypot(x + 21, z + 4.08) * 0.07),
  },
  {
    id: "east_quarter",
    name_ar: "الحي الشرقي حول البيت N4",
    basis: ["n4"],
    basis_ar: "بيت فناء آشوري حديث موثق بالتنقيب (N4) يرسّخ حياً سكنياً شرقياً؛ الكثافة تتناقص من موضعه ولا تتجاوز عصره",
    era_from: span("n4").from,
    era_to: span("n4").to,
    inside_inner_wall: true,
    poly: [[13, -1], [43, -1], [44, 18], [42, 34], [30, 37], [20, 36], [13, 20]],
    orient_deg: 8, // N4 azimuth
    density: (x, z) => Math.max(0.15, 0.95 - Math.hypot(x - 26, z - 8) * 0.035),
  },
  {
    id: "south_inner",
    name_ar: "جنوب المدينة الداخلية حول البيت الخاص في المخطط",
    basis: ["n4"],
    basis_ar: "بيت خاص مرسوم في المخطط التاريخي المسجل جغرافياً جنوب المدينة الداخلية، وسكن العصر نفسه مرسّخ بسجل N4؛ يمتد النطاق حتى السور الداخلي جنوباً بكثافة أخف معلنة",
    era_from: span("n4").from,
    era_to: span("n4").to,
    inside_inner_wall: true,
    poly: [[2, 23], [24, 23], [26, 38], [18, 40], [4, 39]],
    orient_deg: 8,
    density: (x, z) => Math.max(0.1, (0.85 - Math.hypot(x - 10.5, z - 30.5) * 0.07) * (z > 34 ? 0.85 : 1)),
  },
  {
    id: "new_town",
    name_ar: "المدينة الجديدة الجنوبية",
    basis: ["newtown", "nt1_buildings"],
    basis_ar: "نطاق المسح المغناطيسي والكهربائي لكامل المدينة الجديدة ومباني NT1 المنقبة؛ كثافة أعلى قرب NT1 ومركز المسح وتتناقص نحو الأطراف",
    era_from: span("newtown").from,
    era_to: span("newtown").to,
    poly: [[-22, 40], [29, 40], [30, 58], [27, 73], [8, 75], [-14, 70], [-22, 56]],
    orient_deg: 5, // newtown/nt1 azimuths 4-6
    density: (x, z) =>
      Math.max(0.15, 0.95 - Math.min(Math.hypot(x - 17, z - 45), Math.hypot(x - 5, z - 48) + 2) * 0.035),
  },
];

// --- placement: jittered grid in zone orientation ---------------------------
// House scale from records: N4 is 22x18 m (elite, 4 generations); NT1 building
// B ~260 m2 exposed. Ordinary houses are modelled smaller: footprint
// 9-18 x 8-15 m, height 3.5-7.5 m (one to two storeys). Declared ranges.
const placed = [];
const blocks = [];
for (const zone of zones) {
  const ang = (zone.orient_deg * Math.PI) / 180;
  const cos = Math.cos(ang), sin = Math.sin(ang);
  const bounds = zone.poly
    ? [Math.min(...zone.poly.map((p) => p[0])), Math.max(...zone.poly.map((p) => p[0])),
       Math.min(...zone.poly.map((p) => p[1])), Math.max(...zone.poly.map((p) => p[1]))]
    : [zone.centre[0] - zone.radius, zone.centre[0] + zone.radius,
       zone.centre[1] - zone.radius, zone.centre[1] + zone.radius];
  const step = 1.85; // ~20 m plot pitch incl. lanes
  for (let gx = bounds[0]; gx <= bounds[1]; gx += step) {
    for (let gz = bounds[2]; gz <= bounds[3]; gz += step) {
      // rotate grid point around zone centre-ish origin for street alignment
      const ox = (bounds[0] + bounds[1]) / 2, oz = (bounds[2] + bounds[3]) / 2;
      const lx = gx - ox, lz = gz - oz;
      const x = ox + lx * cos - lz * sin + between(-0.45, 0.45);
      const z = oz + lx * sin + lz * cos + between(-0.45, 0.45);
      if (zone.poly ? !inPoly(x, z, zone.poly)
                    : Math.hypot(x - zone.centre[0], z - zone.centre[1]) > zone.radius) continue;
      if (rnd() > zone.density(x, z)) continue;
      const w = between(0.9, 1.8), d = between(0.8, 1.5);
      const r = Math.max(w, d) / 2;
      if (zone.inside_inner_wall && !inPoly(x, z, innerEnclosure)) continue;
      if (!clearOfExclusions(x, z, r * 0.7)) continue;
      if (placed.some(([px, pz, pr]) => Math.hypot(x - px, z - pz) < pr + r + 0.1)) continue;
      const storeys = rnd() < 0.45 ? 2 : 1;
      const h = storeys === 2 ? between(5.6, 7.5) : between(3.5, 5.2);
      placed.push([x, z, r]);
      blocks.push({
        x: round2(x), z: round2(z),
        w: round2(w), d: round2(d), h: round2(h / 10),
        rot: round2(-ang + between(-0.07, 0.07)),
        storeys, zone: zone.id, basis: zone.basis,
      });
    }
  }
}

const out = {
  status_ar: "نموذج كثافة احتمالي للنسيج السكني، ليس بيوتاً موثقة: لا كتلة هنا بيت منقّب ولا يجوز الاستشهاد بموضعها",
  generator: "02_knowledge_base/make-fabric.mjs (seeded, deterministic)",
  units: "engine units, 1u = 10 m; h in units (x10 = metres)",
  declared_ranges: {
    footprint_m: "9-18 x 8-15 (أصغر من البيت النخبوي N4 ‏22x18م ومبنى NT1 B ‏~260م²)",
    height_m: "3.5-7.5 (طابق أو طابقان)",
    monument_margin_m: 8,
    wall_clearance_m: 12,
    street_clearance_m: 5.5,
  },
  zones: zones.map(({ density, ...z }) => z),
  blocks,
};
writeFileSync(new URL("fabric.json", here), JSON.stringify(out, null, 1) + "\n");
const per = {};
for (const b of blocks) per[b.zone] = (per[b.zone] || 0) + 1;
console.log("fabric blocks", blocks.length, per);
