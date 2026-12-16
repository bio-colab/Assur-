// ===== Royal-inscriptions layer (phase 3, step 2) =====
// «من بنى، متى، وبأي نص ادّعى ذلك»: entries from
// 02_knowledge_base/inscriptions.json, derived only from each monument's
// own record. Golden DOM markers (one per inscribed monument, reusing the
// label machinery in camera.js) name the king(s) whose entry matches the
// selected era; all-eras shows every king. Default OFF. The layer stays
// visible in certainty view on purpose: these are documented textual
// claims with their basis stated in the card, not probability like the
// housing fabric — hiding them there would hide evidence, not invention.
const inscriptionLabels = [];
{
  const byMonument = new Map();
  for (const e of INSCRIPTIONS.entries) {
    if (!byMonument.has(e.monument_id)) byMonument.set(e.monument_id, []);
    byMonument.get(e.monument_id).push(e);
  }
  for (const [id, entries] of byMonument) {
    const o = objMap[id].o;
    const div = document.createElement("div");
    div.className = "lb insc";
    div.title = "نقش ملكي: " + entries.map((e) => e.king_ar).join("، ");
    div.addEventListener("click", () => selectMonument(id));
    document.body.appendChild(div);
    const entry = {
      o,
      div,
      pos: new THREE.Vector3(o.x, getSurfaceElevation(o.x, o.z) + o.h + 3.1, o.z),
      isInscription: true,
      entries,
    };
    labels.push(entry);
    inscriptionLabels.push(entry);
  }
}
const inscriptionsButton = document.getElementById("btn-inscriptions");
const inscriptionsNote = document.getElementById("inscriptions-note");
function syncInscriptions() {
  for (const l of inscriptionLabels) {
    const kings = [
      ...new Set(
        l.entries
          .filter((e) => UI.eraIndex === null || e.era === UI.eraIndex)
          .map((e) => e.king_ar),
      ),
    ];
    l.eraOk = kings.length > 0;
    l.div.textContent = "♛ " + kings.join(" · ");
  }
  inscriptionsButton.classList.toggle("on", UI.inscriptionsOn);
  inscriptionsButton.setAttribute("aria-pressed", String(UI.inscriptionsOn));
  inscriptionsNote.hidden = !UI.inscriptionsOn;
}
inscriptionsButton.addEventListener("click", () => {
  UI.inscriptionsOn = !UI.inscriptionsOn;
  syncInscriptions();
});
syncInscriptions();
