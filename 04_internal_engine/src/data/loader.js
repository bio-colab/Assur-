// ===== Data layer: independent loader (no DOM, no THREE) =====
// buildModel(atlas) turns the embedded raw JSON (CHRONO, CLAIMS, FINDS,
// INSCRIPTIONS, FABRIC, GEOREF, PHASES) into an indexed model the viewer
// and UI consume. Pure functions only, so node tests exercise them via vm.
// API: DATA_MODEL.eras, DATA_MODEL.eraMatch(id, eraIdx), DATA_MODEL.geoLatLon(x, z),
// DATA_MODEL.claims(id), DATA_MODEL.finds(id), DATA_MODEL.inscriptions(id),
// DATA_MODEL.phases(id), DATA_MODEL.fabricZones, DATA_MODEL.cityElements,
// DATA_MODEL.lodLevel(distanceUnits), DATA_MODEL.smokeSources(),
// DATA_MODEL.atmosphereVisible(state, lod),
// DATA_MODEL.streetEdgeStones(element, portals).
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
    // Street edge stones [licence emphasis] as pure geometry, so Node
    // tests own the placement and the viewer only builds boxes. Stones
    // are kept out of every gate portal's clearance box (passage span
    // and gate depth, plus 0.25 margin): the Mushlalu landing path
    // starts at the gate centre, so its east stones landed inside the
    // passage itself (across 0.156/0.174 < span/2 0.25, tops exactly
    // at the portal-ray height) and blocked Elias's walking portal
    // check in CI (1.29.4). A gate threshold stays clear; the flat
    // street ribbon and edge lines still cross at ground level.
    streetEdgeStones(el, portals) {
      const inClearance = (x, z) => (portals || []).some((p) => {
        const a = (p.rot * Math.PI) / 180;
        const dx = x - p.x, dz = z - p.z;
        const along = dx * Math.sin(a) - dz * Math.cos(a);
        const across = dx * Math.cos(a) + dz * Math.sin(a);
        return Math.abs(along) <= p.d / 2 + 0.25 &&
          Math.abs(across) <= p.span / 2 + 0.25;
      });
      const out = [];
      for (let i = 0; i < el.path.length - 1; i++) {
        const [x1, z1] = el.path[i], [x2, z2] = el.path[i + 1];
        const len = Math.hypot(x2 - x1, z2 - z1);
        const nx = -(z2 - z1) / len, nz = (x2 - x1) / len;
        const n = Math.max(2, Math.floor(len / 0.8));
        for (let k = 0; k <= n; k++) {
          const t = k / n, x = x1 + (x2 - x1) * t, z = z1 + (z2 - z1) * t;
          for (const side of [-1, 1]) {
            const ex = x + nx * side * (el.width / 2 + 0.05);
            const ez = z + nz * side * (el.width / 2 + 0.05);
            if (!inClearance(ex, ez)) out.push({ x: ex, z: ez, rot: t * 3 + side });
          }
        }
      }
      return out;
    },
  };
}
const DATA_MODEL = buildModel({ CHRONO, CLAIMS, FINDS, INSCRIPTIONS, FABRIC, CITY, GEOREF, PHASES });
