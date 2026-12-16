import { colors } from "./colors.mjs";
import { validate, gates, grading } from "./validate.mjs";
const round = (n) => Number(n.toFixed(2));
const units = (n) => round(n / 10);
function common(m) {
  return {
    id: m.id,
    code: m.code,
    n: m.name_ar,
    ...m.coordinates_engine_1u_10m,
    s: m.references_text,
    conf: m.confidence_level,
    urls: m.source_urls,
  };
}
export function project(k) {
  validate(k);
  const f = k.fortifications_and_infrastructure;
  const polygon = (pts) => pts.map((p) => [units(p.x_m), units(p.z_m)]);
  const monuments = k.monuments.map((m) => {
    const d = m.dimensions_meters,
      a = m.architecture_and_materials,
      g = m.geometry_and_orientation;
    return {
      ...common(m),
      k: m.type_ar,
      cat: m.category,
      w: units(d.width_m),
      d: units(d.depth_m),
      h: units(d.height_m),
      c: colors[m.id] ?? 0xb88647,
      style: a.render_style,
      primary_block: a.primary_block,
      grid: m.andrae_grid,
      dim: d.documented_note,
      era: m.chronology,
      status: m.audit_status,
      corr: m.audit_correction_note,
      texNote: a.texture_and_shaping_note,
      rot: g.azimuth_deg,
      shape: g.plan_shape_ar,
      facing: g.facing_direction_ar,
      areaM2: g.footprint_area_m2,
      t: m.archaeological_summary,
    };
  });
  const features = k.geography_and_topography.fixed_features.map((g) => ({
    ...common(g),
    k: g.feature_type_ar,
    cat: "تضاريس",
    elev: g.elevation_asl,
    dim: g.extent_and_dimensions,
    geoType: g.geological_formation,
    t: g.geomorphological_summary,
  }));
  const lookup = (id) => k.monuments.find((m) => m.id === id);
  return {
    MONUMENTS: monuments,
    GEOGRAPHY: features,
    BLOCK_PALETTE: k.materials_and_blocks,
    CUSTOM_BLOCKS: k.custom_blocks ?? [],
    GATES_REGISTRY: f.textual_13_gates_registry ?? {},
    PROMONTORY: polygon(f.promontory_polygon_meters),
    NORTH_TERRACE: polygon(f.northern_terrace_polygon_meters),
    GATE_OPENINGS: gates.flatMap((id) => {
      const g = lookup(id).geometry_and_orientation;
      return g.portals.map((p) => ({
        ...p, id, span: g.passage_width_m / 10, rot: g.azimuth_deg,
        d: lookup(id).dimensions_meters.depth_m / 10,
      }));
    }),
    GRADING_CENTRES: Object.fromEntries(
      grading.map((id) => {
        const { x, z } = lookup(id).coordinates_engine_1u_10m;
        return [id, [x, z]];
      }),
    ),
    MOAT: f.outer_rock_cut_moat.vertices_engine_1u_10m,
    QUAY_WALL: f.stone_quay_wall.vertices_engine_1u_10m,
    OUTER_WALL: f.outer_wall_salhu.vertices_engine_1u_10m,
    TABIRA_LINKS: f.inner_wall_duru_rabiu.gate_links.tab,
    WALL_SPECS: [f.outer_wall_salhu, f.inner_wall_duru_rabiu, f.northern_cliff_wall].map((w) => ({
      height: w.height_reconstructed_m / 10,
      width: w.thickness_m / 10,
      spacing: w.bastion_spacing_m / 10 || 0,
    })),
    INNER_WALL: f.inner_wall_duru_rabiu.vertices_engine_1u_10m,
    NORTH_WALL: f.northern_cliff_wall.vertices_engine_1u_10m,
  };
}
