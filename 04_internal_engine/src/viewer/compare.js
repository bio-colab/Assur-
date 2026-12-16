// One metric viewport shared by the orthographic camera and the inverse raster transform.
const planCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 950);
planCam.up.set(0, 0, -1);
const byID = (id) => document.getElementById(id);
const comparison = byID("compare"),
  sheet = byID("sheet"),
  reference = byID("reference");
let zoom = 1,
  centre = [0, 0],
  drag = null;
const projection = () => [REG.color, REG.abb, REG.nord][+reference.value];
function redrawSheet() {
  const w = innerWidth,
    h = innerHeight;
  const [cx, cz] = centre;
  const [[a, b, c], [d, e, f]] = projection(),
    det = a * e - b * d;
  const [originX, originZ] = mapPoint([-0.5, -0.5], projection());
  const k = zoom / det;
  sheet.style.transform =
    "matrix(" +
    [
      e * k,
      -d * k,
      -b * k,
      a * k,
      w / 2 + zoom * (10 * originX - cx),
      h / 2 + zoom * (10 * originZ - cz),
    ].join(",") +
    ")";
  planCam.left = -w / (20 * zoom);
  planCam.right = -planCam.left;
  planCam.top = h / (20 * zoom);
  planCam.bottom = -planCam.top;
  planCam.position.set(cx / 10, 140, cz / 10);
  planCam.lookAt(cx / 10, 0, cz / 10);
  planCam.updateProjectionMatrix();
}
function fitSheet() {
  const i = +reference.value;
  centre = [
    [0, 25],
    [45, 275],
    [30, 0],
  ][i];
  zoom = Math.max(
    0.05,
    Math.min((innerWidth - 24) / [1420, 1540, 1620][i], (innerHeight - 146) / [1240, 1610, 1100][i]),
  );
  sheet.src = RASTERS[i];
  byID("quality").textContent = [
    "خطأ نقاط المقارنة " + REG.checkRMS + " م · المخطط يجمع عصوراً مختلفة",
    "شبكة 100 م · نحو 3.21 م للبكسل",
    "شبكة 100 م · نحو 1.40 م للبكسل",
  ][i];
  redrawSheet();
}
function zoomAt(f, x = innerWidth / 2, y = innerHeight / 2) {
  const old = zoom;
  zoom = Math.max(0.05, Math.min(18, old * f));
  centre[0] += (x - innerWidth / 2) * (1 / old - 1 / zoom);
  centre[1] += (y - innerHeight / 2) * (1 / old - 1 / zoom);
  redrawSheet();
}
byID("btn-compare").onclick = () => {
  if (UI.isWalkMode) toggleWalkMode(false);
  stopFlight();
  releaseView();
  UI.comparing = true;
  comparison.hidden = false;
  document.body.classList.add("comparing");
  fitSheet();
};
byID("end-comparison").onclick = () => {
  UI.comparing = false;
  drag = null;
  comparison.hidden = true;
  document.body.classList.remove("comparing");
};
byID("opacity").oninput = (e) => (sheet.style.opacity = 1 - e.target.value / 100);
reference.onchange = byID("fit").onclick = fitSheet;
byID("plus").onclick = () => zoomAt(1.5);
byID("minus").onclick = () => zoomAt(1 / 1.5);
comparison.onwheel = (e) => {
  e.preventDefault();
  zoomAt(Math.exp(-0.001 * e.deltaY), e.clientX, e.clientY);
};
comparison.onpointerdown = (e) => {
  if (e.target !== comparison) return;
  drag = [e.clientX, e.clientY];
  comparison.setPointerCapture(e.pointerId);
};
comparison.onpointermove = (e) => {
  if (drag) {
    centre[0] += (drag[0] - e.clientX) / zoom;
    centre[1] += (drag[1] - e.clientY) / zoom;
    drag = [e.clientX, e.clientY];
    redrawSheet();
  }
  byID("coords").textContent =
    "X " +
    Math.round(centre[0] + (e.clientX - innerWidth / 2) / zoom) +
    " m · Z " +
    Math.round(centre[1] + (e.clientY - innerHeight / 2) / zoom) +
    " m";
};
comparison.onpointerup = comparison.onpointercancel = () => (drag = null);
window.addEventListener("resize", () => {
  if (UI.comparing) redrawSheet();
});
window.addEventListener("keydown", (e) => {
  if (UI.comparing && e.key === "Escape") byID("end-comparison").click();
});

function compareBuilding(id) {
  const group = planGroups.get(id);
  const box = new THREE.Box3().setFromObject(group);
  const center = box.getCenter(new THREE.Vector3()),
    size = box.getSize(new THREE.Vector3());
  reference.value = "2";
  byID("btn-compare").click();
  centre = [center.x * 10, center.z * 10];
  zoom = Math.max(
    0.05,
    Math.min(18, (innerWidth - 32) / (size.x * 10 + 30), (innerHeight - 165) / (size.z * 10 + 30)),
  );
  redrawSheet();
}
