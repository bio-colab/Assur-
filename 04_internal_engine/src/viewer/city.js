// ===== Living city (phase 2, step 2): street, harbour, market, water =====
// Model elements from 02_knowledge_base/city.json (seeded generator
// make-city.mjs). Anchors and endpoints are documented records; paths,
// stalls, ships and plantings are declared reconstruction, not excavated
// remains — so, like the housing fabric, the whole layer leaves the
// certainty view, ruins mode and historical-plan mode. Era-aware per
// element anchor. Small detail (ships, palms, stalls, workshops, grave
// markers) also leaves at far LOD (camera.js, cityDetailGroup).
const cityGroup = new THREE.Group();
cityGroup.name = "living-city-model";
generatedWorld.add(cityGroup);
const cityDetailGroup = new THREE.Group();
cityGroup.add(cityDetailGroup);
const cityElementGroups = new Map();
const CITY_DETAIL_KINDS = new Set(["ships", "vegetation", "market", "workshops", "cemetery"]);
{
  const box = (w, h, d, mat, x, y, z, rotY = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.y = rotY;
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };
  // Ribbon of flat segments following terrain (street, canal, landing).
  const ribbon = (path, width, mat, lift = 0.05) => {
    const grp = new THREE.Group();
    for (let i = 0; i < path.length - 1; i++) {
      const [x1, z1] = path[i], [x2, z2] = path[i + 1];
      const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 0.9));
      for (let k = 0; k < n; k++) {
        const ax = x1 + ((x2 - x1) * k) / n, az = z1 + ((z2 - z1) * k) / n;
        const bx = x1 + ((x2 - x1) * (k + 1)) / n, bz = z1 + ((z2 - z1) * (k + 1)) / n;
        const len = Math.hypot(bx - ax, bz - az);
        const seg = box(len + 0.06, 0.05, width, mat,
          (ax + bx) / 2, getSurfaceElevation((ax + bx) / 2, (az + bz) / 2) + lift, (az + bz) / 2,
          -Math.atan2(bz - az, bx - ax));
        seg.castShadow = false;
        grp.add(seg);
      }
    }
    return grp;
  };
  const palm = (x, z, s) => {
    const grp = new THREE.Group();
    const y = getSurfaceElevation(x, z);
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.09, 1.2, 6),
      stdMat({ color: 0x8a6a44, roughness: 1 }),
    );
    trunk.position.set(x, y + 0.58 * s, z);
    trunk.rotation.z = 0.07;
    trunk.scale.setScalar(s);
    trunk.castShadow = true;
    grp.add(trunk);
    // Crown of drooping frond blades [inferred greens, licence form]:
    // flattened cones on yaw pivots, two palette greens alternating —
    // reads as a palm, not a mushroom. Deterministic per-tree tint.
    const tintF = 0.85 + 0.3 * Math.abs(Math.sin(x * 7.13 + z * 3.71));
    const greens = [0x4d7c3a, 0x5d8a42].map((hex) =>
      stdMat({
        color: new THREE.Color(hex).multiplyScalar(tintF),
        roughness: 1,
        side: THREE.DoubleSide,
      }));
    for (let i = 0; i < 9; i++) {
      const pivot = new THREE.Group();
      pivot.position.set(x + 0.08 * s, y + 1.2 * s, z);
      pivot.rotation.y = -(i / 9) * Math.PI * 2 + (x * 0.37) % 1;
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.17, 1.0, 4), greens[i % 2]);
      frond.scale.set(s, s, 0.32 * s);
      frond.position.set(0.44 * s, 0.06 * s, 0);
      frond.rotation.z = -Math.PI / 2.3;
      frond.castShadow = true;
      pivot.add(frond);
      grp.add(pivot);
    }
    const dates = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 7, 6),
      stdMat({ color: 0xa86a2e, roughness: 1 }),
    );
    dates.scale.set(s, 1.35 * s, s);
    dates.position.set(x + 0.1 * s, y + 1.08 * s, z);
    grp.add(dates);
    return grp;
  };
  // River craft [documented types, licence forms]: Sennacherib's Tigris
  // relief shows round quffas and kelek rafts on inflated skins; wooden
  // boats were rowed/poled or towed upstream. No big sailing ship, no
  // names or inscriptions — declared models at the documented quay.
  const ship = ({ x, z, rot, s, type }) => {
    const grp = new THREE.Group();
    const wood = stdMat({ color: VISUAL_PALETTE.cedarWood.hex, roughness: 0.95 });
    const bitumen = stdMat({ color: VISUAL_PALETTE.bitumen.hex, roughness: 0.7 });
    const cargoMat = matMud(VISUAL_PALETTE.mudbrick.hex);
    if (type === "quffa") {
      // Round basket boat: tapered bitumen-coated hull, cargo jars inside.
      const hullMat = bitumen.clone();
      hullMat.side = THREE.DoubleSide; // interior visible from above
      const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.55, 0.5, 14, 1, true), hullMat);
      hull.position.y = 0.25;
      hull.castShadow = true;
      grp.add(hull);
      const bottom = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.55, 0.3, 14), hullMat);
      bottom.position.y = 0.15; // solid inner floor, no see-through ring
      grp.add(bottom);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.05, 6, 18), wood);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.5;
      grp.add(rim);
      for (const [jx, jz] of [[-0.3, 0.1], [0.25, -0.2], [0.1, 0.35]])
        grp.add(box(0.3, 0.42, 0.3, matBaked(0xa86a48), jx, 0.42, jz));
    } else if (type === "kelek") {
      // Timber raft on inflated skins: log deck over rows of skin floats.
      const skin = stdMat({ color: 0x8a6f52, roughness: 0.85 });
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 3; j++) {
          const f = new THREE.Mesh(new THREE.SphereGeometry(0.26, 9, 7), skin);
          f.scale.set(1.25, 0.72, 0.9);
          f.position.set(-1.05 + i * 0.7, 0.1, -0.55 + j * 0.55);
          f.castShadow = true;
          grp.add(f);
        }
      for (let j = 0; j < 5; j++)
        grp.add(box(2.7, 0.09, 0.24, wood, 0, 0.32, -0.62 + j * 0.31));
      grp.add(box(1.1, 0.34, 0.8, cargoMat, -0.4, 0.54, 0)); // timber/cargo load
      grp.add(box(0.5, 0.26, 0.5, matBaked(0xa86a48), 0.75, 0.5, 0.15));
    } else {
      // Wooden boat: long hull, raised bow/stern, oars shipped, small
      // furled sail only [sail itself is licence; rowing/towing documented].
      const hullGeo = new THREE.BoxGeometry(2.9, 0.36, 0.66, 6, 1, 1);
      const hp = hullGeo.attributes.position;
      for (let i = 0; i < hp.count; i++) {
        const fx = Math.abs(hp.getX(i)) / 1.45; // taper bow/stern + bottom
        hp.setZ(i, hp.getZ(i) * (1 - 0.62 * fx * fx) * (hp.getY(i) < 0 ? 0.72 : 1));
        if (hp.getY(i) > 0) hp.setY(i, hp.getY(i) + 0.14 * fx * fx); // sheer rise
      }
      hullGeo.computeVertexNormals();
      const hull = new THREE.Mesh(hullGeo, wood);
      hull.position.y = 0.18;
      hull.castShadow = true;
      grp.add(hull);
      grp.add(box(0.34, 0.5, 0.3, wood, 1.42, 0.42, 0));
      grp.add(box(0.3, 0.62, 0.28, wood, -1.4, 0.48, 0));
      grp.add(box(2.62, 0.07, 0.66, bitumen, 0, 0.36, 0)); // bitumen gunwale strip
      grp.add(box(0.9, 0.3, 0.5, cargoMat, -0.35, 0.5, 0));
      for (const side of [-1, 1])
        for (let i = 0; i < 3; i++) {
          const oar = box(0.05, 0.05, 0.85, wood, -0.5 + i * 0.55, 0.34, side * 0.62);
          oar.rotation.x = side * 0.5;
          grp.add(oar);
        }
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.25, 6), wood);
      mast.position.set(0.3, 0.9, 0);
      mast.castShadow = true;
      grp.add(mast);
      // Furled natural-wool sail with red/black band [documented colours].
      grp.add(box(0.07, 0.16, 0.95, matCloth, 0.3, 1.42, 0));
    }
    grp.position.set(x, 0.25, z); // Tigris water surface
    grp.rotation.y = rot;
    grp.scale.setScalar(s);
    return grp;
  };
  const stall = ({ x, z, rot }, i) => {
    // Awnings [licence, restrained]: reed mat or simply striped natural
    // wool — the report finds no dense colourful market canopies, and
    // murex purple is elite-only, never market cloth.
    const grp = new THREE.Group();
    const y = getSurfaceElevation(x, z);
    grp.add(box(0.95, 0.42, 0.65, matMud(VISUAL_PALETTE.mudbrickDark.hex), 0, 0.21, 0));
    const awning = box(1.15, 0.04, 0.85, i % 2 ? matCloth : matReed, 0, 0.82, 0);
    awning.rotation.z = 0.16;
    grp.add(awning);
    // Fringe strip on the cloth awnings [documented textile finish].
    if (i % 2) grp.add(box(0.03, 0.12, 0.85, matCloth, 0.58, 0.72, 0));
    for (const [px, pz] of [[-0.5, -0.36], [0.5, -0.36], [-0.5, 0.36], [0.5, 0.36]])
      grp.add(box(0.05, 0.8, 0.05, stdMat({ color: VISUAL_PALETTE.cedarWood.hex }), px, 0.4, pz));
    grp.position.set(x, y, z);
    grp.rotation.y = rot;
    return grp;
  };
  const workshop = ({ x, z, rot }) => {
    const grp = new THREE.Group();
    const y = getSurfaceElevation(x, z);
    grp.add(box(1.5, 0.62, 1.15, matMud(VISUAL_PALETTE.mudbrick.hex), 0, 0.31, 0));
    // Flat roof parapet + reed shade over the work front [licence].
    grp.add(box(1.56, 0.07, 1.21, matMud(VISUAL_PALETTE.mudbrickDark.hex), 0, 0.65, 0));
    const shade = box(1.3, 0.04, 0.55, matReed, 0, 0.78, 0.78);
    shade.rotation.x = 0.18;
    grp.add(shade);
    const kiln = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.34, 0.66, 9),
      matBaked(0x9a5a40),
    );
    kiln.position.set(0.95, 0.33, 0.25);
    kiln.castShadow = true;
    grp.add(kiln);
    grp.add(box(0.34, 0.4, 0.06, stdMat({ color: 0x2a1c12 }), 0, 0.2, 0.6));
    grp.position.set(x, y, z);
    grp.rotation.y = rot;
    return grp;
  };
  const grave = ({ x, z, s }) => {
    const grp = new THREE.Group();
    const y = getSurfaceElevation(x, z);
    const mound = new THREE.Mesh(
      new THREE.SphereGeometry(0.34, 9, 6),
      matMud(0xa9825a),
    );
    mound.scale.set(s, 0.42 * s, s * 1.35);
    mound.position.set(x, y + 0.02, z);
    mound.castShadow = true;
    grp.add(mound);
    const jar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.13, 0.3, 8),
      matBaked(0xa86a48),
    );
    jar.position.set(x + 0.3 * s, y + 0.15, z);
    jar.castShadow = true;
    grp.add(jar);
    return grp;
  };

  for (const el of CITY.elements) {
    const grp = new THREE.Group();
    grp.name = "city-" + el.id;
    if (el.kind === "street")
      grp.add(ribbon(el.path, el.width, stdMat({ color: 0xa8895c, roughness: 1 }), 0.07));
    else if (el.kind === "canal")
      grp.add(ribbon(el.path, el.width,
        stdMat({ color: 0x3a7ca3, roughness: 0.35, transparent: true, opacity: 0.85 }), 0.03));
    else if (el.kind === "quay") {
      // Stone quay blocks along the bank, just above water level.
      const stone = stdMat({ color: 0x9a8d76, roughness: 0.95 });
      for (let i = 0; i < el.path.length - 1; i++) {
        const [x1, z1] = el.path[i], [x2, z2] = el.path[i + 1];
        const n = Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 0.85);
        for (let k = 0; k < n; k++) {
          const x = x1 + ((x2 - x1) * (k + 0.5)) / n;
          const z = z1 + ((z2 - z1) * (k + 0.5)) / n;
          grp.add(box(0.9, 0.34, el.width, stone, x,
            Math.max(getSurfaceElevation(x, z), 0.3) + 0.1, z,
            -Math.atan2(z2 - z1, x2 - x1)));
        }
      }
    } else if (el.kind === "fields") {
      el.items.forEach((f, i) => {
        // 1.27.1: desaturated olive field tones toward the palette (bright
        // green rectangles read as confetti), deterministic per-patch tint.
        const fc = new THREE.Color([0x77804f, 0x828a58, 0x6b7a4a][i % 3]);
        fc.offsetHSL(0, 0, ((i * 37) % 7 - 3) * 0.012);
        const patch = box(f.w, 0.04, f.d,
          stdMat({ color: fc, roughness: 1, transparent: true, opacity: 0.75 }),
          f.x, getSurfaceElevation(f.x, f.z) + 0.05, f.z, f.rot);
        patch.castShadow = false;
        grp.add(patch);
      });
    } else if (el.kind === "vegetation")
      for (const p of el.items) grp.add(palm(p.x, p.z, p.s || 1));
    else if (el.kind === "ships")
      for (const s of el.items) grp.add(ship(s));
    else if (el.kind === "market")
      el.items.forEach((s, i) => grp.add(stall(s, i)));
    else if (el.kind === "workshops")
      for (const w of el.items) grp.add(workshop(w));
    else if (el.kind === "cemetery")
      for (const g of el.items) grp.add(grave(g));
    (CITY_DETAIL_KINDS.has(el.kind) ? cityDetailGroup : cityGroup).add(grp);
    cityElementGroups.set(el.id, grp);
  }
}
const cityButton = document.getElementById("btn-city");
const cityNote = document.getElementById("city-note");
function syncCity() {
  const show =
    UI.cityOn && !UI.certaintyOn && !UI.historic && UI.renderMode !== "ruins";
  cityGroup.visible = show;
  for (const el of CITY.elements)
    cityElementGroups.get(el.id).visible =
      UI.eraIndex === null ||
      (UI.eraIndex >= el.era_from && UI.eraIndex <= el.era_to);
  cityButton.classList.toggle("on", UI.cityOn);
  cityButton.setAttribute("aria-pressed", String(UI.cityOn));
  cityNote.hidden = !show;
}
cityButton.addEventListener("click", () => {
  UI.cityOn = !UI.cityOn;
  syncCity();
  if (typeof syncSmoke === "function") syncSmoke();
});
syncCity();
