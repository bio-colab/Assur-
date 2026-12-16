// Record text is data, never markup: escape before any innerHTML use,
// and only http(s) links may reach an href.
function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[c]);
}
function safeUrl(value) {
  try {
    const url = new URL(String(value));
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch { return null; }
}
// مقياس موحّد: 1 وحدة = 10 أمتار | +x شرقاً، -x غرباً، -z شمالاً، +z جنوباً
// شبكة والتر أندريه (100×100 م): الأعمدة y,z,a..i,k..n من الغرب إلى الشرق، الصفوف 1..12 من الشمال إلى الجنوب
/* ============================================================================
   [القسم 2] قاموس مواد البناء الأثرية القياسية (Block Palette)
   يُستخدم هذا القاموس لتوحيد مواد الإكساء ومنع التضارب بين التعديلات.
   ============================================================================ */
const BLOCK_PALETTE = DATA.BLOCK_PALETTE;
// Approximate WGS84 from engine units (see georeference.json: ±150 m).
function geoLatLon(x, z) {
  return [
    GEOREF.origin.lat - (z * 10) / GEOREF.meters_per_degree_lat,
    GEOREF.origin.lon + (x * 10) / GEOREF.meters_per_degree_lon,
  ];
}
// UI.eraIndex: selected era index into CHRONO.eras, or null for all
// eras (default, preserving the general reconstruction view). Defined
// in state.js, which loads first, so eraMatch is safe during interface init.
function eraMatch(id) {
  if (UI.eraIndex === null || !id) return true;
  const span = CHRONO.monuments[id];
  return !!span && UI.eraIndex >= span.from && UI.eraIndex <= span.to;
}

/* ============================================================================
   [القسم 3] سجل المعالم الأثرية في قاعدة المعرفة
   لكل معلم:
   - x, z : الإحداثي الأفقي (كل 1 وحدة = 10 أمتار)
   - w, d, h : العرض والعمق والارتفاع (بالمقياس نفسه: 1 وحدة = 10 أمتار)
   - grid : المربع الشبكي وفق مخطط البعثة الألمانية (والتر أندريه 1903–1914)
   - corr : خلاصة التصحيح الأثري المطبّق
   - s    : المراجع العلمية المعتمدة
   ============================================================================ */
const B = DATA.MONUMENTS;

/* البلوكات الميدانية الإضافية المضافة عبر المحرك الداخلي (إن وُجدت) */
const CUSTOM_BLOCKS = DATA.CUSTOM_BLOCKS;

/* سجل أسماء البوابات النصية، وتختلف درجات الثقة في تحديد مواقعها */
const GATES_REGISTRY = DATA.GATES_REGISTRY;

/* تضاريس آشور من قاعدة المعرفة (1 وحدة = 10 م) — Terrain read from the KB, not hardcoded:
   moundPts        : fortifications_and_infrastructure.promontory_polygon_meters / 10
   northTerracePts : fortifications_and_infrastructure.northern_terrace_polygon_meters / 10
   GATE_OPENINGS   : gate monuments (tab, west_gate, tigris_gate, south_inner_gate, mushlalu_gate)
   GRADING_CENTRES : Akitu house (aki) & Andrae house (and) riverbank grading centres
   MOAT_PTS        : fortifications_and_infrastructure.outer_rock_cut_moat */
const moundPts = DATA.PROMONTORY;
const northTerracePts = DATA.NORTH_TERRACE;
const GATE_OPENINGS = DATA.GATE_OPENINGS;
// Keep the registration control separate from the architectural entrance.
for (const o of B) {
  const p = GATE_OPENINGS.find((p) => p.id === o.id);
  if (p) {
    o.x = p.x;
    o.z = p.z;
  }
}
function gateAxis(p, along, across = 0) {
  const a = (p.rot * Math.PI) / 180;
  return [
    p.x + along * Math.sin(a) + across * Math.cos(a),
    p.z - along * Math.cos(a) + across * Math.sin(a),
  ];
}
const GRADING_CENTRES = DATA.GRADING_CENTRES;
const MOAT_PTS = DATA.MOAT;
const MOUND_BBOX = moundPts.reduce(
  (b, [x, z]) => ({
    minX: Math.min(b.minX, x),
    maxX: Math.max(b.maxX, x),
    minZ: Math.min(b.minZ, z),
    maxZ: Math.max(b.maxZ, z),
  }),
  { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity },
);

// ===== Three.js Scene Setup =====
const cv = document.getElementById("c");
const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
R.shadowMap.enabled = true;
R.shadowMap.type = THREE.PCFSoftShadowMap;
R.toneMapping = THREE.ACESFilmicToneMapping;
R.toneMappingExposure = 1.06;
const maxAniso = R.capabilities.getMaxAnisotropy ? Math.min(8, R.capabilities.getMaxAnisotropy()) : 4;

const S = new THREE.Scene();
S.background = new THREE.Color(0xcab68f);
S.fog = new THREE.Fog(0xcab68f, 260, 740);

const cam = new THREE.PerspectiveCamera(48, 1, 0.025, 1600);
const hemiLight = new THREE.HemisphereLight(0xfff5e0, 0x6f5a3a, 0.78);
S.add(hemiLight);

const sun = new THREE.DirectionalLight(0xffefc8, 1.15);
sun.position.set(-78, 112, 52);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
sun.shadow.camera.left = -165;
sun.shadow.camera.right = 165;
sun.shadow.camera.top = 165;
sun.shadow.camera.bottom = -165;
S.add(sun);

const generatedWorld = new THREE.Group();
S.add(generatedWorld);

// Affine inverse from pixel centres to east and south in 10 m units.
function mapPoint([u, v], matrix = REG.color) {
  const [[a, b, c], [d, e, f]] = matrix;
  const det = (a * e - b * d) * 10;
  return [((u - c) * e - (v - f) * b) / det, ((v - f) * a - (u - c) * d) / det];
}
