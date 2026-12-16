// ===== Probabilistic housing fabric (phase 2, step 1) =====
// DENSITY MODEL, not documented houses: blocks come from
// 02_knowledge_base/fabric.json (seeded generator make-fabric.mjs), zones
// anchored to documented residential records and the georeferenced street
// plan. No block is an excavated house. Default ON in reconstruct mode so
// the city reads inhabited; hidden in certainty view (it is probability,
// and certainty view shows only graded evidence), in ruins mode, and in
// historical-plan mode (that layer carries its own drawn houses). Era-aware:
// a zone shows only in eras its anchoring records span.
const fabricGroup = new THREE.Group();
fabricGroup.name = "housing-fabric-probabilistic";
generatedWorld.add(fabricGroup);
const fabricZoneMeshes = new Map();
{
  const geo = new THREE.BoxGeometry(1, 1, 1);
  geo.translate(0, 0.5, 0); // scale y = height, base on ground
  // Sandy mudbrick + clay plaster [documented]; flat packed-clay roofs
  // with parapets [documented form]. Lime-white is selective only
  // [inferred]: wholesale whitewash is unconfirmed in the report, so
  // ~1 block in 8 is lightened, never the whole quarter.
  const mat = matMud(VISUAL_PALETTE.mudbrick.hex);
  const roofMat = matMud(VISUAL_PALETTE.mudbrickDark.hex);
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  for (const zone of FABRIC.zones) {
    const blocks = FABRIC.blocks.filter((b) => b.zone === zone.id);
    const mesh = new THREE.InstancedMesh(geo, mat, blocks.length);
    const rim = new THREE.InstancedMesh(geo, mat, blocks.length);
    const roof = new THREE.InstancedMesh(geo, roofMat, blocks.length);
    blocks.forEach((b, i) => {
      const y = getSurfaceElevation(b.x, b.z) - 0.03;
      dummy.rotation.set(0, b.rot, 0);
      // Walls stop below the parapet so total height is unchanged.
      dummy.position.set(b.x, y, b.z);
      dummy.scale.set(b.w, b.h - 0.09, b.d);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      // Parapet rim: slightly proud slab; roof slab inset below its top.
      dummy.position.set(b.x, y + b.h - 0.09, b.z);
      dummy.scale.set(b.w + 0.03, 0.09, b.d + 0.03);
      dummy.updateMatrix();
      rim.setMatrixAt(i, dummy.matrix);
      dummy.position.set(b.x, y + b.h - 0.07, b.z);
      dummy.scale.set(Math.max(b.w - 0.14, 0.1), 0.03, Math.max(b.d - 0.14, 0.1));
      dummy.updateMatrix();
      roof.setMatrixAt(i, dummy.matrix);
      // Deterministic per-block tint variation from position (no RNG here).
      const v = 0.88 + 0.2 * Math.abs(Math.sin(b.x * 12.9898 + b.z * 78.233));
      const lime = Math.abs(Math.sin(b.x * 3.7 - b.z * 9.1)) > 0.92;
      if (lime) tint.setRGB(1.28, 1.2, 1.04); // selective lime plaster
      else tint.setRGB(v, v * 0.97, v * 0.92);
      mesh.setColorAt(i, tint);
      rim.setColorAt(i, tint);
    });
    for (const m of [mesh, rim, roof]) {
      m.castShadow = true;
      m.receiveShadow = true;
      m.userData.fabricZone = zone.id;
      fabricGroup.add(m);
    }
    fabricZoneMeshes.set(zone.id, [mesh, rim, roof]);
  }
}
const fabricButton = document.getElementById("btn-fabric");
const fabricNote = document.getElementById("fabric-note");
function syncFabric() {
  const show =
    UI.fabricOn && !UI.certaintyOn && !UI.historic && UI.renderMode !== "ruins";
  fabricGroup.visible = show;
  for (const zone of FABRIC.zones) {
    const eraVisible =
      UI.eraIndex === null ||
      (UI.eraIndex >= zone.era_from && UI.eraIndex <= zone.era_to);
    for (const m of fabricZoneMeshes.get(zone.id)) m.visible = eraVisible;
  }
  fabricButton.classList.toggle("on", UI.fabricOn);
  fabricButton.setAttribute("aria-pressed", String(UI.fabricOn));
  fabricNote.hidden = !show;
}
fabricButton.addEventListener("click", () => {
  UI.fabricOn = !UI.fabricOn;
  syncFabric();
  if (typeof syncSmoke === "function") syncSmoke();
});
syncFabric();
