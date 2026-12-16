// ===== Data layer: independent loader (no DOM, no THREE) =====
// buildModel(atlas) turns the embedded raw JSON (CHRONO, CLAIMS, FINDS,
// INSCRIPTIONS, FABRIC, GEOREF, PHASES) into an indexed model the viewer
// and UI consume. Pure functions only, so node tests exercise them via vm.
// API: DATA_MODEL.eras, DATA_MODEL.eraMatch(id, eraIdx), DATA_MODEL.geoLatLon(x, z),
// DATA_MODEL.claims(id), DATA_MODEL.finds(id), DATA_MODEL.inscriptions(id),
// DATA_MODEL.phases(id), DATA_MODEL.fabricZones, DATA_MODEL.cityElements,
// DATA_MODEL.lodLevel(distanceUnits).
function buildModel(atlas) {
  const group = (entries) => {
    const map = new Map();
    for (const e of entries || []) {
      if (!map.has(e.monument_id)) map.set(e.monument_id, []);
      map.get(e.monument_id).push(e);
    }
    return map;
  };
  const findsBy = group(atlas.FINDS && atlas.FINDS.entries);
  const inscriptionsBy = group(atlas.INSCRIPTIONS && atlas.INSCRIPTIONS.entries);
  return {
    eras: atlas.CHRONO.eras,
    fabricZones: (atlas.FABRIC && atlas.FABRIC.zones) || [],
    cityElements: (atlas.CITY && atlas.CITY.elements) || [],
    eraMatch(id, eraIdx) {
      if (eraIdx === null || eraIdx === undefined || !id) return true;
      const span = atlas.CHRONO.monuments[id];
      return !!span && eraIdx >= span.from && eraIdx <= span.to;
    },
    geoLatLon(x, z) {
      const g = atlas.GEOREF;
      return [
        g.origin.lat - (z * 10) / g.meters_per_degree_lat,
        g.origin.lon + (x * 10) / g.meters_per_degree_lon,
      ];
    },
    claims: (id) => (atlas.CLAIMS.monuments[id] || []),
    phases: (id) => (atlas.PHASES.monuments[id] || []),
    finds: (id) => findsBy.get(id) || [],
    inscriptions: (id) => inscriptionsBy.get(id) || [],
    // LOD by camera distance in engine units (1 unit = 10 m):
    // 0 near (full detail), 1 mid (fabric + labels), 2 far (fabric off,
    // labels off) — keeps city-scale views cheap on phones.
    lodLevel(distanceUnits) {
      if (distanceUnits < 55) return 0;
      if (distanceUnits < 110) return 1;
      return 2;
    },
  };
}
const DATA_MODEL = buildModel({ CHRONO, CLAIMS, FINDS, INSCRIPTIONS, FABRIC, CITY, GEOREF, PHASES });
