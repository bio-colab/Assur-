// Frame the visible geometry in the active mode. Camera controls stay live.
const views = document.getElementById("map-view");
const viewpoints = [
  ["city", "المدينة كاملة"],
  ["tab", "بوابة تابيرا"],
  ["west_gate", "البوابة الغربية"],
  ["ashur", "معبد آشور"],
  ["zig", "الزقورة الكبرى"],
  ["aa", "معبد آنو وأدد"],
  ["old", "القصر القديم"],
  ["sin", "معبد سين وشمش"],
  ["nabu", "معبد نابو"],
  ["ish", "معبد عشتار"],
  ["west_residential_terrace", "الحي السكني الغربي"],
  ["n4", "البيت N4"],
  ["prinzen_palast", "قصر ولي العهد"],
];
function releaseView() {
  views.value = "";
}
function walkElevation(x, z) {
  return approachElevation(x, z);
}
for (const [id, label] of viewpoints) views.add(new Option(label, id));
views.onchange = () => {
  const id = views.value;
  if (!id) return;
  if (UI.isWalkMode) toggleWalkMode(false);
  if (UI.activeCat !== "all") document.querySelector('#filters [data-cat="all"]').click();
  document.getElementById("pn-cl")?.click();
  auto = false;
  document.getElementById("dr").classList.remove("on");
  views.value = id;
  if (id === "city") {
    th = 0.08;
    ph = 0.78;
    rd = rdGoal = Math.min(390, Math.max(213, (175 * innerHeight) / innerWidth));
    tg.set(2, 0, 33);
  } else {
    const entry = objMap[id],
      group = UI.historic && planGroups.has(id) ? planGroups.get(id) : entry.grp;
    group.updateWorldMatrix(true, true);
    const box = new THREE.Box3();
    group.traverseVisible((mesh) => {
      if (!mesh.isMesh || mesh.isInstancedMesh) return;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const bounds = mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
      bounds.min.y = Math.max(bounds.min.y, 0);
      box.union(bounds);
    });
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    tg.copy(sphere.center);
    th =
      entry.o.style === "gate" || entry.o.style === "city_gate"
        ? Math.PI - (entry.o.rot * Math.PI) / 180
        : 0.28;
    ph = id === "tab" ? 1.12 : 0.58;
    const half = THREE.MathUtils.degToRad(cam.fov / 2);
    rd = rdGoal = (1.1 * sphere.radius) / Math.sin(Math.atan(Math.tan(half) * Math.min(1, cam.aspect)));
  }
  targetGoal.copy(tg);
};
