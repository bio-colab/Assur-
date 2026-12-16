/* ============================================================================
   [محرك الإكساءات الميدانية]
   يولّد هذا الجزء الخامات البصرية (اللبن، الآجر المفخور، الجص البارثي، الحجر
   الكلسي، وتآكل الزقورة) برمجياً بألوان وتفاصيل تقديرية موضّحة في دليل الخامات.
   ============================================================================ */
// ===== Visual palette (app 1.25.0) =====
// From the 2026-12-16 research report on scholarly/artistic reconstructions
// of Assur (Andrae/WVDOG, GlAssur, Learning Sites Nimrud, Louvre Khorsabad;
// sources SRC-48..51). Every entry is tagged: documented = direct Assyrian/
// Assur evidence, inferred = contemporary Assyrian parallels or texts,
// licence = reasonable artistic choice, not proof. Proportions (70% mud,
// 15% light plaster, 5% wood/bronze/bitumen, 5% textiles, 5% glaze) are a
// licence translation of the documented distribution, not a measurement.
const VISUAL_PALETTE = {
  mudbrick: { hex: 0xc8a87c, tag: "documented" }, // sandy mudbrick + clay plaster
  mudbrickDark: { hex: 0xa9825a, tag: "documented" },
  limePlaster: { hex: 0xe8dcc4, tag: "inferred" }, // selective only; wholesale whitewash unconfirmed
  glazeTurquoise: { hex: 0x2e7f86, tag: "documented" }, // GlAssur: turquoise-green-blue, NOT Babylonian cobalt
  glazeYellowOrange: { hex: 0xd99a2b, tag: "documented" },
  glazeWhite: { hex: 0xf2ead2, tag: "documented" },
  glazeBlack: { hex: 0x2a2320, tag: "documented" },
  reedMat: { hex: 0xcbb27a, tag: "documented" }, // roofs, door hangings, awnings
  woolNatural: { hex: 0xe3d7bd, tag: "documented" }, // undyed wool, dominant textile
  woolRed: { hex: 0x9c4a38, tag: "documented" }, // madder red, faded in market use
  woolBlack: { hex: 0x3a332c, tag: "documented" },
  // Murex purple is elite-only in the report; deliberately absent from the
  // market/city layer. No purple constant is defined so it cannot leak in.
  bitumen: { hex: 0x33261c, tag: "documented" }, // quffa coating, base strips, mortar
  cedarWood: { hex: 0x7a5636, tag: "documented" },
  // Atmosphere (1.26.0), from the Ashurbanipal-city reference image as
  // visual inspiration only — Nineveh's scale/form is not Assur evidence.
  riverDeep: { hex: 0x24506e, tag: "licence" }, // deeper blue Tigris contrast
  smokeGrey: { hex: 0xa79c8d, tag: "licence" }, // hearth/workshop smoke
  palmGreen: { hex: 0x4d7c3a, tag: "inferred" }, // bank/grove planting
  skyHorizonGolden: { hex: 0xd9a86c, tag: "licence" },
  skyZenith: { hex: 0x8fb4c9, tag: "licence" },
};
function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvasTex(w, h, drawFn, repeatX, repeatY) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  drawFn(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  // Canvas colours are authored in sRGB; bump maps opt out below.
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  if (repeatX && repeatY) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  return tex;
}

// 1. Satellite Ground Texture (West arid Jazira steppe + East fertile olive-green Tigris floodplain)
const groundTex = makeCanvasTex(512, 512, (ctx, w, h) => {
  const rnd = seededRand(1903);
  // Base desert ochre
  ctx.fillStyle = "#bca175";
  ctx.fillRect(0, 0, w, h);
  // East Tigris fertile floodplain (x > ~57% of plane width corresponds to East of Tigris)
  const floodGrad = ctx.createLinearGradient(w * 0.54, 0, w * 0.72, 0);
  floodGrad.addColorStop(0, "rgba(188,161,117,0)");
  floodGrad.addColorStop(0.35, "rgba(128,136,86,0.75)");
  floodGrad.addColorStop(1, "rgba(110,124,74,0.92)");
  ctx.fillStyle = floodGrad;
  ctx.fillRect(w * 0.54, 0, w * 0.46, h);
  // Patchwork agricultural fields on eastern floodplain (seen in Qal'at Sherqat aerial photo)
  for (let i = 0; i < 65; i++) {
    const fx = w * 0.62 + rnd() * (w * 0.36);
    const fy = rnd() * h;
    const fw = 12 + rnd() * 34;
    const fh = 10 + rnd() * 28;
    const tones = [
      "rgba(95,114,62,0.38)",
      "rgba(146,138,88,0.34)",
      "rgba(118,128,76,0.36)",
      "rgba(165,146,102,0.28)",
    ];
    ctx.fillStyle = tones[Math.floor(rnd() * tones.length)];
    ctx.fillRect(fx, fy, fw, fh);
  }
  // Subtle western wadi drainage streaks & gravel speckles
  for (let i = 0; i < 24; i++) {
    ctx.strokeStyle = "rgba(138,113,76,0.25)";
    ctx.lineWidth = 1.5 + rnd() * 3;
    ctx.beginPath();
    let wx = rnd() * w * 0.52,
      wy = rnd() * h;
    ctx.moveTo(wx, wy);
    for (let s = 0; s < 5; s++) {
      wx += 16 + rnd() * 22;
      wy += (rnd() - 0.5) * 26;
      ctx.lineTo(wx, wy);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 2800; i++) {
    const x = rnd() * w,
      y = rnd() * h;
    ctx.fillStyle = rnd() > 0.5 ? "rgba(232,212,174,0.16)" : "rgba(96,76,48,0.15)";
    ctx.fillRect(x, y, 2, 2);
  }
});

// 2. Assur Tell / Mound Satellite Surface (pale ochre sandstone + Andrae's E-W search trench traces)
const moundTex = makeCanvasTex(
  512,
  512,
  (ctx, w, h) => {
    const rnd = seededRand(1914);
    ctx.fillStyle = "#cbb284";
    ctx.fillRect(0, 0, w, h);
    // Subtle sandy tell mottling
    for (let i = 0; i < 220; i++) {
      const x = rnd() * w,
        y = rnd() * h,
        r = 10 + rnd() * 34;
      const g = ctx.createRadialGradient(x, y, 1, x, y, r);
      const bright = rnd() > 0.45;
      g.addColorStop(0, bright ? "rgba(224,204,164,0.22)" : "rgba(148,118,78,0.20)");
      g.addColorStop(1, "rgba(203,178,132,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Subtle E-W archaeological trench lines (Andrae's 100m search trenches visible from satellite)
    ctx.strokeStyle = "rgba(122,95,60,0.18)";
    ctx.lineWidth = 2;
    for (let y = 32; y < h; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    // Fine dust grain
    for (let i = 0; i < 3200; i++) {
      ctx.fillStyle = rnd() > 0.5 ? "rgba(245,232,202,0.15)" : "rgba(110,86,54,0.14)";
      ctx.fillRect(rnd() * w, rnd() * h, 1.5, 1.5);
    }
  },
  2,
  2,
);

const moundBump = makeCanvasTex(
  256,
  256,
  (ctx, w, h) => {
    const rnd = seededRand(77);
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 2400; i++) {
      const v = 90 + Math.floor(rnd() * 80);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 3, 2 + rnd() * 3);
    }
  },
  3,
  3,
);

// 3. Stratified Sandstone Cliff & Stone Quay Ashlar
moundBump.colorSpace = THREE.NoColorSpace;
const cliffTex = makeCanvasTex(
  256,
  256,
  (ctx, w, h) => {
    const rnd = seededRand(301);
    ctx.fillStyle = "#a38961";
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 8) {
      const shade = 135 + Math.floor(rnd() * 48);
      ctx.fillStyle = `rgb(${shade},${Math.floor(shade * 0.84)},${Math.floor(shade * 0.62)})`;
      ctx.fillRect(0, y, w, 6 + rnd() * 3);
      ctx.fillStyle = "rgba(70,52,32,0.28)";
      ctx.fillRect(0, y + 6, w, 1.5);
    }
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = rnd() > 0.5 ? "rgba(235,215,180,0.16)" : "rgba(65,48,28,0.2)";
      ctx.fillRect(rnd() * w, rnd() * h, 3, 2);
    }
  },
  4,
  1,
);

const stoneQuayTex = makeCanvasTex(
  256,
  256,
  (ctx, w, h) => {
    const rnd = seededRand(404);
    ctx.fillStyle = "#9e927d";
    ctx.fillRect(0, 0, w, h);
    const bh = 16,
      bw = 32;
    for (let row = 0; row < h / bh; row++) {
      const off = (row % 2) * (bw / 2);
      for (let col = -1; col <= w / bw; col++) {
        const v = 138 + Math.floor(rnd() * 32);
        ctx.fillStyle = `rgb(${v},${v - 8},${v - 22})`;
        ctx.fillRect(col * bw + off + 1, row * bh + 1, bw - 2, bh - 2);
      }
    }
  },
  6,
  1,
);

// Seamless, seeded material fields. Each tile covers roughly six metres.
function finishField(seed, kind) {
  const rng = seededRand(seed),
    size = 512;
  const fields = [4, 12, 32, 96].map((n) => {
    const v = Float32Array.from({ length: n * n }, () => rng() - 0.5);
    return (x, y) => {
      const a = (x * n) / size,
        b = (y * n) / size,
        i = Math.floor(a),
        j = Math.floor(b),
        u = a - i,
        w = b - j;
      const at = (x, y) => v[(y % n) * n + (x % n)];
      return (
        (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - w) +
        (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * w
      );
    };
  });
  const height = new Uint8ClampedArray(size * size);
  const diff = makeCanvasTex(
    size,
    size,
    (ctx) => {
      const im = ctx.createImageData(size, size);
      const rows = kind === "paving" ? 12 : 32,
        cols = kind === "paving" ? 12 : 16;
      const tones = Float32Array.from({ length: rows * cols }, () => rng() - 0.5);
      for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
          const index = y * size + x,
            row = Math.floor((y * rows) / size),
            tx = (x * cols) / size + (kind === "paving" ? 0 : (row % 2) * 0.5);
          const i = Math.floor(tx),
            ty = (y * rows) / size - row;
          const grain = rng() - 0.5,
            coarse = fields[0](x, y) * 26 + fields[1](x, y) * 14;
          const grit = fields[2](x, y) * 12 + fields[3](x, y) * 10 + grain * 11;
          const joint = Math.min(tx - i, 1 - tx + i, ty, 0.999 - ty);
          const mortar = Math.max(0, 1 - Math.max(0, joint) * 13);
          const brick = kind === "lime" ? 0 : kind === "earth" ? 0.14 : kind === "mud" ? 0.52 : 1;
          const seam = brick * (tones[row * cols + (i % cols)] * 24 - mortar * 41);
          const value = 212 + coarse + grit + seam;
          im.data.set([value, value - 3, value - 7, 255], 4 * index);
          height[index] = 128 + grit * 1.6 + seam * 1.55 + coarse * 0.5;
        }
      ctx.putImageData(im, 0, 0);
      if (kind === "earth" || kind === "mud")
        for (let i = 0; i < 5400; i++) {
          const x = rng() * size,
            y = rng() * size;
          ctx.strokeStyle = i % 2 ? "rgba(85,54,30,.12)" : "rgba(255,249,202,.24)";
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + rng() * 5 - 2.5, y + rng() * 3 - 1.5);
          ctx.stroke();
        }
    },
    1,
    1,
  );
  const bump = makeCanvasTex(
    size,
    size,
    (ctx) => {
      const im = ctx.createImageData(size, size);
      height.forEach((v, i) => im.data.set([v, v, v, 255], 4 * i));
      ctx.putImageData(im, 0, 0);
    },
    1,
    1,
  );
  bump.colorSpace = THREE.NoColorSpace;
  return { diff, bump };
}
const mudLibn = finishField(101, "earth"),
  bakedBrick = finishField(202, "fired"),
  wallLibn = finishField(303, "mud");
const limeFinish = finishField(406, "lime"),
  courtFinish = finishField(501, "paving");
// 5. Eroded Ziggurat Core Texture (Deep vertical rain-erosion rills + horizontal mudbrick strata)
const erodedZigTex = makeCanvasTex(
  256,
  256,
  (ctx, w, h) => {
    const rnd = seededRand(505);
    ctx.fillStyle = "#b99660";
    ctx.fillRect(0, 0, w, h);
    // Horizontal reed-matting & mudbrick layers
    for (let y = 0; y < h; y += 9) {
      ctx.fillStyle = y % 18 === 0 ? "rgba(92,68,38,0.22)" : "rgba(228,198,148,0.16)";
      ctx.fillRect(0, y, w, 3);
    }
    // Vertical rain-erosion gullies (characteristic of Qal'at Sherqat ziggurat)
    for (let x = 0; x < w; x += 7) {
      const gw = 2 + rnd() * 4;
      const grad = ctx.createLinearGradient(x, 0, x + gw, 0);
      grad.addColorStop(0, "rgba(72,52,28,0.42)");
      grad.addColorStop(0.5, "rgba(222,192,140,0.25)");
      grad.addColorStop(1, "rgba(72,52,28,0.38)");
      ctx.fillStyle = grad;
      ctx.fillRect(x, 0, gw, h);
    }
  },
  2,
  1,
);

const erodedZigBump = makeCanvasTex(
  256,
  256,
  (ctx, w, h) => {
    const rnd = seededRand(506);
    ctx.fillStyle = "#888888";
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 7) {
      ctx.fillStyle = "#303030";
      ctx.fillRect(x, 0, 2 + rnd() * 2, h);
      ctx.fillStyle = "#dcdcdc";
      ctx.fillRect(x + 3, 0, 2, h);
    }
  },
  2,
  1,
);

// Glazed-brick facade band [documented palette, licence pattern]:
// GlAssur (SRC-48) colours for the Ashur temple facades — white,
// turquoise-green-blue, yellow-orange, black — as horizontal bands with
// rosettes. NOT Babylonian cobalt, no Babylonian dragons/bulls copied.
// Facade count is disputed (18 in published GlAssur vs >20 in a 2025
// conference abstract); the band claims colour, not a facade inventory.
const glazeTex = makeCanvasTex(
  512,
  128,
  (ctx, w, h) => {
    const P = VISUAL_PALETTE;
    const css = (c) => "#" + c.hex.toString(16).padStart(6, "0");
    // Turquoise field of individual glazed bricks with black joints.
    // 1.29.5 balance: the field is the ground colour of the band, so
    // it owns the middle 80 of 128 rows; white/yellow rules frame it
    // at 12 rows each. The previous 16+16 framing left turquoise at
    // 20.8% of sampled pixels (CI annotation), below its own ground.
    ctx.fillStyle = css(P.glazeTurquoise);
    ctx.fillRect(0, 0, w, h);
    for (let row = 0; row < 4; row++)
      for (let i = 0; i < 16; i++) {
        ctx.fillStyle = (i + row) % 3 ? "#357f83" : "#2a757e";
        ctx.fillRect(i * 32 + 1 + (row % 2) * 16 - 16, 25 + row * 20, 30, 18);
      }
    // White bands with black outline, yellow-orange rules (documented set).
    for (const y of [0, h - 12]) {
      ctx.fillStyle = css(P.glazeWhite);
      ctx.fillRect(0, y, w, 12);
      ctx.fillStyle = css(P.glazeBlack);
      ctx.fillRect(0, y === 0 ? 12 : y - 2, w, 2);
      ctx.fillStyle = css(P.glazeYellowOrange);
      ctx.fillRect(0, y === 0 ? 14 : y - 14, w, 12);
    }
    // Rosettes: documented motif, licence arrangement.
    for (let x = 64; x < w; x += 128) {
      ctx.save();
      ctx.translate(x, 64);
      for (let i = 0; i < 12; i++) {
        ctx.rotate(Math.PI / 6);
        ctx.fillStyle = i % 2 ? css(P.glazeYellowOrange) : css(P.glazeWhite);
        ctx.strokeStyle = css(P.glazeBlack);
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(0, -20, 8, 15, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = css(P.glazeYellowOrange);
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  },
  1,
  1,
);
// Reed mat [documented material]: market/workshop awnings, door hangings.
// Market awnings themselves are licence (report: not directly documented
// for Assur), so the material stays plain reed, never saturated colour.
const reedMatTex = makeCanvasTex(
  256,
  256,
  (ctx, w, h) => {
    const rnd = seededRand(614);
    ctx.fillStyle = "#cbb27a";
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 8) {
      ctx.fillStyle = (x / 8) % 2 ? "rgba(160,128,72,0.35)" : "rgba(232,214,164,0.30)";
      ctx.fillRect(x, 0, 4, h);
    }
    for (let y = 0; y < h; y += 32) {
      ctx.fillStyle = "rgba(120,92,48,0.45)";
      ctx.fillRect(0, y, w, 2);
    }
    for (let i = 0; i < 700; i++) {
      ctx.fillStyle = rnd() > 0.5 ? "rgba(240,224,176,0.18)" : "rgba(110,84,44,0.16)";
      ctx.fillRect(rnd() * w, rnd() * h, 5, 1.5);
    }
  },
  2,
  2,
);
// Simply striped wool cloth [documented colours, licence awning use]:
// undyed natural ground, faded madder-red and black bands, fringe edge.
// No murex purple: elite-only, never market cloth.
const stripedClothTex = makeCanvasTex(
  256,
  256,
  (ctx, w, h) => {
    const rnd = seededRand(745);
    ctx.fillStyle = "#e3d7bd";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = rnd() > 0.5 ? "rgba(255,250,232,0.16)" : "rgba(168,148,112,0.15)";
      ctx.fillRect(rnd() * w, rnd() * h, 3, 1.5);
    }
    const band = (y, hh, color) => { ctx.fillStyle = color; ctx.fillRect(0, y, w, hh); };
    band(28, 14, "#9c4a38");
    band(46, 5, "#3a332c");
    band(h - 51, 5, "#3a332c");
    band(h - 42, 14, "#9c4a38");
    // Fringe along the lower edge (documented textile finish).
    ctx.fillStyle = "#d8c8a4";
    for (let x = 2; x < w; x += 8) ctx.fillRect(x, h - 24, 3, 24);
    ctx.fillStyle = "rgba(58,51,44,0.5)";
    for (let x = 2; x < w; x += 8) ctx.fillRect(x, h - 24, 3, 3);
  },
  1,
  1,
);
// 7. Parthian Carved Gypsum Stucco (Cream-ivory with geometric frieze panels)
const stuccoTex = makeCanvasTex(
  256,
  256,
  (ctx, w, h) => {
    ctx.fillStyle = "#e2dac9";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(138,124,102,0.42)";
    ctx.lineWidth = 2;
    // Horizontal relief registers
    for (let y = 0; y < h; y += 32) {
      ctx.strokeRect(2, y + 2, w - 4, 28);
      for (let x = 16; x < w; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, y + 6);
        ctx.lineTo(x + 10, y + 16);
        ctx.lineTo(x, y + 26);
        ctx.lineTo(x - 10, y + 16);
        ctx.closePath();
        ctx.stroke();
      }
    }
  },
  2,
  1,
);

// 8. Whitewashed Expedition House Plaster (Andrae House)
const whitewashTex = makeCanvasTex(
  256,
  256,
  (ctx, w, h) => {
    const rnd = seededRand(808);
    ctx.fillStyle = "#f1eadb";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 1200; i++) {
      ctx.fillStyle = rnd() > 0.5 ? "rgba(255,255,255,0.2)" : "rgba(198,184,158,0.16)";
      ctx.fillRect(rnd() * w, rnd() * h, 3, 3);
    }
  },
  1,
  1,
);

// 9. Tigris River Deep-Blue Water Texture [licence: reference-image
// contrast against the golden mudbrick; silt streaks kept]
const riverTex = makeCanvasTex(
  256,
  256,
  (ctx, w, h) => {
    const rnd = seededRand(909);
    ctx.fillStyle = "#24506e";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      const x = rnd() * w,
        y = rnd() * h;
      ctx.fillStyle = rnd() > 0.5 ? "rgba(96,150,180,0.22)" : "rgba(18,52,78,0.3)";
      ctx.fillRect(x, y, 4 + rnd() * 6, 24 + rnd() * 55);
    }
    for (let i = 0; i < 320; i++) {
      ctx.fillStyle = "rgba(218,236,238,0.14)";
      ctx.fillRect(rnd() * w, rnd() * h, 2, 10 + rnd() * 14);
    }
  },
  3,
  7,
);

// Material factory helpers
const stdMat = (opts) =>
  new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.88, metalness: 0.04 }, opts));
const matMud = (tint) =>
  stdMat({
    color: tint || 0xffffff,
    map: mudLibn.diff,
    bumpMap: mudLibn.bump,
    bumpScale: 0.012,
    roughness: 0.92,
  });
const matBaked = (tint) =>
  stdMat({
    color: tint || 0xffffff,
    map: bakedBrick.diff,
    bumpMap: bakedBrick.bump,
    bumpScale: 0.014,
    roughness: 0.85,
  });
const matTemple = (tint) =>
  stdMat({
    color: tint || 0xffffff,
    map: limeFinish.diff,
    bumpMap: limeFinish.bump,
    bumpScale: 0.009,
    roughness: 0.86,
  });
const matStucco = stdMat({
  color: 0xf4eee2,
  map: stuccoTex,
  bumpMap: stuccoTex,
  bumpScale: 0.12,
  roughness: 0.78,
});
const matGlaze = stdMat({ map: glazeTex, roughness: 0.33, metalness: 0.01 });
const matReed = stdMat({ map: reedMatTex, roughness: 0.96 });
const matCloth = stdMat({ map: stripedClothTex, roughness: 0.98 });
const matWhitewash = stdMat({ map: whitewashTex, roughness: 0.88 });
const matErodedZig = stdMat({
  map: erodedZigTex,
  bumpMap: erodedZigBump,
  bumpScale: 0.32,
  roughness: 0.96,
});
const matStoneQuay = stdMat({
  map: stoneQuayTex,
  bumpMap: stoneQuayTex,
  bumpScale: 0.2,
  roughness: 0.9,
});
const matSolar = stdMat({ color: 0x1d3a5c, roughness: 0.28, metalness: 0.35 });
