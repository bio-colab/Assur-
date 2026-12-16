import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import kb from "../02_knowledge_base/assur-knowledge-base.json" with { type: "json" };
const local = (p) => new URL("../" + p, import.meta.url);
const manifest = JSON.parse(
  readFileSync(local("05_reference_maps_and_reviews/ARCHIVE_MANIFEST.json"), "utf8"),
);
const missing = new Set(manifest.missing.map((m) => "05_reference_maps_and_reviews/" + m.path));
const scenePath = "05_reference_maps_and_reviews/legacy-scene.json";
const scene = existsSync(local(scenePath))
  ? JSON.parse(readFileSync(local(scenePath), "utf8"))
  : null;
const skipScene = scene
  ? false
  : "legacy-scene.json missing from delivered package (see ARCHIVE_MANIFEST.json)";

test("Reference archive manifest matches the files on disk", () => {
  for (const entry of manifest.restored) {
    const bytes = readFileSync(local("05_reference_maps_and_reviews/" + entry.path));
    assert.equal(bytes.length, entry.bytes, entry.path);
    assert.equal(createHash("sha256").update(bytes).digest("hex"), entry.sha256, entry.path);
  }
  for (const entry of manifest.missing)
    assert.ok(
      !existsSync(local("05_reference_maps_and_reviews/" + entry.path)),
      entry.path + " restored: update ARCHIVE_MANIFEST.json",
    );
});

test("All local source maps resolve or are tracked as missing", () => {
  const maps = kb.sources_registry.filter((s) => s.url?.startsWith("local:"));
  assert.ok(maps.length >= 6);
  for (const m of maps) {
    const path = m.url.slice(6);
    if (existsSync(local(path))) assert.ok(statSync(local(path)).isFile(), m.url);
    else assert.ok(missing.has(path), m.url + " absent but not in ARCHIVE_MANIFEST.json");
  }
  // The three maps the build embeds are required, never optional.
  for (const name of ["ashur-map@2x.jpg", "abb-10_big.png", "assur-nord.png"])
    assert.ok(statSync(local("05_reference_maps_and_reviews/maps/" + name)).isFile(), name);
});

test("Digitised plan records resolve", (t) => {
  const file = kb.site_metadata.primary_master_plan.digitisation.file;
  if (!existsSync(local(file))) {
    assert.ok(missing.has(file), file + " absent but not in ARCHIVE_MANIFEST.json");
    return t.skip(file + " missing from delivered package (see ARCHIVE_MANIFEST.json)");
  }
  const plan = JSON.parse(readFileSync(local(file), "utf8"));
  assert.equal(plan.COLS.length, 16);
  assert.equal(plan.ROWS.length, 11);
  assert.ok(Object.keys(plan.MAPPED).length >= 15);
  for (const [id, m] of Object.entries(plan.MAPPED)) {
    assert.ok(
      kb.monuments.some((x) => x.id === id),
      id,
    );
    assert.ok(m.px.length === 2 && m.px.every(Number.isFinite));
  }
});

test("Review markers resolve to the preserved reference", { skip: skipScene }, () => {
  const names = kb.monuments.map((m) => m.review_flag?.scene_marker).filter(Boolean);
  assert.ok(names.length >= 9);
  for (const name of names)
    assert.ok(
      scene.meshes.some((m) => m.name === name),
      name,
    );
});

test("UV coordinates cover every triangle corner of the 12 unwrapped objects", { skip: skipScene }, () => {
  const meshes = scene.meshes.filter((m) => m.parts.some((p) => p.uv));
  assert.equal(meshes.length, 12);
  for (const mesh of meshes)
    for (const p of mesh.parts) {
      assert.equal(p.uv.length, 2 * p.indices.length, mesh.name);
      assert.ok(p.uv.every(Number.isFinite));
    }
});

test("Runtime excludes the retired scene and its controls", () => {
  const html = readFileSync(local("01_map_3d/assur-3d-map-verified.html"), "utf8");
  assert.doesNotMatch(
    html,
    /const MODEL = |btn-survey|btn-review|useSurvey|legacy-scene.json|Review_Marker_/,
  );
  assert.match(html, /id="map-view"/);
});
