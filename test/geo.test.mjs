import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => JSON.parse(readFileSync(new URL("../" + p, import.meta.url), "utf8"));
const kb = read("02_knowledge_base/assur-knowledge-base.json");
const geo = read("02_knowledge_base/georeference.json");
const dem = read("02_knowledge_base/dem.json");

const toLatLon = (x, z) => [
  geo.origin.lat - (z * 10) / geo.meters_per_degree_lat,
  geo.origin.lon + (x * 10) / geo.meters_per_degree_lon,
];

test("Anchor reproduces the KB GPS within metres, uncertainty declared", () => {
  const [lat, lon] = toLatLon(...geo.anchor.engine_units);
  assert.ok(Math.abs(lat - kb.site_metadata.gps_coordinates.lat) < 0.00005);
  assert.ok(Math.abs(lon - kb.site_metadata.gps_coordinates.lon) < 0.00005);
  assert.equal(geo.uncertainty_m, 150);
  assert.match(geo.status_ar, /تقريبي/);
});

test("DEM grid is complete and matches recorded benchmarks", () => {
  assert.equal(dem.elevations_m.length, 171);
  assert.ok(dem.elevations_m.every((r) => r.length === 171));
  const at = (x, z) =>
    dem.elevations_m[Math.round((z + 170) / 2)][Math.round((x + 170) / 2)];
  const ashur = kb.monuments.find((m) => m.id === "ashur").coordinates_engine_1u_10m;
  assert.ok(at(ashur.x, ashur.z) >= 172, "sacred bluff is high");
  assert.ok(at(100, -28) <= 148, "Tigris channel is low");
  const nt1 = kb.monuments.find((m) => m.id === "nt1_buildings").coordinates_engine_1u_10m;
  assert.ok(Math.abs(at(nt1.x, nt1.z) - 162.97) <= 5, "new-town surface near 2023 record");
  const flat = dem.elevations_m.flat();
  assert.ok(Math.min(...flat) >= 130 && Math.max(...flat) <= 210);
});

test("Built map carries the DEM toggle and coordinates", () => {
  const html = readFileSync(
    new URL("../01_map_3d/assur-3d-map-verified.html", import.meta.url),
    "utf8",
  );
  for (const marker of ["btn-dem", "GEOREF", "geoLatLon", "±150م"])
    assert.ok(html.includes(marker), marker);
});
