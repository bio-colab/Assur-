// Horizontal scene units are 10 m. Heights here are scene heights, not a survey.
const WALK_EYE = 0.168;
const WALK_RADIUS = 0.032;
const WALK_STEP = 0.028;
const WALK_DROP = 0.064;
const FLIGHT_CLEARANCE = 0.34;
const NAV_CELL = 2;
const navRay = new THREE.Raycaster();
const navDown = new THREE.Vector3(0, -1, 0);
const navOrigin = new THREE.Vector3();
const navDirection = new THREE.Vector3();
const navHits = [];
const navNormal = new THREE.Vector3();
const navLocal = new THREE.Vector3();
const navGrid = new Map();
let navTransformKey = "";

function terrainIndex(position, stride, component, value) {
  let first = 0, last = stride - 1;
  while (last - first > 1) {
    const middle = (first + last) >> 1;
    if (component(position, middle) <= value) first = middle;
    else last = middle;
  }
  return first;
}
const vertexX = (position, i) => position.getX(i);
function meshGroundHeight(x, z) {
  const sampled = UI.demOn && demMesh;
  const position = sampled ? demMesh.geometry.attributes.position : tPos;
  const stride = sampled ? DEM.elevations_m.length : terrainSegs + 1;
  const vertexZ = (p, i) => p.getZ(i * stride);
  const i = terrainIndex(position, stride, vertexX, x);
  const j = terrainIndex(position, stride, vertexZ, z);
  const a = j * stride + i, b = a + stride, d = a + 1, c = b + 1;
  const u = THREE.MathUtils.clamp((x - position.getX(a)) / (position.getX(d) - position.getX(a)), 0, 1);
  const v = THREE.MathUtils.clamp((z - position.getZ(a)) / (position.getZ(b) - position.getZ(a)), 0, 1);
  const ya = position.getY(a), yb = position.getY(b), yd = position.getY(d), yc = position.getY(c);
  // PlaneGeometry splits the cell along the shared b–d edge.
  return u + v <= 1
    ? ya * (1 - u - v) + yd * u + yb * v
    : yc * (u + v - 1) + yb * (1 - u) + yd * (1 - v);
}

function rebuildNavigationGrid() {
  const key = [UI.historic, UI.renderMode].join(":");
  if (key === navTransformKey) return;
  navTransformKey = key;
  navGrid.clear();
  const roots = [
    mound, ntMesh, historicLayer, ...wallGroups, ...quaySolids,
    ...Object.values(objMap).map((entry) => entry.grp),
    ...fabricGroup.children,
  ];
  function index(mesh, visibilityMesh) {
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const localBox = mesh.geometry.boundingBox;
    const worldBox = localBox.clone().applyMatrix4(mesh.matrixWorld);
    if (worldBox.isEmpty()) return;
    const inverse = new THREE.Matrix4().copy(mesh.matrixWorld).invert();
    const entry = { mesh, visibilityMesh, worldBox, inverse, localBox };
    for (let x = Math.floor(worldBox.min.x / NAV_CELL); x <= Math.floor(worldBox.max.x / NAV_CELL); x++) {
      for (let z = Math.floor(worldBox.min.z / NAV_CELL); z <= Math.floor(worldBox.max.z / NAV_CELL); z++) {
        const hash = x + ":" + z;
        if (!navGrid.has(hash)) navGrid.set(hash, []);
        navGrid.get(hash).push(entry);
      }
    }
  }
  const matrix = new THREE.Matrix4();
  for (const root of roots) {
    root.updateWorldMatrix(true, true);
    root.traverse((mesh) => {
      if (!mesh.isMesh) return;
      if (!mesh.isInstancedMesh) {
        index(mesh, mesh);
      } else if (mesh.userData.navigationSurface || mesh.userData.fabricZone) {
        // Store individual instances so a large housing district is never
        // scanned in full for each footstep.
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, matrix);
          const instance = new THREE.Mesh(mesh.geometry, mesh.material);
          instance.matrixWorld.multiplyMatrices(mesh.matrixWorld, matrix);
          index(instance, mesh);
        }
      }
    });
  }
}

function navigationVisible(mesh) {
  for (let part = mesh; part; part = part.parent) if (!part.visible) return false;
  return true;
}
function navigationNear(x, z, radius) {
  const entries = new Set();
  for (let i = Math.floor((x - radius) / NAV_CELL); i <= Math.floor((x + radius) / NAV_CELL); i++) {
    for (let j = Math.floor((z - radius) / NAV_CELL); j <= Math.floor((z + radius) / NAV_CELL); j++) {
      for (const entry of navGrid.get(i + ":" + j) ?? []) {
        const { min, max } = entry.worldBox;
        if (x + radius >= min.x && x - radius <= max.x &&
            z + radius >= min.z && z - radius <= max.z && navigationVisible(entry.visibilityMesh)) entries.add(entry);
      }
    }
  }
  return entries;
}

function contactHeight(x, z, ceiling = Infinity) {
  let support = meshGroundHeight(x, z);
  if (support > ceiling) return support;
  for (const { mesh, worldBox } of navigationNear(x, z, 0)) {
    const top = Math.min(worldBox.max.y + 0.003, ceiling + 0.002);
    if (top <= support) continue;
    navRay.set(navOrigin.set(x, top, z), navDown);
    navRay.far = top - support + 0.004;
    navHits.length = 0;
    navRay.intersectObject(mesh, false, navHits);
    for (const hit of navHits) {
      if (!hit.face || hit.point.y > ceiling + 0.001) continue;
      // Box and ramp normals are transformed without translation.
      navNormal.copy(hit.face.normal).transformDirection(mesh.matrixWorld);
      if (navNormal.y > 0.48) support = Math.max(support, hit.point.y);
    }
  }
  return support;
}

function waterAt(x, z, floor) {
  if (floor > 0.257) return false;
  return Math.abs(x - tigrisCenterX(z)) < tigrisHalfW(z) || pointInPoly(x, z, armOutline);
}

function bodyBlocked(x, z, feet, dx = 0, dz = 0) {
  const distance = Math.hypot(dx, dz);
  // With no movement, check both axes to keep entry points out of solids.
  const directions = distance ? [[dx / distance, dz / distance]] : [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const candidates = navigationNear(x + dx / 2, z + dz / 2, WALK_RADIUS + distance);
  for (const { mesh, worldBox, inverse, localBox } of candidates) {
    if (worldBox.max.y <= feet + 0.018 || worldBox.min.y >= feet + 0.189) continue;
    for (const height of [0.038, 0.105, 0.182]) {
      const y = feet + height;
      if (y < worldBox.min.y || y > worldBox.max.y) continue;
      // An ordinary cast from inside a box cannot see its outward-facing walls.
      if (!distance && mesh.geometry.type === "BoxGeometry" && !mesh.isInstancedMesh &&
          !mesh.userData.slopedAccess && localBox.containsPoint(navLocal.set(x, y, z).applyMatrix4(inverse))) {
        return true;
      }
      for (const [ux, uz] of directions) {
        for (const side of [-0.67, 0, 0.67]) {
          const offset = side * WALK_RADIUS;
          navRay.set(navOrigin.set(x - uz * offset, y, z + ux * offset), navDirection.set(ux, 0, uz));
          navRay.far = distance + Math.sqrt(WALK_RADIUS ** 2 - offset ** 2);
          navHits.length = 0;
          navRay.intersectObject(mesh, false, navHits);
          if (navHits.length) return true;
        }
      }
    }
  }
  return false;
}

function walkStep(position, dx, dz) {
  rebuildNavigationGrid();
  function tryStep(xMove, zMove) {
    if (!xMove && !zMove) return false;
    const x = position.x + xMove, z = position.z + zMove;
    if (x < -120 || x > 120 || z < -100 || z > 110) return false;
    const floor = contactHeight(x, z, position.y + WALK_STEP);
    const rise = floor - position.y;
    if (rise > WALK_STEP + 0.001 || rise < -WALK_DROP || waterAt(x, z, floor)) return false;
    if (bodyBlocked(position.x, position.z, Math.max(floor, position.y), xMove, zMove)) return false;
    position.set(x, floor, z);
    return true;
  }
  if (tryStep(dx, dz)) return true;
  // Preserve movement along a wall when the diagonal is blocked.
  if (!dx || !dz) return false;
  return Math.abs(dx) >= Math.abs(dz)
    ? tryStep(dx, 0) || tryStep(0, dz)
    : tryStep(0, dz) || tryStep(dx, 0);
}

function walkEntry(x, z, high) {
  const floor = contactHeight(x, z, high);
  if (floor > high + WALK_STEP || waterAt(x, z, floor) || bodyBlocked(x, z, floor)) return null;
  return new THREE.Vector3(x, floor, z);
}

function flightFloor(x, z) {
  const surface = (u, v) => Math.max(0.25, contactHeight(u, v));
  return FLIGHT_CLEARANCE + Math.max(
    surface(x, z), surface(x - 0.14, z), surface(x + 0.14, z),
    surface(x, z - 0.14), surface(x, z + 0.14),
  );
}

function flightStep(position, dx, dz, dy) {
  rebuildNavigationGrid();
  const x = THREE.MathUtils.clamp(position.x + dx, -145, 145);
  const z = THREE.MathUtils.clamp(position.z + dz, -125, 130);
  const currentFloor = flightFloor(position.x, position.z);
  const y = THREE.MathUtils.clamp(position.y + dy, currentFloor, 28);
  const required = x === position.x && z === position.z ? currentFloor : flightFloor(x, z);
  if (y >= required - 0.0001) position.set(x, y, z);
  else position.y = y;
}

function motionBlend(rate, dt) {
  return 1 - Math.exp(-rate * dt);
}
