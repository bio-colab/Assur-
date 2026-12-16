// The historical plan shares the generated city and its camera.
const historicLayer = new THREE.Group();
generatedWorld.add(historicLayer);
const planGroups = new Map();
const historyButton = document.getElementById("btn-history");
const omitted = new Set(PLAN.omit);
const roadFinish = stdMat({ color: 0xdec08d, roughness: 1 });
const abode = matMud(0xc99256);
function traceStroke(parent, pts, width, height, material, id, floor) {
  for (let i = 1; i < pts.length; i++) {
    const [x, z] = pts[i - 1],
      [u, v] = pts[i];
    const midX = (x + u) / 2,
      midZ = (z + v) / 2;
    const base = floor ?? getSurfaceElevation(midX, midZ);
    const length = Math.hypot(x - u, z - v);
    const foot = id ? 0.18 : 0;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(length + width * 0.32, height + foot, width),
      material,
    );
    mesh.position.set(midX, base + (height - foot) / 2, midZ);
    mesh.rotation.y = -Math.atan2(v - z, u - x);
    if (id) masonryUV(mesh);
    mesh.receiveShadow = true;
    mesh.castShadow = height > 0.15;
    if (id) {
      mesh.userData.monumentId = id;
      clickMeshes.push(mesh);
    }
    parent.add(mesh);
  }
}
for (const [id, plan] of Object.entries(PLAN.plans)) {
  const o = objMap[id].o;
  const grp = new THREE.Group();
  grp.name = id;
  historicLayer.add(grp);
  planGroups.set(id, grp);
  const [ax, az] = plan.fixed ? [0, 0] : mapPoint(REG.anchors[id]);
  const project = (pt) => {
    const [x, z] = mapPoint(pt, plan.source === "nord" ? REG.nord : REG.color);
    return plan.fixed ? [x, z] : [o.x + x - ax, o.z + z - az];
  };
  const base = getSurfaceElevation(o.x, o.z);
  const isTemple = ["ashur", "aa", "sin", "aki", "nabu", "ish"].includes(id);
  const wall = isTemple
    ? surfaces.sanctuary
    : id === "old" || id === "prinzen_palast"
      ? surfaces.palace
      : surfaces.house;
  const kit = facadeKit(grp, id);

  const w = id === "west_residential_terrace" ? 0.14 : id === "newp" ? 0.45 : 0.3;
  const h = id === "newp" ? 0.65 : id === "west_residential_terrace" ? 0.58 : o.h;
  const stone = isTemple ? surfaces.pale : surfaces.cap;
  const lintel = wall;
  function solid(points, bottom, depth, mat) {
    const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)));
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    masonryUV(mesh);
    mesh.position.y = bottom;
    if (mat === surfaces.roof) roofPanel(mesh);
    mesh.receiveShadow = mesh.castShadow = true;
    mesh.userData.monumentId = id;
    clickMeshes.push(mesh);
    grp.add(mesh);
  }
  for (const [pi, path] of plan.paths.entries()) {
    const pts = path.map(project);
    const inside = plan.source === "nord" && pi >= (plan.outer ?? 1);
    const width = inside ? w * 0.66 : w,
      height = (inside ? h * 0.68 : h) * (id === "aa" ? 0.64 : 1);
    for (let j = 1; j < pts.length; j++) {
      const [x, z] = pts[j - 1],
        [u, v] = pts[j];
      const at = (t) => [x + t * (u - x), z + t * (v - z)];
      const door = plan.doors?.find(([i, k]) => i === pi && k === j - 1);
      function piece(a, b) {
        const points = [at(a), at(b)];
        kit.section(points[0], points[1], width, base, height, inside);
        traceStroke(grp, points, width, height - 0.045, wall, id, base);
        traceStroke(grp, points, width + 0.018, 0.045, stone, null, base + height - 0.045);
        const cap = grp.children.at(-1);
        cap.userData.monumentId = id;
        clickMeshes.push(cap);
      }
      if (!door) {
        piece(0, 1);
        continue;
      }
      const len = Math.hypot(u - x, v - z),
        r = (door[3] / 10 + width * 0.32) / (2 * len);
      const left = door[2] - r,
        right = door[2] + r;
      if (left <= 0 || right >= 1) throw Error("Invalid opening " + id + " " + pi);
      piece(0, left);
      piece(right, 1);
      const clearance = Math.min(0.34, height * 0.67);
      traceStroke(grp, [at(left), at(right)], width, height - clearance, lintel, null, base + clearance);
      const lintelMesh = grp.children.at(-1);
      masonryUV(lintelMesh);
      kit.section(at(left), at(right), width, base, height, inside, clearance);
      traceStroke(grp, [at(left), at(right)], width + 0.018, 0.045, stone, null, base + height - 0.044);
      lintelMesh.userData = { monumentId: id, opening: true, pi, j: j - 1, width: door[3] / 10, base };
      clickMeshes.push(lintelMesh);
    }
  }
  kit.finish();
  for (const floor of plan.courts ?? []) solid(floor.map(project), base - 0.02, 0.03, surfaces.tile);
  for (const outline of plan.roofs ?? [])
    solid(
      outline.map(project),
      base + h * 0.68 * (id === "aa" ? 0.64 : 1) - 0.105,
      0.065,
      surfaces.roof,
    );
  for (const footprint of plan.towers ?? []) {
    const corners = footprint.map(project);
    const center = corners.reduce((p, q) => p.map((v, i) => v + q[i] / 4), [0, 0]);
    for (let level = 0; level < 3; level++) {
      const ring = corners.map((p) => p.map((v, i) => center[i] + (v - center[i]) * (1 - level * 0.22)));
      solid(ring, base + (level * h) / 3, h / 3, level === 1 ? surfaces.palace : surfaces.coping);
    }
  }
}
// Drape the plan's route over the topography, leaving the mapped centreline intact.
function addHistoricStreet(points) {
  const positions = [], indices = [];
  let previous = null;
  for (let i = 1; i < points.length; i++) {
    const [x, z] = points[i - 1], [u, v] = points[i];
    const length = Math.hypot(u - x, v - z);
    if (length < 0.001) continue;
    const count = Math.ceil(length / 0.55);
    const dx = (v - z) * 0.26 / length, dz = (x - u) * 0.26 / length;
    for (let j = 0; j <= count; j++) {
      const t = j / count, cx = x + t * (u - x), cz = z + t * (v - z);
      const next = positions.length / 3;
      for (const side of [-1, 1]) {
        const px = cx + dx * side, pz = cz + dz * side;
        positions.push(px, approachElevation(px, pz) + 0.024, pz);
      }
      if (previous !== null) indices.push(previous, next, previous + 1, previous + 1, next, next + 1);
      previous = next;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const street = new THREE.Mesh(geo, roadFinish);
  street.receiveShadow = true;
  historicLayer.add(street);
}
for (const path of PLAN.street) {
  addHistoricStreet(path.map((p, i) =>
    path === PLAN.street[1] && i === path.length - 1
      ? gateAxis(objMap.west_gate.o, -1.08)
      : mapPoint(p)));
}
const house = PLAN.privateHouse.map((p) => mapPoint(p));
const [ha, hb] = [house[3], house[4]];
const jamb = (t) => ha.map((x, i) => x + (hb[i] - x) * t);
traceStroke(historicLayer, [...house.slice(0, 4), jamb(0.44)], 0.15, 0.54, abode, null, 1.65);
traceStroke(historicLayer, [jamb(0.56), hb], 0.15, 0.54, abode, null, 1.65);
// The inner precinct boundary is traced separately from the buildings.
const enclosure = PLAN.enclosure.map((p) => mapPoint(p, REG.nord));
traceStroke(planGroups.get("newp"), enclosure, 0.36, 0.84, abode, "newp", 1.65);
const roofControl = document.getElementById("btn-roofs");
function syncRoofs() {
  for (const roof of inferredRoofs) roof.visible = UI.roofsOn;
  roofControl.textContent = UI.roofsOn ? "إخفاء الأسقف التقديرية" : "إظهار الأسقف التقديرية";
  roofControl.setAttribute("aria-pressed", String(UI.roofsOn));
  if (UI.isWalkMode) resettleWalker();
}
roofControl.onclick = () => {
  UI.roofsOn = !UI.roofsOn;
  syncRoofs();
};
syncRoofs();
function syncHistory() {
  roofControl.hidden = !UI.historic;
  for (const roof of inferredRoofs) roof.visible = !UI.historic || UI.roofsOn;
  historicLayer.visible = UI.historic;
  historyButton.classList.toggle("on", UI.historic);
  historyButton.setAttribute("aria-pressed", String(UI.historic));
  for (const o of B) {
    const match = UI.activeCat === "all" || UI.activeCat === "تضاريس" || o.cat === UI.activeCat;
    const plan = planGroups.get(o.id);
    if (plan) plan.visible = match && eraMatch(o.id);
    objMap[o.id].grp.visible =
      match && eraMatch(o.id) && !(UI.historic && (plan || omitted.has(o.id)));
  }
  for (const mesh of historicalClosures) mesh.visible = UI.historic;
  document.getElementById("epoch").hidden = !UI.historic && UI.eraIndex === null;
  if (typeof syncFabric === "function") syncFabric();
  if (typeof syncCity === "function") syncCity();
  if (typeof syncSmoke === "function") syncSmoke();
}
function enterHistory() {
  if (UI.isWalkMode) toggleWalkMode(false);
  stopFlight();
  document.getElementById("pn-cl")?.click();
  document.querySelector('#filters [data-cat="all"]').click();
  releaseView();
  UI.renderMode = "reconstruct";
  for (const pair of modeSwitchers) {
    pair.reconstruct.visible = true;
    pair.ruins.visible = false;
  }
  for (const wall of wallGroups) {
    wall.scale.y = 1;
    wall.position.y = 0;
  }
  UI.historic = true;
  btnMode.classList.remove("ruins");
  btnMode.textContent = "عرض إعادة التشكيل العام";
  orientIndicatorGroup.visible = false;
  gateRouteWorldGroup.clear();
  UI.showingAllGateRoutes = false;
  btnRoutes.classList.remove("on");
  syncHistory();
  updateModeLabel();
  renderDir();
}
historyButton.onclick = () => {
  if (!UI.historic) enterHistory();
};
