// Construction phases from the record's own chronology (phases.json).
function phasesHtml(id) {
  const list = PHASES.monuments[id] || [];
  if (!list.length) return "";
  return (
    '<div class="tex-box"><strong>أطوار البناء:</strong>' +
    list
      .map(
        (ph) =>
          '<div class="claim' + (UI.eraIndex === ph.era ? " phase-now" : "") + '">' +
          '<span class="badge">' + esc(CHRONO.eras[ph.era].name_ar) + "</span> " +
          "<strong>" + esc(ph.event_ar) + ":</strong> " + esc(ph.label_ar) + "</div>",
      )
      .join("") +
    "</div>"
  );
}
// Claim-level provenance: every asserted field with its basis and the
// registered sources behind it (02_knowledge_base/claims.json).
const BASIS_AR = { documented: "موثّق", estimated: "تقديري", inferred: "استنتاجي" };
function claimsHtml(id) {
  const list = CLAIMS.monuments[id] || [];
  if (!list.length) return "";
  return (
    '<div class="tex-box"><strong>ادعاءات ومصادرها:</strong>' +
    list
      .map(
        (c) =>
          '<div class="claim"><span class="badge claim-' + c.basis + '">' +
          BASIS_AR[c.basis] + "</span> <strong>" + esc(c.kind_ar) + ":</strong> " +
          esc(c.value_ar) +
          ' <span class="claim-src">[' + c.source_ids.map(esc).join("، ") + "]</span></div>",
      )
      .join("") +
    "</div>"
  );
}
// Texts and finds linked to place (02_knowledge_base/finds.json): only
// where the monument's own record documents them; absent otherwise.
function findsHtml(id) {
  const list = FINDS.entries.filter((e) => e.monument_id === id);
  if (!list.length) return "";
  return (
    '<div class="tex-box"><strong>النصوص واللقى:</strong>' +
    list
      .map((e) => {
        const links = (e.links || [])
          .map((l) => {
            const href = safeUrl(l.url);
            return href
              ? ' <a href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + esc(l.label_ar) + "</a>"
              : "";
          })
          .join("");
        return (
          '<div class="claim"><span class="badge">' + esc(e.kind_ar) + "</span> " +
          esc(e.summary_ar) +
          (e.count ? ' <span class="claim-src">العدد في السجل: ' + esc(String(e.count)) + "</span>" : "") +
          ' <span class="claim-src">[' + e.source_ids.map(esc).join("، ") + "]</span>" +
          links +
          "</div>"
        );
      })
      .join("") +
    "</div>"
  );
}
// Royal inscriptions (02_knowledge_base/inscriptions.json): who built,
// when, and what text claimed it — only where the record names a king.
function inscriptionsHtml(id) {
  const list = INSCRIPTIONS.entries.filter((e) => e.monument_id === id);
  if (!list.length) return "";
  return (
    '<div class="tex-box"><strong>النقش الملكي:</strong>' +
    list
      .map((e) => {
        const links = (e.links || [])
          .map((l) => {
            const href = safeUrl(l.url);
            return href
              ? ' <a href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + esc(l.label_ar) + "</a>"
              : "";
          })
          .join("");
        return (
          '<div class="claim' + (UI.eraIndex === e.era ? " phase-now" : "") + '">' +
          '<span class="badge">♛ ' + esc(e.king_ar) + "</span> " +
          "<strong>" + esc(e.action_ar) + " · " + esc(e.date_ar) + ":</strong> " +
          esc(e.text_claim_ar) +
          ' <span class="claim-src">' + esc(e.basis_ar) + " [" + e.source_ids.map(esc).join("، ") + "]</span>" +
          links +
          "</div>"
        );
      })
      .join("") +
    "</div>"
  );
}
// ===== Mode & Lighting Switchers =====
const btnMode = document.getElementById("btn-mode");
const hudMode = document.getElementById("hud-mode");
function updateModeLabel() {
  hudMode.textContent = UI.isWalkMode
    ? "جولة راجلة (شخص أول)"
    : UI.historic
      ? "آشور المتأخرة"
      : UI.renderMode === "ruins"
        ? "أطلال تقريبية"
        : "إعادة التشكيل (أندريه)";
}
function showGeneral(mode) {
  releaseView();
  UI.historic = false;
  UI.renderMode = mode;
  const isRuins = UI.renderMode === "ruins";
  modeSwitchers.forEach((m) => {
    m.reconstruct.visible = !isRuins;
    m.ruins.visible = isRuins;
  });
  wallGroups.forEach((wg) => {
    wg.scale.y = isRuins ? 0.48 : 1.0;
    wg.position.y = isRuins ? 0.85 : 0;
  });
  btnMode.textContent = isRuins ? "النمط: الأطلال التقريبية" : "النمط: إعادة التشكيل الآشوري";
  btnMode.classList.toggle("ruins", isRuins);
  renderDir();
  if (typeof syncFabric === "function") syncFabric();
  if (typeof syncCity === "function") syncCity();
  if (typeof syncSmoke === "function") syncSmoke();
  updateModeLabel();
}
btnMode.addEventListener("click", () =>
  showGeneral(UI.historic || UI.renderMode === "ruins" ? "reconstruct" : "ruins"),
);

const btnSun = document.getElementById("btn-sun");
function syncSunButton() {
  btnSun.textContent = SUN_PRESETS[UI.sunPreset].label_ar;
  btnSun.classList.toggle("on", UI.sunPreset === "golden");
  btnSun.setAttribute("aria-pressed", String(UI.sunPreset === "golden"));
}
btnSun.addEventListener("click", () => {
  UI.sunPreset = UI.sunPreset === "golden" ? "midday" : "golden";
  applySunPreset(UI.sunPreset);
  syncSunButton();
});
syncSunButton();

// ===== Directory UI & Filtering =====
const dirEl = document.getElementById("dir");
const dirList = document.getElementById("dir-list");
const dirSearch = document.getElementById("dir-search");
const dirEmpty = document.getElementById("dir-empty");

function normaliseDirectoryText(value) {
  return value.normalize("NFKD").replace(/[\p{M}ـ]/gu, "").toLocaleLowerCase("ar").trim();
}

function matchesDirectory(record, terms) {
  const text = normaliseDirectoryText([record.n, record.code, record.id, record.grid, record.k].join(" "));
  return terms.every((term) => text.includes(term));
}

function openDirectoryRecord(select, id) {
  select(id);
  if (matchMedia("(max-width: 800px)").matches) setDirectoryOpen(false);
  pnEl.focus({ preventScroll: true });
}

function renderDir() {
  syncHistory();
  const top = dirList.scrollTop;
  const terms = normaliseDirectoryText(dirSearch.value).split(/\s+/).filter(Boolean);
  dirList.replaceChildren();
  B.forEach((o) => {
    const visible = UI.activeCat === "all" || UI.activeCat === "تضاريس" || o.cat === UI.activeCat;

    if (UI.activeCat === "تضاريس" || !visible || !matchesDirectory(o, terms)) return;
    const btn = document.createElement("button");
    if (UI.historic && omitted.has(o.id)) btn.title = "خارج العرض التاريخي · يفتح إعادة التشكيل العام";
    btn.className = "dir-item" + (UI.selectedId === o.id ? " active" : "");
    if (!eraMatch(o.id)) {
      btn.style.opacity = "0.42";
      btn.title = "خارج العصر المختار في شريط الزمن";
    }
    const confTagMap = {
      verified_excavation: '<span class="tag-fix" style="color:#7cd4bf">● تنقيب ميداني</span>',
      verified_satellite_and_field: '<span class="tag-fix" style="color:#89c6dc">● أقمار وميدان</span>',
      reconstructed_andrae: '<span class="tag-add" style="color:#f5d084">● استعادة أندريه</span>',
      provisional_needs_review: '<span class="tag-add" style="color:#e07a5f">● قيد التدقيق</span>',
    };
    const tag =
      confTagMap[o.conf] ||
      (o.status === "fixed"
        ? '<span class="tag-fix">● موقع/حجم مصحّح</span>'
        : '<span class="tag-add">+ معلم مضاف</span>');
    btn.innerHTML =
      '<div class="d-top"><span class="d-name">' +
      esc(o.n) +
      '</span><span class="d-code">' +
      esc(o.code) +
      "</span></div>" +
      '<div class="d-meta">' +
      esc(o.grid) +
      " · " +
      tag +
      "</div>";
    btn.addEventListener("click", () => openDirectoryRecord(selectMonument, o.id));
    dirList.appendChild(btn);
  });
  if (UI.activeCat === "all" || UI.activeCat === "تضاريس") {
    G.forEach((g) => {
      if (!matchesDirectory(g, terms)) return;
      const btn = document.createElement("button");
      btn.className = "dir-item" + (UI.selectedId === g.id ? " active" : "");
      btn.innerHTML =
        '<div class="d-top"><span class="d-name">' +
        esc(g.n) +
        '</span><span class="d-code" style="color:#89c6dc">' +
        esc(g.code) +
        "</span></div>" +
        '<div class="d-meta">' +
        esc(g.k) +
        ' · <span style="color:#89c6dc">معلم جغرافي ثابت</span></div>';
      btn.addEventListener("click", () => openDirectoryRecord(selectGeo, g.id));
      dirList.appendChild(btn);
    });
  }
  dirList.scrollTop = top;
  dirEmpty.hidden = dirList.childElementCount !== 0;
}

dirSearch.addEventListener("input", () => {
  dirList.scrollTop = 0;
  renderDir();
});

document.getElementById("filters").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-cat]");
  if (!b) return;
  UI.activeCat = b.dataset.cat;
  document.querySelectorAll("#filters button").forEach((x) => x.classList.toggle("on", x === b));
  renderDir();
});

// ===== Detail Panel & Local Photo Attachment =====
const photosBySite = {};
const pnEl = document.getElementById("pn");

function selectMonument(id) {
  releaseView();
  const entry = objMap[id];
  if (!entry) return;
  const o = entry.o;
  if (UI.historic && omitted.has(id)) showGeneral("reconstruct");
  UI.selectedId = id;
  auto = false;
  document.getElementById("dr").classList.remove("on");

  targetGoal.set(o.x, 0, o.z);
  rdGoal = Math.min(rd, 90);

  if (UI.isWalkMode) {
    walkPos.set(o.x - 2, 0, o.z + Math.max(3, o.d * 0.6));
    walkPos.y = getSurfaceElevation(walkPos.x, walkPos.z) + 0.17;
    walkYaw = Math.atan2(o.x - walkPos.x, o.z - walkPos.z);
    walkPitch = 0.08;
  }

  labels.forEach((l) => l.div.classList.toggle("active", l.o && l.o.id === id));
  renderDir();

  // Update in-world 3D directional vector indicator
  const baseY = getSurfaceElevation(o.x, o.z);
  orientIndicatorGroup.position.set(o.x, baseY + 0.08, o.z);
  orientIndicatorGroup.rotation.y = -((o.rot || 0) * Math.PI) / 180;
  orientIndicatorGroup.visible = true;

  // If monument is a gate with an outside-the-wall approach path:
  if (gatePathsData[o.id]) {
    gateRouteWorldGroup.clear();
    gateRouteWorldGroup.add(renderGatePath(gatePathsData[o.id]));
  } else if (!UI.showingAllGateRoutes) {
    gateRouteWorldGroup.clear();
  }

  // Update Compass HUD target needle & info
  const targetNeedleEl = document.getElementById("compass-target-needle");
  const targetInfoEl = document.getElementById("compass-target-info");
  const targetValEl = document.getElementById("compass-target-val");
  if (targetNeedleEl) targetNeedleEl.style.display = "block";
  if (targetInfoEl && targetValEl) {
    targetInfoEl.style.display = "flex";
    const normRot = Number(((((o.rot || 0) % 360) + 360) % 360).toFixed(2));
    const cardName = getCardinalArabicName(normRot);
    if (gatePathsData[o.id]) {
      targetValEl.innerHTML =
        '<strong style="color:#58b09c">' +
        normRot +
        "° (" +
        cardName +
        ')</strong><br><span style="color:#8be2cc">مسار الخروج: ' +
        esc(gatePathsData[o.id].dest) +
        "</span>";
    } else {
      targetValEl.innerHTML =
        '<strong style="color:#dfa843">' +
        normRot +
        "° (" +
        cardName +
        ')</strong><br><span style="color:#d5c29f">' +
        esc(o.facing || "") +
        "</span>";
    }
  }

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
  const confBadge = confBadgeMap[o.conf] || "";

  let urlsHtml = "";
  if (o.urls && o.urls.length) {
    urlsHtml =
      '<div style="margin:8px 0;display:flex;flex-wrap:wrap;gap:6px;align-items:center">' +
      '<strong style="font-size:12px;color:var(--ac)">روابط الأبحاث والتنقيبات المعتمدة:</strong>' +
      o.urls
        .map((u) => safeUrl(u))
        .filter(Boolean)
        .map(
          (u, idx) =>
            '<a href="' +
            esc(u) +
            '" target="_blank" rel="noopener" style="font-size:11.5px;color:#8be2cc;background:rgba(22,38,46,.9);border:1px solid #4d8ca3;padding:2px 8px;border-radius:4px;text-decoration:none">بحث [' +
            (idx + 1) +
            "] ↗</a>",
        )
        .join(" ") +
      "</div>";
  }

  const isGate = !!gatePathsData[o.id];
  const normRot = Number(((((o.rot || 0) % 360) + 360) % 360).toFixed(2));
  const cardName = getCardinalArabicName(normRot);
  const compassBoxHtml =
    '<div class="compass-detail-box" style="margin:8px 0;background:rgba(223,168,67,.09);border:1px solid rgba(223,168,67,.35);border-radius:6px;padding:8px 12px;display:flex;align-items:center;gap:12px">' +
    '<div style="width:38px;height:38px;border-radius:50%;background:#1d1813;border:1.5px solid #dfa843;display:flex;align-items:center;justify-content:center;position:relative;flex-shrink:0">' +
    '<div style="position:absolute;width:2px;height:26px;background:linear-gradient(to bottom, #dfa843 50%, #756a5c 50%);transform:rotate(' +
    normRot +
    'deg);transform-origin:50% 50%"></div>' +
    '<div style="width:6px;height:6px;border-radius:50%;background:#ffd782;z-index:2"></div>' +
    "</div>" +
    "<div>" +
    '<div style="font-size:12.5px;color:#dfa843;font-weight:700">🧭 سمت التوجيه المعماري: ' +
    normRot +
    "° (" +
    cardName +
    ")</div>" +
    '<div style="font-size:11.5px;color:#ded0ba">' +
    (isGate
      ? '<strong style="color:#58b09c">مسار الخروج خارج السور:</strong> ' + esc(gatePathsData[o.id].dest)
      : "<strong>توجيه الواجهة والمحور:</strong> " + esc(o.facing || "")) +
    "</div>" +
    "</div>" +
    "</div>";

  const statusText = o.status === "fixed" ? "سجل عُدّل أثناء المراجعة" : "سجل أُضيف أثناء المراجعة";
  pnEl.style.display = "block";
  pnEl.scrollTop = 0;
  pnEl.innerHTML =
    '<div class="pn-hd"><h3>' +
    esc(o.n) +
    '</h3><button id="pn-cl">إغلاق</button></div>' +
    '<div class="pn-badges">' +
    '<span class="badge mono">' +
    esc(o.code) +
    "</span>" +
    '<span class="badge">' +
    esc(o.grid) +
    "</span>" +
    '<span class="badge mono" title="إسناد تقريبي أولي، عدم يقين ±150م">' +
    geoLatLon(o.x, o.z).map((v) => v.toFixed(5)).join(", ") +
    " ±150م</span>" +
    '<span class="badge">' +
    esc(o.dim) +
    "</span>" +
    '<span class="badge">' +
    esc(o.era) +
    "</span>" +
    confBadge +
    '<span class="badge corr">' +
    statusText +
    "</span>" +
    "</div>" +
    (UI.historic && PLAN.plans[o.id]?.source === "nord"
      ? '<div class="tex-box">المسقط من لوحة آشور الشمالية. الأبعاد والاتجاه أدناه من سجل المعلم، وقد يختلف نطاق البقايا المرسومة. فتحات العبور والارتفاعات والتسقيف تقديرية.<br><button type="button" id="match-building" class="badge corr">طابق المبنى مع لوحة الشمال</button></div>'
      : "") +
    compassBoxHtml +
    "<p>" +
    esc(o.t) +
    "</p>" +
    '<div class="tex-box"><strong>الشكل الهندسي والتوجيه:</strong> ' +
    esc(o.shape || "") +
    " · <strong>زاوية التوجيه:</strong> " +
    (o.rot || 0) +
    "° عن الشمال · <strong>المساحة:</strong> " +
    esc(o.areaM2 || "") +
    " م² · " +
    esc(o.facing || "") +
    "</div>" +
    '<div class="tex-box"><strong>الإكساء والتشكيل المعماري:</strong> ' +
    esc(o.texNote) +
    "</div>" +
    '<div class="corr-box"><strong>ملاحظة التدقيق:</strong> ' +
    esc(o.corr) +
    "</div>" +
    phasesHtml(o.id) +
    findsHtml(o.id) +
    inscriptionsHtml(o.id) +
    claimsHtml(o.id) +
    '<p class="nt">المصادر المعتمدة: ' +
    esc(o.s) +
    "</p>" +
    urlsHtml +
    '<div class="im-row" id="pn-im"></div>' +
    '<div class="pn-actions">' +
    '<label class="bt">إرفاق صورة من أرشيف البعثة<input id="pn-file" type="file" accept="image/*" multiple hidden></label>' +
    '<button id="pn-zoom" class="primary">تقريب الكاميرا على المعلم</button>' +
    '<button id="pn-cite" class="bt">اقتباس جاهز</button>' +
    "</div>";

  const imBox = document.getElementById("pn-im");
  const renderImgs = () => {
    imBox.innerHTML = "";
    (photosBySite[o.id] || []).forEach((u) => {
      const img = document.createElement("img");
      img.src = u;
      img.alt = o.n;
      imBox.appendChild(img);
    });
  };
  renderImgs();

  document.getElementById("pn-file").addEventListener("change", (ev) => {
    [...ev.target.files].forEach((f) => {
      const u = URL.createObjectURL(f);
      (photosBySite[o.id] = photosBySite[o.id] || []).push(u);
    });
    renderImgs();
  });
  document.getElementById("pn-zoom").addEventListener("click", () => {
    if (UI.isWalkMode) {
      walkPos.set(o.x - 1, 0, o.z + Math.max(2, o.d * 0.4));
      walkPos.y = getSurfaceElevation(walkPos.x, walkPos.z) + 0.17;
      walkYaw = Math.atan2(o.x - walkPos.x, o.z - walkPos.z);
    } else {
      targetGoal.set(o.x, 0, o.z);
      rdGoal = 42;
    }
  });
  document.getElementById("pn-cite").addEventListener("click", async (ev) => {
    const text = citationText(o.n, o.id, VERSIONS, location.href.split("#")[0]);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    ev.target.textContent = "نُسخ الاقتباس";
  });
  if (typeof updateDeepLink === "function") updateDeepLink();
  const buildingButton = document.getElementById("match-building");
  if (buildingButton) buildingButton.onclick = () => compareBuilding(o.id);
  document.getElementById("pn-cl").addEventListener("click", () => {
    pnEl.style.display = "none";
    UI.selectedId = null;
    if (typeof updateDeepLink === "function") updateDeepLink();
    labels.forEach((l) => l.div.classList.remove("active"));
    renderDir();
    orientIndicatorGroup.visible = false;
    if (!UI.showingAllGateRoutes) gateRouteWorldGroup.clear();
    const targetNeedleEl = document.getElementById("compass-target-needle");
    const targetInfoEl = document.getElementById("compass-target-info");
    if (targetNeedleEl) targetNeedleEl.style.display = "none";
    if (targetInfoEl) targetInfoEl.style.display = "none";
  });
}

// ===== Controls & Modals =====
const btnDir = document.getElementById("btn-dir");
function setDirectoryOpen(open) {
  dirEl.classList.toggle("closed", !open);
  dirEl.inert = !open;
  btnDir.classList.toggle("on", open);
  btnDir.setAttribute("aria-expanded", String(open));
}
btnDir.addEventListener("click", () => {
  const open = dirEl.classList.contains("closed");
  setDirectoryOpen(open);
  if (open) {
    if (matchMedia("(pointer: coarse)").matches) document.getElementById("dir-close").focus();
    else dirSearch.focus();
  }
});
document.getElementById("dir-close").addEventListener("click", () => {
  if (dirEl.contains(document.activeElement)) btnDir.focus();
  setDirectoryOpen(false);
});

const btnGrid = document.getElementById("btn-grid");
btnGrid.addEventListener("click", () => {
  gridGroup.visible = !gridGroup.visible;
  btnGrid.classList.toggle("on", gridGroup.visible);
});

const btnContour = document.getElementById("btn-contour");
btnContour.addEventListener("click", () => {
  contourGroup.visible = !contourGroup.visible;
  btnContour.classList.toggle("on", contourGroup.visible);
});

const btnLbl = document.getElementById("btn-lbl");
btnLbl.addEventListener("click", () => {
  UI.showLabels = !UI.showLabels;
  btnLbl.classList.toggle("on", UI.showLabels);
});

const btnCompass3d = document.getElementById("btn-compass-3d");
if (btnCompass3d) {
  btnCompass3d.addEventListener("click", () => {
    groundCompassGroup.visible = !groundCompassGroup.visible;
    btnCompass3d.classList.toggle("on", groundCompassGroup.visible);
  });
}

const btnRoutes = document.getElementById("btn-routes");
if (btnRoutes) {
  btnRoutes.addEventListener("click", () => toggleAllGateRoutes());
}

const compassBox = document.getElementById("compass-box");
if (compassBox) {
  compassBox.addEventListener("click", () => {
    releaseView();
    if (UI.isWalkMode) {
      walkYaw = Math.PI; // Face True North
      walkPitch = 0.04;
    } else {
      th = 0; // Face True North
      ph = 0.88;
      targetGoal.set(2, 0, -10);
      rdGoal = Math.min(rd, 140);
      auto = false;
      document.getElementById("dr").classList.remove("on");
    }
  });
}

const modalBg = document.getElementById("modal-bg");
document.getElementById("btn-audit").addEventListener("click", () => modalBg.classList.add("open"));
document.getElementById("modal-close").addEventListener("click", () => modalBg.classList.remove("open"));
modalBg.addEventListener("click", (e) => {
  if (e.target === modalBg) modalBg.classList.remove("open");
});
