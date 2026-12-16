// ===== Deep links + ready citation (phase 3, step 3) =====
// Hash form: #monument=<id>&era=<0-6>. Read once on load (open the card,
// set the era), then kept in sync with history.replaceState — no reload,
// works from file:// as well as the published page. Unknown ids and
// out-of-range eras are ignored gracefully. parseDeepLink/citationText
// are pure so tests can exercise them without a DOM.
function parseDeepLink(hash) {
  const out = { monument: null, era: null };
  const params = new URLSearchParams(String(hash || "").replace(/^#/, ""));
  const monument = params.get("monument");
  if (monument && /^[a-z0-9_]+$/.test(monument)) out.monument = monument;
  const era = params.get("era");
  if (era !== null && /^[0-6]$/.test(era)) out.era = Number(era);
  return out;
}
function deepLinkHash(monumentId, eraIdx) {
  const parts = [];
  if (monumentId) parts.push("monument=" + monumentId);
  if (eraIdx !== null && eraIdx !== undefined) parts.push("era=" + eraIdx);
  return parts.length ? "#" + parts.join("&") : "";
}
function citationText(nameAr, id, versions, baseUrl) {
  return (
    "«" + nameAr + "» في خريطة آشور (قلعة الشرقاط) ثلاثية الأبعاد، " +
    "التطبيق " + versions.app + "، قاعدة المعرفة " + versions.kb + ": " +
    baseUrl + deepLinkHash(id, null) +
    " (إحداثيات تقريبية، عدم يقين ±150م)"
  );
}
function updateDeepLink() {
  const id = UI.selectedId && objMap[UI.selectedId] ? UI.selectedId : null;
  const hash = deepLinkHash(id, UI.eraIndex);
  try {
    history.replaceState(null, "", hash || location.pathname + location.search);
  } catch {
    /* file:// in some browsers restricts replaceState; link still works on load */
  }
}
if (typeof document !== "undefined") {
  // Default opening mode: reconstruction (this project's subject), with
  // ruins one click away on the clearly labelled mode button. Applied
  // here, last in build order, because showGeneral reads flightOn and
  // views, declared in files loaded after ui/interface.js.
  showGeneral("reconstruct");
  const initial = parseDeepLink(location.hash);
  if (initial.era !== null) {
    eraRange.value = String(initial.era + 1);
    applyEra();
  }
  if (initial.monument && objMap[initial.monument]) selectMonument(initial.monument);
}
