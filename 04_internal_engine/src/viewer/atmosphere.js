// ===== Atmosphere (app 1.26.0): hearth & workshop smoke [licence] =====
// Thin smoke columns over a deterministic subset of the housing fabric
// and the copper workshops, from Elias's Ashurbanipal-city reference
// image as visual inspiration only (Nineveh, not Assur evidence; its
// scale and ziggurat form are deliberately not borrowed). Sources and
// visibility logic are pure in the loader (DATA_MODEL.smokeSources /
// atmosphereVisible); this file only renders. One sprite per column
// (~59 draw calls, shared texture/material clones), no per-frame
// allocation. Hidden in certainty/ruins/historical-plan modes and at
// far LOD, era-aware per source, and still under prefers-reduced-motion.
const smokeGroup = new THREE.Group();
smokeGroup.name = "atmosphere-smoke-licence";
generatedWorld.add(smokeGroup);
const smokeSprites = [];
const smokeReducedMotion =
  typeof matchMedia === "function" &&
  matchMedia("(prefers-reduced-motion: reduce)").matches;
{
  // Soft vertical puff column, drawn once on a canvas.
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext("2d");
  const rnd = seededRand(614);
  for (let i = 0; i < 26; i++) {
    const t = i / 25; // 0 base .. 1 top
    const x = 32 + (rnd() - 0.5) * 14 * (0.4 + t);
    const y = 248 - t * 232;
    const r = 7 + t * 17;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const a = 0.34 * (1 - t * 0.7); // 1.29.1: was ~0.16, invisible on bright sand
    g.addColorStop(0, "rgba(122,112,100," + a.toFixed(3) + ")");
    g.addColorStop(1, "rgba(122,112,100,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  for (const src of DATA_MODEL.smokeSources()) {
    const mat = new THREE.SpriteMaterial({
      map: tex,
      color: VISUAL_PALETTE.smokeGrey.hex,
      transparent: true,
      opacity: src.kind === "workshop" ? 0.95 : 0.88,
      depthWrite: false,
    });
    const spr = new THREE.Sprite(mat);
    const baseY = getSurfaceElevation(src.x, src.z) + src.h;
    const height = src.kind === "workshop" ? 3.8 : 3.0; // 1.29: taller/softer so columns read at full-city view, still thin
    spr.position.set(src.x, baseY + height / 2, src.z);
    spr.scale.set(1.5, height, 1);
    spr.renderOrder = 5;
    spr.userData.smoke = src;
    spr.userData.baseY = baseY;
    spr.userData.height = height;
    spr.userData.baseOpacity = mat.opacity;
    smokeGroup.add(spr);
    smokeSprites.push(spr);
  }
}
function syncSmoke() {
  smokeGroup.visible = DATA_MODEL.atmosphereVisible(UI, 0);
  for (const spr of smokeSprites) {
    const src = spr.userData.smoke;
    const eraOk =
      UI.eraIndex === null ||
      (UI.eraIndex >= src.era_from && UI.eraIndex <= src.era_to);
    const layerOk = src.kind === "workshop" ? UI.cityOn : UI.fabricOn;
    spr.visible = eraOk && layerOk;
  }
}
// Gentle rise/sway; called from the camera loop with elapsed seconds.
// No allocation: mutates sprite position/scale/opacity in place.
function updateSmoke(t) {
  if (!smokeGroup.visible) return;
  // Distance compensation lives in DATA_MODEL.smokeScale (pure,
  // Node-tested); this loop only applies it.
  for (const spr of smokeSprites) {
    if (!spr.visible) continue;
    const src = spr.userData.smoke;
    const cycle = smokeReducedMotion ? 0.35 : (t * 0.07 + src.phase) % 1;
    const sc = DATA_MODEL.smokeScale(rd, spr.userData.height, cycle,
      spr.userData.baseOpacity);
    spr.position.y = spr.userData.baseY + sc.h / 2 + cycle * 0.35;
    spr.position.x = src.x + (smokeReducedMotion ? 0 :
      Math.sin(t * 0.25 + src.phase * 6.28) * 0.08 + cycle * 0.22);
    spr.scale.set(sc.w, sc.h, 1);
    spr.material.opacity = sc.opacity;
    spr.material.rotation = smokeReducedMotion ? 0 :
      Math.sin(t * 0.12 + src.phase * 6.28) * 0.05;
  }
}
syncSmoke();
