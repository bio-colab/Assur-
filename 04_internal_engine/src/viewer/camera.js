// ===== Camera Controls: Drone Orbit & First-Person Walk Mode =====
let th = 0.42,
  ph = 0.92,
  rd = 165,
  rdGoal = 165;
const tg = new THREE.Vector3(2, 0, -10);
const targetGoal = new THREE.Vector3(2, 0, -10);
let auto = false,
  dn = false,
  moved = false,
  lx = 0,
  ly = 0;

// Walk Mode Variables (First-Person Exploration)
const walkPos = new THREE.Vector3(-42.86, 1.82, -2.01); // On the Tabira approach
let walkYaw = 1.1;
let walkPitch = 0.04;
const keys = {};

window.addEventListener("keydown", (e) => {
  if (!e.target.closest?.("input, select, textarea, [contenteditable]")) keys[e.code] = true;
});
window.addEventListener("keyup", (e) => {
  keys[e.code] = false;
});
window.addEventListener("blur", () => {
  for (const key of Object.keys(keys)) keys[key] = false;
});

const btnWalk = document.getElementById("btn-walk");
const walkHud = document.getElementById("walk-hud");

function toggleWalkMode(enable) {
  releaseView();
  UI.isWalkMode = typeof enable === "boolean" ? enable : !UI.isWalkMode;
  updateModeLabel();
  btnWalk.classList.toggle("on", UI.isWalkMode);
  walkHud.style.display = UI.isWalkMode ? "flex" : "none";
  if (UI.isWalkMode) {
    auto = false;
    document.getElementById("dr").classList.remove("on");
    if (UI.selectedId && objMap[UI.selectedId]) {
      const mo = objMap[UI.selectedId].o;
      walkPos.set(mo.x - 2, 0, mo.z + Math.max(3, mo.d * 0.6));
    }
    walkPos.y = walkElevation(walkPos.x, walkPos.z) + 0.17;
  } else {
    for (const key of Object.keys(keys)) keys[key] = false;
    targetGoal.set(walkPos.x, 0, walkPos.z);
    rdGoal = 120;
  }
}
btnWalk.addEventListener("click", () => toggleWalkMode());
document.getElementById("walk-exit").addEventListener("click", () => toggleWalkMode(false));
for (const button of document.querySelectorAll("[data-walk-key]")) {
  const key = button.dataset.walkKey;
  button.addEventListener("pointerdown", (event) => {
    button.setPointerCapture(event.pointerId);
    keys[key] = true;
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    button.addEventListener(type, () => { keys[key] = false; });
  }
}

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

cv.addEventListener("pointerdown", (e) => {
  releaseView();
  dn = true;
  moved = false;
  if (!UI.isWalkMode) {
    auto = false;
    document.getElementById("dr").classList.remove("on");
  }
  lx = e.clientX;
  ly = e.clientY;
});
window.addEventListener("pointerup", (e) => {
  if (dn && !moved && !UI.isWalkMode) {
    const rect = cv.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, cam);
    const hits = raycaster.intersectObjects(clickMeshes, false).filter((h) => {
      let cur = h.object;
      while (cur) {
        if (!cur.visible) return false;
        cur = cur.parent;
      }
      return true;
    });
    if (hits.length && hits[0].object.userData.monumentId) {
      selectMonument(hits[0].object.userData.monumentId);
    }
  }
  dn = false;
});
window.addEventListener("pointercancel", () => { dn = false; });
window.addEventListener("pointermove", (e) => {
  if (!dn) return;
  const dx = e.clientX - lx,
    dy = e.clientY - ly;
  if (Math.hypot(dx, dy) > 3) moved = true;
  if (UI.isWalkMode) {
    walkYaw -= dx * 0.005;
    walkPitch = Math.max(-1.15, Math.min(1.15, walkPitch - dy * 0.005));
  } else {
    th -= dx * 0.0065;
    ph = Math.max(0.22, Math.min(1.42, ph - dy * 0.0065));
  }
  lx = e.clientX;
  ly = e.clientY;
});
cv.addEventListener(
  "wheel",
  (e) => {
    releaseView();
    e.preventDefault();
    if (UI.isWalkMode) {
      cam.fov = Math.max(30, Math.min(65, cam.fov + (e.deltaY > 0 ? 3 : -3)));
      cam.updateProjectionMatrix();
    } else {
      rdGoal = Math.max(0.25, Math.min(390, rdGoal * (1 + e.deltaY * 0.001)));
    }
  },
  { passive: false },
);

document.getElementById("dr").addEventListener("click", () => {
  releaseView();
  if (UI.isWalkMode) toggleWalkMode(false);
  auto = !auto;
  document.getElementById("dr").classList.toggle("on", auto);
});
document.getElementById("nt").addEventListener("click", () => {
  releaseView();
  if (UI.isWalkMode) toggleWalkMode(false);
  th = 0;
  ph = 0.88;
  auto = false;
  targetGoal.set(2, 0, -10);
  rdGoal = 165;
  document.getElementById("dr").classList.remove("on");
});

enterHistory();
for (const key of ["btn-grid", "btn-compass-3d", "btn-contour"]) document.getElementById(key).click();
document.getElementById("dir-close").click();
th = 0.08;
ph = 0.78;
rd = rdGoal = overviewDistance();
tg.set(2, 0, 33);
targetGoal.copy(tg);

function loop() {
  const w = window.innerWidth,
    h = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
    R.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  }

  // Gentle Tigris river flow animation
  riverTex.offset.y -= 0.0007;

  if (UI.isWalkMode) {
    if (keys["ArrowLeft"]) walkYaw += 0.035;
    if (keys["ArrowRight"]) walkYaw -= 0.035;
    if (keys["ArrowUp"]) walkPitch = Math.min(1.15, walkPitch + 0.02);
    if (keys["ArrowDown"]) walkPitch = Math.max(-1.15, walkPitch - 0.02);

    const speed = keys["ShiftLeft"] || keys["ShiftRight"] ? 0.32 : 0.14;
    let forward = 0,
      strafe = 0;
    if (keys["KeyW"]) forward += 1;
    if (keys["KeyS"]) forward -= 1;
    if (keys["KeyD"]) strafe += 1;
    if (keys["KeyA"]) strafe -= 1;

    if (forward !== 0 || strafe !== 0) {
      const sinY = Math.sin(walkYaw);
      const cosY = Math.cos(walkYaw);
      const fX = sinY,
        fZ = cosY;
      const sX = cosY,
        sZ = -sinY;

      walkPos.x += (fX * forward + sX * strafe) * speed;
      walkPos.z += (fZ * forward + sZ * strafe) * speed;

      walkPos.x = Math.max(-120, Math.min(120, walkPos.x));
      walkPos.z = Math.max(-100, Math.min(110, walkPos.z));
    }

    const groundY = walkElevation(walkPos.x, walkPos.z);
    walkPos.y = groundY + 0.17; // 1.7m eye level

    cam.position.copy(walkPos);
    const lookTarget = new THREE.Vector3(
      walkPos.x + Math.sin(walkYaw) * Math.cos(walkPitch),
      walkPos.y + Math.sin(walkPitch),
      walkPos.z + Math.cos(walkYaw) * Math.cos(walkPitch),
    );
    cam.lookAt(lookTarget);
  } else {
    if (auto) th += 0.0028;
    tg.lerp(targetGoal, 0.09);
    rd += (rdGoal - rd) * 0.1;

    cam.position.set(
      tg.x + rd * Math.sin(ph) * Math.sin(th),
      tg.y + rd * Math.cos(ph),
      tg.z + rd * Math.sin(ph) * Math.cos(th),
    );
    cam.lookAt(tg);
  }

  // Live Archaeological Compass HUD Update
  let currentHeadingDeg = 0;
  if (UI.isWalkMode) {
    const dirX = Math.sin(walkYaw);
    const dirZ = Math.cos(walkYaw);
    const ang = (Math.atan2(dirX, -dirZ) * 180) / Math.PI;
    currentHeadingDeg = ((ang % 360) + 360) % 360;
  } else {
    const dirX = -Math.sin(th);
    const dirZ = -Math.cos(th);
    const ang = (Math.atan2(dirX, -dirZ) * 180) / Math.PI;
    currentHeadingDeg = ((ang % 360) + 360) % 360;
  }

  const needleEl = document.getElementById("compass-needle");
  if (needleEl) {
    needleEl.style.transform = "rotate(" + -currentHeadingDeg + "deg)";
  }
  const degEl = document.getElementById("compass-deg");
  if (degEl) {
    degEl.textContent = Math.round(currentHeadingDeg).toString().padStart(3, "0") + "°";
  }
  const dirNameEl = document.getElementById("compass-dir-name");
  if (dirNameEl) {
    dirNameEl.textContent = getCardinalArabicName(currentHeadingDeg);
  }

  // Update target needle relative orientation
  const targetNeedleEl = document.getElementById("compass-target-needle");
  if (targetNeedleEl && UI.selectedId && objMap[UI.selectedId]) {
    const o = objMap[UI.selectedId].o;
    const targetAzimuth = (((o.rot || 0) % 360) + 360) % 360;
    const relAngle = targetAzimuth - currentHeadingDeg;
    targetNeedleEl.style.transform = "rotate(" + relAngle + "deg)";
  }

  // LOD: far city views drop fabric + ordinary labels (inscription
  // markers stay). Level from the pure DATA_MODEL.lodLevel(rd).
  const lod = UI.isWalkMode ? 0 : DATA_MODEL.lodLevel(rd);
  if (typeof fabricGroup !== "undefined")
    fabricGroup.visible = lod < 2 && UI.fabricOn && !UI.certaintyOn && !UI.historic && UI.renderMode !== "ruins";
  // Living-city detail (ships, palms, stalls, workshops, graves) also
  // leaves at far LOD; street/quay/canal/fields stay as city structure.
  if (typeof cityDetailGroup !== "undefined") cityDetailGroup.visible = lod < 2;
  // Smoke [licence] leaves at far LOD with the other atmosphere detail.
  if (typeof smokeGroup !== "undefined") {
    smokeGroup.visible = DATA_MODEL.atmosphereVisible(UI, lod);
    updateSmoke(performance.now() / 1000);
  }
  R.render(S, UI.comparing ? planCam : cam);

  labels.forEach((l) => {
    const catOk = l.isGeo || UI.activeCat === "all" || l.o.cat === UI.activeCat;
    const inscOk = l.isInscription && UI.inscriptionsOn && l.eraOk;
    if (UI.comparing || UI.isWalkMode || (lod >= 2 && !l.isInscription) || (l.isInscription ? !inscOk : (UI.historic && omitted.has(l.o?.id)) || !eraMatch(l.o?.id) || !UI.showLabels || !catOk)) {
      l.div.style.display = "none";
      return;
    }
    const v = l.pos.clone().project(cam);
    const vis = v.z < 1 && Math.abs(v.x) < 1.08 && Math.abs(v.y) < 1.08;
    l.div.style.display = vis ? "block" : "none";
    if (vis) {
      l.div.style.left = ((v.x + 1) / 2) * w + "px";
      l.div.style.top = ((1 - v.y) / 2) * h + "px";
    }
  });
  requestAnimationFrame(loop);
}
loop();
