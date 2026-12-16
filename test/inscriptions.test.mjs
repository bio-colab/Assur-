import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const insc = JSON.parse(read("02_knowledge_base/inscriptions.json"));
const kb = JSON.parse(read("02_knowledge_base/assur-knowledge-base.json"));
const chrono = JSON.parse(read("02_knowledge_base/chronology.json"));
const recordIds = new Set(kb.monuments.map((m) => m.id));
const registryIds = new Set(kb.sources_registry.map((s) => s.id));

test("inscriptions declares record-only epistemics", () => {
  assert.match(insc.note_ar, /سجل المعلم نفسه/);
  assert.match(insc.note_ar, /غيابه صدق/);
  assert.match(insc.note_ar, /744–609/);
});

test("every inscription references a real monument, era in span, registered sources", () => {
  assert.ok(insc.entries.length >= 15);
  for (const e of insc.entries) {
    assert.ok(recordIds.has(e.monument_id), e.monument_id);
    assert.ok(e.king_ar && e.date_ar && e.action_ar && e.text_claim_ar && e.basis_ar);
    const span = chrono.monuments[e.monument_id];
    assert.ok(e.era >= span.from && e.era <= span.to, e.monument_id + " era");
    assert.ok(e.source_ids.includes("SRC-46"), e.monument_id);
    for (const id of e.source_ids) assert.ok(registryIds.has(id), id);
  }
});

test("inscription links allowlisted; RINAP only inside 744-609 BC scope", () => {
  for (const e of insc.entries)
    for (const link of e.links || []) {
      const url = new URL(link.url);
      assert.ok(
        ["oracc.ub.uni-muenchen.de", "oracc.museum.upenn.edu"].includes(url.hostname),
        url.hostname,
      );
      if (url.hostname === "oracc.museum.upenn.edu") assert.equal(e.era, 4, e.monument_id);
    }
});

test("hedges in the record stay hedged; no entry without a named royal builder", () => {
  const zig = insc.entries.find((e) => e.monument_id === "zig");
  assert.match(zig.text_claim_ar, /غالباً/);
  const eastp = insc.entries.find((e) => e.monument_id === "eastp");
  assert.match(eastp.basis_ar, /مرجّحة/);
  // sin/old/n4 records name no royal builder; nt1_tomb bricks are reused
  // spolia about a quay, not the tomb's builder — no entries invented.
  for (const id of ["sin", "old", "n4", "nt1_tomb", "stela", "mushlalu_gate"])
    assert.ok(!insc.entries.some((e) => e.monument_id === id), id);
  const kings = new Set(insc.entries.map((e) => e.king_ar));
  assert.ok(kings.size >= 9, [...kings].join(","));
});

test("deep-link parsing is pure and rejects junk gracefully", () => {
  const ctx = vm.createContext({ URLSearchParams });
  vm.runInContext(read("04_internal_engine/src/ui/deeplink.js"), ctx);
  const parse = vm.runInContext("parseDeepLink", ctx);
  const hash = vm.runInContext("deepLinkHash", ctx);
  const cite = vm.runInContext("citationText", ctx);
  assert.deepEqual({ ...parse("#monument=n4&era=4") }, { monument: "n4", era: 4 });
  assert.deepEqual({ ...parse("#era=0") }, { monument: null, era: 0 });
  assert.deepEqual({ ...parse("") }, { monument: null, era: null });
  assert.deepEqual({ ...parse("#monument=<script>&era=99") }, { monument: null, era: null });
  assert.equal(hash("n4", 4), "#monument=n4&era=4");
  assert.equal(hash(null, null), "");
  const text = cite("البيت N4", "n4", { app: "1.22.0", kb: "1.11.0" }, "https://x/");
  assert.match(text, /1\.22\.0/);
  assert.match(text, /#monument=n4/);
  assert.match(text, /±150م/);
});

test("GeoJSON export: 26 features, declared uncertainty, site bbox", () => {
  const gj = JSON.parse(read("06_exports/assur-monuments.geojson"));
  assert.equal(gj.type, "FeatureCollection");
  assert.equal(gj.features.length, 26);
  assert.equal(gj.metadata.uncertainty_m, 150);
  assert.match(gj.metadata.georeference_status_ar, /تقريبي/);
  const ids = new Set();
  for (const f of gj.features) {
    assert.equal(f.geometry.type, "Point");
    const [lon, lat] = f.geometry.coordinates;
    assert.ok(lon > 43.24 && lon < 43.28, f.id + " lon " + lon);
    assert.ok(lat > 35.44 && lat < 35.47, f.id + " lat " + lat);
    assert.equal(f.properties.uncertainty_m, 150);
    assert.equal(f.properties.claims_count, 5);
    assert.match(f.properties.citation_ar, /±150م/);
    assert.ok(f.properties.deep_link.endsWith("#monument=" + f.id));
    ids.add(f.id);
  }
  assert.deepEqual(ids, recordIds);
  const n4 = gj.features.find((f) => f.id === "n4");
  assert.equal(n4.properties.finds_count, 1);
  const aki = gj.features.find((f) => f.id === "aki");
  assert.deepEqual(aki.properties.inscription_kings_ar, ["سنحاريب"]);
});

test("glTF export is a labelled schematic box model, 26 nodes", () => {
  const gl = JSON.parse(read("06_exports/assur-monuments.gltf"));
  assert.equal(gl.asset.version, "2.0");
  assert.match(gl.asset.generator, /schematic/);
  assert.match(gl.asset.extras.title_ar, /تخطيطي/);
  assert.equal(gl.nodes.length, 26);
  assert.equal(gl.scenes[0].nodes.length, 26);
  for (const n of gl.nodes) {
    assert.ok(recordIds.has(n.name), n.name);
    assert.equal(n.extras.uncertainty_m, 150);
    assert.ok(n.scale.every((v) => v > 0), n.name);
  }
  assert.ok(gl.buffers[0].uri.startsWith("data:application/octet-stream;base64,"));
});
