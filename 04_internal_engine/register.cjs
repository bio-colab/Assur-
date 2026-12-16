const path = require("node:path");
process.chdir(path.resolve(__dirname, ".."));
const stats = [],
  rasters = {};
const { chromium } = require("playwright-core"),
  fs = require("fs"),
  { pathToFileURL } = require("url");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    let p = await b.newPage();
    for (const f of ["abb-10_big.png", "assur-nord.png", "ashur-map@2x.jpg"]) {
      await p.goto(pathToFileURL("05_reference_maps_and_reviews/maps/" + f).href);
      let [w, h, raw] = await p.evaluate(() => {
        let i = document.images[0],
          c = document.createElement("canvas");
        c.width = i.naturalWidth;
        c.height = i.naturalHeight;
        let g = c.getContext("2d");
        g.drawImage(i, 0, 0);
        const a = g.getImageData(0, 0, c.width, c.height).data;
        let s = "";
        for (let j = 0; j < a.length; j += 4)
          s += String.fromCharCode(Math.round((a[j] + a[j + 1] + a[j + 2]) / 3));
        return [c.width, c.height, btoa(s)];
      });
      rasters[f] = Buffer.from(raw, "base64");
    }
  } finally {
    await b.close();
  }
  const read = (f) => rasters[f];
  const k = JSON.parse(fs.readFileSync("02_knowledge_base/assur-knowledge-base.json"));
  function fit(rows) {
    const a = Array.from({ length: 3 }, (_, i) =>
      [0, 1, 2, 3, 4].map((j) =>
        rows.reduce((s, [x, z, u, v]) => s + [x, z, 1][i] * [x, z, 1, u, v][j], 0),
      ),
    );
    for (let i = 0; i < 3; i++) {
      const q = a[i][i];
      a[i] = a[i].map((x) => x / q);
      for (let j = 0; j < 3; j++)
        if (j !== i) {
          let f = a[j][i];
          a[j] = a[j].map((x, k) => x - f * a[i][k]);
        }
    }
    return [3, 4].map((j) => a.map((r) => r[j]));
  }
  function pixel(mat, [x, z]) {
    return mat.map(([a, b, c]) => a * x + b * z + c);
  }
  function world([[a, b, c], [d, e, f]], [u, v]) {
    return [
      ((u - c) * e - (v - f) * b) / (a * e - b * d),
      ((v - f) * a - (u - c) * d) / (a * e - b * d),
    ];
  }
  const round = (x) => Math.round(x * 100) / 100;
  function grid(file, w, h, ox, oz, sx, sz, nz) {
    const A = read(file),
      lines = [];
    for (let axis = 0; axis < 2; axis++) {
      const size = axis ? w : h;
      let band = [];
      for (let i = axis ? -4 : -6; i <= (axis ? nz : 7); i++) {
        const expected = (axis ? oz : ox) + 100 * i * (axis ? sz : sx);
        let samples = [];
        for (let step = 0; step < 9; step++) {
          let lo = Math.round((size * (step + 0.28)) / 9),
            hi = Math.round((size * (step + 0.72)) / 9);
          let best = -Infinity,
            at = 0,
            profile = {};
          for (let j = Math.round(expected) - 5; j <= Math.round(expected) + 5; j++) {
            let sum = 0;
            for (let p = lo; p <= hi; p++) {
              let t = axis ? w * j + p : w * p + j,
                d = axis ? w : 1;
              sum += Math.max(-35, Math.min(110, (A[t - 3 * d] + A[t + 3 * d]) / 2 - A[t]));
            }
            profile[j] = sum / (hi - lo + 1);
            if (profile[j] > best) {
              best = profile[j];
              at = j;
            }
          }
          if (best < 10 || Math.abs(at - expected) > 4) continue;
          let den = 2 * best - profile[at - 1] - profile[at + 1];
          let pos = at + (profile[at + 1] - profile[at - 1]) / (2 * den);
          if (Number.isFinite(pos)) samples.push([i * 100, (lo + hi) / 2, pos]);
        }
        band.push(...samples);
      }
      let valid = band,
        mat;
      for (let iter = 0; iter < 4; iter++) {
        mat = fit(valid.map(([m, p, v]) => [m, p, v, v]))[0];
        valid = band.filter(
          ([m, p, v]) => Math.abs(mat[0] * m + mat[1] * p + mat[2] - v) < [2, 1.5, 1.2, 1.2][iter],
        );
      }
      stats.push({
        file,
        axis,
        inliers: valid.length,
        candidates: band.length,
        rmsPx: round(
          Math.sqrt(
            valid.reduce((s, [m, p, v]) => s + (mat[0] * m + mat[1] * p + mat[2] - v) ** 2, 0) /
              valid.length,
          ),
        ),
      });
      lines.push({ mat, valid });
    }
    let [[a, b, c], [d, e, f]] = lines.map((l) => l.mat);
    return [
      [a, b * d, c + b * f],
      [e * a, d, f + e * c],
    ].map((row) => row.map((n) => n / (1 - b * e)));
  }
  const nord = grid("assur-nord.png", 1151, 794, 545, 397, 0.709, 0.715, 4);
  const abb = grid("abb-10_big.png", 481, 600, 224, 159, 0.313, 0.31, 13);
  const anchors = {
    aki: [180, 204],
    ashur: [994, 224],
    zig: [879, 334],
    aa: [628, 431],
    old: [773, 398],
    sin: [738, 509],
    mushlalu_gate: [862, 259],
    tab: [304, 553],
    west_gate: [565, 855],
    south_inner_gate: [1154, 894],
    prinzen_palast: [1200, 750],
    n4: [939, 654],
    nabu: [647, 580],
    ish: [606, 566],
    west_residential_terrace: [487, 508],
  };
  const controls = [
    "aki",
    "ashur",
    "zig",
    "old",
    "aa",
    "tab",
    "west_gate",
    "south_inner_gate",
    "prinzen_palast",
  ];
  function rows(id) {
    const { x, z } = k.monuments.find((m) => m.id === id).coordinates_engine_1u_10m;
    return [x * 10, z * 10, ...anchors[id]];
  }
  const color = fit(controls.map(rows));
  const residuals = Object.keys(anchors).map((id) => {
    const [x, z] = rows(id),
      [X, Z] = world(color, anchors[id]);
    return {
      id,
      control: controls.includes(id),
      dx: round(X - x),
      dz: round(Z - z),
      error: round(Math.hypot(X - x, Z - z)),
    };
  });
  const rms = (a) => round(Math.sqrt(a.reduce((s, o) => s + o.error ** 2, 0) / a.length));
  const controlRMS = rms(residuals.filter((o) => o.control)),
    checkRMS = rms(residuals.filter((o) => !o.control));
  // 1914: scan transverse sections near the south wall. Dark strokes are sampled independently of the 3D lines.
  const south = [
    [321, 301],
    [322, 334],
    [325, 380],
    [326, 398],
    [328, 404],
    [333, 408],
    [341, 412],
    [349, 416],
    [357, 420],
    [366, 425],
    [374, 430],
    [383, 435],
    [391, 440],
    [399, 445],
    [407, 450],
    [413, 455],
    [420, 460],
    [425, 463],
    [430, 466],
    [433, 469],
  ];
  const raster = read("abb-10_big.png");
  const samples = south.map(([x, y]) => {
    const xs = [];
    for (let j = x - 5; j <= x + 5; j++) if (raster[y * 481 + j] < 65) xs.push(j);
    if (!xs.length) throw Error("No stroke near " + x + "," + y);
    return [round(xs.reduce((a, b) => a + b) / xs.length), y];
  });
  const bounds = [
    [321, 297],
    ...samples.filter((_, i) => [1, 2, 3, 4, 5, 9, 12, 15, 19].includes(i)),
    [434, 472],
  ];
  const output = {
    nord,
    abb,
    color,
    anchors,
    controls,
    stats,
    controlRMS,
    checkRMS,
    residuals,
    samples,
    bounds,
  };
  const dest = "02_knowledge_base/registration.json";
  const json = JSON.stringify(output, null, 2) + "\n";
  if (process.argv.includes("--save")) fs.writeFileSync(dest, json);
  else if (fs.readFileSync(dest, "utf8").replaceAll("\r\n", "\n") !== json)
    throw Error("Registration drift. Inspect references before saving.");
  console.log({ stats, controlRMS, checkRMS, bounds });
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
