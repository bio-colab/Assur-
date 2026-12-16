// Optional end-to-end smoke test. Requires playwright-core and Chrome.
const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { resolve } = require("node:path");
const mapUrl = pathToFileURL(resolve(__dirname, "../01_map_3d/assur-3d-map-verified.html")).href;
const chromeOptions = process.env.CHROME_PATH
  ? { executablePath: process.env.CHROME_PATH }
  : { channel: "chrome" };

const testStarted = Date.now();
let currentStage = "boot";
function stage(name) {
  currentStage = name;
  console.log("[stage +" + ((Date.now() - testStarted) / 1000).toFixed(1) + "s] " + name);
}
async function assertEventually(check, message, timeout = 8000) {
  const deadline = Date.now() + timeout;
  do {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 60));
  } while (Date.now() < deadline);
  assert.fail(typeof message === "function" ? message() : message);
}

async function physicalNavigation(browser) {
  stage("physical-navigation");
  const page = await browser.newPage({ viewport: { width: 960, height: 640 }, offline: true, reducedMotion: "reduce" });
  try {
    await page.goto(mapUrl);
    const results = await page.evaluate(() => {
      // The closure walk expects the Tigris gate shut, which is the
      // historical-plan state; the merged default opening mode is
      // reconstruction, where that gate is open and the walk passes.
      enterHistory();
      rebuildNavigationGrid();
      const tab = objMap.tab.o;
      function walkLine(start, end) {
        const [x, z] = start;
        const feet = walkEntry(x, z, approachElevation(x, z) + 0.14);
        if (!feet) throw Error("No walking surface at " + start.join(","));
        const initial = feet.y;
        const length = Math.hypot(end[0] - x, end[1] - z);
        const steps = Math.ceil(length / 0.014);
        const dx = (end[0] - x) / steps, dz = (end[1] - z) / steps;
        let moved = 0;
        for (let i = 0; i < steps && walkStep(feet, dx, dz); i++) moved++;
        return {
          completed: moved === steps, travelled: moved * length / steps,
          heightChange: feet.y - initial, end: feet.toArray(),
        };
      }
      const gate = walkLine(gateAxis(tab, 2.25), gateAxis(tab, -2.25));
      const jamb = walkLine(gateAxis(tab, 2.25, 0.31), gateAxis(tab, -2.25, 0.31));
      const ramp = walkLine(gateAxis(tab, 9.7), gateAxis(tab, 2.1));
      const stair = buildingStairs[0];
      const ziggurat = walkLine(gateAxis(stair.o, -(stair.start + stair.run - 0.05)),
        gateAxis(stair.o, -(stair.start + 0.15)));
      const north = objMap.mushlalu_gate.o;
      const landing = walkLine(gateAxis(north, 1.2, -0.9), gateAxis(north, 1.2, -4.8));
      const river = objMap.tigris_gate.o;
      const closure = walkLine(gateAxis(river, 1.8), gateAxis(river, -1.8));

      const groundRay = new THREE.Raycaster();
      const samples = [[-44.65, 1.1], [-100.7, 54.3], [7.4, 12.55]];
      function surfaceError(mesh) {
        mesh.updateMatrixWorld();
        return Math.max(...samples.map(([x, z]) => {
          groundRay.set(new THREE.Vector3(x, 20, z), new THREE.Vector3(0, -1, 0));
          return Math.abs(meshGroundHeight(x, z) - groundRay.intersectObject(mesh)[0].point.y);
        }));
      }
      const proceduralError = surfaceError(ground);
      setDem(true);
      const demError = surfaceError(demMesh);
      setDem(false);

      const droneStart = flightFloor(tab.x, tab.z) + 0.5;
      const nearRoof = new THREE.Vector3(tab.x, droneStart, tab.z);
      for (let i = 0; i < 40; i++) flightStep(nearRoof, 0, 0, -0.04);
      const roofClearance = nearRoof.y - flightFloor(tab.x, tab.z);

      startFlight();
      const hoverStart = flightPosition.clone();
      updateFlight(0.06);
      const hoverDrift = flightPosition.distanceTo(hoverStart);
      keys.KeyE = true;
      keys.KeyW = true;
      for (let i = 0; i < 45; i++) updateFlight(1 / 60);
      const flown = Math.hypot(flightPosition.x - hoverStart.x, flightPosition.z - hoverStart.z);
      const gained = flightPosition.y - hoverStart.y;
      stopFlight(true);

      return {
        gate, jamb, ramp, ziggurat, landing, closure,
        proceduralError, demError, roofClearance, hoverDrift, flown, gained,
        moat: moatIncision(-39.71, 7.84),
      };
    });
    assert.equal(results.gate.completed, true, JSON.stringify(results.gate));
    assert.ok(!results.jamb.completed && results.jamb.travelled < 2, JSON.stringify(results.jamb));
    assert.ok(results.ramp.completed && results.ramp.heightChange > 0.5, JSON.stringify(results.ramp));
    assert.ok(results.ziggurat.completed && results.ziggurat.heightChange > 2, JSON.stringify(results.ziggurat));
    assert.ok(!results.landing.completed && results.landing.travelled > 3 &&
      results.landing.end[1] > 0.25 && results.landing.end[1] < 0.4, JSON.stringify(results.landing));
    assert.ok(!results.closure.completed && results.closure.travelled < 2, JSON.stringify(results.closure));
    assert.ok(results.proceduralError < 0.0001 && results.demError < 0.0001, JSON.stringify(results));
    assert.ok(Math.abs(results.roofClearance) < 0.0001 && results.hoverDrift < 0.0001, JSON.stringify(results));
    assert.ok(results.flown > 0.4 && results.gained > 0.25 && results.moat > 0.2, JSON.stringify(results));
    console.log("Physical navigation passed: gate, jamb, ramp, two stairs, water, DEM and drone clearance");
  } finally {
    await page.close();
  }
}

async function atlasNavigation(browser, errors) {
  stage("atlas-navigation");
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: "reduce",
    offline: true,
  });
  try {
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(mapUrl);
    assert.equal(await page.locator("#atlas-intro").isVisible(), true);
    assert.equal(await page.locator("#atlas-report").getAttribute("href"),
      "../03_research_report/assur-german-excavations-1903-1914.html");
    await page.click("#btn-dir");
    assert.equal(await page.locator("#btn-dir").getAttribute("aria-expanded"), "true");
    await page.fill("#dir-search", "not a record");
    assert.equal(await page.locator("#dir-empty").isVisible(), true);
    await page.fill("#dir-search", "N4");
    assert.equal(await page.locator(".dir-item").count(), 1);
    await page.click(".dir-item");
    assert.match(await page.locator("#pn").innerText(), /1,242/);
    assert.equal(await page.locator("#btn-dir").getAttribute("aria-expanded"), "false");
    assert.match(new URL(page.url()).hash, /monument=n4/);
    await page.click("#pn-cl");
    await page.click("#atlas-time summary");
    assert.equal(await page.locator("#era-range").isVisible(), true);
    await page.click("#atlas-layers summary");
    assert.equal(await page.locator("#atlas-layers").getAttribute("open"), "");
    assert.equal(await page.locator("#era-range").isVisible(), false);
    await page.click("#atlas-travel summary");
    assert.equal(await page.locator("#atlas-layers").getAttribute("open"), null);
    await page.click("#btn-walk");
    assert.equal(await page.locator("#walk-touch").isVisible(), true);
    const startingPosition = await page.evaluate(() => [walkPos.x, walkPos.z]);
    await page.locator('[data-walk-key="KeyW"]').hover();
    await page.mouse.down();
    try {
      await assertEventually(
        () => page.evaluate(([x, z]) => Math.hypot(walkPos.x - x, walkPos.z - z) > 0.001, startingPosition),
        "holding a touch control should move along the map",
      );
    } finally {
      await page.mouse.up();
    }
    assert.equal(await page.evaluate(() => keys.KeyW), false);
    await page.click("#walk-exit");
    assert.equal(await page.locator("#walk-touch").isVisible(), false);
    await page.click("#atlas-travel summary");
    await page.click("#dr");
    assert.equal(await page.locator("#flight-touch").isVisible(), true);
    const takeoffHeight = await page.evaluate(() => flightPosition.y);
    await page.locator('[data-flight-key="KeyE"]').hover();
    await page.mouse.down();
    try {
      await assertEventually(() => page.evaluate((height) => flightPosition.y > height + 0.01, takeoffHeight),
        "holding the ascend control should raise the drone");
    } finally {
      await page.mouse.up();
    }
    assert.equal(await page.evaluate(() => keys.KeyE), false);
    await page.click("#flight-exit");
    assert.equal(await page.locator("#flight-touch").isVisible(), false);

    await page.click("#btn-compare");
    assert.equal(await page.locator("#sheet").isVisible(), true);
    // noWaitAfter: under SwiftShader load this click's scheduled
    // navigation wait timed out although the click itself landed;
    // the visibility assertion below is the actual check.
    await page.click("#end-comparison", { noWaitAfter: true });
    assert.equal(await page.locator("#compare").isVisible(), false);
    await page.click("#atlas-overview");
    await page.click('[data-monument="ashur"]');
    assert.match(new URL(page.url()).hash, /monument=ashur/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  } finally {
    await page.close();
  }
}

async function atlasWithoutWebGL() {
  stage("atlas-no-webgl");
  const browser = await chromium.launch({ ...chromeOptions, args: ["--disable-webgl"] });
  try {
    const page = await browser.newPage({ offline: true, viewport: { width: 390, height: 844 } });
    await page.goto(mapUrl + "#monument=n4");
    assert.equal(await page.locator("#atlas-fallback").isVisible(), true);
    assert.equal(await page.locator("#bar").isVisible(), false);
    assert.match(await page.locator("#fallback-records details[open]").innerText(), /1,242/);
    await page.selectOption("#fallback-reference", "2");
    const map = page.locator("#fallback-map");
    await assertEventually(
      () => map.evaluate((img) => img.complete && img.naturalWidth > 0),
      "the selected reference map should load offline",
    );
    assert.equal(await map.getAttribute("alt"), "لوحة آشور الشمالية");
    assert.equal(await page.locator("#fallback-map-link").getAttribute("download"), "assur-north.webp");
    console.log("Non-WebGL atlas passed");
  } finally {
    await browser.close();
  }
}

async function smoke() {
  stage("smoke-launch");
  const browser = await chromium.launch({
    ...chromeOptions,
    args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
  });
  try {
    const page = await browser.newPage({ offline: true });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    stage("smoke-load");
    await page.goto(pathToFileURL(resolve(__dirname, "../01_map_3d/assur-3d-map-verified.html")).href);
    stage("smoke-sync-checks");
    const result = await page.evaluate(() => {
      const click = (s) => document.querySelector(s).click();
      const count = () => document.querySelectorAll(".dir-item").length;
      const checks = [R.info.render.calls > 0, count() === B.length + G.length];
      // Default opening mode is reconstruction (1.27/1.28.2); the plan
      // checks below exercise the historical layer, entered explicitly.
      checks.push(!UI.historic && UI.renderMode === "reconstruct");
      enterHistory();
      checks.push(
        UI.historic && generatedWorld.visible && !objMap.and.grp.visible && !objMap.par.grp.visible,
      );
      S.updateMatrixWorld(true);
      checks.push(
        inferredRoofs.length >= 14,
        inferredRoofs.every((m) => m.visible),
      );
      click("#btn-roofs");
      checks.push(inferredRoofs.every((m) => !m.visible));
      click("#btn-roofs");
      checks.push(inferredRoofs.every((m) => m.visible));
      for (const [id, g] of planGroups) {
        checks.push(g.children.some((m) => m.material === matGlaze) === ["ashur", "aa"].includes(id));
      }
      const architecture = [];
      generatedWorld.traverseVisible((m) => {
        if (m.isMesh && m.userData.monumentId) architecture.push(m);
      });
      for (const [id, g] of planGroups) {
        if (PLAN.plans[id].source !== "nord") continue;
        for (const m of g.children.filter((mesh) => mesh.userData.opening)) {
          const depth = m.geometry.parameters.depth;
          const v = new THREE.Vector3(0, 0, 1).applyQuaternion(m.quaternion);
          for (const t of [-0.31, 0, 0.31]) {
            const start = m.position
              .clone()
              .add(new THREE.Vector3(t * m.userData.width, 0, 0).applyQuaternion(m.quaternion));
            start.y = m.userData.base + 0.17;
            const ray = new THREE.Raycaster(
              start.addScaledVector(v, -depth / 2 - 0.09),
              v,
              0,
              depth + 0.18,
            );
            if (ray.intersectObjects(architecture, false).length)
              throw Error("Obstructed " + id + " " + m.userData.pi + " " + m.userData.j);
            checks.push(true);
          }
        }
        selectMonument(id);
        click("#match-building");
        checks.push(UI.comparing && reference.value === "2" && zoom > 0 && centre.every(Number.isFinite));
        click("#end-comparison");
        click("#pn-cl");
      }
      const stair = buildingStairs[0];
      const altitude = Array.from({ length: stair.count }, (_, i) =>
        walkElevation(...gateAxis(stair.o, -(stair.start + ((i + 0.5) * stair.run) / stair.count))),
      );
      checks.push(
        altitude.every((h, i) => !i || Math.abs(altitude[i - 1] - h - stair.rise / stair.count) < 1e-5),
      );
      function checkPortals() {
        S.updateMatrixWorld(true);
        const surfaces = [];
        generatedWorld.traverseVisible((m) => {
          if (m.isMesh) surfaces.push(m);
        });
        for (const p of GATE_OPENINGS) {
          const o = objMap[p.id].o;
          const angle = (p.rot * Math.PI) / 180;
          const direction = new THREE.Vector3(Math.sin(angle), 0, -Math.cos(angle));
          const y = p.wall === "north" ? 2.3 : 1.65;
          const closed = UI.historic && p.id === "tigris_gate";
          for (const lateral of [
            0,
            p.span / 2 - 0.025,
            -p.span / 2 + 0.025,
            p.span / 2 + 0.07,
            -p.span / 2 - 0.07,
          ]) {
            const d = o.d / 2 + 0.04;
            const [x, z] = gateAxis(p, -d, lateral);
            const ray = new THREE.Raycaster(new THREE.Vector3(x, y + 0.17, z), direction, 0, 2 * d);
            const hit = ray.intersectObjects(surfaces, false)[0];
            if (Boolean(hit) !== (closed || Math.abs(lateral) > p.span / 2))
              throw Error(
                [p.id, p.wall, lateral, UI.historic, hit?.object.parent.name, hit?.distance].join(" "),
              );
            checks.push(true);
          }
        }
        const a = gateApproaches.find((g) => g.landing);
        const heights = Array.from({ length: a.n + 1 }, (_, i) =>
          walkElevation(...gateAxis(a.o, a.landing, -0.32 - (a.run * i) / a.n + 0.001)),
        );
        checks.push(
          heights.every((h, i) => !i || (h <= heights[i - 1] + 0.001 && h >= heights[i - 1] - 0.025)),
        );
      }
      checkPortals();
      click("#btn-mode");
      checkPortals();
      click("#btn-history");
      click("#btn-compare");
      for (const i of [0, 1, 2]) {
        reference.value = String(i);
        fitSheet();
        for (const scale of [1, 2.3]) {
          zoomAt(scale, 122, 83);
          planCam.updateMatrixWorld(true);
          for (const [u, v] of [
            [201, 151],
            [387, 332],
          ]) {
            const [x, z] = mapPoint([u, v], projection());
            const p = new THREE.Vector3(x, 0, z).project(planCam);
            const q = new DOMPoint(u + 0.5, v + 0.5).matrixTransform(
              new DOMMatrix(sheet.style.transform),
            );
            checks.push(
              Math.hypot(q.x - ((1 + p.x) * innerWidth) / 2, q.y - ((1 - p.y) * innerHeight) / 2) < 0.02,
            );
          }
        }
      }
      click("#end-comparison");
      checks.push(!UI.comparing && comparison.hidden);
      for (const [filter, list] of [
        ["all", B],
        ["تضاريس", G],
      ]) {
        click('[data-cat="' + filter + '"]');
        if (filter !== "all") checks.push(count() === list.length);
        for (let i = 0; i < list.length; i++) {
          document.querySelectorAll(".dir-item")[i].click();
          checks.push(document.querySelector("#pn").textContent.includes(list[i].n));
          if (list[i].conf === "provisional_needs_review") {
            const panel = document.querySelector("#pn .pn-badges").textContent;
            checks.push(panel.includes("قيد المراجعة") && !panel.includes("موثّق"));
          }
          click("#pn-cl");
        }
      }
      click('[data-cat="all"]');
      for (const s of [
        "#btn-sun",
        "#btn-grid",
        "#btn-routes",
        "#btn-contour",
        "#btn-lbl",
        "#btn-compass-3d",
      ]) {
        click(s);
        click(s);
      }
      checks.push(!UI.historic && generatedWorld.visible && !document.getElementById("btn-survey"));
      showGeneral("reconstruct");
      click("#btn-history");
      click("#btn-mode");
      for (let i = 0; i < 2; i++) {
        click("#btn-walk");
        click("#btn-mode");
        checks.push(UI.isWalkMode && hudMode.textContent.includes("راجلة"));
        click("#btn-walk");
        checks.push(
          !UI.isWalkMode && rdGoal === 120 && hudMode.textContent.includes(i === 0 ? "أطلال" : "التشكيل"),
        );
      }
      // Time slider: Early Dynastic shows only the two dated temples.
      const eraRange = document.getElementById("era-range");
      eraRange.value = "1";
      eraRange.dispatchEvent(new Event("input"));
      checks.push(
        UI.eraIndex === 0 &&
          objMap.ashur.grp.visible &&
          objMap.ish.grp.visible &&
          !objMap.nabu.grp.visible &&
          !objMap.par.grp.visible &&
          document.getElementById("era-label").textContent.includes("فجر السلالات"),
      );
      eraRange.value = "0";
      eraRange.dispatchEvent(new Event("input"));
      checks.push(UI.eraIndex === null && objMap.nabu.grp.visible);
      // Certainty: provisional turns translucent, verified keeps finish,
      // and switching off restores every original material.
      const provMesh = objMap.eastp.grp.children.find((m) => m.isMesh);
      const provOrig = provMesh.material;
      click("#btn-certainty");
      checks.push(
        UI.certaintyOn &&
          provMesh.material !== provOrig &&
          provMesh.material.transparent &&
          !document.getElementById("certainty-legend").hidden,
      );
      click("#btn-certainty");
      checks.push(!UI.certaintyOn && provMesh.material === provOrig);
      // Housing fabric: probability density model, on by default, hidden
      // by certainty view, era-aware per anchoring zone.
      checks.push(UI.fabricOn && fabricGroup.visible && FABRIC.blocks.length >= 100);
      click("#btn-fabric");
      checks.push(!UI.fabricOn && !fabricGroup.visible);
      click("#btn-fabric");
      checks.push(UI.fabricOn && fabricGroup.visible);
      click("#btn-certainty");
      checks.push(UI.certaintyOn && !fabricGroup.visible);
      click("#btn-certainty");
      checks.push(!UI.certaintyOn && fabricGroup.visible);
      eraRange.value = "1"; // Early Dynastic: no anchored housing zone yet
      eraRange.dispatchEvent(new Event("input"));
      checks.push([...fabricZoneMeshes.values()].flat().every((m) => !m.visible));
      eraRange.value = "5"; // Neo-Assyrian empire: east quarter (N4) shows
      eraRange.dispatchEvent(new Event("input"));
      checks.push(fabricZoneMeshes.get("east_quarter").every((m) => m.visible));
      // Visual palette: documented glaze colours, no murex purple constant.
      checks.push(VISUAL_PALETTE.glazeTurquoise.hex === 0x2e7f86 &&
        VISUAL_PALETTE.glazeTurquoise.tag === "documented" &&
        !("murexPurple" in VISUAL_PALETTE));
      eraRange.value = "0";
      eraRange.dispatchEvent(new Event("input"));
      // Living city: anchored model layer, on by default, hidden by
      // certainty, era-aware (street/quay are Sennacherib-era, era 4).
      checks.push(UI.cityOn && cityGroup.visible && CITY.elements.length >= 10);
      checks.push(cityElementGroups.get("processional_street").visible);
      click("#btn-city");
      checks.push(!UI.cityOn && !cityGroup.visible);
      click("#btn-city");
      checks.push(UI.cityOn && cityGroup.visible);
      click("#btn-certainty");
      checks.push(UI.certaintyOn && !cityGroup.visible);
      click("#btn-certainty");
      checks.push(!UI.certaintyOn && cityGroup.visible);
      eraRange.value = "1"; // Early Dynastic: no city element anchored yet
      eraRange.dispatchEvent(new Event("input"));
      checks.push([...cityElementGroups.values()].every((g) => !g.visible));
      eraRange.value = "5"; // empire: street, quay, ships show; Parthian graves do not
      eraRange.dispatchEvent(new Event("input"));
      checks.push(
        cityElementGroups.get("processional_street").visible &&
          cityElementGroups.get("harbour_quay").visible &&
          cityElementGroups.get("river_ships").visible &&
          !cityElementGroups.get("nt1_burial_ground").visible,
      );
      eraRange.value = "0";
      eraRange.dispatchEvent(new Event("input"));
      // Atmosphere [licence]: midday default, smoke columns over
      // fabric/workshops, hidden by certainty and in the earliest era.
      checks.push(UI.sunPreset === "midday" && SUN_PRESETS.golden.tag === "licence" &&
        document.getElementById("btn-sun").textContent.includes("الظهيرة"));
      click("#btn-sun");
      // 1.27.1/1.28.1: live light parameters must actually move to
      // golden values (before, midday was weaker than golden and
      // toggling looked inert).
      checks.push(UI.sunPreset === "golden" &&
        sun.intensity === SUN_PRESETS.golden.sunIntensity &&
        sun.intensity < SUN_PRESETS.midday.sunIntensity &&
        hemiLight.intensity === SUN_PRESETS.golden.hemiIntensity &&
        R.toneMappingExposure === SUN_PRESETS.golden.exposure &&
        sun.position.y === SUN_PRESETS.golden.sunPos[1]);
      click("#btn-sun");
      checks.push(UI.sunPreset === "midday" &&
        sun.intensity === SUN_PRESETS.midday.sunIntensity &&
        hemiLight.intensity === SUN_PRESETS.midday.hemiIntensity &&
        R.toneMappingExposure === SUN_PRESETS.midday.exposure);
      checks.push(smokeGroup.visible && smokeSprites.length >= 40 &&
        smokeSprites.some((s) => s.visible));
      click("#btn-certainty");
      checks.push(UI.certaintyOn && !smokeGroup.visible);
      click("#btn-certainty");
      checks.push(!UI.certaintyOn && smokeGroup.visible);
      eraRange.value = "1"; // Early Dynastic: no housing, no smoke
      eraRange.dispatchEvent(new Event("input"));
      checks.push(smokeSprites.every((s) => !s.visible));
      eraRange.value = "5"; // empire: hearths + workshop kilns smoke
      eraRange.dispatchEvent(new Event("input"));
      checks.push(smokeSprites.filter((s) => s.visible).length >= 40 &&
        cityElementGroups.get("bank_greenery").visible &&
        cityElementGroups.get("shore_boats").visible);
      eraRange.value = "0";
      eraRange.dispatchEvent(new Event("input"));
      // Real terrain: DEM mesh replaces procedural ground and restores.
      click("#btn-dem");
      checks.push(UI.demOn && demMesh && demMesh.visible && !ground.visible && !mound.visible);
      const [aLat, aLon] = geoLatLon(25.35, -27.8);
      checks.push(Math.abs(aLat - 35.456389) < 0.00005 && Math.abs(aLon - 43.259167) < 0.00005);
      click("#btn-dem");
      checks.push(!UI.demOn && ground.visible && mound.visible);
      checks.push(claimsHtml("ashur").includes("SRC-01") && claimsHtml("ashur").includes("استنتاجي"));
      eraRange.value = "5"; // empire era: Akitu founded under Sennacherib
      eraRange.dispatchEvent(new Event("input"));
      checks.push(phaseRings.get("aki").visible && !phaseRings.get("zig").visible);
      checks.push(phasesHtml("tab").includes("تجديد"));
      // Finds/texts linked to place: N4 card shows library + CDLI link;
      // a monument with no documented finds shows no finds section.
      selectMonument("n4");
      const pn = document.querySelector("#pn");
      checks.push(pn.textContent.includes("النصوص واللقى") && pn.textContent.includes("1,242"));
      checks.push(
        [...pn.querySelectorAll("a")].some((a) => a.href.startsWith("https://cdli.earth/search")),
      );
      click("#pn-cl");
      checks.push(findsHtml("sin") === "");
      eraRange.value = "0"; // all eras: every inscription marker era-ok
      eraRange.dispatchEvent(new Event("input"));
      // Royal inscriptions: off by default, golden markers era-aware,
      // card section names the builder; stays on in certainty view.
      checks.push(!UI.inscriptionsOn && inscriptionLabels.length >= 10);
      click("#btn-inscriptions");
      checks.push(
        UI.inscriptionsOn &&
          inscriptionLabels.every((l) => l.eraOk) &&
          inscriptionLabels.some((l) => l.div.textContent.includes("سنحاريب")),
      );
      eraRange.value = "2"; // Old Assyrian: ziggurat's king only there
      eraRange.dispatchEvent(new Event("input"));
      checks.push(
        inscriptionLabels.find((l) => l.o.id === "zig").eraOk &&
          !inscriptionLabels.find((l) => l.o.id === "aki").eraOk,
      );
      eraRange.value = "0";
      eraRange.dispatchEvent(new Event("input"));
      click("#btn-certainty");
      checks.push(UI.certaintyOn && UI.inscriptionsOn);
      click("#btn-certainty");
      selectMonument("aki");
      checks.push(
        document.querySelector("#pn").textContent.includes("النقش الملكي") &&
          document.querySelector("#pn").textContent.includes("سنحاريب") &&
          location.hash.includes("monument=aki"),
      );
      click("#pn-cl");
      checks.push(inscriptionsHtml("sin") === "");
      click("#btn-inscriptions");
      checks.push(!UI.inscriptionsOn);
      eraRange.value = "0";
      eraRange.dispatchEvent(new Event("input"));
      click("#btn-audit");
      checks.push(modalBg.classList.contains("open") && modalBg.textContent.includes("زوايا المشاهدة"));
      click("#modal-close");
      checks.push(!modalBg.classList.contains("open"));
      return checks;
    });
    // Read each applied camera state across a browser task boundary. This
    // lets the render loop settle and makes failures identify the view.
    for (const mode of ["reconstruct", "ruins", "historic"]) {
      await page.evaluate((mode) => {
        if (mode === "historic") enterHistory();
        else showGeneral(mode);
      }, mode);
      for (const id of await page.evaluate(() => viewpoints.map(([id]) => id))) {
        await page.evaluate((id) => {
          views.value = id;
          views.onchange();
        }, id);
        assert.equal(await page.evaluate(({ id, mode }) =>
          views.value === id && tg.toArray().every(Number.isFinite) &&
          Number.isFinite(rd) && rd > 0 && Number.isFinite(rdGoal) && rdGoal > 0 &&
          (mode === "historic" ? UI.historic : !UI.historic && UI.renderMode === mode),
        { id, mode }), true, `${mode} / ${id}`);
      }
    }
    // Regression (1.26.1): fabric + city must be VISIBLE after real
    // render frames at the default camera distance (213-390), not just
    // in synchronous state. The old LOD threshold (110) hid both layers
    // in every default view while sync assertions still passed, because
    // the render loop rewrites .visible each frame.
    stage("smoke-reload-visibility");
    await page.goto("about:blank", { waitUntil: "commit", timeout: 120000 });
    await page.goto(
      pathToFileURL(resolve(__dirname, "../01_map_3d/assur-3d-map-verified.html")).href,
      { waitUntil: "commit", timeout: 120000 },
    );
    // Not waitForFunction: it polls via in-page eval, which the map's
    // CSP (script-src 'unsafe-inline', no 'unsafe-eval') rightly blocks.
    // page.evaluate runs in an isolated world and is unaffected.
    await assertEventually(
      () => page.evaluate(() => typeof UI !== "undefined" && typeof showGeneral === "function").catch(() => false),
      "map globals should initialise after reload",
      30000,
    );
    await page.evaluate(() => showGeneral("reconstruct"));
    await page.waitForTimeout(900); // let render frames run at default rd
    // Sun toggle across real frames: parameters differ between presets.
    const sunMidday0 = await page.evaluate(() => [sun.intensity, hemiLight.intensity, R.toneMappingExposure, sun.position.y]);
    await page.evaluate(() => document.querySelector("#btn-sun").click());
    await page.waitForTimeout(300);
    const sunGolden = await page.evaluate(() => [sun.intensity, hemiLight.intensity, R.toneMappingExposure, sun.position.y]);
    await page.evaluate(() => document.querySelector("#btn-sun").click());
    await page.waitForTimeout(300);
    const sunBack = await page.evaluate(() => [sun.intensity, hemiLight.intensity, R.toneMappingExposure, sun.position.y]);
    result.push(
      sunMidday0[0] > sunGolden[0] && sunMidday0[3] > sunGolden[3] &&
        JSON.stringify(sunBack) === JSON.stringify(sunMidday0),
    );
    result.push(
      ...(await page.evaluate(() => {
        const visibleMeshes = (g) => {
          let n = 0;
          g.traverseVisible((m) => { if (m.isMesh) n++; });
          return n;
        };
        const out = [
          rd >= 213 && DATA_MODEL.lodLevel(rd) < 3,
          fabricGroup.visible && visibleMeshes(fabricGroup) >= 5,
          cityGroup.visible && cityDetailGroup.visible &&
            visibleMeshes(cityGroup) >= 100,
        ];
        const eraRange = document.getElementById("era-range");
        eraRange.value = "5"; // empire: street/quay/ships/palms/stalls
        eraRange.dispatchEvent(new Event("input"));
        out.push(
          ["processional_street", "harbour_quay", "river_ships",
           "akitu_gardens", "market_stalls"].every(
            (id) => visibleMeshes(cityElementGroups.get(id)) > 0),
        );
        return out;
      })),
    );
    // 1.29.1: smoke must read at portrait distance (rd 390) after real
    // frames — a 3-unit, alpha-0.16 column was ~7 faint px and invisible
    // in the device visual check. Distance-compensated scale + darker,
    // denser puffs; count actually-visible sprites and their height.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => { rd = rdGoal = 390; });
    // Poll, don't fixed-sleep: the scale only updates inside a render
    // frame (updateSmoke), and a SwiftShader frame after a viewport
    // resize can take longer than any fixed wait in CI — 600 ms was
    // not enough there (browser job failed in 20 s on 1.29.1 while
    // the same assertions are arithmetically guaranteed once a frame
    // runs at rd 390). Same thresholds, just wait for the frame.
    stage("smoke-portrait-scale");
    let smokeSample = null;
    await assertEventually(async () => {
      smokeSample = await page.evaluate(() => {
        const vis = smokeSprites.filter((sp) => sp.visible && smokeGroup.visible);
        return {
          count: vis.length,
          minH: vis.length ? Math.min(...vis.map((sp) => sp.scale.y)) : 0,
          minW: vis.length ? Math.min(...vis.map((sp) => sp.scale.x)) : 0,
          minOpacity: vis.length ? Math.min(...vis.map((sp) => sp.material.opacity)) : 0,
          rd, groupVisible: smokeGroup.visible,
        };
      }).catch((e) => ({ error: e.message }));
      return !!smokeSample && smokeSample.count >= 40 &&
        smokeSample.minH >= 4 && smokeSample.minW >= 2 &&
        smokeSample.minOpacity >= 0.5;
    }, () => "smoke portrait scale sample " + JSON.stringify(smokeSample), 30000);
    result.push(true, true, true);
    // 1.29.1: yellow-orange must actually be in the glazed texture —
    // sample its pixels (rules + rosette petals + centre), not just
    // trust the drawing code. Was mip-averaged away at 9/128 rows.
    stage("glazed-texture-sample");
    const glazeSample = await page.evaluate(() => {
      const img = matGlaze.map.image;
      const data = img.getContext("2d").getImageData(0, 0, img.width, img.height).data;
      let yellow = 0, turq = 0, total = img.width * img.height;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2];
        if (r > 175 && g > 105 && g < 195 && b < 95) yellow++;
        if (g > 95 && b > 95 && r < 90) turq++;
      }
      return { yellowShare: yellow / total, turqShare: turq / total,
               width: img.width, height: img.height };
    });
    assert.ok(glazeSample.yellowShare > 0.1 && glazeSample.turqShare > 0.25,
      "glazed texture sample " + JSON.stringify(glazeSample));
    result.push(true, true);
    stage("deep-link");
    // Deep link: hash load opens the monument card and sets the era.
    await page.goto("about:blank", { waitUntil: "commit", timeout: 120000 });
    await page.goto(
      pathToFileURL(resolve(__dirname, "../01_map_3d/assur-3d-map-verified.html")).href +
        "#monument=n4&era=4",
      { waitUntil: "commit", timeout: 120000 },
    );
    await assertEventually(
      () => page.evaluate(() => typeof UI !== "undefined" && UI.selectedId === "n4").catch(() => false),
      "deep link should select N4 after load",
      30000,
    );
    result.push(
      ...(await page.evaluate(() => [
        UI.selectedId === "n4",
        UI.eraIndex === 4,
        document.querySelector("#pn").textContent.includes("1,242"),
      ])),
    );
    await page.goto(
      pathToFileURL(resolve(__dirname, "../03_research_report/assur-german-excavations-1903-1914.html"))
        .href,
    );
    result.push(
      ...(await page.evaluate(() => {
        const links = Array.from(document.querySelectorAll("nav.contents a"));
        return [
          links.length === 7 && links.every((a) => document.getElementById(a.hash.slice(1))),
          document.images.length === 2 && Array.from(document.images).every((i) => i.naturalWidth > 0),
          document.documentElement.scrollWidth <= innerWidth,
        ];
      })),
    );
    await page.click('nav a[href="#n4"]');
    result.push(await page.evaluate(() => location.hash === "#n4"));
    await page.close();
    assert.deepEqual(errors, [], "page errors: " + JSON.stringify(errors));
    assert.ok(
      result.every(Boolean),
      "false result indices " +
        JSON.stringify(result.map((ok, i) => (ok ? null : i)).filter((i) => i !== null)) +
        " of " + result.length,
    );
    console.log("Offline Chrome checks passed:", result.length);
    await physicalNavigation(browser);
    await atlasNavigation(browser, errors);
    assert.deepEqual(errors, []);
    console.log("Mobile atlas controls passed");
  } finally {
    await browser.close();
  }
}
smoke().then(atlasWithoutWebGL).catch((e) => {
  console.error(e);
  // Surface stage + message as a GitHub annotation: CI logs are not
  // public and the default annotation shows only the exit code.
  const msg = ("stage=" + currentStage + " " + (e && e.message ? e.message : e))
    .replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A")
    .slice(0, 900);
  console.log("::error title=browser-test::" + msg);
  process.exitCode = 1;
});
