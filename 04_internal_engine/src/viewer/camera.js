// Overview camera, first-person walk and manually piloted drone.
let th = 0.42,
  ph = 0.92,
  rd = 165,
  rdGoal = 165;
const tg = new THREE.Vector3(2, 0, -10);
const targetGoal = new THREE.Vector3(2, 0, -10);
let dn = false,
  moved = false,
  lx = 0,
  ly = 0;

const walkFeet = new THREE.Vector3();
const walkPos = new THREE.Vector3();
const walkVelocity = new THREE.Vector2();
const flightPosition = new THREE.Vector3();
const flightVelocity = new THREE.Vector3();
const direction = new THREE.Vector3();
const lookTarget = new THREE.Vector3();
const moveInput = new THREE.Vector2();
const keys = {};
let walkYaw = 1.1, walkPitch = 0.04;
let flightYaw = 0, flightPitch = -0.35, flightOn = false;
let walkPhase = 0, walkCameraY = 0;
let lastFrame = null;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

function clearMovement() {
  for (const key of Object.keys(keys)) keys[key] = false;
  walkVelocity.set(0, 0);
  flightVelocity.set(0, 0, 0);
}

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && (UI.isWalkMode || flightOn)) {
    if (UI.isWalkMode) toggleWalkMode(false);
    else stopFlight(true);
  }
  if (event.target.closest?.("input, select, textarea, [contenteditable]")) return;
  keys[event.code] = true;
  if ((UI.isWalkMode || flightOn) && event.code.startsWith("Arrow")) event.preventDefault();
});
window.addEventListener("keyup", (event) => { keys[event.code] = false; });
window.addEventListener("blur", clearMovement);
document.addEventListener("visibilitychange", () => {
  lastFrame = null;
  if (document.hidden) clearMovement();
});

const btnWalk = document.getElementById("btn-walk");
const btnDrone = document.getElementById("dr");
const walkHud = document.getElementById("walk-hud");
const flightHud = document.getElementById("flight-hud");
const flightAltitude = document.getElementById("flight-altitude");

function placeWalker(monument = null) {
  rebuildNavigationGrid();
  const gate = objMap.tab.o;
  const tabira = gateAxis(gate, 2.25);
  const choices = [];
  const landmark = monument || gate;
  if (monument) {
    const portal = GATE_OPENINGS.find((opening) => opening.id === monument.id);
    if (portal) choices.push(gateAxis(monument, monument.d / 2 + 0.65));
    const radius = Math.max(monument.w, monument.d) * 0.67 + 0.45;
    for (const distance of [radius, radius + 1, radius + 2.5]) {
      for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * Math.PI * 2;
        choices.push([monument.x + Math.sin(angle) * distance, monument.z + Math.cos(angle) * distance]);
      }
    }
  }
  choices.push(tabira, gateAxis(gate, 3.1), [-45.9, 1.5], [-51, 2]);
  for (const [x, z] of choices) {
    const height = UI.demOn ? meshGroundHeight(x, z) : approachElevation(x, z);
    const entry = walkEntry(x, z, height + 0.12);
    if (!entry) continue;
    walkFeet.copy(entry);
    walkCameraY = walkFeet.y + WALK_EYE;
    walkPos.set(x, walkCameraY, z);
    walkYaw = Math.atan2(landmark.x - x, landmark.z - z);
    walkPitch = -0.025;
    walkPhase = 0;
    walkVelocity.set(0, 0);
    return true;
  }
  return false;
}

function resettleWalker() {
  rebuildNavigationGrid();
  const feet = walkEntry(walkFeet.x, walkFeet.z, walkFeet.y + WALK_STEP);
  if (feet && Math.abs(feet.y - walkFeet.y) <= WALK_DROP) {
    walkFeet.copy(feet);
  } else if (!placeWalker(objMap[UI.selectedId]?.o)) {
    toggleWalkMode(false);
  }
}

function toggleWalkMode(enable) {
  releaseView();
  const next = typeof enable === "boolean" ? enable : !UI.isWalkMode;
  if (next === UI.isWalkMode) return;
  if (next) {
    stopFlight();
    if (!placeWalker(objMap[UI.selectedId]?.o)) return;
  } else {
    targetGoal.set(walkFeet.x, 0, walkFeet.z);
    rdGoal = 120;
  }
  clearMovement();
  UI.isWalkMode = next;
  btnWalk.classList.toggle("on", next);
  btnWalk.setAttribute("aria-pressed", String(next));
  walkHud.style.display = next ? "flex" : "none";
  updateModeLabel();
}

function stopFlight(returnToMap = false) {
  if (!flightOn) return;
  flightOn = false;
  btnDrone.classList.remove("on");
  btnDrone.setAttribute("aria-pressed", "false");
  flightHud.style.display = "none";
  clearMovement();
  if (returnToMap) {
    targetGoal.set(flightPosition.x, 0, flightPosition.z);
    th = flightYaw + Math.PI;
    ph = 0.82;
    rdGoal = THREE.MathUtils.clamp(flightPosition.y * 3, 26, 110);
    tg.copy(targetGoal);
    rd = rdGoal;
  }
  updateModeLabel();
}

function startFlight() {
  releaseView();
  if (UI.isWalkMode) toggleWalkMode(false);
  rebuildNavigationGrid();
  cam.getWorldDirection(direction);
  flightYaw = Math.atan2(direction.x, direction.z);
  flightPitch = THREE.MathUtils.clamp(Math.asin(direction.y), -1.36, 0.72);
  // Start over the viewed district instead of dropping from the distant overview orbit.
  flightPosition.set(
    THREE.MathUtils.clamp(tg.x - Math.sin(flightYaw) * 9, -145, 145),
    0,
    THREE.MathUtils.clamp(tg.z - Math.cos(flightYaw) * 9, -125, 130),
  );
  flightPosition.y = Math.min(28, flightFloor(flightPosition.x, flightPosition.z) + 7);
  flightPitch = Math.min(flightPitch, -0.3);
  clearMovement();
  flightOn = true;
  flightHud.style.display = "flex";
  btnDrone.classList.add("on");
  btnDrone.setAttribute("aria-pressed", "true");
  updateModeLabel();
}

function setNavigationCamera(position, yaw, pitch, roll = 0) {
  const planar = Math.cos(pitch);
  cam.position.copy(position);
  lookTarget.set(
    position.x + Math.sin(yaw) * planar,
    position.y + Math.sin(pitch),
    position.z + Math.cos(yaw) * planar,
  );
  cam.lookAt(lookTarget);
  if (roll) cam.rotateZ(roll);
}

function updateLook(yaw, pitch, dt, upper, lower) {
  const yawChange = Number(!!keys.ArrowLeft) - Number(!!keys.ArrowRight);
  const pitchChange = Number(!!keys.ArrowUp) - Number(!!keys.ArrowDown);
  return [yaw + yawChange * 1.18 * dt, THREE.MathUtils.clamp(pitch + pitchChange * 0.95 * dt, lower, upper)];
}

function getMovement(yaw) {
  const forward = Number(!!keys.KeyW) - Number(!!keys.KeyS);
  const right = Number(!!keys.KeyD) - Number(!!keys.KeyA);
  return moveInput.set(
    Math.sin(yaw) * forward - Math.cos(yaw) * right,
    Math.cos(yaw) * forward + Math.sin(yaw) * right,
  ).clampLength(0, 1);
}

function updateWalk(dt) {
  [walkYaw, walkPitch] = updateLook(walkYaw, walkPitch, dt, 1.15, -1.15);
  const speed = keys.ShiftLeft || keys.ShiftRight ? 0.32 : 0.148;
  walkVelocity.lerp(getMovement(walkYaw).multiplyScalar(speed), motionBlend(13, dt));
  const initialX = walkFeet.x, initialZ = walkFeet.z;
  if (walkVelocity.lengthSq() < 0.00000025) walkVelocity.set(0, 0);
  const steps = Math.ceil(walkVelocity.length() * dt / 0.016);
  for (let i = 0; i < steps; i++) {
    walkStep(walkFeet, walkVelocity.x * dt / steps, walkVelocity.y * dt / steps);
  }
  const travelled = Math.hypot(walkFeet.x - initialX, walkFeet.z - initialZ);
  walkPhase += travelled * 53;
  const bob = reducedMotion.matches ? 0 : Math.sin(walkPhase) * 0.0018 *
    THREE.MathUtils.clamp(travelled / Math.max(0.003, speed * dt), 0, 1);
  const eye = walkFeet.y + WALK_EYE;
  walkCameraY = THREE.MathUtils.clamp(
    THREE.MathUtils.lerp(walkCameraY, eye, motionBlend(22, dt)), eye - 0.014, eye + 0.014,
  );
  walkPos.set(walkFeet.x, walkCameraY + bob, walkFeet.z);
  setNavigationCamera(walkPos, walkYaw, walkPitch);
}

function updateFlight(dt) {
  [flightYaw, flightPitch] = updateLook(flightYaw, flightPitch, dt, 0.72, -1.36);
  const speed = keys.ShiftLeft || keys.ShiftRight ? 3 : 1.65;
  const move = getMovement(flightYaw).multiplyScalar(speed);
  const lift = Number(!!keys.KeyE) - Number(!!keys.KeyQ);
  flightVelocity.x = THREE.MathUtils.lerp(flightVelocity.x, move.x, motionBlend(2.9, dt));
  flightVelocity.z = THREE.MathUtils.lerp(flightVelocity.z, move.y, motionBlend(2.9, dt));
  flightVelocity.y = THREE.MathUtils.lerp(flightVelocity.y, 0.93 * lift, motionBlend(4, dt));
  const steps = Math.max(1, Math.ceil(flightVelocity.length() * dt / 0.13));
  for (let i = 0; i < steps; i++) {
    flightStep(flightPosition,
      flightVelocity.x * dt / steps, flightVelocity.z * dt / steps, flightVelocity.y * dt / steps);
  }
  const height = Math.max(0, 10 * (flightPosition.y - meshGroundHeight(flightPosition.x, flightPosition.z)));
  flightAltitude.value = Math.round(height) + " م فوق الأرض";
  const strafe = -Math.cos(flightYaw) * flightVelocity.x + Math.sin(flightYaw) * flightVelocity.z;
  setNavigationCamera(flightPosition, flightYaw, flightPitch,
    reducedMotion.matches ? 0 : 0.042 * strafe / speed);
}

btnWalk.addEventListener("click", () => toggleWalkMode());
btnDrone.addEventListener("click", () => flightOn ? stopFlight(true) : startFlight());
document.getElementById("walk-exit").addEventListener("click", () => toggleWalkMode(false));
document.getElementById("flight-exit").addEventListener("click", () => stopFlight(true));
for (const button of document.querySelectorAll("[data-walk-key], [data-flight-key]")) {
  const key = button.dataset.walkKey || button.dataset.flightKey;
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
  lx = e.clientX;
  ly = e.clientY;
});
window.addEventListener("pointerup", (e) => {
  if (dn && !moved && !UI.isWalkMode && !flightOn) {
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
  } else if (flightOn) {
    flightYaw -= dx * 0.0034;
    flightPitch = THREE.MathUtils.clamp(flightPitch - dy * 0.0034, -1.36, 0.72);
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
    } else if (!flightOn) {
      rdGoal = Math.max(0.25, Math.min(390, rdGoal * (1 + e.deltaY * 0.001)));
    }
  },
  { passive: false },
);

document.getElementById("nt").addEventListener("click", () => {
  releaseView();
  if (UI.isWalkMode) toggleWalkMode(false);
  th = 0;
  ph = 0.88;
  stopFlight();
  targetGoal.set(2, 0, -10);
  rdGoal = 165;
});

enterHistory();
for (const key of ["btn-grid", "btn-compass-3d", "btn-contour"]) document.getElementById(key).click();
document.getElementById("dir-close").click();
th = 0.08;
ph = 0.78;
rd = rdGoal = overviewDistance();
tg.set(2, 0, 33);
targetGoal.copy(tg);

function loop(time = performance.now()) {
  const dt = lastFrame === null ? 0 : THREE.MathUtils.clamp((time - lastFrame) / 1000, 0, 0.12);
  lastFrame = time;
  const w = window.innerWidth,
    h = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
    R.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  }

  riverTex.offset.y -= dt * 0.042;

  if (UI.isWalkMode) updateWalk(dt);
  else if (flightOn) updateFlight(dt);
  else {
    tg.lerp(targetGoal, motionBlend(5.65, dt));
    rd = THREE.MathUtils.lerp(rd, rdGoal, motionBlend(6.3, dt));

    cam.position.set(
      tg.x + rd * Math.sin(ph) * Math.sin(th),
      tg.y + rd * Math.cos(ph),
      tg.z + rd * Math.sin(ph) * Math.cos(th),
    );
    cam.lookAt(tg);
  }

  // Live Archaeological Compass HUD Update
  let currentHeadingDeg = 0;
  if (UI.isWalkMode || flightOn) {
    const heading = flightOn ? flightYaw : walkYaw;
    const dirX = Math.sin(heading);
    const dirZ = Math.cos(heading);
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

  // LOD (calibrated in loader.js): fabric, city detail and smoke stay
  // visible through the whole orbit range (default 213-390) and leave
  // only beyond it (lod 3); ordinary labels drop at far zoom (lod >= 2,
  // inscription markers stay). Walk/flight always full detail.
  const lod = UI.isWalkMode || flightOn ? 0 : DATA_MODEL.lodLevel(rd);
  if (typeof fabricGroup !== "undefined")
    fabricGroup.visible = lod < 3 && UI.fabricOn && !UI.certaintyOn && !UI.historic && UI.renderMode !== "ruins";
  if (typeof cityDetailGroup !== "undefined") cityDetailGroup.visible = lod < 3;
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
