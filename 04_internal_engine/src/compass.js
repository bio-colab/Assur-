/* ============================================================================
   [القسم 4-مكرر] وردة بوصلة التل الأثرية ثلاثية الأبعاد (3D Ground Compass Rose)
   تقع في قلب المدينة عند نقطة الأصل لشبكة والتر أندريه (0, 0)
   تبيّن بدقة الشمال الجغرافي الحقيقي (-z) والجهات الأصلية والأبعاد الأثرية
   ============================================================================ */
const groundCompassGroup = new THREE.Group();
(function buildGroundCompass() {
  const cx = 0,
    cz = 0;
  const cy = getSurfaceElevation(cx, cz) + 0.04;
  const baseR = 5.2;

  // 1. قاعدة حجرية دائرية مستوية من الحجر الرملي المشذب
  const socle = new THREE.Mesh(new THREE.CylinderGeometry(baseR, baseR + 0.25, 0.16, 36), matStoneQuay);
  socle.position.set(cx, cy + 0.08, cz);
  socle.receiveShadow = true;
  groundCompassGroup.add(socle);

  // 2. أطواق برونزية منقوشة في قلب المصطبة
  const ringMat = matBaked(0xdfa843);
  [3.2, 4.6, 5.0].forEach((r) => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.06, r + 0.06, 36), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(cx, cy + 0.17, cz);
    groundCompassGroup.add(ring);
  });

  // 3. سرة البوصلة المركزية المنقوشة
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.05, 0.22, 16), matBaked(0xb87f42));
  hub.position.set(cx, cy + 0.19, cz);
  hub.castShadow = true;
  hub.receiveShadow = true;
  groundCompassGroup.add(hub);

  const hubTop = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.08, 12), matGlaze);
  hubTop.position.set(cx, cy + 0.31, cz);
  groundCompassGroup.add(hubTop);

  // دالة بناء أسهم أذرع النجمة الثمانية
  function addCompassRay(length, halfW, angleRad, color, isNorth) {
    const shape = new THREE.Shape();
    shape.moveTo(-halfW, 0);
    shape.lineTo(0, length);
    shape.lineTo(halfW, 0);
    shape.lineTo(0, halfW * 0.45);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, { depth: isNorth ? 0.14 : 0.08, bevelEnabled: false });
    const mat = stdMat({
      color: color,
      roughness: isNorth ? 0.4 : 0.75,
      metalness: isNorth ? 0.35 : 0.1,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = Math.PI / 2;
    mesh.rotation.z = angleRad;
    mesh.position.set(cx, cy + 0.17, cz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    groundCompassGroup.add(mesh);
  }

  // 4 أسهم أصلية رئيسية:
  // الشمال الأثري (يشير نحو -z: معبد آشور والجرف الشمالي)
  addCompassRay(6.4, 0.75, 0, 0xdfa843, true); // سهم ذهبي بارز نحو الشمال
  // الشرق (يشير نحو +x: نهر دجلة والسهل الفيضي)
  addCompassRay(5.0, 0.65, -Math.PI / 2, 0xc49b68, false);
  // الجنوب (يشير نحو +z: المدينة الجديدة وجبل مكحول)
  addCompassRay(5.0, 0.65, Math.PI, 0x8a7258, false);
  // الغرب (يشير نحو -x: بوابة تابيرا وسهوب الجزيرة)
  addCompassRay(5.0, 0.65, Math.PI / 2, 0xc49b68, false);

  // 4 أسهم فرعية بينية (شمال شرق، جنوب شرق، جنوب غرب، شمال غرب):
  addCompassRay(3.8, 0.42, -Math.PI * 0.25, 0x6e5b47, false); // NE (شمال شرق)
  addCompassRay(3.8, 0.42, -Math.PI * 0.75, 0x6e5b47, false); // SE (جنوب شرق)
  addCompassRay(3.8, 0.42, Math.PI * 0.75, 0x6e5b47, false); // SW (جنوب غرب)
  addCompassRay(3.8, 0.42, Math.PI * 0.25, 0x6e5b47, false); // NW (شمال غرب)

  // شوخص جغرافية دالة على الجهات الأصلية الأربع
  const cardinalMarkers = [
    { text: "شـمال (N) · معبد آشور والجرف", x: 0, z: -7.5, col: "#dfa843" },
    { text: "شـرق (E) · مجرى نهر دجلة", x: 6.8, z: 0, col: "#e8c996" },
    { text: "جنـوب (S) · المدينة الجديدة ومكحول", x: 0, z: 7.2, col: "#ba9f80" },
    { text: "غـرب (W) · بوابة تابيرا والجزيرة", x: -7.5, z: 0, col: "#e8c996" },
  ];

  cardinalMarkers.forEach((cm) => {
    const div = document.createElement("div");
    div.className = "lb geo";
    div.style.borderColor = cm.col;
    div.style.color = cm.col;
    div.style.fontWeight = "700";
    div.style.fontSize = "12px";
    div.textContent = cm.text;
    document.body.appendChild(div);
    labels.push({
      div,
      isGeo: true,
      pos: new THREE.Vector3(cm.x, cy + 0.8, cm.z),
    });
  });

  S.add(groundCompassGroup);
})();
