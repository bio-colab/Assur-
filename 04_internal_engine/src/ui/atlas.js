(() => {
  const byId = (id) => document.getElementById(id);
  const make = (tag, text) => {
    const element = document.createElement(tag);
    element.textContent = text;
    return element;
  };

  if (location.protocol === "file:") {
    byId("atlas-report").href =
      "../03_research_report/assur-german-excavations-1903-1914.html";
  }

  function openFlatAtlas() {
    document.documentElement.classList.add("atlas-flat");
    byId("atlas-fallback").hidden = false;
    const selector = byId("fallback-reference");
    const map = byId("fallback-map");
    const download = byId("fallback-map-link");
    const filenames = ["assur-plan.jpg", "assur-1914.png", "assur-north.webp"];
    function updateMap() {
      map.src = RASTERS[selector.value];
      map.alt = selector.selectedOptions[0].textContent;
      download.href = map.src;
      download.download = filenames[selector.value];
    }
    selector.addEventListener("change", updateMap);
    updateMap();

    const hash = new URLSearchParams(location.hash.slice(1));
    for (const record of DATA.MONUMENTS) {
      const article = make("details", "");
      article.open = hash.get("monument") === record.id;
      article.append(
        make("summary", record.n),
        make("p", record.t),
        make("p", record.era),
        make("p", record.s),
      );
      const sources = make("ul", "");
      for (const source of record.urls) {
        const url = safeUrl(source);
        if (!url) continue;
        const item = make("li", "");
        const link = make("a", new URL(url).hostname);
        link.href = url;
        link.target = "_blank";
        link.rel = "noopener";
        item.append(link);
        sources.append(item);
      }
      article.append(sources);
      byId("fallback-records").append(article);
    }
  }

  if (document.documentElement.dataset.viewer !== "ready") {
    openFlatAtlas();
    return;
  }

  const intro = byId("atlas-intro");
  const bar = byId("bar");
  const menus = Array.from(bar.querySelectorAll("details"));
  const directory = byId("dir");
  const card = byId("pn");
  const closeMenus = () => menus.forEach((menu) => { menu.open = false; });
  const hideIntro = () => { intro.hidden = true; };
  const showIntro = () => {
    intro.hidden = false;
    closeMenus();
  };
  const syncPanels = () => {
    if (!directory.classList.contains("closed") || card.style.display === "block") hideIntro();
  };
  const panels = new MutationObserver(syncPanels);
  for (const element of [directory, card]) {
    panels.observe(element, { attributes: true, attributeFilter: ["class", "style"] });
  }
  syncPanels();

  for (const menu of menus) {
    menu.querySelector("summary").addEventListener("click", () => {
      if (menu.open) return;
      hideIntro();
      for (const other of menus) if (other !== menu) other.open = false;
    });
  }
  document.addEventListener("pointerdown", (event) => {
    if (!bar.contains(event.target)) closeMenus();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const menu = menus.find((item) => item.open);
    if (menu) {
      menu.open = false;
      menu.querySelector("summary").focus();
    } else if (!directory.classList.contains("closed")) {
      byId("dir-close").click();
      byId("btn-dir").focus();
    }
  });
  byId("c").addEventListener("pointerdown", hideIntro);
  byId("btn-compare").addEventListener("click", () => {
    hideIntro();
    closeMenus();
  });
  byId("btn-walk").addEventListener("click", closeMenus);
  byId("dr").addEventListener("click", closeMenus);
  byId("atlas-overview").addEventListener("click", () => {
    views.value = "city";
    views.onchange();
    setDirectoryOpen(false);
    showIntro();
  });
  intro.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-monument]");
    if (!button) return;
    selectMonument(button.dataset.monument);
    card.focus({ preventScroll: true });
    hideIntro();
  });

  const help = byId("btn-audit");
  const closeHelp = byId("modal-close");
  help.addEventListener("click", () => closeHelp.focus());
  closeHelp.addEventListener("click", () => help.focus());
})();
