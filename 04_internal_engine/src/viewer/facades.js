// Architectural finishes in scene units (10 m). Decorative offsets do not move plan axes.
const inferredRoofs = [];
function roofPanel(mesh) {
  inferredRoofs.push(mesh);
  mesh.userData.estimatedRoof = true;
  return mesh;
}
// Colours from VISUAL_PALETTE (materials.js): mud/clay-plaster city,
// selective lime, baked brick only at exposed bases and copings.
const surfaces = {
  sanctuary: matTemple(0xe8dcc4), // lime plaster [inferred, selective]
  palace: matTemple(0xdab98c),
  house: matMud(VISUAL_PALETTE.mudbrick.hex),
  cap: matTemple(0xf4deba),
  coping: matBaked(0xbd7749),
  dado: matBaked(0x976445),
  timber: stdMat({ color: 0x563421, roughness: 0.88 }),
  roof: matMud(VISUAL_PALETTE.mudbrickDark.hex), // packed clay roof [documented]
  tile: stdMat({ color: 0xd6af81, map: courtFinish.diff, bumpMap: courtFinish.bump, bumpScale: 0.012 }),
  pale: matTemple(0xffebc2),
};
function facadeKit(group, id) {
  const batches = new Map();
  const matrix = new THREE.Matrix4();
  function block(mat, x, y, z, w, h, d, angle) {
    if (!batches.has(mat)) batches.set(mat, []);
    matrix
      .makeRotationY(-angle)
      .scale(new THREE.Vector3(w, h, d))
      .setPosition(x, y, z);
    batches.get(mat).push(matrix.clone());
  }
  function section(a, b, width, base, height, interior, opening = 0) {
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      L = Math.hypot(dx, dz),
      ang = Math.atan2(dz, dx);
    const temple = id === "ashur" || id === "aa",
      grand = temple || ["old", "sin", "ish", "nabu", "prinzen_palast"].includes(id);
    const draw = (mat, t, y, w, h, d) =>
      block(mat, a[0] + dx * t, base + y, a[1] + dz * t, w, h, d, ang);
    if (opening) {
      draw(surfaces.timber, 0.5, opening + 0.04, L + 0.14, 0.08, width + 0.045);
      if (!interior && grand) {
        for (const side of [-1, 1]) {
          const t = 0.5 + (side * (L / 2 + 0.11)) / L;
          draw(surfaces.dado, t, 0.075, 0.14, 0.15, width + 0.1);
          draw(surfaces.pale, t, opening / 2 + 0.18, 0.12, opening + 0.06, width + 0.08);
        }
        draw(surfaces.coping, 0.5, opening + 0.23, L + 0.42, 0.06, width + 0.12);
      }
      return;
    }
    if (L < 0.16) return;
    const plinth = interior ? 0.062 : Math.min(height * 0.2, 0.125);
    draw(surfaces.dado, 0.5, plinth / 2, L, plinth, width + 0.014);
    if (interior || height < 0.55) return;
    draw(surfaces.coping, 0.5, height - 0.082, L, 0.032, width + 0.027);
    if (!grand) return;
    const n = Math.floor(L / 1.25);
    for (let i = 1; i <= n; i++) {
      const t = i / (n + 1);
      draw(surfaces.palace, t, height * 0.445, 0.175, height * 0.89, width + 0.09);
      draw(surfaces.cap, t, height * 0.89, 0.2, 0.038, width + 0.104);
      draw(surfaces.dado, t, 0.083, 0.195, 0.166, width + 0.115);
    }
    if (temple && L > 0.62) {
      // Glazed-brick bands [documented: GlAssur facades at Ashur temple
      // entrances/courts; Anu-Adad parts glazed too]. Ashur gets a second,
      // lower band so the colour reads as facade treatment, not a stripe;
      // distribution beyond documented spots stays restrained [inferred].
      const bandYs = id === "ashur" && height > 0.9
        ? [height - 0.19, height * 0.52]
        : [height - 0.19];
      for (const by of bandYs) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(L, 0.125, width + 0.028), matGlaze);
        band.position.set((a[0] + b[0]) / 2, base + by, (a[1] + b[1]) / 2);
        band.rotation.y = -ang;
        const uv = band.geometry.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * Math.max(1, Math.round(L / 0.9)));
        band.userData.monumentId = id;
        group.add(band);
        clickMeshes.push(band);
      }
    }
  }
  function finish() {
    for (const [mat, transforms] of batches) {
      // Bake UVs in local metres before batching. A unit UV per box would
      // stretch a single course across the entire length of each plinth.
      const geometry = new THREE.BufferGeometry();
      const positions = [],
        normals = [],
        uvs = [];
      const unit = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
      const p = new THREE.Vector3(),
        n = new THREE.Vector3(),
        scale = new THREE.Vector3();
      for (const transform of transforms) {
        scale.setFromMatrixScale(transform);
        for (let i = 0; i < unit.attributes.position.count; i++) {
          p.fromBufferAttribute(unit.attributes.position, i);
          n.fromBufferAttribute(unit.attributes.normal, i);
          const u = n.x ? p.z * scale.z : p.x * scale.x;
          const v = n.y ? p.z * scale.z : p.y * scale.y;
          uvs.push(u * 1.65, v * 1.65);
          p.applyMatrix4(transform);
          n.transformDirection(transform);
          positions.push(p.x, p.y, p.z);
          normals.push(n.x, n.y, n.z);
        }
      }
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
      geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
      const m = new THREE.Mesh(geometry, mat);
      m.castShadow = m.receiveShadow = true;
      m.userData.monumentId = id;
      group.add(m);
      clickMeshes.push(m);
    }
  }
  return { section, finish };
}
