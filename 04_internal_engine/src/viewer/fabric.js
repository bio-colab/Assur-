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
  const mat = matMud(0xc9a06a);
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  for (const zone of FABRIC.zones) {
    const blocks = FABRIC.blocks.filter((b) => b.zone === zone.id);
    const mesh = new THREE.InstancedMesh(geo, mat, blocks.length);
    blocks.forEach((b, i) => {
      dummy.position.set(b.x, getSurfaceElevation(b.x, b.z) - 0.03, b.z);
      dummy.rotation.set(0, b.rot, 0);
      dummy.scale.set(b.w, b.h, b.d);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      // Deterministic per-block tint variation from position (no RNG here).
      const v = 0.88 + 0.2 * Math.abs(Math.sin(b.x * 12.9898 + b.z * 78.233));
      mesh.setColorAt(i, tint.setRGB(v, v * 0.97, v * 0.92));
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.fabricZone = zone.id;
    fabricGroup.add(mesh);
    fabricZoneMeshes.set(zone.id, mesh);
  }
}
const fabricButton = document.getElementById("btn-fabric");
const fabricNote = document.getElementById("fabric-note");
function syncFabric() {
  const show =
    UI.fabricOn && !UI.certaintyOn && !UI.historic && UI.renderMode !== "ruins";
  fabricGroup.visible = show;
  for (const zone of FABRIC.zones) {
    fabricZoneMeshes.get(zone.id).visible =
      UI.eraIndex === null ||
      (UI.eraIndex >= zone.era_from && UI.eraIndex <= zone.era_to);
  }
  fabricButton.classList.toggle("on", UI.fabricOn);
  fabricButton.setAttribute("aria-pressed", String(UI.fabricOn));
  fabricNote.hidden = !show;
}
fabricButton.addEventListener("click", () => {
  UI.fabricOn = !UI.fabricOn;
  syncFabric();
});
syncFabric();
