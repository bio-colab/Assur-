// ===== Real terrain (DEM) + georeference (phase 1) =====
// Elevation grid sampled from Terrarium tiles (SRTM/GMTED) on the engine
// grid; see 02_knowledge_base/georeference.json for anchor, method and
// the declared ±150 m uncertainty. Vertical scale matches the scene:
// y = 0.25 + (elev - 140) / 30 (compressed, documented in georef).
const demButton = document.getElementById("btn-dem");
let demMesh = null;
function buildDemMesh() {
  const n = DEM.elevations_m.length; // 171
  const extent = DEM.extent_units;
  const geo = new THREE.PlaneGeometry(extent * 2, extent * 2, n - 1, n - 1);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const xi = Math.round((x + extent) / DEM.step_units);
    const zi = Math.round((z + extent) / DEM.step_units);
    const elev = DEM.elevations_m[zi][xi];
    pos.setY(i, 0.25 + (elev - 140) / 30);
    // Hypsometric tint: river plain -> bluff -> high ground.
    if (elev < 146) c.setHex(0x8fae6a);
    else if (elev < 158) c.setHex(0xc9b183);
    else if (elev < 172) c.setHex(0xbfa06f);
    else if (elev < 186) c.setHex(0xa8835a);
    else c.setHex(0x8f6f4b);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97 }),
  );
  mesh.receiveShadow = true;
  mesh.visible = false;
  generatedWorld.add(mesh);
  return mesh;
}
function setDem(on) {
  UI.demOn = on;
  if (on && !demMesh) demMesh = buildDemMesh();
  if (demMesh) demMesh.visible = on;
  // The procedural ground, mound slab, north terrace and contours are
  // replaced by measured terrain; buildings, walls and river stay.
  ground.visible = !on;
  mound.visible = !on;
  ntMesh.visible = !on;
  contourGroup.visible = !on && document.getElementById("btn-contour").classList.contains("on");
  demButton.classList.toggle("on", on);
  demButton.setAttribute("aria-pressed", String(on));
  if (on) {
    epochEl.textContent =
      "تضاريس حقيقية: نموذج ارتفاع SRTM · إسناد تقريبي ±150م · مقياس عمودي مضغوط";
    epochEl.hidden = false;
  } else {
    applyEra();
  }
  if (UI.isWalkMode) resettleWalker();
}
demButton.addEventListener("click", () => setDem(!UI.demOn));
