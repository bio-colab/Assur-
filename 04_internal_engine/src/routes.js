/* ============================================================================
   [القسم 4-ثالثاً] نظام تتبّع سمت المعالم ومسارات خروج البوابات خارج السور
   ============================================================================ */
// مسارات توضيحية تقترح اتجاه العبور من البوابات إلى خارج السور
const gatePathsData = {};
const gateGuide = {
  tab: [
    "تابيرا",
    "نحو بيت أكيتو، اتجاه تقريبي",
    [
      [-45, -10],
      [-48, -21],
      [-51.38, -36.13],
    ],
  ],
  west_gate: ["البوابة الغربية", "جنوب غرب عبر الخندق", []],
  south_inner_gate: [
    "البوابة الجنوبية",
    "نحو المدينة الجديدة",
    [
      [51, 40],
      [51.5, 46],
    ],
  ],
  tigris_gate: ["الركن الغربي", "موضع قيد المراجعة", [[-31.3, 24.5]]],
  mushlalu_gate: ["موشلالو", "نحو الجرف الشمالي", []],
};
for (const [id, [name, dest, tail]] of Object.entries(gateGuide)) {
  const o = B.find((o) => o.id === id);
  gatePathsData[id] = {
    name,
    dest,
    col: 0x58b09c,
    pts: [
      [o.x, o.z],
      ...(id === "mushlalu_gate"
        ? [gateAxis(o, 1.2), gateAxis(o, 1.2, -4.42)]
        : [gateAxis(o, id === "west_gate" ? 13.6 : id === "tab" ? 9.95 : 2.5)]),
      ...tail,
    ],
  };
}

// مجموعة مجسمات مسارات البوابات العالمية
const gateRouteWorldGroup = new THREE.Group();
S.add(gateRouteWorldGroup);

// مجموعة مؤشر سمت وتوجيه المعلم المحدد
const orientIndicatorGroup = new THREE.Group();
orientIndicatorGroup.visible = false;

// سهم توجيه المبنى (رمح اتجاه السمت)
const arrowShaft = new THREE.Mesh(
  new THREE.CylinderGeometry(0.12, 0.12, 4.8, 8),
  new THREE.MeshStandardMaterial({
    color: 0xdfa843,
    roughness: 0.3,
    metalness: 0.3,
    emissive: 0xdfa843,
    emissiveIntensity: 0.35,
  }),
);
arrowShaft.rotation.x = Math.PI / 2;
arrowShaft.position.z = -2.4;

const arrowHead = new THREE.Mesh(
  new THREE.ConeGeometry(0.48, 1.4, 12),
  new THREE.MeshStandardMaterial({
    color: 0xffd782,
    roughness: 0.3,
    metalness: 0.4,
    emissive: 0xffd782,
    emissiveIntensity: 0.6,
  }),
);
arrowHead.rotation.x = -Math.PI / 2;
arrowHead.position.z = -5.0;

const arrowRing = new THREE.Mesh(
  new THREE.RingGeometry(1.5, 1.75, 24),
  new THREE.MeshBasicMaterial({
    color: 0xdfa843,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.75,
  }),
);
arrowRing.rotation.x = -Math.PI / 2;
arrowRing.position.y = 0.02;

orientIndicatorGroup.add(arrowShaft, arrowHead, arrowRing);
S.add(orientIndicatorGroup);

function getCardinalArabicName(deg) {
  const d = ((deg % 360) + 360) % 360;
  if (d >= 337.5 || d < 22.5) return "شمال";
  if (d >= 22.5 && d < 67.5) return "شمال شرقي";
  if (d >= 67.5 && d < 112.5) return "شرق";
  if (d >= 112.5 && d < 157.5) return "جنوب شرقي";
  if (d >= 157.5 && d < 202.5) return "جنوب";
  if (d >= 202.5 && d < 247.5) return "جنوب غربي";
  if (d >= 247.5 && d < 292.5) return "غرب";
  return "شمال غربي";
}

// رسم مسار خروج البوابة خارج السور
function renderGatePath(gData) {
  const pts = [gData.pts[0]];
  for (let j = 1; j < gData.pts.length; j++) {
    const [x, z] = gData.pts[j - 1],
      [a, b] = gData.pts[j];
    const n = Math.ceil(Math.hypot(a - x, b - z) / 0.8);
    for (let k = 1; k <= n; k++) pts.push([x + ((a - x) * k) / n, z + ((b - z) * k) / n]);
  }
  const pathGrp = new THREE.Group();
  const roadMat = stdMat({ color: gData.col, roughness: 0.85, transparent: true, opacity: 0.88 });
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, z1] = pts[i],
      [x2, z2] = pts[i + 1];
    const len = Math.hypot(x2 - x1, z2 - z1);
    const ang = Math.atan2(z2 - z1, x2 - x1);
    const mx = (x1 + x2) / 2,
      mz = (z1 + z2) / 2;
    const y = approachElevation(mx, mz) + 0.05;
    const road = new THREE.Mesh(new THREE.BoxGeometry(len, 0.045, 0.32), roadMat);
    road.position.set(mx, y, mz);
    road.rotation.y = -ang;
    road.receiveShadow = true;
    pathGrp.add(road);
  }
  // منارة سهم في نهاية المسار خارج السور
  const endPt = pts[pts.length - 1];
  const endY = getSurfaceElevation(endPt[0], endPt[1]) + 0.08;
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.22, 12), matBaked(0xdfa843));
  beacon.position.set(endPt[0], endY + 0.11, endPt[1]);
  pathGrp.add(beacon);
  return pathGrp;
}

let showingAllGateRoutes = false;
function toggleAllGateRoutes(force) {
  showingAllGateRoutes = typeof force === "boolean" ? force : !showingAllGateRoutes;
  const btnRoutes = document.getElementById("btn-routes");
  if (btnRoutes) btnRoutes.classList.toggle("on", showingAllGateRoutes);
  gateRouteWorldGroup.clear();
  if (showingAllGateRoutes) {
    Object.keys(gatePathsData).forEach((gid) => {
      if (!historic || !omitted.has(gid)) gateRouteWorldGroup.add(renderGatePath(gatePathsData[gid]));
    });
  }
}
