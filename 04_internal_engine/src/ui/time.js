// ===== Time slider + visual certainty (phase 1) =====
// Era spans come from 02_knowledge_base/chronology.json, derived from each
// record's own chronology text. Presence in an era does not claim the
// rendered form is that era's form; most plans are late phases.
const eraRange = document.getElementById("era-range");
const eraLabel = document.getElementById("era-label");
const epochEl = document.getElementById("epoch");
function applyEra() {
  const value = Number(eraRange.value);
  UI.eraIndex = value === 0 ? null : value - 1;
  if (UI.eraIndex === null) {
    eraLabel.textContent = "كل العصور";
    epochEl.textContent = "آشور المتأخرة · تصوّر تفسيري قبل 614 ق.م";
  } else {
    const era = CHRONO.eras[UI.eraIndex];
    const shown = B.filter((o) => eraMatch(o.id)).length;
    eraLabel.textContent = era.name_ar;
    epochEl.textContent =
      era.name_ar + " · " + era.range_ar + " · يظهر " + shown + " معلماً يؤرخ سجله وجوداً فيه";
  }
  syncHistory();
  if (typeof syncFabric === "function") syncFabric();
  if (typeof syncCity === "function") syncCity();
  if (typeof syncSmoke === "function") syncSmoke();
  if (typeof syncInscriptions === "function") syncInscriptions();
  if (typeof updateDeepLink === "function") updateDeepLink();
  syncPhaseRings();
  renderDir();
  if (UI.isWalkMode) resettleWalker();
}
eraRange.addEventListener("input", applyEra);

// Golden ring under monuments founded/renewed in the selected era.
const phaseRings = new Map();
for (const o of B) {
  const r = Math.max(o.w, o.d) * 0.72 + 0.6;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(r - 0.16, r, 48),
    new THREE.MeshBasicMaterial({
      color: 0xf5d084, transparent: true, opacity: 0.9, side: THREE.DoubleSide,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(o.x, getSurfaceElevation(o.x, o.z) + 0.06, o.z);
  ring.visible = false;
  generatedWorld.add(ring);
  phaseRings.set(o.id, ring);
}
function syncPhaseRings() {
  for (const o of B) {
    const active =
      UI.eraIndex !== null &&
      (PHASES.monuments[o.id] || []).some(
        (ph) => ph.era === UI.eraIndex && /تأسيس|تجديد|بناء|توسعة|حفر/.test(ph.event_ar),
      );
    phaseRings.get(o.id).visible = active && eraMatch(o.id);
  }
}

// Certainty rendering: verified keeps its real finish; weaker evidence
// becomes translucent colour; inferred roofs are always marked; terrain
// and general fortifications go grey. Original materials are restored
// exactly when the mode is switched off.
const certaintyButton = document.getElementById("btn-certainty");
const certaintyLegend = document.getElementById("certainty-legend");
const certaintyMats = {
  verified_satellite_and_field: new THREE.MeshStandardMaterial({
    color: 0x4d8ca3, transparent: true, opacity: 0.62, roughness: 0.9,
  }),
  provisional_needs_review: new THREE.MeshStandardMaterial({
    color: 0xe07a5f, transparent: true, opacity: 0.45, roughness: 0.9,
  }),
  reconstructed_andrae: new THREE.MeshStandardMaterial({
    color: 0xf5d084, transparent: true, opacity: 0.6, roughness: 0.9,
  }),
  roof: new THREE.MeshStandardMaterial({
    color: 0xc2185b, transparent: true, opacity: 0.55, roughness: 0.9,
  }),
  context: new THREE.MeshStandardMaterial({
    color: 0x777777, transparent: true, opacity: 0.5, roughness: 1,
  }),
};
function setCertainty(on) {
  UI.certaintyOn = on;
  if (typeof syncFabric === "function") syncFabric(); // probability leaves certainty view
  if (typeof syncCity === "function") syncCity();
  if (typeof syncSmoke === "function") syncSmoke(); // declared model leaves certainty view
  if (typeof riverVegetationGroup !== "undefined") riverVegetationGroup.visible = !on; // no palm marks in certainty
  certaintyButton.classList.toggle("on", on);
  certaintyButton.setAttribute("aria-pressed", String(on));
  certaintyLegend.hidden = !on;
  const confOf = new Map(B.map((o) => [o.id, o.conf]));
  const applyTo = (root, id) => {
    root.traverse((mesh) => {
      if (!mesh.isMesh) return;
      if (on) {
        // Mark every monument mesh, even verified ones keeping their
        // finish, so the context pass below cannot grey them.
        mesh.userData._monumentMesh = true;
        if (!mesh.userData._origMat) mesh.userData._origMat = mesh.material;
        if (inferredRoofs.includes(mesh)) mesh.material = certaintyMats.roof;
        else if (id && confOf.get(id) !== "verified_excavation")
          mesh.material = certaintyMats[confOf.get(id)] ?? certaintyMats.context;
        else if (!id) mesh.material = certaintyMats.context;
        // verified excavation keeps its original finish
      } else if (mesh.userData._origMat) {
        mesh.material = mesh.userData._origMat;
      }
    });
  };
  for (const o of B) {
    applyTo(objMap[o.id].grp, o.id);
    const plan = planGroups.get(o.id);
    if (plan) applyTo(plan, o.id);
  }
  // Everything else in the generated world is context: terrain, walls,
  // streets, river. Historic-layer streets have no monument group.
  generatedWorld.traverse((mesh) => {
    if (!mesh.isMesh || mesh.userData._monumentMesh) return;
    if (on) {
      if (!mesh.userData._origMat) mesh.userData._origMat = mesh.material;
      mesh.material = inferredRoofs.includes(mesh)
        ? certaintyMats.roof
        : certaintyMats.context;
    }
  });
  if (!on) {
    generatedWorld.traverse((mesh) => {
      if (mesh.isMesh && mesh.userData._origMat) mesh.material = mesh.userData._origMat;
    });
  }
}
certaintyButton.addEventListener("click", () => setCertainty(!UI.certaintyOn));
