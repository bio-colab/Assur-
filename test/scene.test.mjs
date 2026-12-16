import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import kb from "../02_knowledge_base/assur-knowledge-base.json" with { type: "json" };
// legacy-scene.json was absent from the delivered package and is not
// recoverable from the built HTML. Its absence is tracked in
// 05_reference_maps_and_reviews/ARCHIVE_MANIFEST.json; when the original
// file is restored, these tests run in full again automatically.
const sceneUrl = new URL("../05_reference_maps_and_reviews/legacy-scene.json", import.meta.url);
const scene = existsSync(sceneUrl) ? JSON.parse(readFileSync(sceneUrl, "utf8")) : null;
const skip = scene ? false : "legacy-scene.json missing from delivered package (see ARCHIVE_MANIFEST.json)";
test("Detailed model retains all objects, vertices, triangles and material assignments", { skip }, () => {
  let vertices = 0,
    triangles = 0;
  assert.equal(new Set(scene.meshes.map((m) => m.name)).size, 87);
  for (const m of scene.meshes) {
    const n = m.positions.length / 3;
    assert.ok(Number.isInteger(n) && n > 0 && m.positions.every(Number.isFinite), m.name);
    vertices += n;
    for (const part of m.parts) {
      assert.ok(Object.hasOwn(scene.materials, part.material));
      assert.ok(
        part.indices.length % 3 === 0 &&
          part.indices.every((i) => Number.isInteger(i) && i >= 0 && i < n),
        m.name,
      );
      triangles += part.indices.length / 3;
    }
  }
  assert.equal(vertices, 60042);
  assert.equal(triangles, 110876);
  assert.equal(Object.keys(scene.materials).length, 21);
});
test("Detailed model references known monuments and keeps provisional markers separate", { skip }, () => {
  assert.deepEqual(
    new Set(scene.meshes.map((m) => m.id).filter(Boolean)),
    new Set(kb.monuments.map((m) => m.id)),
  );
  assert.deepEqual(
    scene.meshes.filter((m) => m.hidden).map((m) => m.name),
    ["Pompeii_Residential_Quarter"],
  );
  assert.equal(scene.meshes.filter((m) => m.name.startsWith("Review_Marker_")).length, 11);
});
test("Eight cameras and original sunlight have valid orientations", { skip }, () => {
  assert.equal(scene.cameras.length, 8);
  for (const v of scene.cameras) {
    assert.ok(v.lens > 0 && v.sensor > 0 && v.position.every(Number.isFinite));
    for (const dir of [v.back, v.up]) assert.ok(Math.abs(Math.hypot(...dir) - 1) < 1e-5);
  }
  assert.ok(Math.abs(Math.hypot(...scene.sun.direction) - 1) < 1e-5);
});
