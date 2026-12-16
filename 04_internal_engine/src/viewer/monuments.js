/* ============================================================================
   [القسم 5] محرك تشكيل المباني والبلوكات ثلاثية الأبعاد
   يبني كل معلم في حالتين قابلتين للتبديل:
   - «إعادة التشكيل الآشوري» (وفق رسوم والتر أندريه 1938 ومخططات البعثة)
   - «إكساءات الأطلال» (وفق الحالة الراهنة في صور الأقمار الاصطناعية)
   كما يرسم أي بلوكات إضافية معرّفة في CUSTOM_BLOCKS باستخدام قاموس المواد.
   ============================================================================ */
function createArchMesh(span, height, depth, thickness, material) {
  const outerW = span + thickness * 2;
  const outerH = height + thickness;
  const shape = new THREE.Shape();
  shape.moveTo(-outerW / 2, 0);
  shape.lineTo(outerW / 2, 0);
  shape.lineTo(outerW / 2, outerH);
  shape.lineTo(-outerW / 2, outerH);
  shape.closePath();

  const hole = new THREE.Path();
  const r = span / 2;
  const springY = Math.max(0.15, height - r);
  hole.moveTo(-r, 0);
  hole.lineTo(-r, springY);
  hole.absarc(0, springY, r, Math.PI, 0, true);
  hole.lineTo(r, 0);
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, { depth: depth, bevelEnabled: false, curveSegments: 14 });
  geo.translate(0, 0, -depth / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// قوس نصف دائري بارز التاج (كعقود بوابة تابيرا الحقيقية التي يعلو قوسها الخارجي الجدران الجانبية)
function createProudArchMesh(span, springH, archThick, depth, wingW, wingH, material) {
  const rIn = span / 2;
  const rOut = rIn + archThick;
  const totalHalfW = rIn + wingW;
  const shape = new THREE.Shape();
  shape.moveTo(-totalHalfW, 0);
  shape.lineTo(-rIn, 0);
  shape.lineTo(-rIn, springH);
  shape.absarc(0, springH, rIn, Math.PI, 0, true);
  shape.lineTo(rIn, 0);
  shape.lineTo(totalHalfW, 0);
  shape.lineTo(totalHalfW, wingH);
  // Step up cleanly onto the curved outer ring of the proud semicircular arch
  const dx = Math.sqrt(Math.max(0.01, rOut * rOut - Math.pow(Math.max(0, wingH - springH), 2)));
  const angR = Math.atan2(Math.max(0, wingH - springH), dx);
  shape.lineTo(dx, wingH);
  shape.absarc(0, springH, rOut, angR, Math.PI - angR, false);
  shape.lineTo(-totalHalfW, wingH);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: depth, bevelEnabled: false, curveSegments: 18 });
  geo.translate(0, 0, -depth / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function addPalmTree(parent, x, y, z) {
  const trunkMat = stdMat({ color: 0x6e4e32, roughness: 0.95 });
  const leafMat = stdMat({ color: 0x55703f, roughness: 0.85, side: THREE.DoubleSide });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 1.35, 6), trunkMat);
  trunk.position.set(x, y + 0.67, z);
  trunk.castShadow = true;
  parent.add(trunk);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + (i % 3) * 0.09;
    const pivot = new THREE.Group();
    pivot.position.set(x, y + 1.36, z);
    pivot.rotation.y = -a;
    // 1.29: narrower, longer, more droop — soft crown, not a star.
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.17, 1.12, 5), leafMat);
    const fs = 0.88 + 0.07 * ((i * 5) % 4);
    frond.scale.set(fs, fs, 0.4 * fs); // 1.29.1 wider blade: top reads rosette, not star
    frond.position.set(0.46 * fs, 0.02, 0);
    frond.rotation.z = -Math.PI / (1.85 + 0.09 * (i % 3));
    frond.castShadow = true;
    pivot.add(frond);
    parent.add(pivot);
  }
}

// Stepped merlons [documented: reliefs show three-step crenellations on
// walls, towers and temple gates — not on every house]. Each merlon is
// three stacked, shrinking steps; total height unchanged from before.
function addCrenellations(targetGrp, w, d, topY, mat, id, inset = 0.14) {
  const step = 0.95;
  const cw = 0.42,
    ch = 0.36,
    cd = 0.34;
  const merlon = (x, z, alongX) => {
    for (let i = 0; i < 3; i++) {
      const f = 1 - i * 0.28;
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(alongX ? cw * f : cd, ch / 3, alongX ? cd : cw * f),
        mat,
      );
      m.position.set(x, topY + (ch / 3) * (i + 0.5), z);
      m.castShadow = true;
      m.userData = { monumentId: id };
      targetGrp.add(m);
    }
  };
  // Merlons centred on the wall thickness (inset = half wall width), not
  // perched on the outer edge where they read as flat hatch marks.
  for (let x = -w / 2 + inset + 0.2; x <= w / 2 - inset - 0.2; x += step)
    for (let z of [-d / 2 + inset, d / 2 - inset]) merlon(x, z, true);
  for (let z = -d / 2 + inset + 0.6; z <= d / 2 - inset - 0.6; z += step)
    for (let x of [-w / 2 + inset, w / 2 - inset]) merlon(x, z, false);
}

const buildingStairs = [];
const gateApproaches = [];
function approachElevation(x, z) {
  let y = getSurfaceElevation(x, z);
  for (const { o, start, edge, end, low, high, landing, run, n } of gateApproaches) {
    const a = (o.rot * Math.PI) / 180;
    const t = (x - o.x) * Math.sin(a) - (z - o.z) * Math.cos(a);
    const u = (x - o.x) * Math.cos(a) + (z - o.z) * Math.sin(a);
    if (landing) {
      if (Math.abs(u) <= 0.32 && t >= -0.9 && t <= 1.5) y = Math.max(y, high);
      if (Math.abs(t - landing) <= 0.23 && u < -0.32 && u >= -0.32 - run)
        y = Math.max(y, high - ((high - low) * Math.ceil(((-u - 0.32) * n) / run)) / n);
    } else if (Math.abs(u) <= 0.39 && t >= -o.d / 2 && t <= end)
      y = Math.max(y, high + (low - high) * Math.max(0, (t - edge) / (end - edge)));
  }
  for (const { o, start, run, count, rise, baseY } of buildingStairs) {
    if (!objMap[o.id].grp.visible || UI.renderMode === "ruins") continue;
    const a = (o.rot * Math.PI) / 180,
      x0 = x - o.x,
      z0 = z - o.z;
    const along = z0 * Math.cos(a) - x0 * Math.sin(a);
    const across = x0 * Math.cos(a) + z0 * Math.sin(a);
    if (Math.abs(across) < 0.39 && along >= 0 && along <= start + run) {
      const i = Math.floor((Math.max(0, along - start) * count) / run);
      y = Math.max(y, baseY + rise * (1 - i / count));
    }
  }
  return y;
}
function buildMonument(o) {
  const grp = new THREE.Group();
  const portals = GATE_OPENINGS.filter((p) => p.id === o.id);
  const baseY = portals.length ? (o.id === "mushlalu_gate" ? 2.3 : 1.65) : getSurfaceElevation(o.x, o.z);
  const mMud = matMud(o.c);
  const mDark = matMud(new THREE.Color(o.c).multiplyScalar(0.84).getHex());
  const mTemp = matTemple(o.c);

  // Ground Anchoring Foundation Socle (Kisû / تمهيد الأساسات الأثري)
  // Deep subterranean footing extending 0.45 units (4.5 m) downward into the ground
  // Eliminates all floating daylight and seamlessly bonds every building to the tell/terrace surface
  const fDepth = 0.45;
  const foundationMat = matMud(new THREE.Color(o.c).multiplyScalar(0.7).getHex());
  const foundation = new THREE.Mesh(
    new THREE.BoxGeometry(o.w * 1.01, fDepth, o.d * 1.01),
    foundationMat,
  );
  const footingCenter = baseY - fDepth / 2 + 0.02;
  const footingVertices = foundation.geometry.attributes.position;
  const yaw = (o.rot * Math.PI) / 180;
  for (let i = 0; i < footingVertices.count; i++) {
    if (footingVertices.getY(i) > 0) continue;
    const x = footingVertices.getX(i), z = footingVertices.getZ(i);
    const surface = getSurfaceElevation(
      o.x + x * Math.cos(yaw) - z * Math.sin(yaw),
      o.z + x * Math.sin(yaw) + z * Math.cos(yaw),
    );
    footingVertices.setY(i, Math.min(footingVertices.getY(i), surface - footingCenter - 0.05));
  }
  foundation.geometry.computeVertexNormals();
  foundation.position.set(0, footingCenter, 0);
  foundation.receiveShadow = true;
  foundation.userData = { monumentId: o.id, slopedAccess: true };
  if (!portals.length) grp.add(foundation);

  function addBox(target, w, h, d, x, y, z, material) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material || mMud);
    if (mesh.material.map && mesh.material !== matGlaze && mesh.material !== matStoneQuay)
      masonryUV(mesh);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = { monumentId: o.id };
    target.add(mesh);
    clickMeshes.push(mesh);
    return mesh;
  }

  if (o.style === "ziggurat") {
    const recGrp = new THREE.Group();
    const ruinGrp = new THREE.Group();
    // Reconstruction: 4 stepped mudbrick tiers + monumental stairway + summit shrine
    for (let i = 0; i < 4; i++) {
      const f = 1 - i * 0.19;
      const th = (o.h * 0.88) / 4;
      addBox(
        recGrp,
        o.w * f,
        th,
        o.d * f,
        0,
        baseY + th / 2 + i * th,
        0,
        i % 2 ? surfaces.palace : surfaces.house,
      );
      const top = baseY + (i + 1) * th;
      addBox(recGrp, o.w * f + 0.035, 0.056, o.d * f + 0.035, 0, top - 0.035, 0, surfaces.coping);
      for (let j = -2; j <= 2; j++)
        for (const s of [-1, 1]) {
          const off = j * o.w * f * 0.175;
          addBox(
            recGrp,
            0.16,
            th - 0.08,
            0.13,
            (s * o.w * f) / 2,
            top - th / 2 - 0.03,
            off,
            surfaces.palace,
          );
          if (j !== 0 || s === -1)
            addBox(
              recGrp,
              0.13,
              th - 0.08,
              0.16,
              off,
              top - th / 2 - 0.03,
              (s * o.d * f) / 2,
              surfaces.palace,
            );
        }
    }
    // Keep the summit within the overall recorded height. Steps meet the upper tier.
    const rise = o.h * 0.88;
    const crown = baseY + rise,
      shrineHeight = o.h - rise - 0.048;
    for (const sign of [-1, 1]) {
      addBox(
        recGrp,
        0.14,
        shrineHeight,
        1.5,
        0.68 * sign,
        crown + shrineHeight / 2,
        0,
        surfaces.sanctuary,
      );
      addBox(
        recGrp,
        0.49,
        shrineHeight,
        0.14,
        0.365 * sign,
        crown + shrineHeight / 2,
        0.68,
        surfaces.sanctuary,
      );
      addBox(recGrp, 0.11, 0.32, 0.1, 0.23 * sign, crown + 0.16, 0.76, surfaces.pale);
    }
    addBox(recGrp, 1.22, shrineHeight, 0.14, 0, crown + shrineHeight / 2, -0.68, surfaces.sanctuary);
    addBox(recGrp, 0.46, 0.05, 0.17, 0, crown + shrineHeight - 0.025, 0.69, surfaces.timber);
    roofPanel(addBox(recGrp, 1.58, 0.048, 1.58, 0, baseY + o.h - 0.024, 0, surfaces.cap));
    const run = 5.4,
      start = o.d * 0.215,
      count = Math.ceil(rise / 0.018);
    buildingStairs.push({ o, start, run, count, rise, baseY });
    const steps = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.78, 1, run / count),
      matBaked(0xc4955c),
      count,
    );
    steps.userData.navigationSurface = true;
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      const h = rise * (1 - i / count);
      matrix.makeScale(1, h, 1).setPosition(0, baseY + h / 2, start + (run * (i + 0.5)) / count);
      steps.setMatrixAt(i, matrix);
    }
    steps.castShadow = steps.receiveShadow = true;
    steps.userData.monumentId = o.id;
    recGrp.add(steps);
    clickMeshes.push(steps);
    // Satellite Ruins: Eroded conical-pyramidal mudbrick core with vertical rain-erosion rills
    const coneBase = new THREE.Mesh(
      new THREE.CylinderGeometry(1.6, o.w * 0.54, o.h * 0.94, 14, 4),
      matErodedZig,
    );
    coneBase.position.set(0, baseY + o.h * 0.47, 0);
    coneBase.castShadow = true;
    coneBase.receiveShadow = true;
    coneBase.userData = { monumentId: o.id };
    ruinGrp.add(coneBase);
    clickMeshes.push(coneBase);
    // Weathered mudbrick apron
    const apron = new THREE.Mesh(
      new THREE.CylinderGeometry(o.w * 0.52, o.w * 0.62, 0.65, 12),
      matErodedZig,
    );
    apron.position.set(0, baseY + 0.32, 0);
    apron.receiveShadow = true;
    apron.userData = { monumentId: o.id };
    ruinGrp.add(apron);

    ruinGrp.visible = false;
    grp.add(recGrp, ruinGrp);
    modeSwitchers.push({ reconstruct: recGrp, ruins: ruinGrp });
  } else if (o.style === "ashur_temple") {
    const recGrp = new THREE.Group();
    const ruinGrp = new THREE.Group();
    const wt = 1.3;
    // Platform & Great Forecourt + Sanctuary Cella
    addBox(recGrp, o.w, 0.55, o.d, 0, baseY + 0.275, 0, mDark);
    addBox(recGrp, o.w, o.h, wt, 0, baseY + o.h / 2, -o.d / 2 + wt / 2, mTemp);
    addBox(recGrp, o.w, o.h, wt, 0, baseY + o.h / 2, o.d / 2 - wt / 2, mTemp);
    addBox(recGrp, wt, o.h, o.d - wt * 2, -o.w / 2 + wt / 2, baseY + o.h / 2, 0, mTemp);
    addBox(
      recGrp,
      wt * 1.4,
      o.h * 1.15,
      o.d - wt * 2,
      o.w / 2 - wt * 0.7,
      baseY + (o.h * 1.15) / 2,
      0,
      mTemp,
    );
    // Sennacherib's East Forecourt (Ostanbau) extending NE toward Tigris bluff
    addBox(recGrp, 2.4, o.h * 0.82, o.d * 0.76, o.w / 2 + 1.15, baseY + o.h * 0.41, 0, mTemp);
    // Continuous glazed-brick bands hugging the long walls [documented
    // colours: GlAssur; distribution along the facade inferred]. Thin
    // band meshes proud of the wall face, UV-tiled so rosettes stay in
    // scale along the full 110 m length — not a detached portal slab.
    const glazeBand = (len, x, y, z, rotY) => {
      const band = new THREE.Mesh(new THREE.BoxGeometry(len, 0.38, 0.12), matGlaze); // 1.29 prouder/taller: opposite wall read as missing
      const uv = band.geometry.attributes.uv;
      for (let i = 0; i < uv.count; i++)
        uv.setX(i, uv.getX(i) * Math.max(1, Math.round(len / 1.1))); // 1.29.1: fewer repeats, rosette/yellow not squished away
      band.position.set(x, y, z);
      band.rotation.y = rotY;
      band.castShadow = true;
      band.userData = { monumentId: o.id };
      recGrp.add(band);
      clickMeshes.push(band);
    };
    for (const side of [-1, 1])
      for (const fy of [0.8, 0.54])
        glazeBand(o.w - 0.4, 0, baseY + o.h * fy, side * (o.d / 2 + 0.06), 0); // both long walls
    for (const fy of [0.8, 0.54]) // west front + Ostanbau east face
      glazeBand(o.d - 0.4, -o.w / 2 - 0.06, baseY + o.h * fy, 0, Math.PI / 2);
    glazeBand(o.d * 0.72, o.w / 2 + 1.15 + 1.24, baseY + o.h * 0.66, 0, Math.PI / 2);
    // Stepped battlements (Andrae 1938), centred on the 1.3-unit walls
    addCrenellations(recGrp, o.w, o.d, baseY + o.h, mTemp, o.id, wt / 2);

    // Ruins: Low eroded wall foundations
    addBox(ruinGrp, o.w, 0.45, o.d, 0, baseY + 0.225, 0, mDark);
    addBox(ruinGrp, o.w, 0.75, wt, 0, baseY + 0.375, -o.d / 2 + wt / 2, matErodedZig);
    addBox(ruinGrp, o.w, 0.75, wt, 0, baseY + 0.375, o.d / 2 - wt / 2, matErodedZig);
    addBox(ruinGrp, wt, 0.75, o.d - wt * 2, -o.w / 2 + wt / 2, baseY + 0.375, 0, matErodedZig);
    addBox(ruinGrp, wt * 1.3, 0.85, o.d - wt * 2, o.w / 2 - wt * 0.65, baseY + 0.425, 0, matErodedZig);

    ruinGrp.visible = false;
    grp.add(recGrp, ruinGrp);
    modeSwitchers.push({ reconstruct: recGrp, ruins: ruinGrp });
  } else if (o.style === "twin_zig") {
    const recGrp = new THREE.Group();
    const ruinGrp = new THREE.Group();
    // Fortified courtyard perimeter + twin-towered SE gateway + twin inner sanctuary portals (Andrae 1909)
    const awt = 0.85;
    addBox(recGrp, o.w, 0.35, o.d, 0, baseY + 0.175, 0, mDark);
    addBox(recGrp, o.w, o.h * 0.55, awt, 0, baseY + o.h * 0.275, -o.d / 2 + awt / 2, mTemp);
    addBox(recGrp, o.w, o.h * 0.55, awt, 0, baseY + o.h * 0.275, o.d / 2 - awt / 2, mTemp);
    addBox(recGrp, awt, o.h * 0.55, o.d, -o.w / 2 + awt / 2, baseY + o.h * 0.275, 0, mTemp);
    addBox(recGrp, awt, o.h * 0.55, o.d, o.w / 2 - awt / 2, baseY + o.h * 0.275, 0, mTemp);
    // Twin-towered front gate on SE wall
    addBox(recGrp, 0.65, o.h * 0.82, 0.95, -0.75, baseY + o.h * 0.41, o.d / 2, mTemp);
    addBox(recGrp, 0.65, o.h * 0.82, 0.95, 0.75, baseY + o.h * 0.41, o.d / 2, mTemp);
    // Twin inner sanctuary portals
    addBox(recGrp, 0.55, o.h * 0.78, 0.7, -0.6, baseY + o.h * 0.39, -0.25, mDark);
    addBox(recGrp, 0.55, o.h * 0.78, 0.7, 0.6, baseY + o.h * 0.39, -0.25, mDark);
    addCrenellations(recGrp, o.w, o.d, baseY + o.h * 0.55, mTemp, o.id, awt / 2);
    for (let s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const f = 1 - i * 0.22;
        addBox(
          recGrp,
          2.3 * f,
          0.56,
          2.3 * f,
          s * (o.w * 0.29),
          baseY + o.h * 0.48 + 0.28 + i * 0.56,
          -0.35,
          i % 2 ? mMud : mDark,
        );
      }
      // Ruins twin weathered mounds
      const moundCone = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.35, 1.35, 10), matErodedZig);
      moundCone.position.set(s * (o.w * 0.29), baseY + 0.95, -0.35);
      moundCone.castShadow = true;
      moundCone.userData = { monumentId: o.id };
      ruinGrp.add(moundCone);
      clickMeshes.push(moundCone);
    }
    addBox(ruinGrp, o.w, 0.55, o.d, 0, baseY + 0.275, 0, matErodedZig);
    ruinGrp.visible = false;
    grp.add(recGrp, ruinGrp);
    modeSwitchers.push({ reconstruct: recGrp, ruins: ruinGrp });
  } else if (portals.length) {
    const tab = o.id === "tab",
      brick = tab ? matBaked(0xc99c68) : matMud(0xb18b5c);
    const trim = matBaked(0x986641);
    const rec = new THREE.Group(),
      ruin = new THREE.Group();
    grp.add(rec, ruin);
    ruin.visible = false;
    modeSwitchers.push({ reconstruct: rec, ruins: ruin });
    for (const p of portals) {
      const offset = -Math.hypot(p.x - o.x, p.z - o.z);
      const side = tab ? 1.02 : (o.w - p.span) / 2 - 0.04;
      const depth = tab ? 0.88 : o.d;
      const cap = 0.115;
      addBox(grp, o.w, baseY + 0.015, o.d, 0, baseY / 2 + 0.0075, offset, matStoneQuay);
      for (const sx of [-1, 1]) {
        const x = (sx * (o.w - side)) / 2;
        for (const z of tab ? [-(o.d - depth) / 2, (o.d - depth) / 2] : [0]) {
          const center = offset + z;
          addBox(rec, side, o.h - cap, depth, x, baseY + (o.h - cap) / 2, center, brick);
          addBox(ruin, side, o.h * 0.33, depth, x, baseY + o.h * 0.165, center, matErodedZig);
          // Merlons remain within each tower footprint and its recorded total height.
          const count = Math.max(3, Math.round(side / 0.25));
          for (let j = 0; j < count; j++)
            for (const end of [-1, 1])
              addBox(
                rec,
                0.12,
                cap,
                0.115,
                x + side * ((j + 0.5) / count - 0.5),
                baseY + o.h - cap / 2,
                center + (end * (depth - 0.115)) / 2,
                brick,
              );
          for (let j = 1; j < Math.round(depth / 0.25); j++)
            addBox(
              rec,
              0.115,
              cap,
              0.12,
              x + (sx * (side - 0.115)) / 2,
              baseY + o.h - cap / 2,
              center + depth * (j / Math.round(depth / 0.25) - 0.5),
              brick,
            );
        }
        if (tab)
          for (const group of [rec, ruin]) {
            const h = group === rec ? 1.18 : 0.53;
            addBox(
              group,
              0.43,
              h,
              o.d - 2 * depth + 0.01,
              (sx * (o.w - 0.43)) / 2,
              baseY + h / 2,
              offset,
              brick,
            );
          }
      }
      for (const z of tab ? [-1.18, 0, 1.18] : [-o.d * 0.32, o.d * 0.32]) {
        for (const group of tab ? [rec, ruin] : [rec]) {
          const worn = group === ruin;
          const wing = tab && z === 0 ? o.w / 2 - p.span / 2 - 0.32 : tab ? 0.54 : 0.21;
          const arch = createProudArchMesh(
            p.span,
            worn ? 0.48 : 0.62,
            worn ? 0.12 : 0.175,
            tab ? 0.39 : 0.3,
            wing,
            worn ? 0.58 : 0.86,
            trim,
          );
          arch.position.set(0, baseY + 0.015, offset + z);
          arch.userData = { monumentId: o.id, portal: p.wall };
          group.add(arch);
          clickMeshes.push(arch);
          // Restrained glazed accent at the main gate only [inferred
          // distribution: report allows glazed touches at a principal
          // gate, not every gate; Berlin held a glazed wall section].
          if (tab && !worn && z !== 0)
            // Flush on each outer arch face (arch depth 0.39, face at
            // ±0.195), spanning the passage width — not floating above.
            addBox(group, p.span + 0.45, 0.17, 0.05, 0, baseY + o.h * 0.8,
              offset + z + Math.sign(z) * 0.22, matGlaze);
        }
      }
    }
    if (portals.length === 2) {
      const len = Math.hypot(portals[1].x - o.x, portals[1].z - o.z);
      addBox(grp, 0.58, 0.035, len - o.d, 0, baseY + 0.005, -len / 2, matStoneQuay);
    }
    // Illustrative access. The map supports the crossings but does not specify their grades.
    const accessMat = stdMat({ color: 0xbca27b, roughness: 0.94 });
    if (tab || o.id === "west_gate") {
      const start = tab ? 1.6 : Math.hypot(portals[1].x - o.x, portals[1].z - o.z) + o.d / 2;
      const edge = tab ? 3.95 : 7.6,
        end = edge + 6;
      const low = getTerrainY(...gateAxis(o, end));
      const high = baseY + 0.015;
      addBox(grp, 0.78, high, edge - start, 0, high / 2, -(edge + start) / 2, accessMat);
      const slope = addBox(grp, 0.78, high, end - edge, 0, high / 2, -(end + edge) / 2, accessMat);
      const pos = slope.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++)
        if (pos.getY(i) > 0 && pos.getZ(i) < 0) pos.setY(i, low - high / 2);
      slope.geometry.computeVertexNormals();
      slope.userData.slopedAccess = true;
      gateApproaches.push({ o, start, edge, end, low, high });
    }
    if (o.id === "mushlalu_gate") {
      const landing = 1.2,
        run = 4.1,
        n = 112;
      const low = 0.31,
        high = baseY + 0.015;
      addBox(grp, 0.64, high, 0.6, 0, high / 2, -landing, accessMat);
      for (let i = 0; i < n; i++) {
        const h = high - ((high - low) * (i + 1)) / n;
        addBox(grp, run / n, h, 0.46, -0.32 - ((i + 0.5) * run) / n, h / 2, -landing, accessMat);
      }
      gateApproaches.push({ o, landing, run, n, low, high });
    }
  } else if (o.style === "parthian") {
    // Parthian Palace: 4-Iwan central courtyard with vaulted barrel arches & carved white/cream gypsum stucco
    const recGrp = new THREE.Group();
    const ruinGrp = new THREE.Group();
    const wt = 1.45;
    // Paved courtyard floor
    addBox(recGrp, o.w, 0.35, o.d, 0, baseY + 0.175, 0, matMud(0xcbbca3));
    // 4 Corner blocks
    const cw = (o.w - 2.2) / 2,
      cd = (o.d - 2.0) / 2;
    for (let sx of [-1, 1]) {
      for (let sz of [-1, 1]) {
        addBox(
          recGrp,
          cw,
          o.h * 0.85,
          cd,
          sx * (o.w / 2 - cw / 2),
          baseY + o.h * 0.425,
          sz * (o.d / 2 - cd / 2),
          matStucco,
        );
      }
    }
    // 4 Monumental Vaulted Iwans (North, South, East, West facing the central courtyard)
    const nIwan = createArchMesh(1.75, o.h * 0.95, wt, 0.35, matStucco);
    nIwan.position.set(0, baseY + 0.25, -o.d / 2 + wt / 2);
    nIwan.userData = { monumentId: o.id };
    recGrp.add(nIwan);
    clickMeshes.push(nIwan);

    const sIwan = createArchMesh(1.75, o.h * 0.95, wt, 0.35, matStucco);
    sIwan.position.set(0, baseY + 0.25, o.d / 2 - wt / 2);
    sIwan.userData = { monumentId: o.id };
    recGrp.add(sIwan);
    clickMeshes.push(sIwan);

    const wIwan = createArchMesh(1.55, o.h * 0.92, wt, 0.35, matStucco);
    wIwan.rotation.y = Math.PI / 2;
    wIwan.position.set(-o.w / 2 + wt / 2, baseY + 0.25, 0);
    wIwan.userData = { monumentId: o.id };
    recGrp.add(wIwan);
    clickMeshes.push(wIwan);

    const eIwan = createArchMesh(1.55, o.h * 0.92, wt, 0.35, matStucco);
    eIwan.rotation.y = Math.PI / 2;
    eIwan.position.set(o.w / 2 - wt / 2, baseY + 0.25, 0);
    eIwan.userData = { monumentId: o.id };
    recGrp.add(eIwan);
    clickMeshes.push(eIwan);

    // Ruins state: lower weathered brick courtyard walls
    addBox(ruinGrp, o.w, 0.35, o.d, 0, baseY + 0.175, 0, mDark);
    addBox(ruinGrp, o.w, 0.65, wt * 0.8, 0, baseY + 0.325, -o.d / 2 + wt * 0.4, matErodedZig);
    addBox(ruinGrp, o.w, 0.65, wt * 0.8, 0, baseY + 0.325, o.d / 2 - wt * 0.4, matErodedZig);
    addBox(ruinGrp, wt * 0.8, 0.65, o.d, -o.w / 2 + wt * 0.4, baseY + 0.325, 0, matErodedZig);
    addBox(ruinGrp, wt * 0.8, 0.65, o.d, o.w / 2 - wt * 0.4, baseY + 0.325, 0, matErodedZig);

    ruinGrp.visible = false;
    grp.add(recGrp, ruinGrp);
    modeSwitchers.push({ reconstruct: recGrp, ruins: ruinGrp });
  } else if (o.style === "palace") {
    // Multi-courtyard Assyrian Palace (Old Palace P1 & East Palace P3)
    const wt = Math.min(o.w, o.d) * 0.18;
    addBox(grp, o.w, 0.38, o.d, 0, baseY + 0.19, 0, mDark);
    addBox(grp, o.w, o.h, wt, 0, baseY + o.h / 2, -o.d / 2 + wt / 2, mTemp);
    addBox(grp, o.w, o.h, wt, 0, baseY + o.h / 2, o.d / 2 - wt / 2, mTemp);
    addBox(grp, wt, o.h, o.d - wt * 2, -o.w / 2 + wt / 2, baseY + o.h / 2, 0, mTemp);
    addBox(grp, wt, o.h, o.d - wt * 2, o.w / 2 - wt / 2, baseY + o.h / 2, 0, mTemp);
    // Internal throne-room divider separating bābānu & bītānu courtyards
    addBox(grp, o.w - wt * 1.8, o.h * 0.92, wt * 0.85, 0, baseY + o.h * 0.46, 0.4, mMud);
  } else if (o.style === "temple_court") {
    const wt = Math.min(o.w, o.d) * 0.22;
    addBox(grp, o.w, 0.36, o.d, 0, baseY + 0.18, 0, mDark);
    addBox(grp, o.w, o.h, wt, 0, baseY + o.h / 2, -o.d / 2 + wt / 2, mTemp);
    addBox(grp, o.w, o.h, wt, 0, baseY + o.h / 2, o.d / 2 - wt / 2, mTemp);
    addBox(grp, wt, o.h, o.d - wt * 2, -o.w / 2 + wt / 2, baseY + o.h / 2, 0, mTemp);
    addBox(grp, wt, o.h, o.d - wt * 2, o.w / 2 - wt / 2, baseY + o.h / 2, 0, mTemp);
  } else if (o.style === "terrace") {
    addBox(grp, o.w, 0.72, o.d, 0, baseY + 0.36, 0, mDark);
    // Late Neo-Assyrian courtyard houses ("Pompeii" W1) on terrace
    const houses = [
      [-4.5, -3.2, 3.4, 2.8],
      [0.5, -3.5, 3.8, 3.0],
      [4.8, -2.5, 3.0, 3.2],
      [-3.8, 2.8, 3.6, 3.2],
      [2.5, 3.0, 4.2, 3.4],
    ];
    houses.forEach(([hx, hz, hw, hd]) => {
      const t = 0.65;
      addBox(grp, hw, 0.78, t, hx, baseY + 1.1, hz - hd / 2 + t / 2, mMud);
      addBox(grp, hw, 0.78, t, hx, baseY + 1.1, hz + hd / 2 - t / 2, mMud);
      addBox(grp, t, 0.78, hd - t * 2, hx - hw / 2 + t / 2, baseY + 1.1, hz, mMud);
      addBox(grp, t, 0.78, hd - t * 2, hx + hw / 2 - t / 2, baseY + 1.1, hz, mMud);
    });
  } else if (o.style === "stelae") {
    addBox(grp, o.w, 0.035, 1.28, 0, baseY + 0.0175, 0, mDark);
    const stelaMat = stdMat({ color: 0xd8cdb8, map: stoneQuayTex, roughness: 0.85 });
    for (let i = -4.6; i <= 4.6; i += 1.05) {
      // Northern royal row (taller tapered limestone stelae)
      addBox(grp, 0.16, 0.3, 0.09, i, baseY + 0.185, -0.45, stelaMat);
      // Southern limmu official clusters
      addBox(grp, 0.13, 0.21, 0.08, i + 0.28, baseY + 0.14, 0.45, stelaMat);
    }
  } else if (o.style === "house_n4") {
    // Courtyard Neo-Assyrian Exorcist's House + Library Wing
    foundation.material = surfaces.tile;
    masonryUV(foundation);
    const t = 0.11,
      entry = 0.16,
      mud = matMud(0xc4a472);
    const segment = (x, z, w, d, h = o.h, y = 0) => addBox(grp, w, h, d, x, baseY + y + h / 2, z, mud);
    const split = (x, z, width, opening) => {
      const leaf = (width - opening) / 2;
      for (const side of [-1, 1]) segment(x + (side * (leaf + opening)) / 2, z, leaf, t);
      segment(x, z, opening, t, o.h - 0.25, 0.25);
    };
    segment(0, -o.d / 2 + t / 2, o.w, t);
    split(0, o.d / 2 - t / 2, o.w, entry);
    for (const side of [-1, 1]) {
      segment((side * (o.w - t)) / 2, 0, t, o.d - 2 * t);
      for (const [z, d] of [
        [-0.72, 0.14],
        [-0.27, 0.32],
        [0.45, 0.68],
      ])
        segment(side * 0.56, z, 0.09, d);
      segment(side * 0.83, -0.26, 0.54, 0.08);
    }
    split(0, -0.32, 1.04, 0.15);
    for (const side of [-1, 1])
      roofPanel(addBox(grp, 0.49, 0.05, o.d - 0.2, side * 0.81, baseY + o.h - 0.085, 0, surfaces.roof));
    roofPanel(addBox(grp, 1.13, 0.05, 0.49, 0, baseY + o.h - 0.085, -0.56, surfaces.roof));
    addBox(grp, 0.31, 0.045, 0.15, 0, baseY + 0.28, o.d / 2 - 0.05, surfaces.timber);
    for (let i = -3; i <= 3; i++)
      addBox(grp, 0.045, 0.04, 0.14, i * 0.125, baseY + o.h - 0.13, -0.305, surfaces.timber);
  } else if (o.style === "andrae_house") {
    // Whitewashed German Expedition House (LMU Munich 2023 photos) + Courtyard Date Palms + Solar Panels
    addBox(grp, o.w, 0.25, o.d, 0, baseY + 0.125, 0, matMud(0xc8b99c));
    // U-shaped whitewashed wings
    addBox(grp, o.w, o.h, 0.9, 0, baseY + o.h / 2, -o.d / 2 + 0.45, matWhitewash);
    addBox(grp, 0.9, o.h, o.d - 0.9, -o.w / 2 + 0.45, baseY + o.h / 2, 0.45, matWhitewash);
    addBox(grp, 0.9, o.h, o.d - 0.9, o.w / 2 - 0.45, baseY + o.h / 2, 0.45, matWhitewash);
    // 2022–2023 LMU Solar Panel Array on north wing roof
    addBox(grp, 1.5, 0.08, 0.55, 0, baseY + o.h + 0.05, -o.d / 2 + 0.45, matSolar);
    // Courtyard palm trees
    addPalmTree(grp, 0.1, baseY + 0.22, 0.35);
    addPalmTree(grp, 2.35, baseY + 0.05, -0.4);
    addPalmTree(grp, -2.35, baseY + 0.05, 0.6);
  } else if (o.style === "nt1_complex") {
    // 2023–2025 LMU/SBAH NT1: Neo-Assyrian Building B (~260m²), Post-Assyrian Building C, Hellenistic Building A (~200m²) + Cylindrical Silo
    addBox(grp, o.w, 0.28, o.d, 0, baseY + 0.14, 0, mDark);
    const t = 0.34;
    // Building B lower Neo-Assyrian courtyard perimeter
    addBox(grp, o.w, 0.65, t, 0, baseY + 0.46, -o.d / 2 + t / 2, matMud(0xb9915c));
    addBox(grp, o.w, 0.65, t, 0, baseY + 0.46, o.d / 2 - t / 2, matMud(0xb9915c));
    addBox(grp, t, 0.65, o.d, -o.w / 2 + t / 2, baseY + 0.46, 0, matMud(0xb9915c));
    addBox(grp, t, 0.65, o.d, o.w / 2 - t / 2, baseY + 0.46, 0, matMud(0xb9915c));
    // Building A Hellenistic upper wing + Building C corner room
    addBox(
      grp,
      o.w * 0.55,
      0.95,
      o.d * 0.45,
      -o.w * 0.18,
      baseY + 0.62,
      -o.d * 0.16,
      matTemple(0xd6b57e),
    );
    addBox(grp, o.w * 0.32, 0.78, o.d * 0.36, o.w * 0.28, baseY + 0.54, o.d * 0.22, matMud(0xc9a36b));
    // Deep cylindrical clad Hellenistic grain silo (2025 campaign)
    const silo = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.95, 14), matBaked(0xb57d4a));
    silo.position.set(o.w * 0.26, baseY + 0.62, -o.d * 0.22);
    silo.castShadow = true;
    silo.userData = { monumentId: o.id };
    grp.add(silo);
    clickMeshes.push(silo);
  } else if (o.style === "parthian_tomb") {
    // 2023 LMU/SBAH 46 m² Vaulted Baked-Brick Parthian Chamber Tomb
    const bMat = matBaked(0xb97b4c);
    addBox(grp, o.w, 0.24, o.d, 0, baseY + 0.12, 0, mDark);
    const vault = createArchMesh(o.w * 0.62, o.h * 0.85, o.d * 0.86, 0.22, bMat);
    vault.position.set(0, baseY + 0.12, 0);
    vault.userData = { monumentId: o.id };
    grp.add(vault);
    clickMeshes.push(vault);
  } else if (o.style === "drainage_shaft") {
    // 2024 LMU/SBAH NT2 Trench (10x2m) + 3m Diameter Circular Rock-Cut Drainage Shaft
    addBox(grp, o.w, 0.22, o.d, 0, baseY + 0.11, 0, stdMat({ color: 0x6b7f7c, roughness: 0.94 }));
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.45, 16), matStoneQuay);
    rim.position.set(0, baseY + 0.32, 0);
    rim.castShadow = true;
    rim.userData = { monumentId: o.id };
    grp.add(rim);
    clickMeshes.push(rim);
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.48, 14),
      stdMat({ color: 0x3b6e7d, roughness: 0.4 }),
    );
    core.position.set(0, baseY + 0.33, 0);
    core.userData = { monumentId: o.id };
    grp.add(core);
  } else if (o.style === "west_ops") {
    // 1989–2001 Hrouda & Miglus Operations 1 (Ostabschnitt) & 2 (Westabschnitt)
    addBox(
      grp,
      o.w,
      0.22,
      o.d,
      0,
      baseY + 0.11,
      0,
      stdMat({ color: 0x8d8268, transparent: true, opacity: 0.82, roughness: 0.94 }),
    );
    // Two excavated courtyard residential sectors
    for (let sx of [-0.75, 0.75]) {
      const bw = o.w * 0.4,
        bd = o.d * 0.72,
        t = 0.28;
      addBox(grp, bw, 0.65, t, sx, baseY + 0.44, -bd / 2 + t / 2, matMud(0xbba074));
      addBox(grp, bw, 0.65, t, sx, baseY + 0.44, bd / 2 - t / 2, matMud(0xbba074));
      addBox(grp, t, 0.65, bd, sx - bw / 2 + t / 2, baseY + 0.44, 0, matMud(0xbba074));
      addBox(grp, t, 0.65, bd, sx + bw / 2 - t / 2, baseY + 0.44, 0, matMud(0xbba074));
    }
  } else if (o.style === "deep_sounding") {
    // 1988–1989 Dittmann Stepped Deep Stratigraphic Sounding east of Ishtar Temple
    addBox(grp, o.w, 0.32, o.d, 0, baseY + 0.16, 0, matErodedZig);
    addBox(grp, o.w * 0.68, 0.22, o.d * 0.68, 0, baseY + 0.34, 0, matMud(0x8e6b46));
    addBox(
      grp,
      o.w * 0.4,
      0.16,
      o.d * 0.4,
      0,
      baseY + 0.46,
      0,
      stdMat({ color: 0x5c4328, roughness: 0.96 }),
    );
  } else if (o.style === "excavation") {
    addBox(
      grp,
      o.w,
      0.24,
      o.d,
      0,
      baseY + 0.12,
      0,
      stdMat({ color: 0x769180, transparent: true, opacity: 0.52, roughness: 0.95 }),
    );
  } else {
    addBox(grp, o.w, o.h, o.d, 0, baseY + o.h / 2, 0, mMud);
  }

  grp.position.set(o.x, 0, o.z);
  if (o.rot) grp.rotation.y = -(o.rot * Math.PI) / 180;
  generatedWorld.add(grp);

  const div = document.createElement("div");
  div.className = "lb" + (o.status === "fixed" ? " fixed" : "");
  div.textContent = o.n;
  const small = document.createElement("small");
  small.textContent = o.code + " · " + o.k;
  div.appendChild(small);
  div.addEventListener("click", () => selectMonument(o.id));
  document.body.appendChild(div);

  const entry = {
    o,
    grp,
    div,
    pos: new THREE.Vector3(o.x, baseY + o.h + 1.85, o.z),
  };
  labels.push(entry);
  objMap[o.id] = entry;
}

B.forEach(buildMonument);

// رسم أي بلوكات مخصصة مضافة عبر المحرك الداخلي (بأسلوب ماينكرافت)
const blockMatRegistry = {
  mudbrick_libn: matMud(0xc6a36e),
  baked_brick: matBaked(0xb7844d),
  temple_plaster: matTemple(0xd3b27b),
  glazed_brick: matGlaze,
  parthian_stucco: matStucco,
  limestone_ashlar: matStoneQuay,
  whitewash_plaster: matWhitewash,
  eroded_mudbrick: matErodedZig,
};
CUSTOM_BLOCKS.forEach((blk) => {
  const bMat = blockMatRegistry[blk.block] || blockMatRegistry.mudbrick_libn;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(blk.sx || 1, blk.sy || 1, blk.sz || 1), bMat);
  mesh.position.set(blk.x, blk.y + (blk.sy || 1) / 2, blk.z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  generatedWorld.add(mesh);
});

// Date Palms along the Tigris riverbanks (authentic landscape detail from Qal'at Sherqat photos)
const riverPalmCoords = [
  // West Bank: Sandy alluvial benches along the foot of the eastern tell cliff (above water level ~0.25)
  [40.5, -34],
  [42.0, -18],
  [41.0, -4],
  [40.5, 12],
  [41.5, 28],
  [43.0, 44],
  [45.0, 58],
  // East Bank: Fertile alluvial floodplain groves east of the Tigris channel
  [92.0, -35],
  [94.0, -15],
  [96.0, 6],
  [97.5, 25],
  [98.0, 45],
  [102.0, 68],
];
const riverVegetationGroup = new THREE.Group();
riverVegetationGroup.name = "river-vegetation-model";
generatedWorld.add(riverVegetationGroup);
riverPalmCoords.forEach(([px0, pz]) => {
  const tcX = tigrisCenterX(pz);
  const tHW = tigrisHalfW(pz);
  // West-bank palms: on the bench just east of the KB outline; east-bank palms: east of the (shifted) river
  const edge = moundEastEdge(pz);
  let px = px0;
  if (px0 < 70 && edge !== null) px = edge + 2.0;
  else if (px0 >= 70) px = Math.max(px0, tcX + tHW + 4 + (Math.abs(pz * 37) % 60) / 10);
  if (moundDistance(px, pz) < 1.5) return;
  // Strict algorithmic safety guard: Never spawn within the Tigris water channel or ancient northern arm
  if (Math.abs(px - tcX) < tHW + 3.0) return;
  if (px < tcX && Math.abs(pz - northBranchZ(px)) < 6.5) return;
  const py = getTerrainY(px, pz);
  if (py >= 0.28) {
    addPalmTree(riverVegetationGroup, px, py, pz);
  }
});
