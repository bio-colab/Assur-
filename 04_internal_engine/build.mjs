import { readFileSync, writeFileSync, renameSync } from "node:fs";
import { Script } from "node:vm";
import { project } from "./data.mjs";
import { validateSchema } from "./src/schema/schema.mjs";
import { minifyJs, minifyCss } from "./src/schema/minify.mjs";
import { bundleThree } from "./bundle-three.mjs";
const file = (name) => new URL(name, import.meta.url);
const read = (name) => readFileSync(file(name), "utf8").replace(/\r\n/g, "\n");
const kb = JSON.parse(read("../02_knowledge_base/assur-knowledge-base.json"));
validateSchema(kb, JSON.parse(read("../02_knowledge_base/assur-knowledge-base.schema.json")));
const data = project(kb);
const order = [
  "ui/state", // UI state first: everything below may read UI.* at init
  "data/loader", // pure data model (no DOM/THREE) before viewer/ui
  "viewer/scene",
  "viewer/materials",
  "viewer/terrain",
  "viewer/facades",
  "viewer/compass",
  "viewer/routes",
  "viewer/monuments",
  "viewer/geography",
  "ui/interface",
  "viewer/views",
  "viewer/history",
  "ui/time",
  "viewer/fabric", // after time: era/certainty hooks call syncFabric
  "viewer/city", // living-city model elements, same hooks as fabric
  "viewer/atmosphere", // smoke columns [licence], after fabric+city sources
  "viewer/geo",
  "viewer/compare",
  "viewer/navigation",
  "viewer/camera",
  "ui/inscriptions", // after camera: markers reuse its label machinery
  "ui/deeplink", // last: reads hash, may select a monument and set the era
];
const js = order.map((name) => read("src/" + name + ".js")).join("\n;\n");
for (const [, key] of js.matchAll(/\bDATA\.(\w+)/g))
  if (!Object.hasOwn(data, key)) throw new Error("Unknown DATA." + key);
const chrono = JSON.parse(read("../02_knowledge_base/chronology.json"));
validateSchema(chrono, JSON.parse(read("../02_knowledge_base/chronology.schema.json")));
for (const m of kb.monuments) {
  const span = chrono.monuments[m.id];
  if (!span || !(span.from >= 0 && span.from <= span.to && span.to < chrono.eras.length))
    throw new Error("chronology span missing/invalid for " + m.id);
}
const phases = JSON.parse(read("../02_knowledge_base/phases.json"));
for (const m of kb.monuments) {
  const list = phases.monuments[m.id];
  if (!list || !list.length) throw new Error("phases missing for " + m.id);
  const span = chrono.monuments[m.id];
  for (const ph of list)
    if (ph.era < span.from || ph.era > span.to)
      throw new Error("phase era outside span for " + m.id);
}
const claims = JSON.parse(read("../02_knowledge_base/claims.json"));
const registryIds = new Set(kb.sources_registry.map((s) => s.id));
for (const m of kb.monuments) {
  const list = claims.monuments[m.id];
  if (!list || list.length !== 5) throw new Error("claims missing for " + m.id);
  for (const claim of list)
    for (const id of claim.source_ids)
      if (!registryIds.has(id)) throw new Error("unknown source " + id + " on " + m.id);
}
const georef = JSON.parse(read("../02_knowledge_base/georeference.json"));
const dem = JSON.parse(read("../02_knowledge_base/dem.json"));
if (dem.elevations_m.length !== 171 || dem.elevations_m.some((r) => r.length !== 171))
  throw new Error("DEM grid must be 171x171");
const fabric = JSON.parse(read("../02_knowledge_base/fabric.json"));
validateSchema(fabric, JSON.parse(read("../02_knowledge_base/fabric.schema.json")));
{
  // Fabric is a probability density model; build enforces its declared
  // bounds so it can never silently become precise-looking invention.
  const zoneIds = new Set(fabric.zones.map((z) => z.id));
  const recordIds = new Set(kb.monuments.map((m) => m.id));
  if (!(fabric.blocks.length >= 100 && fabric.blocks.length <= 2000))
    throw new Error("fabric block count out of declared bounds");
  for (const z of fabric.zones)
    for (const id of z.basis)
      if (!recordIds.has(id)) throw new Error("fabric zone basis unknown record " + id);
  for (const b of fabric.blocks) {
    if (!zoneIds.has(b.zone)) throw new Error("fabric block unknown zone " + b.zone);
    if (!(b.h >= 0.35 && b.h <= 0.75)) throw new Error("fabric height out of declared range");
    if (!(b.w >= 0.9 && b.w <= 1.8 && b.d >= 0.8 && b.d <= 1.5))
      throw new Error("fabric footprint out of declared range");
    for (const m of kb.monuments) {
      const dx = b.x - m.coordinates_engine_1u_10m.x;
      const dz = b.z - m.coordinates_engine_1u_10m.z;
      const rot = (-m.geometry_and_orientation.azimuth_deg * Math.PI) / 180;
      const lx = dx * Math.cos(-rot) - dz * Math.sin(-rot);
      const lz = dx * Math.sin(-rot) + dz * Math.cos(-rot);
      if (Math.abs(lx) < m.dimensions_meters.width_m / 20 + 0.8 &&
          Math.abs(lz) < m.dimensions_meters.depth_m / 20 + 0.8)
        throw new Error("fabric block inside monument footprint+margin: " + m.id);
    }
  }
}
const finds = JSON.parse(read("../02_knowledge_base/finds.json"));
validateSchema(finds, JSON.parse(read("../02_knowledge_base/finds.schema.json")));
{
  // Finds/texts linked to place: entries exist only where a monument
  // record documents them; links only to verified external hosts.
  const recordIds = new Set(kb.monuments.map((m) => m.id));
  const recordHosts = new Set();
  for (const m of kb.monuments)
    for (const u of m.source_urls || []) {
      try { recordHosts.add(new URL(u).hostname); } catch { /* schema guards */ }
    }
  const allowHosts = new Set(["cdli.earth", "oracc.ub.uni-muenchen.de", "oracc.museum.upenn.edu", ...recordHosts]);
  for (const e of finds.entries) {
    if (!recordIds.has(e.monument_id)) throw new Error("finds unknown monument " + e.monument_id);
    for (const id of e.source_ids)
      if (!registryIds.has(id)) throw new Error("finds unknown source " + id);
    for (const link of e.links || []) {
      const url = new URL(link.url);
      if (url.protocol !== "https:" && url.protocol !== "http:")
        throw new Error("finds link not http(s): " + link.url);
      if (!allowHosts.has(url.hostname)) throw new Error("finds link host not allowlisted: " + url.hostname);
    }
  }
}
const inscriptions = JSON.parse(read("../02_knowledge_base/inscriptions.json"));
validateSchema(inscriptions, JSON.parse(read("../02_knowledge_base/inscriptions.schema.json")));
{
  // Royal inscriptions: only kings/dates the monument record itself
  // names; RINAP links only for its 744-609 BC scope (era 4 here).
  const recordIds = new Set(kb.monuments.map((m) => m.id));
  const allowHosts = new Set(["oracc.ub.uni-muenchen.de", "oracc.museum.upenn.edu"]);
  for (const e of inscriptions.entries) {
    if (!recordIds.has(e.monument_id)) throw new Error("inscriptions unknown monument " + e.monument_id);
    if (!(e.era >= 0 && e.era < chrono.eras.length)) throw new Error("inscriptions era out of range " + e.monument_id);
    const span = chrono.monuments[e.monument_id];
    if (e.era < span.from || e.era > span.to) throw new Error("inscriptions era outside monument span " + e.monument_id);
    for (const id of e.source_ids)
      if (!registryIds.has(id)) throw new Error("inscriptions unknown source " + id);
    for (const link of e.links || []) {
      const url = new URL(link.url);
      if (url.protocol !== "https:" && url.protocol !== "http:")
        throw new Error("inscriptions link not http(s): " + link.url);
      if (!allowHosts.has(url.hostname)) throw new Error("inscriptions link host not allowlisted: " + url.hostname);
      if (url.hostname === "oracc.museum.upenn.edu" && e.era !== 4)
        throw new Error("RINAP link outside 744-609 BC scope: " + e.monument_id);
    }
  }
}
const city = JSON.parse(read("../02_knowledge_base/city.json"));
validateSchema(city, JSON.parse(read("../02_knowledge_base/city.schema.json")));
{
  // Living-city model elements: every element anchored to an existing
  // monument/geography record, era inside its monument anchors' spans
  // (geography anchors carry their era in basis_ar text), geometry
  // inside declared scene bounds. Declared reconstruction, never
  // silently precise.
  const recordIds = new Set(kb.monuments.map((m) => m.id));
  const geoIds = new Set(kb.geography_and_topography.fixed_features.map((f) => f.id));
  const seen = new Set();
  for (const el of city.elements) {
    if (seen.has(el.id)) throw new Error("city duplicate element " + el.id);
    seen.add(el.id);
    if (!(el.era_from <= el.era_to)) throw new Error("city era range inverted " + el.id);
    for (const id of el.basis) {
      if (!recordIds.has(id) && !geoIds.has(id))
        throw new Error("city basis unknown record " + id + " on " + el.id);
      if (recordIds.has(id)) {
        const span = chrono.monuments[id];
        if (el.era_from < span.from || el.era_to > span.to)
          throw new Error("city era outside anchor span " + id + " on " + el.id);
      }
    }
    const pts = [...(el.path || []), ...(el.items || []).map((i) => [i.x, i.z])];
    if (!pts.length) throw new Error("city element without geometry " + el.id);
    for (const [x, z] of pts)
      if (!(x >= -80 && x <= 160 && z >= -70 && z <= 110))
        throw new Error("city geometry out of declared bounds " + el.id);
  }
}
const versions = { app: JSON.parse(read("../package.json")).version, kb: kb.$schema_version };
const reg = JSON.parse(read("../02_knowledge_base/registration.json"));
const plan = JSON.parse(read("../02_knowledge_base/historical-plan.json"));
const rasters = ["ashur-map@2x.jpg", "abb-10_big.png", "assur-nord.png"].map((name, i) => {
  // Binary maps are canonical; the .b64 text companions let text-only
  // transports (the GitHub connector snapshot) carry the same bytes.
  let b64;
  try {
    b64 = readFileSync(file("../05_reference_maps_and_reviews/maps/" + name)).toString("base64");
  } catch {
    b64 = read("../05_reference_maps_and_reviews/maps/" + name + ".b64").replace(/\s/g, "");
    // Restore the canonical binary so tests and tools that read the map
    // files directly work in text-only checkouts (CI, connector snapshot).
    writeFileSync(file("../05_reference_maps_and_reviews/maps/" + name), Buffer.from(b64, "base64"));
  }
  return "data:image/" + ["jpeg", "png", "webp"][i] + ";base64," + b64;
});
const atlas = JSON.stringify({ REG: reg, PLAN: plan, RASTERS: rasters, CHRONO: chrono, GEOREF: georef, DEM: dem, CLAIMS: claims, PHASES: phases, FABRIC: fabric, FINDS: finds, INSCRIPTIONS: inscriptions, CITY: city, VERSIONS: versions }).replaceAll("<", "\\u003c");
const three = bundleThree(
  read("vendor/three.core.min.js"),
  read("vendor/three.module.min.js"),
);
// Bundle split (logical, inline): a data bundle and a viewer bundle as
// separate inline script blocks. Physical chunk files are NOT used:
// they would break file:// (module/CORS) and the single-file invariant.
const dataScript =
  "const DATA = " +
  JSON.stringify(data).replaceAll("<", "\\u003c") +
  ";\n" +
  "const {REG,PLAN,RASTERS,CHRONO,GEOREF,DEM,CLAIMS,PHASES,FABRIC,FINDS,INSCRIPTIONS,CITY,VERSIONS}=" +
  atlas +
  ";";
const viewerRaw = three + "\n" + js;
const viewerScript = three + "\n" + minifyJs(js) + "\n;document.documentElement.dataset.viewer = \"ready\";";
const atlasScript = minifyJs(read("src/ui/atlas.js"));
new Script(dataScript + "\n" + viewerScript + "\n" + atlasScript);
if (/<\/script/i.test(dataScript + viewerScript + atlasScript)) throw new Error("Unexpected script terminator");
const kb1 = (n) => Math.round(n / 1024) + "KB";
console.log(
  "Bundles: data", kb1(dataScript.length),
  "| viewer", kb1(viewerScript.length),
  "(minify saved", kb1(viewerRaw.length - viewerScript.length) + ")",
);
let html = read("shell.html");
for (const [token, value] of Object.entries({
  "{{TOTAL}}": data.MONUMENTS.length + data.GEOGRAPHY.length,
  "{{COUNT}}": data.MONUMENTS.length,
  "{{GEO_COUNT}}": data.GEOGRAPHY.length,
  "/* MAP_STYLE */": minifyCss(read("src/map.css")),
  "/* MAP_DATA_SCRIPT */": dataScript,
  "/* MAP_SCRIPT */": viewerScript,
  "/* ATLAS_SCRIPT */": atlasScript,
})) {
  if (!html.includes(token)) throw new Error("Missing " + token);
  html = html.replaceAll(token, () => String(value));
}
const output = "../01_map_3d/";
const check = process.argv.includes("--check");
for (const [name, bytes] of [["assur-3d-map-verified.html", Buffer.from(html)]]) {
  const dest = file(output + name);
  if (check) {
    if (!readFileSync(dest).equals(bytes)) throw new Error("Stale " + name + " — run npm run build");
  } else {
    const tmp = file(output + name + "." + process.pid + ".tmp");
    writeFileSync(tmp, bytes);
    renameSync(tmp, dest);
  }
}
console.log(
  check ? "Verified" : "Built",
  data.MONUMENTS.length,
  "monuments,",
  data.GEOGRAPHY.length,
  "features",
);
