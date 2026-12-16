/* ============================================================================
   حالة الواجهة — UI state (loaded first; see build order in build.mjs)
   ----------------------------------------------------------------------------
   Single home for the user-facing UI state that used to be scattered as
   top-level `let` globals across the src files. Every read/write goes
   through UI.<name> so the whole interface state is visible in one place.

   Engine internals deliberately stay local to their files and are NOT UI
   state: camera kinematics (overview, walking and flight angles in camera.js)
   and the DEM mesh handle (demMesh in geo.js).
   ========================================================================== */
const UI = {
  renderMode: "reconstruct", // 'reconstruct' | 'ruins'
  sunPreset: "midday", // Both lighting presets are interpretive.
  activeCat: "all", // directory filter category
  selectedId: null, // selected monument/geography id, or null
  showLabels: false, // floating monument labels
  eraIndex: null, // index into CHRONO.eras, or null for all eras (default)
  certaintyOn: false, // visual-certainty mode
  demOn: false, // real-terrain (DEM) mode
  historic: false, // historical-plan overlay mode
  roofsOn: true, // inferred roofs visible in historic mode
  comparing: false, // reference-map comparison mode
  showingAllGateRoutes: false, // all gate routes drawn at once
  isWalkMode: false, // first-person walk mode
  fabricOn: true, // probabilistic housing fabric (density model, not documented houses)
  inscriptionsOn: false, // royal-inscriptions layer (documented claims, basis in card)
  cityOn: true, // living-city model elements (street/harbour/market/water, declared reconstruction)
};
