import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

// The documented UI state: exactly these keys, exactly these defaults.
// Changing either is a deliberate decision — update state.js and this test
// together.
const DEFAULTS = {
  renderMode: "reconstruct",
  sunPreset: "midday",
  activeCat: "all",
  selectedId: null,
  showLabels: false,
  eraIndex: null,
  certaintyOn: false,
  demOn: false,
  historic: false,
  roofsOn: true,
  comparing: false,
  showingAllGateRoutes: false,
  isWalkMode: false,
  fabricOn: true,
  inscriptionsOn: false,
  cityOn: true,
};

test("state.js is first in build order", () => {
  const build = read("04_internal_engine/build.mjs");
  const order = build.match(/const order = \[([\s\S]*?)\];/)[1];
  const names = [...order.matchAll(/"([\w/]+)"/g)].map((m) => m[1]);
  assert.equal(names[0], "ui/state");
  assert.equal(names[1], "data/loader");
});

test("UI defines exactly the documented keys with documented defaults", () => {
  const ctx = vm.createContext({});
  vm.runInContext(read("04_internal_engine/src/ui/state.js"), ctx);
  const ui = vm.runInContext("UI", ctx);
  assert.deepEqual({ ...ui }, DEFAULTS);
});

test("No src file redeclares migrated UI state as a top-level let/var", () => {
  const dir = new URL("../04_internal_engine/src/", import.meta.url);
  const decl = new RegExp(
    "^(?:let|var)\\s+(?:[^=;]*,\\s*)?(" + Object.keys(DEFAULTS).join("|") + ")\\b",
    "m",
  );
  for (const name of readdirSync(dir, { recursive: true })) {
    if (!name.endsWith(".js") || name.endsWith("state.js")) continue;
    const src = read("04_internal_engine/src/" + name);
    assert.ok(!decl.test(src), name + " redeclares UI state");
    // Bare references would silently read a stale global or throw; every
    // use must go through UI.<name> (quoted strings like "comparing" the
    // CSS class are not references and are excluded by the lookbehind).
    const bare = new RegExp(
      "(?<![\\w.\"'])(" + Object.keys(DEFAULTS).join("|") + ")\\b",
    );
    assert.ok(!bare.test(src), name + " references UI state without UI.");
  }
});

test("startup showGeneral runs last in build order, not in interface.js", () => {
  // Regression 1.28.2: interface.js called showGeneral("reconstruct") at
  // load, but showGeneral reads flightOn (viewer/camera.js) and views
  // (viewer/views.js), declared later in the bundle — TDZ ReferenceError
  // killed the script before history/fabric/city ever defined.
  const iface = read("04_internal_engine/src/ui/interface.js");
  assert.ok(!/^showGeneral\(/m.test(iface), "interface.js must not call showGeneral at load");
  const deep = read("04_internal_engine/src/ui/deeplink.js");
  assert.ok(deep.includes('showGeneral("reconstruct")'), "deeplink.js applies the default mode");
});
