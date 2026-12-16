import { readFileSync, existsSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
const url = (p) => new URL("../" + p, import.meta.url);
const read = (p) => readFileSync(url(p), "utf8");
const kb = JSON.parse(read("02_knowledge_base/assur-knowledge-base.json"));
const pkg = JSON.parse(read("package.json"));
const report = read("03_research_report/assur-german-excavations-1903-1914.html");
test("README versions, counts and commands reflect the shipped project", () => {
  const doc = read("README.md");
  for (const [name, v] of [
    ["التطبيق", pkg.version],
    ["قاعدة المعرفة", kb.$schema_version],
  ]) {
    assert.ok(doc.includes("| " + name + " | " + v + " |"), name);
  }
  assert.equal(kb.changelog.at(-1).version, kb.$schema_version);
  assert.ok(
    doc.includes(
      kb.monuments.length +
        " معلماً أثرياً و" +
        kb.geography_and_topography.fixed_features.length +
        " معالم جغرافية",
    ),
  );
  for (const cmd of Object.keys(pkg.scripts))
    assert.ok(
      (doc + read("MAINTENANCE.md")).includes(
        "npm " + (["test", "start"].includes(cmd) ? cmd : "run " + cmd),
      ),
    );
});
test("Local documentation links and report anchors resolve", () => {
  for (const doc of [
    "README.md",
    "MAINTENANCE.md",
    "DATA.md",
    "CHANGELOG.md",
    "REGISTRATION.md",
    "FINISHES.md",
  ]) {
    for (const [, target] of read(doc).matchAll(/\]\(([^)]+)\)/g)) {
      if (/^https?:/.test(target)) continue;
      const [file, anchor] = target.split("#");
      assert.ok(existsSync(url(file)), target);
      if (anchor) assert.ok(read(file).includes('id="' + anchor + '"'), target);
    }
  }
  const targets = Array.from(report.matchAll(/href="#([^"]+)"/g), (m) => m[1]);
  assert.equal(targets.length, 8);
  for (const id of targets) assert.equal(report.split('id="' + id + '"').length, 2, id);
});
test("Report and source registry share updated references", () => {
  const registry = new Map(kb.sources_registry.map((s) => [s.id, s.url]));
  assert.equal(registry.size, kb.sources_registry.length);
  for (const id of ["SRC-38", "SRC-39", "SRC-40"]) {
    assert.ok(report.includes('href="' + registry.get(id) + '"'), id);
  }
  const count =
    kb.excavations_and_epigraphy_data.house_n4_archive_metrics.maul_heidelberg_updated_count.toLocaleString(
      "en-US",
    );
  assert.ok(
    report.includes(count) &&
      kb.monuments.find((m) => m.id === "n4").archaeological_summary.includes(count),
  );
});
