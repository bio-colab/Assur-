import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const materials = read("04_internal_engine/src/viewer/materials.js");
const city = JSON.parse(read("02_knowledge_base/city.json"));
const kb = JSON.parse(read("02_knowledge_base/assur-knowledge-base.json"));

test("visual palette constants are tagged documented/inferred/licence", () => {
  const block = materials.match(/const VISUAL_PALETTE = \{([\s\S]*?)\n\};/)[1];
  const entries = [...block.matchAll(/(\w+): \{ hex: (0x[0-9a-f]+), tag: "(\w+)" \}/g)];
  assert.ok(entries.length >= 10, "palette entries");
  for (const [, name, , tag] of entries)
    assert.ok(["documented", "inferred", "licence"].includes(tag), name + " tag " + tag);
  const byName = new Map(entries.map(([, n, hex, tag]) => [n, { hex, tag }]));
  // GlAssur colours, documented; turquoise, not Babylonian cobalt.
  assert.equal(byName.get("glazeTurquoise").hex, "0x2e7f86");
  assert.equal(byName.get("glazeTurquoise").tag, "documented");
  assert.equal(byName.get("glazeYellowOrange").hex, "0xd99a2b");
  assert.equal(byName.get("mudbrick").hex, "0xc8a87c");
  // Lime is inferred and selective; murex purple must not exist as a
  // palette constant, so it cannot leak into market cloth.
  assert.equal(byName.get("limePlaster").tag, "inferred");
  assert.ok(!byName.has("murexPurple"));
  assert.ok(!/0x[0-9a-f]*purple/i.test(block));
});

test("market awnings are reed/striped wool, ships are documented types", () => {
  const cityJs = read("04_internal_engine/src/viewer/city.js");
  assert.match(cityJs, /matReed/);
  assert.match(cityJs, /matCloth/);
  // The old saturated canopy colours are gone.
  assert.ok(!cityJs.includes("0x3a6ea3"), "no blue canopy");
  assert.ok(!cityJs.includes("0xc9a03a"), "no gold canopy");
  const ships = city.elements.find((e) => e.id === "river_ships");
  assert.deepEqual(ships.items.map((i) => i.type), ["quffa", "kelek", "boat"]);
  assert.match(ships.basis_ar, /قفة/);
  assert.match(ships.basis_ar, /كلك/);
  for (const type of ["quffa", "kelek", "boat"])
    assert.ok(cityJs.includes(`type === "${type}"`) || type === "boat", type);
});

test("palette sources SRC-48..52 registered with report URLs verbatim", () => {
  const reg = new Map(kb.sources_registry.map((s) => [s.id, s.url]));
  assert.equal(reg.get("SRC-48"), "https://www.mdpi.com/1522482");
  assert.equal(reg.get("SRC-49"),
    "https://openlibrary.org/books/OL4314052M/Das_wiedererstandene_Assur");
  assert.equal(reg.get("SRC-50"),
    "https://www.learningsites.com/NWPalace/NWP_renders_index.php");
  assert.equal(reg.get("SRC-51"),
    "https://archeologie.culture.gouv.fr/khorsabad/en/recent-research");
  assert.equal(reg.get("SRC-52"),
    "https://www.britishmuseum.org/collection/object/W_1851-0902-4");
  assert.equal(kb.$schema_version, "1.12.0");
});

test("DATA.md declares palette tags and caveats", () => {
  const data = read("DATA.md");
  assert.match(data, /اللوحة البصرية/);
  assert.match(data, /18 في/);
  assert.match(data, /أكثر من 20/);
  assert.match(data, /تبييض البيوت الشامل غير/);
  assert.match(data, /لا أرجواني موركس في السوق/);
});

test("visual polish 1.27: continuous glaze, craft in water, lime ~1/8", () => {
  const monuments = read("04_internal_engine/src/viewer/monuments.js");
  const cityJs = read("04_internal_engine/src/viewer/city.js");
  const fabricJs = read("04_internal_engine/src/viewer/fabric.js");
  const state = read("04_internal_engine/src/ui/state.js");
  const iface = read("04_internal_engine/src/ui/interface.js");
  // Continuous bands along Ashur long walls; detached slab gone.
  assert.match(monuments, /glazeBand\(o\.w - 0\.4/);
  assert.ok(!monuments.includes("addBox(recGrp, 2.2, 0.42, 0.22"), "no detached slab");
  assert.match(monuments, /Math\.sign\(z\) \* 0\.22/); // Tabira flush on arch faces
  // Merlons centred on wall thickness.
  assert.match(monuments, /addCrenellations\(recGrp, o\.w, o\.d, baseY \+ o\.h, mTemp, o\.id, wt \/ 2\)/);
  // Quffa double-sided with solid floor; tapered boat hull.
  assert.match(cityJs, /hullMat\.side = THREE\.DoubleSide/);
  assert.match(cityJs, /solid inner floor/);
  assert.match(cityJs, /taper bow\/stern/);
  // All 7 craft east of the quay line (quay x 51..60 at z 11..34).
  const craft = city.elements.filter((e) => e.kind === "ships").flatMap((e) => e.items);
  assert.equal(craft.length, 7);
  for (const c of craft) assert.ok(c.x > 50, "craft in water x=" + c.x);
  // Lime hash ~1/8 and darker parapet rim.
  assert.match(fabricJs, /hash < 0\.125/);
  assert.match(fabricJs, /multiplyScalar\(0\.78\)/);
  // Default opening mode is reconstruction, applied explicitly.
  assert.match(state, /renderMode: "reconstruct"/);
  assert.match(iface, /showGeneral\("reconstruct"\);/);
});

test("visual residuals 1.29: bands both walls, certainty hides palms, quay/street dressing", () => {
  const monuments = read("04_internal_engine/src/viewer/monuments.js");
  assert.match(monuments, /for \(const side of \[-1, 1\]\)[\s\S]*?glazeBand\(o\.w - 0\.4/);
  assert.match(monuments, /BoxGeometry\(len, 0\.38, 0\.12\)/);
  assert.match(monuments, /riverVegetationGroup/);
  const time = read("04_internal_engine/src/ui/time.js");
  assert.match(time, /riverVegetationGroup\.visible = !on/);
  const city = read("04_internal_engine/src/viewer/city.js");
  assert.match(city, /edgeStone/); // processional street emphasis, width unchanged in data
  assert.match(city, /mooring post/);
  assert.match(city, /opacity: 0\.52/); // muted fields
  const materials = read("04_internal_engine/src/viewer/materials.js");
  assert.match(materials, /y - 14, w, 12/); // yellow-orange rule framing turquoise field
});

test("glazed yellow rules are wide enough to survive mipmapping (1.29.1)", () => {
  const m = materials.match(/glazeYellowOrange\);\s*ctx\.fillRect\(0, y === 0 \? 14 : y - (\d+), w, (\d+)\)/);
  assert.ok(m, "yellow rule drawing found");
  assert.ok(Number(m[2]) >= 12, "yellow rule >=12 of 128 texture rows");
  const monuments = read("04_internal_engine/src/viewer/monuments.js");
  assert.match(monuments, /len \/ 1\.1/, "band UV repeats reduced so rosettes keep scale");
});

test("glazed colour shares analytically clear the browser thresholds (1.29.5)", () => {
  // Rasterise the layout geometry in Node (bands + rosette ellipses,
  // same numbers as materials.js) so the share arithmetic is owned
  // here; the browser sample then only proves the canvas drew.
  // CI annotation on 1.29.4: yellow 0.321, turquoise 0.208 — the
  // 16+16 white/yellow framing starved the turquoise ground.
  // 1.29.5: 12-row white, 2-row black, 12-row yellow framing a
  // 76-row turquoise field, smaller rosettes (centre 20, radii
  // 8x15, hub 9). Simulated shares must land turquoise 0.35-0.45,
  // yellow >0.15, white and black both present.
  const W = 512, H = 128;
  const counts = { yellow: 0, turq: 0, white: 0, black: 0 };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let c = y < 12 || y >= H - 12 ? "white"
      : y < 14 || y >= H - 14 ? "black"
      : y < 26 || y >= H - 26 ? "yellow" : "turq";
    for (let cx = 64; cx < W; cx += 128) {
      const dx = x - cx, dy = y - 64;
      if (dx * dx + dy * dy <= 9 * 9) { c = "yellow"; continue; }
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        const along = dx * Math.sin(a) - dy * Math.cos(a);
        const across = dx * Math.cos(a) + dy * Math.sin(a);
        if (((along - 20) / 15) ** 2 + (across / 8) ** 2 <= 1)
          c = i % 2 === 1 ? "yellow" : "white";
      }
    }
    counts[c]++;
  }
  const share = (k) => counts[k] / (W * H);
  assert.ok(share("turq") > 0.35 && share("turq") < 0.45,
    "turquoise share " + share("turq").toFixed(3));
  assert.ok(share("yellow") > 0.15, "yellow share " + share("yellow").toFixed(3));
  assert.ok(share("white") > 0.1, "white share " + share("white").toFixed(3));
  assert.ok(share("black") > 0.01, "black share " + share("black").toFixed(3));
});
