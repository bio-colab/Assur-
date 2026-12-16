// ===== Data layer: independent loader (no DOM, no THREE) =====
// buildModel(atlas) turns the embedded raw JSON (CHRONO, CLAIMS, FINDS,
// INSCRIPTIONS, FABRIC, GEOREF, PHASES) into an indexed model the viewer
// and UI consume. Pure functions only, so node tests exercise them via vm.
// API: DATA_MODEL.eras, DATA_MODEL.eraMatch(id, eraIdx), DATA_MODEL.geoLatLon(x, z),
// DATA_MODEL.claims(id), DATA_MODEL.finds(id), DATA_MODEL.inscriptions(id),
// DATA_MODEL.phases(id), DATA_MODEL.fabricZones, DATA_MODEL.cityElements,
// DATA_MODEL.lodLevel(distanceUnits), DATA_MODEL.smokeSources(),
// DATA_MODEL.atmosphereVisible(state, lod).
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
    // LOD by camera distance in engine units (1 unit = 10 m), calibrated
    // to the actual camera distances in camera.js/views.js: monument
    // focus 42-155, north view 165, DEFAULT view 213 (landscape) up to
    // 390 (portrait cap), wheel zoom max 390. The old 55/110 thresholds
    // sat below every default view, so fabric/city/smoke were hidden at
    // all times (bug fixed in 1.26.1). Levels: 0 near (<160, focus
    // views), 1 city (<260, default landscape: everything + labels),
    // 2 far (<400, default portrait / max zoom-out: fabric, city detail
    // and smoke stay, ordinary labels drop to avoid clutter),
    // 3 beyond max orbit distance (detail off; safety only).
    lodLevel(distanceUnits) {
      if (distanceUnits < 160) return 0;
      if (distanceUnits < 260) return 1;
      if (distanceUnits < 400) return 2;
      return 3;
    },
    // Smoke sources [licence]: a deterministic subset of the housing
    // fabric (every 6th block in fabric.json order, ~56 hearths) plus
    // the copper workshops' kilns. Each source carries its anchor era
    // range, so the viewer filters by era exactly like fabric/city.
    // No RNG: same data, same smoke, every load.
    smokeSources() {
      const zones = new Map(((atlas.FABRIC && atlas.FABRIC.zones) || [])
        .map((z) => [z.id, z]));
      const phase = (x, z) => Math.abs(Math.sin(x * 12.9898 + z * 78.233)) % 1;
      const out = [];
      ((atlas.FABRIC && atlas.FABRIC.blocks) || []).forEach((b, i) => {
        if (i % 6 !== 0) return;
        const zone = zones.get(b.zone);
        if (!zone) return;
        out.push({
          x: b.x, z: b.z, h: b.h, kind: "house",
          era_from: zone.era_from, era_to: zone.era_to, phase: phase(b.x, b.z),
        });
      });
      const workshops = ((atlas.CITY && atlas.CITY.elements) || [])
        .find((e) => e.id === "copper_workshops");
      if (workshops)
        for (const w of workshops.items)
          out.push({
            x: w.x, z: w.z, h: 0.8, kind: "workshop",
            era_from: workshops.era_from, era_to: workshops.era_to,
            phase: phase(w.x, w.z),
          });
      return out;
    },
    // Atmosphere (smoke) visibility [licence layer]: like fabric/city it
    // leaves the certainty view, ruins and historical-plan modes, and
    // far LOD. Pure: state is a plain object, lod from lodLevel().
    // Smoke distance compensation [licence], pure so Node tests own
    // the arithmetic and the browser test only checks visibility:
    // a 3-unit column is ~7px at portrait rd 390 and vanished against
    // bright sand, so scale grows sub-linearly with orbit distance.
    smokeScale(rd, height, cycle, baseOpacity) {
      const dist = Math.min(2.8, Math.max(1, (typeof rd === "number" ? rd : 213) / 150));
      const grow = 0.9 + cycle * 0.35;
      return {
        w: 1.5 * grow * Math.pow(dist, 0.75),
        h: height * Math.pow(dist, 0.55) * (0.94 + cycle * 0.12),
        opacity: baseOpacity * (1 - cycle * 0.35),
      };
    },
    atmosphereVisible(state, lod) {
      return !!state && !state.certaintyOn && !state.historic &&
        state.renderMode !== "ruins" && lod < 3;
    },
  };
}
const DATA_MODEL = buildModel({ CHRONO, CLAIMS, FINDS, INSCRIPTIONS, FABRIC, CITY, GEOREF, PHASES });
