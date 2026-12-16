// Research export (phase 3, step 3): deterministic GeoJSON + schematic
// glTF from the knowledge base. Coordinates use the declared approximate
// georeference (±150 m, no field adjustment) — every feature says so.
// The glTF is a SCHEMATIC box model at engine scale (1 unit = 10 m),
// labelled as such in its metadata; it is not a reconstruction mesh.
// Usage: node 04_internal_engine/src/export/export.mjs [geojson|gltf|all]
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const file = (name) => new URL(name, import.meta.url);
const readJson = (name) => JSON.parse(readFileSync(file(name), "utf8"));
const kb = readJson("../../../02_knowledge_base/assur-knowledge-base.json");
const chrono = readJson("../../../02_knowledge_base/chronology.json");
const claims = readJson("../../../02_knowledge_base/claims.json");
const finds = readJson("../../../02_knowledge_base/finds.json");
const inscriptions = readJson("../../../02_knowledge_base/inscriptions.json");
const georef = readJson("../../../02_knowledge_base/georeference.json");
const pkg = readJson("../../../package.json");

const versions = { app: pkg.version, kb: kb.$schema_version };
const round = (n, p) => Number(n.toFixed(p));
function latLon(x, z) {
  return [
    round(georef.origin.lon + (x * 10) / georef.meters_per_degree_lon, 6),
    round(georef.origin.lat - (z * 10) / georef.meters_per_degree_lat, 6),
  ];
}
const kingsOf = (id) => [
  ...new Set(inscriptions.entries.filter((e) => e.monument_id === id).map((e) => e.king_ar)),
];
const citation = (m) =>
  "«" + m.name_ar + "» في خريطة آشور (قلعة الشرقاط) ثلاثية الأبعاد، التطبيق " +
  versions.app + "، قاعدة المعرفة " + versions.kb +
  ": https://bio-colab.github.io/Assur-/#monument=" + m.id +
  " (إحداثيات تقريبية، عدم يقين ±150م)";

const monuments = [...kb.monuments].sort((a, b) => a.id.localeCompare(b.id));

function geojson() {
  return {
    type: "FeatureCollection",
    metadata: {
      title_ar: "معالم آشور (قلعة الشرقاط) — إحداثيات تقريبية",
      generated_from: "02_knowledge_base/assur-knowledge-base.json",
      kb_last_updated: kb.last_updated,
      app_version: versions.app,
      kb_version: versions.kb,
      georeference_status_ar: georef.status_ar,
      uncertainty_m: georef.uncertainty_m,
      note_ar:
        "نقطة لكل معلم من تحويل الإسناد الجغرافي التقريبي المعلن في georeference.json؛ عدم اليقين ±150م، فلا تُستعمل الإحداثيات ضبطاً ميدانياً.",
    },
    features: monuments.map((m) => {
      const span = chrono.monuments[m.id];
      const kings = kingsOf(m.id);
      return {
        type: "Feature",
        id: m.id,
        geometry: {
          type: "Point",
          coordinates: latLon(m.coordinates_engine_1u_10m.x, m.coordinates_engine_1u_10m.z),
        },
        properties: {
          id: m.id,
          code: m.code,
          name_ar: m.name_ar,
          ...(m.name_en ? { name_en: m.name_en } : {}),
          type_ar: m.type_ar,
          confidence: m.confidence_level,
          era_from: span.from,
          era_to: span.to,
          era_from_ar: chrono.eras[span.from].name_ar,
          era_to_ar: chrono.eras[span.to].name_ar,
          claims_count: (claims.monuments[m.id] || []).length,
          finds_count: finds.entries.filter((e) => e.monument_id === m.id).length,
          ...(kings.length ? { inscription_kings_ar: kings } : {}),
          uncertainty_m: georef.uncertainty_m,
          deep_link: "https://bio-colab.github.io/Assur-/#monument=" + m.id,
          citation_ar: citation(m),
        },
      };
    }),
  };
}

function gltf() {
  // Unit cube centred at origin, base at y=0 after node translation.
  const positions = new Float32Array([
    -0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 1, -0.5, -0.5, 1, -0.5,
    -0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 1, 0.5, -0.5, 1, 0.5,
  ]);
  const indices = new Uint16Array([
    0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1,
    2, 6, 7, 2, 7, 3, 0, 3, 7, 0, 7, 4, 1, 5, 6, 1, 6, 2,
  ]);
  const buffer = Buffer.concat([
    Buffer.from(positions.buffer),
    Buffer.from(indices.buffer),
  ]);
  const confColor = {
    verified_excavation: [0.72, 0.55, 0.35, 1],
    verified_satellite_and_field: [0.3, 0.54, 0.64, 1],
    provisional_needs_review: [0.88, 0.49, 0.37, 1],
  };
  const materials = Object.entries(confColor).map(([name, rgba]) => ({
    name,
    pbrMetallicRoughness: { baseColorFactor: rgba, metallicFactor: 0, roughnessFactor: 0.95 },
  }));
  const matIndex = Object.fromEntries(Object.keys(confColor).map((k, i) => [k, i]));
  return {
    asset: {
      version: "2.0",
      generator: "assur export.mjs (schematic box model, not a reconstruction mesh)",
      extras: {
        title_ar: "نموذج تخطيطي بصناديق لمعالم آشور، ليس مجسّم إعادة تشكيل",
        scale: "1 unit = 10 m (engine units); +x east, +y up, +z south",
        app_version: versions.app,
        kb_version: versions.kb,
        uncertainty_m: georef.uncertainty_m,
        georeference_status_ar: georef.status_ar,
      },
    },
    scene: 0,
    scenes: [{ name: "Assur schematic", nodes: monuments.map((_, i) => i) }],
    nodes: monuments.map((m) => {
      const d = m.dimensions_meters;
      const az = (-m.geometry_and_orientation.azimuth_deg * Math.PI) / 180 / 2;
      return {
        name: m.id,
        mesh: matIndex[m.confidence_level] ?? 0,
        translation: [m.coordinates_engine_1u_10m.x, 0, m.coordinates_engine_1u_10m.z],
        rotation: [0, round(Math.sin(az), 6), 0, round(Math.cos(az), 6)],
        scale: [round(d.width_m / 10, 2), round(d.height_m / 10, 2), round(d.depth_m / 10, 2)],
        extras: {
          name_ar: m.name_ar,
          confidence: m.confidence_level,
          uncertainty_m: georef.uncertainty_m,
          citation_ar: citation(m),
        },
      };
    }),
    meshes: materials.map((mat, i) => ({
      name: "box-" + mat.name,
      primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: i }],
    })),
    materials,
    accessors: [
      {
        bufferView: 0, componentType: 5126, count: 8, type: "VEC3",
        min: [-0.5, 0, -0.5], max: [0.5, 1, 0.5],
      },
      { bufferView: 1, componentType: 5123, count: indices.length, type: "SCALAR" },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: positions.byteLength },
      { buffer: 0, byteOffset: positions.byteLength, byteLength: indices.byteLength },
    ],
    buffers: [
      {
        byteLength: buffer.length,
        uri: "data:application/octet-stream;base64," + buffer.toString("base64"),
      },
    ],
  };
}

mkdirSync(file("../../../06_exports/"), { recursive: true });
const what = process.argv[2] || "all";
if (what === "geojson" || what === "all") {
  writeFileSync(file("../../../06_exports/assur-monuments.geojson"), JSON.stringify(geojson(), null, 1) + "\n");
  console.log("Wrote 06_exports/assur-monuments.geojson", monuments.length, "features");
}
if (what === "gltf" || what === "all") {
  writeFileSync(file("../../../06_exports/assur-monuments.gltf"), JSON.stringify(gltf(), null, 1) + "\n");
  console.log("Wrote 06_exports/assur-monuments.gltf", monuments.length, "nodes (schematic)");
}
