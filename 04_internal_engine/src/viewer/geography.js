// ===== Fixed Geographical & Geomorphological Landmarks (Clickable + Directory Integrated) =====
/* ============================================================================
   [القسم 6] سجل المعالم الجغرافية والطبوغرافية الثابتة حول آشور (8 معالم)
   تشمل: جبل مكحول، الجرف الصخري، مجرى دجلة وجزره، المجرى الشمالي القديم،
   الوادي الغربي، الوادي الجنوبي، هضبة الجزيرة، والسهل الفيضي الشرقي.
   ============================================================================ */
const G = DATA.GEOGRAPHY;

const geoMap = {};
G.forEach((g) => {
  const gy = getTerrainY(g.x, g.z);
  const div = document.createElement("div");
  div.className = "lb geo";
  div.textContent = g.n;
  const small = document.createElement("small");
  small.textContent = g.code + " · " + g.k;
  div.appendChild(small);
  div.addEventListener("click", () => selectGeo(g.id));
  document.body.appendChild(div);
  const entry = {
    o: g,
    div,
    pos: new THREE.Vector3(g.x, Math.max(gy, 0.5) + 2.6, g.z),
    isGeo: true,
  };
  labels.push(entry);
  geoMap[g.id] = entry;
});

function selectGeo(id) {
  releaseView();
  const entry = geoMap[id];
  if (!entry) return;
  const g = entry.o;
  UI.selectedId = id;
  auto = false;
  document.getElementById("dr").classList.remove("on");

  targetGoal.set(g.x, Math.max(0, getTerrainY(g.x, g.z) * 0.5), g.z);
  rdGoal = Math.max(95, Math.min(rd, 155));

  labels.forEach((l) => l.div.classList.toggle("active", l.o && l.o.id === id));
  renderDir();

  const confBadgeMap = {
    verified_excavation:
      '<span class="badge" style="background:rgba(88,176,156,.2);border-color:#58b09c;color:#9ee3d2">● موثّق بالتنقيب الميداني</span>',
    verified_satellite_and_field:
      '<span class="badge" style="background:rgba(77,140,163,.2);border-color:#4d8ca3;color:#89c6dc">● موثّق بالأقمار والميدان</span>',
    reconstructed_andrae:
      '<span class="badge" style="background:rgba(223,168,67,.2);border-color:#dfa843;color:#f5d084">● استعادة معمارية (أندريه)</span>',
    provisional_needs_review:
      '<span class="badge" style="background:rgba(224,122,95,.2);border-color:#e07a5f;color:#f4a38f">● قيد المراجعة</span>',
  };
  const confBadge = confBadgeMap[g.conf] || "";

  let urlsHtml = "";
  if (g.urls && g.urls.length) {
    urlsHtml =
      '<div style="margin:8px 0;display:flex;flex-wrap:wrap;gap:6px;align-items:center">' +
      '<strong style="font-size:12px;color:var(--ac)">روابط الأبحاث والمسوحات:</strong>' +
      g.urls
        .map((u) => safeUrl(u))
        .filter(Boolean)
        .map(
          (u, idx) =>
            '<a href="' +
            esc(u) +
            '" target="_blank" rel="noopener" style="font-size:11.5px;color:#8be2cc;background:rgba(22,38,46,.9);border:1px solid #4d8ca3;padding:2px 8px;border-radius:4px;text-decoration:none">مرجع [' +
            (idx + 1) +
            "] ↗</a>",
        )
        .join(" ") +
      "</div>";
  }

  pnEl.style.display = "block";
  pnEl.scrollTop = 0;
  pnEl.innerHTML =
    '<div class="pn-hd"><h3>' +
    esc(g.n) +
    '</h3><button id="pn-cl">إغلاق</button></div>' +
    '<div class="pn-badges">' +
    '<span class="badge mono">' +
    esc(g.code) +
    "</span>" +
    '<span class="badge">' +
    esc(g.k) +
    "</span>" +
    '<span class="badge">' +
    esc(g.elev) +
    "</span>" +
    '<span class="badge corr">' +
    esc(g.geoType) +
    "</span>" +
    confBadge +
    "</div>" +
    "<p>" +
    esc(g.t) +
    "</p>" +
    '<div class="tex-box"><strong>الامتداد والأبعاد الجغرافية:</strong> ' +
    esc(g.dim) +
    "</div>" +
    '<p class="nt">المصادر الجغرافية والأثرية: ' +
    esc(g.s) +
    "</p>" +
    urlsHtml +
    '<div class="pn-actions">' +
    '<button id="pn-zoom" class="primary">توسيط الكاميرا على المعلم الجغرافي</button>' +
    "</div>";

  document.getElementById("pn-zoom").addEventListener("click", () => {
    targetGoal.set(g.x, Math.max(0, getTerrainY(g.x, g.z) * 0.5), g.z);
    rdGoal = 85;
  });
  document.getElementById("pn-cl").addEventListener("click", () => {
    pnEl.style.display = "none";
    UI.selectedId = null;
    labels.forEach((l) => l.div.classList.remove("active"));
    renderDir();
  });
}
