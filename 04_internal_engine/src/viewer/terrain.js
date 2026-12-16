/* ============================================================================
   [القسم 4] نموذج الارتفاع الرقمي والتضاريس الثابتة (DEM)
   يحسب الارتفاع الدقيق لكل نقطة حول آشور لتمثيل:
   1. مجرى نهر دجلة الحالي وجزره الرملية وسهله الفيضي الشرقي (~2 كم).
   2. المجرى النهري الشمالي القديم لدجلة عند سفح الجرف الشمالي.
   3. سلسلة مرتفعات جبل مكحول / خانوقة جنوب وجنوب غرب المدينة.
   4. الوادي الغربي (الخندق الصخري) والوادي الجنوبي الفاصل عن مكحول.
   5. خطوط الكنتور الطبوغرافية كل 10 أمتار ارتفاعاً.
   ============================================================================ */
// Unified metric scale: 1 unit = 10 m | y = 0.25 corresponds to Tigris water surface (~140 m ASL)
const westBank = PLAN.westernBank.map((p) => mapPoint(p));
const armOutline = PLAN.arm.map((p) => mapPoint(p));
function tigrisCenterX0(z) {
  const idx = Math.max(
    1,
    westBank.findIndex((p) => p[1] >= z),
  );
  const [x1, z1] = westBank[idx - 1],
    [x2, z2] = westBank[idx];
  const west =
    z < westBank[0][1]
      ? westBank[0][0] + (westBank[0][1] - z) * 0.55
      : z > westBank.at(-1)[1]
        ? westBank.at(-1)[0] + (z - westBank.at(-1)[1]) * 0.13
        : x1 + ((x2 - x1) * (z - z1)) / (z2 - z1);
  return west + tigrisHalfW(z);
}
function tigrisHalfW(z) {
  return 7.5 + Math.min(1, Math.max(0, (z - 4) / 48)) * 4;
}
// Eastmost x of the promontory outline on the line z = const (null if the line misses it)
function moundEastEdge(z) {
  let best = null;
  for (let i = 0, j = moundPts.length - 1; i < moundPts.length; j = i++) {
    const [x0, z0] = moundPts[j],
      [x1, z1] = moundPts[i];
    if (z0 > z !== z1 > z) {
      const x = x0 + ((z - z0) / (z1 - z0)) * (x1 - x0);
      if (best === null || x > best) best = x;
    }
  }
  return best;
}
function tigrisCenterX(z) {
  const edge = moundEastEdge(z);
  const nominal = tigrisCenterX0(z);
  return edge === null ? nominal : Math.max(nominal, edge + 0.5 + tigrisHalfW(z));
}
// Distance from (x, z) to the promontory outline (0 inside)
function moundDistance(x, z) {
  if (
    x < MOUND_BBOX.minX - 12 ||
    x > MOUND_BBOX.maxX + 12 ||
    z < MOUND_BBOX.minZ - 12 ||
    z > MOUND_BBOX.maxZ + 12
  )
    return Infinity;
  if (pointInPoly(x, z, moundPts)) return 0;
  let d = Infinity;
  for (let i = 0, j = moundPts.length - 1; i < moundPts.length; j = i++) {
    const [ax, az] = moundPts[j],
      [bx, bz] = moundPts[i];
    const vx = bx - ax,
      vz = bz - az,
      L2 = vx * vx + vz * vz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / L2));
    d = Math.min(d, Math.hypot(x - ax - t * vx, z - az - t * vz));
  }
  return d;
}
function northBranchZ(x) {
  const hits = [];
  for (let i = 0; i < armOutline.length; i++) {
    const [a, b] = armOutline[i],
      [c, d] = armOutline[(i + 1) % armOutline.length];
    if (a > x !== c > x) hits.push(b + ((d - b) * (x - a)) / (c - a));
  }
  return hits.length ? (Math.min(...hits) + Math.max(...hits)) / 2 : -1000;
}
function southWadiZ(x) {
  // Dry erosional wadi separating southern New Town from Jabal Makhul escarpment
  return 66 + Math.sin((x + 40) * 0.03) * 3.8 + (x < -30 ? (-30 - x) * 0.09 : 0);
}
function westWadiX(z) {
  // Natural inter-ridge wadi running outside the western wall / rock-cut moat
  return -58 + Math.sin(z * 0.028) * 4.2 + (z > 0 ? z * 0.16 : z * 0.08);
}

// Smoothstep utility
function sstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

// Deterministic multi-octave terrain micro-relief
function ridgeNoise(x, z) {
  return (
    Math.sin(x * 0.038 + z * 0.029) * 0.55 +
    Math.cos(x * 0.071 - z * 0.053) * 0.3 +
    Math.sin(x * 0.13 + z * 0.11) * 0.15
  );
}

// Analytical Elevation Function (in 10m units above Tigris datum ~137.5m ASL)
// Follow the plan for position and width. The cut profile is illustrative.
function moatIncision(x, z) {
  if (x < -43.1 || x > 31.2 || z < 0 || z > 67.2) return 0;
  let nearest = Infinity;
  let along = 0;
  for (let i = 1; i < MOAT_PTS.length; i++) {
    const [ax, az] = MOAT_PTS[i - 1], [bx, bz] = MOAT_PTS[i];
    const dx = bx - ax, dz = bz - az;
    const t = THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    const distance = Math.hypot(x - ax - t * dx, z - az - t * dz);
    if (distance < nearest) {
      nearest = distance;
      along = i - 1 + t;
    }
  }
  const edge = Math.min(1, along, MOAT_PTS.length - 1 - along);
  return 0.24 * edge * (1 - sstep(0.38, 1.1, nearest));
}

function getTerrainY(x, z) {
  let y = 0.95; // Base Jazira/Tigris valley datum

  // 1. Eastern Tigris Alluvial Floodplain (~2 km wide) & Upper Eastern Terrace (Makhmur Plain direction)
  const tcX = tigrisCenterX(z);
  const tHW = tigrisHalfW(z);
  const eastDist = x - (tcX + tHW);
  if (eastDist > 0) {
    // Low fertile floodplain (y ~ 0.65..0.95) stepping up to Upper Tigris Terrace beyond x ~ 160
    y =
      0.68 +
      sstep(0, 70, eastDist) * 0.35 +
      sstep(75, 130, eastDist) * 2.15 +
      ridgeNoise(x * 0.6, z * 0.6) * 0.22;
    // Ancient Assyrian eastern irrigation canal trace parallel to the Tigris terrace
    const canalDist = Math.abs(eastDist - 58 - Math.sin(z * 0.014) * 5);
    if (canalDist < 4.5) {
      y -= (1 - canalDist / 4.5) * 0.38;
    }
  } else {
    // 2. Western Jazira Gravel Steppe (NW & W undulating plateau)
    const westMask = sstep(-44, -95, x);
    y += westMask * (1.25 + ridgeNoise(x * 0.5, z * 0.5) * 0.55);

    // 3. Jabal Makhul / Khanuqah Anticline Ridge (NW-SE trend to the South, SW, and WSW of Assur)
    // Assur promontory is the northernmost spur of this limestone/gypsum range
    const diagSW = (z - 76) * 0.72 + (-x - 42) * 0.55; // Increases sharply toward S & SW
    const southHill = sstep(72, 145, z) * sstep(46, -15, x);
    const swRidge = sstep(12, 115, diagSW) * sstep(-35, 35, z);
    const ridgeCrest = Math.max(southHill * 7.8, swRidge * 9.8);
    if (ridgeCrest > 0.01) {
      // Stratified limestone ridge folds & secondary crests
      const fold = 1.0 + Math.sin(x * 0.032 + z * 0.044) * 0.26 + Math.cos(x * 0.08 - z * 0.06) * 0.12;
      y += ridgeCrest * fold;
    }
    // Secondary western Makhul foothill spurs (West of Tabira Gate & West Wadi)
    const wSpur = sstep(-74, -145, x) * sstep(-65, 25, z);
    y += wSpur * (4.4 + ridgeNoise(x * 0.7, z * 0.7) * 1.15);

    // 4. Northwestern Jazira Tributary Wadis draining SE into the Northern Tigris Paleochannel
    if (z < -58 && x < -45) {
      const trib1 = Math.abs(z + 64 - (x + 65) * 0.58);
      const trib2 = Math.abs(z + 72 - (x + 125) * 0.45);
      if (trib1 < 9) y -= (1 - sstep(0, 9, trib1)) * 1.15;
      if (trib2 < 10) y -= (1 - sstep(0, 10, trib2)) * 1.25;
    }
  }

  // 5. Southern Wadi / Ravine (z ~ 66) separating New Town from Jabal Makhul ridge, draining into Tigris
  if (x < tcX + 4 && x > -150) {
    const swDist = Math.abs(z - southWadiZ(x));
    const swDepth = (1 - sstep(0, 11.5, swDist)) * sstep(-150, -70, x);
    y = y * (1 - swDepth * 0.78) + 0.46 * (swDepth * 0.78);
  }

  // 6. Western Inter-Ridge Wadi (x ~ -58) running outside western wall / moat
  if (z > -62 && z < 82) {
    const wwDist = Math.abs(x - westWadiX(z));
    const wwDepth = 1 - sstep(0, 9.5, wwDist);
    y = y * (1 - wwDepth * 0.72) + 0.52 * (wwDepth * 0.72);
  }

  // 8. Main Incised Tigris River Channel
  const tDist = Math.abs(x - tcX);
  if (tDist < tHW + 9) {
    const bankFactor = 1 - sstep(tHW - 2, tHW + 9, tDist);
    let bedY = -0.52 + (tDist / (tHW + 1)) * 0.25;
    y = y * (1 - bankFactor) + bedY * bankFactor;
  }

  // 9. Keep Akitu House terrace & Andrae House riverbank gently graded
  //    (centres = KB coordinates of `aki` and `and`)
  const gradings = [
    [GRADING_CENTRES.aki, 6, 14],
    [GRADING_CENTRES.and, 5, 10],
  ];
  for (let g = 0; g < gradings.length; g++) {
    const [[cx, cz], r0, r1] = gradings[g];
    const dd = Math.hypot(x - cx, z - cz);
    if (dd < r1) {
      const f = 1 - sstep(r0, r1, dd);
      y = y * (1 - f) + 0.34 * f;
    }
  }

  // 10. Flatten softly beneath Assur's extruded rocky promontory (KB outline + 4u apron, inside the 4u river margin)
  const dMound = moundDistance(x, z);
  if (dMound < 4) {
    const inAssur = 1 - sstep(1.5, 4, dMound);
    y = y * (1 - inAssur) + 0.3 * inAssur;
  }

  if (
    x > -75 &&
    x < 60 &&
    z > -70 &&
    z < -10 &&
    [0, 0.7, -0.7].some((dx) => pointInPoly(x + dx, z, armOutline) || pointInPoly(x, z + dx, armOutline))
  )
    y = 0.04;
  return y - moatIncision(x, z);
}

// Build High-Resolution adaptive DEM Terrain Mesh with Geomorphological Vertex Colors
const terrainSize = 680;
const terrainSegs = 480;
// Concentrate terrain vertices along the banks. Preserve full extent near the horizon.
function terrainAxis(value) {
  const t = Math.abs(value) / 340;
  return Math.sign(value) * (115 * t + 225 * t ** 8);
}
const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs);
terrainGeo.rotateX(-Math.PI / 2);

const tPos = terrainGeo.attributes.position;
const tColors = new Float32Array(tPos.count * 3);
const colTmp = new THREE.Color();

for (let i = 0; i < tPos.count; i++) {
  const vx = terrainAxis(tPos.getX(i));
  const vz = terrainAxis(tPos.getZ(i));
  tPos.setX(i, vx);
  tPos.setZ(i, vz);
  const vy = getTerrainY(vx, vz);
  tPos.setY(i, vy);

  const tcX = tigrisCenterX(vz);
  const tHW = tigrisHalfW(vz);
  const eastOfRiver = vx > tcX + tHW - 2;
  const inSouthWadi = vx < tcX + 4 && Math.abs(vz - southWadiZ(vx)) < 10;
  const inWestWadi = vz > -62 && vz < 80 && Math.abs(vx - westWadiX(vz)) < 8.5;

  if (moatIncision(vx, vz) > 0.055) {
    colTmp.setHex(0x988263);
  } else if (vy < 0.24) {
    // Wet riverbed silt
    colTmp.setHex(0x6b6046);
  } else if (vy < 0.56 && Math.abs(vx - tcX) < tHW + 6) {
    // Sandy alluvial riverbars & banks
    colTmp.setHex(0xd2c09c);
  } else if (eastOfRiver && vy < 1.35) {
    // Fertile olive-green Tigris eastern floodplain
    colTmp.setHex(0xa8ad7d);
  } else if (eastOfRiver) {
    // Upper Eastern Tigris Terrace (Makhmur plain margin)
    colTmp.setHex(0xc4ad8a);
  } else if (inSouthWadi || inWestWadi) {
    // Gravelly pale dry wadi bed
    colTmp.setHex(0xab9775);
  } else if (vy > 6.5) {
    // Sunlit high limestone/gypsum crest of Jabal Makhul
    colTmp.setHex(0xd9c7a3);
  } else if (vy > 3.0) {
    // Stratified rocky Makhul escarpment slopes
    colTmp.setHex(0xb59a78);
  } else {
    // Arid Jazira gravel steppe
    colTmp.setHex(0xc2ab87);
  }
  tColors[i * 3] = colTmp.r;
  tColors[i * 3 + 1] = colTmp.g;
  tColors[i * 3 + 2] = colTmp.b;
}
terrainGeo.setAttribute("color", new THREE.BufferAttribute(tColors, 3));
terrainGeo.computeVertexNormals();

const ground = new THREE.Mesh(
  terrainGeo,
  stdMat({
    vertexColors: true,
    map: groundTex,
    bumpMap: moundBump,
    bumpScale: 0.28,
    roughness: 0.95,
  }),
);
ground.receiveShadow = true;
generatedWorld.add(ground);

// Generate Real 3D Topographic Contour Lines (every 10 m = 1.0 unit elevation) via Marching Squares
const contourGroup = new THREE.Group();
(function buildContours() {
  const step = 4.0;
  const half = 310;
  const cols = Math.floor((half * 2) / step);
  const grid = [];
  for (let r = 0; r <= cols; r++) {
    const row = new Float32Array(cols + 1);
    const z = -half + r * step;
    for (let c = 0; c <= cols; c++) {
      row[c] = getTerrainY(-half + c * step, z);
    }
    grid.push(row);
  }
  const levels = [1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0, 9.0, 10.0, 11.0];
  const minorVerts = [];
  const majorVerts = [];

  for (let li = 0; li < levels.length; li++) {
    const lv = levels[li];
    const target = lv % 3 === 0 ? majorVerts : minorVerts;
    for (let r = 0; r < cols; r++) {
      const z0 = -half + r * step,
        z1 = z0 + step;
      for (let c = 0; c < cols; c++) {
        const x0 = -half + c * step,
          x1 = x0 + step;
        const v00 = grid[r][c],
          v10 = grid[r][c + 1],
          v11 = grid[r + 1][c + 1],
          v01 = grid[r + 1][c];
        const pts = [];
        if (v00 < lv !== v10 < lv) pts.push([x0 + ((lv - v00) / (v10 - v00)) * step, z0]);
        if (v10 < lv !== v11 < lv) pts.push([x1, z0 + ((lv - v10) / (v11 - v10)) * step]);
        if (v11 < lv !== v01 < lv) pts.push([x1 - ((lv - v11) / (v01 - v11)) * step, z1]);
        if (v01 < lv !== v00 < lv) pts.push([x0, z1 - ((lv - v01) / (v00 - v01)) * step]);
        if (pts.length >= 2) {
          target.push(pts[0][0], lv + 0.08, pts[0][1], pts[1][0], lv + 0.08, pts[1][1]);
        }
      }
    }
  }
  const makeLines = (arr, color, op) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(arr, 3));
    return new THREE.LineSegments(
      geo,
      new THREE.LineBasicMaterial({ color, transparent: true, opacity: op }),
    );
  };
  contourGroup.add(makeLines(minorVerts, 0x4b3822, 0.28));
  contourGroup.add(makeLines(majorVerts, 0xf2d08b, 0.45));
  S.add(contourGroup);
})();

// Dynamic Sinuous Tigris River Water Surface (matches incised DEM channel exactly)
const riverWaterGeo = new THREE.PlaneGeometry(58, 680, 12, 680);
riverWaterGeo.rotateX(-Math.PI / 2);
const rwPos = riverWaterGeo.attributes.position;
for (let i = 0; i < rwPos.count; i++) {
  const localX = rwPos.getX(i);
  const vz = rwPos.getZ(i);
  rwPos.setX(i, tigrisCenterX(vz) + (localX / 29) * tigrisHalfW(vz));
}
riverWaterGeo.computeVertexNormals();
const riverMat = new THREE.MeshStandardMaterial({
  map: riverTex,
  color: 0x7d9fae, // 1.29.1 desaturated: turquoise strip in new town too salient
  roughness: 0.26,
  metalness: 0.15,
  transparent: true,
  opacity: 0.92,
});
const river = new THREE.Mesh(riverWaterGeo, riverMat);
river.position.y = 0.25;
river.receiveShadow = true;
generatedWorld.add(river);

// Ancient Northern Tigris Paleochannel Water/Silt Sheet (matches northBranchZ)
const armShape = new THREE.Shape(armOutline.map(([x, z]) => new THREE.Vector2(x, -z)));
const branchGeo = new THREE.ShapeGeometry(armShape);
branchGeo.rotateX(-Math.PI / 2);
const branch = new THREE.Mesh(branchGeo, riverMat);
branch.position.y = 0.245;
generatedWorld.add(branch);

// Triangular Rocky Promontory of Assur (Top satellite tell texture + stratified sandstone cliff sides)
// moundPts: KB promontory_polygon_meters (declared with the other KB terrain inputs)
const moundShape = new THREE.Shape();
moundShape.moveTo(moundPts[0][0], moundPts[0][1]);
for (let i = 1; i < moundPts.length; i++) moundShape.lineTo(moundPts[i][0], moundPts[i][1]);
moundShape.closePath();

const moundGeo = new THREE.ExtrudeGeometry(moundShape, {
  depth: 1.65,
  bevelEnabled: true,
  bevelThickness: 0,
  bevelSize: 0.32,
  bevelSegments: 2,
});
const mPos = moundGeo.attributes.position;
const mUv = [];
for (let i = 0; i < mPos.count; i++) {
  mUv.push(
    (mPos.getX(i) - MOUND_BBOX.minX) / (MOUND_BBOX.maxX - MOUND_BBOX.minX),
    (mPos.getY(i) - MOUND_BBOX.minZ) / (MOUND_BBOX.maxZ - MOUND_BBOX.minZ),
  );
}
moundGeo.setAttribute("uv", new THREE.Float32BufferAttribute(mUv, 2));

const moundTopMat = stdMat({ map: moundTex, bumpMap: moundBump, bumpScale: 0.018, roughness: 0.94 });
const moundSideMat = stdMat({ map: cliffTex, bumpMap: cliffTex, bumpScale: 0.3, roughness: 0.95 });
const mound = new THREE.Mesh(moundGeo, [moundTopMat, moundSideMat]);
mound.rotation.x = Math.PI / 2;
mound.position.y = 1.65;
mound.receiveShadow = true;
generatedWorld.add(mound);

// Elevated Northern Sacred Precinct Terrace (Citadel plateau from Mušlālu to Assur Temple)
// northTerracePts: KB northern_terrace_polygon_meters (declared with the other KB terrain inputs)
const northTerrace = new THREE.Shape();
northTerrace.moveTo(northTerracePts[0][0], northTerracePts[0][1]);
for (let i = 1; i < northTerracePts.length; i++)
  northTerrace.lineTo(northTerracePts[i][0], northTerracePts[i][1]);
northTerrace.closePath();

const ntGeo = new THREE.ExtrudeGeometry(northTerrace, { depth: 0.65, bevelEnabled: false });
const ntPos = ntGeo.attributes.position;
const ntUv = [];
for (let i = 0; i < ntPos.count; i++) {
  ntUv.push(
    (ntPos.getX(i) - MOUND_BBOX.minX) / (MOUND_BBOX.maxX - MOUND_BBOX.minX),
    ((ntPos.getY(i) - MOUND_BBOX.minZ) / (MOUND_BBOX.maxZ - MOUND_BBOX.minZ)) * 3,
  );
}
ntGeo.setAttribute("uv", new THREE.Float32BufferAttribute(ntUv, 2));
const ntMesh = new THREE.Mesh(ntGeo, [
  stdMat({ color: 0xd8c194, map: moundTex, bumpMap: moundBump, bumpScale: 0.16, roughness: 0.92 }),
  moundSideMat,
]);
ntMesh.rotation.x = Math.PI / 2;
ntMesh.position.y = 2.3;
ntMesh.receiveShadow = true;
generatedWorld.add(ntMesh);

// Point-in-polygon algorithm for continuous physical surface tracking
function pointInPoly(px, pz, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0],
      zi = poly[i][1];
    const xj = poly[j][0],
      zj = poly[j][1];
    const intersect = zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

// Unified Continuous Surface Elevation Function (1u = 10m)
// Corrects ground disconnection: bonds buildings, walls, grid lines, and first-person walk mode
function getSurfaceElevation(x, z) {
  if (pointInPoly(x, z, northTerracePts)) {
    return 2.3; // Elevated Northern Sacred Precinct Terrace
  }
  if (pointInPoly(x, z, moundPts)) {
    return 1.65;
  }
  return getTerrainY(x, z);
}

// Assyrian Stone Quay Revetment Wall along the NE Tigris Bluff (Andrae 1938 Abb. 14)
const quaySolids = [];
function makeQuayWall(pts) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, z1] = pts[i],
      [x2, z2] = pts[i + 1];
    const len = Math.hypot(x2 - x1, z2 - z1);
    const ang = Math.atan2(z2 - z1, x2 - x1);
    const seg = new THREE.Mesh(new THREE.BoxGeometry(len + 0.04, 1.6, 0.65), matStoneQuay);
    seg.position.set((x1 + x2) / 2, 1.05, (z1 + z2) / 2);
    seg.rotation.y = -ang;
    seg.castShadow = true;
    seg.receiveShadow = true;
    quaySolids.push(seg);
    generatedWorld.add(seg);
  }
}
makeQuayWall(DATA.QUAY_WALL);

// Double Fortification Walls with Projecting Bastion Towers & City Gate Portals
const wallGroups = [];
const historicalClosures = [];
// Project the brick courses at a consistent scale on all box faces.
function masonryUV(mesh) {
  const { position: p, normal: n, uv } = mesh.geometry.attributes;
  const r = mesh.material.map?.repeat;
  if (!r) return;
  for (let i = 0; i < p.count; i++) {
    const u = Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) : p.getX(i);
    const v = Math.abs(n.getY(i)) > 0.5 ? p.getZ(i) : p.getY(i);
    uv.setXY(i, (u * 1.65) / r.x, (v * 1.65) / r.y);
  }
}
function makeWall(pts, { height: h, width: thick, spacing }, isInner) {
  const grp = new THREE.Group();
  const wm = stdMat({
    color: isInner ? 0xb18457 : 0xbd9264,
    map: wallLibn.diff,
    bumpMap: wallLibn.bump,
    bumpScale: 0.013,
    roughness: 0.94,
  });

  // Stepped merlons [documented in reliefs] collected as instances:
  // three shrinking steps per merlon along both wall edges and tower tops.
  const merlonXforms = [];
  const addMerlon = (x, topY, z, ang) => merlonXforms.push([x, topY, z, ang]);
  const side = isInner ? "inner" : pts === DATA.OUTER_WALL ? "outer" : "north";
  grp.name = side;
  const cum = [0];
  for (let i = 1; i < pts.length; i++)
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const cuts = [];
  for (let g = 0; g < GATE_OPENINGS.length; g++) {
    const gate = GATE_OPENINGS[g];
    if (gate.wall !== side) continue;
    let bestD = Infinity,
      bestS = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i],
        [bx, bz] = pts[i + 1];
      const vx = bx - ax,
        vz = bz - az,
        L = Math.hypot(vx, vz);
      if (L < 1e-6) continue;
      const t = Math.max(0, Math.min(1, ((gate.x - ax) * vx + (gate.z - az) * vz) / (L * L)));
      const d = Math.hypot(gate.x - ax - t * vx, gate.z - az - t * vz);
      if (d < bestD) {
        bestD = d;
        bestS = cum[i] + t * L;
      }
    }
    if (bestD > 0.12) throw Error("Off wall: " + gate.id);
    // Clear the whole passage at oblique wall crossings, leaving the jambs embedded.
    const radius = gate.span / 2 + (gate.id === "south_inner_gate" ? 0.57 : 0.32);
    cuts.push([bestS - radius, bestS + radius]);
    if (gate.id === "tigris_gate") {
      const i = cum.findIndex((s) => s >= bestS && s > 0);
      const [x, z] = pts[i - 1],
        [u, v] = pts[i];
      const t = (bestS - cum[i - 1]) / (cum[i] - cum[i - 1]);
      const closure = new THREE.Mesh(new THREE.BoxGeometry(radius * 2 + 0.25, h, thick), wm);
      closure.position.set(x + t * (u - x), 1.65 + h / 2, z + t * (v - z));
      closure.rotation.y = -Math.atan2(v - z, u - x);
      historicalClosures.push(closure);
      grp.add(closure);
    }
  }

  const footingH = pts === DATA.NORTH_WALL ? 2.3 : 1.65;
  const totalH = h + footingH;
  // Wall base: highest surface across the wall footprint, so a wall on the plateau rim sits on the plateau
  const wallBase = (x, z, nx, nz) => {
    const o = thick / 2 + 0.35;
    // within the mound's 1.3u bevel apron the plateau slab still covers the ground
    const onBevel = moundDistance(x, z) < 1.3 ? 1.65 : -Infinity;
    return Math.max(
      onBevel,
      getSurfaceElevation(x, z),
      getSurfaceElevation(x + nx * o, z + nz * o),
      getSurfaceElevation(x - nx * o, z - nz * o),
    );
  };

  for (let i = 0; i < pts.length - 1; i++) {
    const x1 = pts[i][0],
      z1 = pts[i][1];
    const x2 = pts[i + 1][0],
      z2 = pts[i + 1][1];
    const segLen = Math.hypot(x2 - x1, z2 - z1);
    // Tabira's side walls replace the two internal junction links.
    if (isInner && DATA.TABIRA_LINKS.includes(i)) continue;
    if (segLen < 0.01) continue;

    const ux = (x2 - x1) / segLen;
    const uz = (z2 - z1) / segLen;
    const ang = Math.atan2(z2 - z1, x2 - x1);

    // Pieces of this segment left after removing the gate openings (in segment parameter t)
    let pieces = [[0, 1]];
    for (let c = 0; c < cuts.length; c++) {
      const c0 = (cuts[c][0] - cum[i]) / segLen,
        c1 = (cuts[c][1] - cum[i]) / segLen;
      if (c1 <= 0 || c0 >= 1) continue;
      const next = [];
      for (const [p0, p1] of pieces) {
        if (c0 > p0) next.push([p0, Math.min(p1, c0)]);
        if (c1 < p1) next.push([Math.max(p0, c1), p1]);
      }
      pieces = next.filter(([p0, p1]) => p1 > p0);
    }

    for (const [tStart, tEnd] of pieces) {
      const cx1 = x1 + ux * tStart * segLen;
      const cz1 = z1 + uz * tStart * segLen;
      const cx2 = x1 + ux * tEnd * segLen;
      const cz2 = z1 + uz * tEnd * segLen;
      const cleanLen = Math.hypot(cx2 - cx1, cz2 - cz1);
      if (cleanLen < 0.005) continue;

      // Subdivide into ≤15m chunks so the wall smoothly follows topographic slopes
      const subCount = Math.max(1, Math.ceil(cleanLen / 1.5));
      for (let s = 0; s < subCount; s++) {
        const st1 = s / subCount;
        const st2 = (s + 1) / subCount;
        const sx1 = cx1 + (cx2 - cx1) * st1;
        const sz1 = cz1 + (cz2 - cz1) * st1;
        const sx2 = cx1 + (cx2 - cx1) * st2;
        const sz2 = cz1 + (cz2 - cz1) * st2;
        const subLen = Math.hypot(sx2 - sx1, sz2 - sz1);
        const mx = (sx1 + sx2) / 2;
        const mz = (sz1 + sz2) / 2;
        const baseElev = wallBase(mx, mz, -uz, ux);

        const seg = new THREE.Mesh(new THREE.BoxGeometry(subLen + 0.075, totalH, thick), wm);
        seg.position.set(mx, baseElev + (h - footingH) / 2, mz);
        seg.rotation.y = -ang;
        seg.castShadow = true;
        seg.receiveShadow = true;
        grp.add(seg);
        // Merlons on the wall walk edges; top of wall = baseElev + h.
        for (let d = 0.42; d < subLen; d += 0.85) {
          const px = sx1 + ux * d, pz = sz1 + uz * d;
          for (const e of [-1, 1])
            addMerlon(px - uz * e * (thick / 2 - 0.14), baseElev + h,
              pz + ux * e * (thick / 2 - 0.14), ang);
        }
      }
    }
  }
  // Nominal spacing along the complete polyline, independent of segment count.
  if (spacing > 0) {
    const step = spacing;
    for (let s = step / 2; s < cum.at(-1); s += step) {
      if (cuts.some(([a, b]) => s > a - 1.4 && s < b + 1.4)) continue;
      const i = cum.findIndex((v) => v >= s);
      const [x, z] = pts[i - 1],
        [u, v] = pts[i],
        len = cum[i] - cum[i - 1],
        t = (s - cum[i - 1]) / len;
      const bx = x + t * (u - x),
        bz = z + t * (v - z);
      if (GATE_OPENINGS.some((p) => Math.hypot(bx - p.x, bz - p.z) < (p.id === "tab" ? 2.65 : 1.95)))
        continue;
      const tower = new THREE.Mesh(new THREE.BoxGeometry(0.65, footingH + h * 1.1, thick * 1.85), wm);
      tower.position.set(
        bx,
        wallBase(bx, bz, (z - v) / len, (u - x) / len) + h * 0.55 - footingH / 2,
        bz,
      );
      tower.rotation.y = -Math.atan2(v - z, u - x);
      tower.castShadow = tower.receiveShadow = true;
      grp.add(tower);
      const towerTop = wallBase(bx, bz, (z - v) / len, (u - x) / len) + h * 1.1;
      const tang = Math.atan2(v - z, u - x);
      for (const e of [-1, 1])
        for (const a of [-0.18, 0.18])
          addMerlon(bx + Math.cos(tang) * a - Math.sin(tang) * e * (thick * 0.925 - 0.14),
            towerTop, bz + Math.sin(tang) * a + Math.cos(tang) * e * (thick * 0.925 - 0.14), tang);
    }
  }
  if (merlonXforms.length) {
    const mGeo = new THREE.BoxGeometry(1, 1, 1);
    mGeo.translate(0, 0.5, 0);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 3; i++) {
      const inst = new THREE.InstancedMesh(mGeo, wm, merlonXforms.length);
      const f = 1 - i * 0.28;
      merlonXforms.forEach(([x, topY, z, ang], k) => {
        dummy.position.set(x, topY + i * 0.09, z);
        dummy.rotation.set(0, -ang, 0);
        dummy.scale.set(0.34 * f, 0.09, 0.28);
        dummy.updateMatrix();
        inst.setMatrixAt(k, dummy.matrix);
      });
      inst.castShadow = true;
      inst.receiveShadow = true;
      grp.add(inst);
    }
  }
  generatedWorld.add(grp);
  grp.children.forEach(masonryUV);
  wallGroups.push(grp);
}
// Outer Wall (šalhû — ~4.2m thick, ~11.5m high)
makeWall(DATA.OUTER_WALL, DATA.WALL_SPECS[0], false);
makeWall(DATA.INNER_WALL, DATA.WALL_SPECS[1], true);
makeWall(DATA.NORTH_WALL, DATA.WALL_SPECS[2], false);

// Walter Andrae's 100x100m Archaeological Grid (a..i West->East, 1..12 North->South)
// Conforms directly to the 3D terrain and mound surface without floating in the air
const gridGroup = new THREE.Group();
const gridMat = new THREE.LineBasicMaterial({ color: 0x3c2e1c, transparent: true, opacity: 0.35 });
const gridVerts = [];

// North-South grid lines (spaced every 10 units = 100 m)
for (let x = -70; x <= 80; x += 10) {
  for (let z = -60; z < 110; z += 2.5) {
    const zNext = Math.min(110, z + 2.5);
    const y1 = getSurfaceElevation(x, z) + 0.05;
    const y2 = getSurfaceElevation(x, zNext) + 0.05;
    gridVerts.push(x, y1, z, x, y2, zNext);
  }
}

// East-West grid lines (spaced every 10 units = 100 m)
for (let z = -60; z <= 110; z += 10) {
  for (let x = -70; x < 80; x += 2.5) {
    const xNext = Math.min(80, x + 2.5);
    const y1 = getSurfaceElevation(x, z) + 0.05;
    const y2 = getSurfaceElevation(xNext, z) + 0.05;
    gridVerts.push(x, y1, z, xNext, y2, z);
  }
}

const gGeo = new THREE.BufferGeometry();
gGeo.setAttribute("position", new THREE.Float32BufferAttribute(gridVerts, 3));
gridGroup.add(new THREE.LineSegments(gGeo, gridMat));
S.add(gridGroup);

const labels = [];
const clickMeshes = [];
const objMap = {};
const modeSwitchers = []; // {reconstruct: Group, ruins: Group}
