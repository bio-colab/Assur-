// Generates claims.json: one structured claim per measured/asserted
// field of every monument, each with its basis (documented / estimated /
// inferred) and the registered sources behind the record. Derived only
// from fields already in the knowledge base; it invents no citations.
// Run: node 02_knowledge_base/make-claims.mjs
import { readFileSync, writeFileSync } from "node:fs";

const kb = JSON.parse(
  readFileSync(new URL("./assur-knowledge-base.json", import.meta.url), "utf8"),
);
const byUrl = new Map(kb.sources_registry.map((s) => [s.url, s.id]));

const monuments = {};
for (const m of kb.monuments) {
  const sourceIds = m.source_urls.map((u) => {
    const id = byUrl.get(u);
    if (!id) throw new Error(`Unregistered source URL on ${m.id}: ${u}`);
    return id;
  });
  const d = m.dimensions_meters;
  const dimsEstimated = /تقدير/.test(d.documented_note);
  monuments[m.id] = [
    {
      kind_ar: "الموضع",
      value_ar:
        `شبكة أندريه ${m.andrae_grid}` +
        ((m.map_reference ?? {}).position_accuracy_m
          ? ` · دقة موضع ±${(m.map_reference ?? {}).position_accuracy_m}م`
          : " · لا دقة موضع مسجلة"),
      // No map reference in the record means the position is not
      // documented to the same standard; say so instead of hiding it.
      basis: (m.map_reference ?? {}).position_accuracy_m ? "documented" : "estimated",
      source_ids: sourceIds,
      locator_ar:
        (m.map_reference ?? {}).source ||
        "لا مرجع خريطة في السجل؛ الموضع من وصف السجل ومصادره",
    },
    {
      kind_ar: "الأبعاد",
      value_ar: `${d.width_m} × ${d.depth_m}م — ${d.documented_note}`,
      basis: dimsEstimated ? "estimated" : "documented",
      source_ids: sourceIds,
      locator_ar: m.references_text,
    },
    {
      kind_ar: "الارتفاع المعروض",
      value_ar: `${d.height_m}م في النموذج`,
      // Model height is a reconstruction choice unless the record itself
      // documents a surviving height (ziggurat).
      basis: m.id === "zig" ? "documented" : "inferred",
      source_ids: sourceIds,
      locator_ar:
        m.id === "zig"
          ? "الارتفاع الباقي ~30م كما في ملاحظة الأبعاد"
          : "لا ارتفاع باقٍ موثق في السجل؛ الارتفاع اختيار إعادة تشكيل",
    },
    {
      kind_ar: "التأريخ",
      value_ar: m.chronology,
      basis: "documented",
      source_ids: sourceIds,
      locator_ar: m.references_text,
    },
    {
      kind_ar: "درجة الثقة",
      value_ar: m.confidence_level,
      basis: "documented",
      source_ids: sourceIds,
      locator_ar: m.audit_correction_note || m.references_text,
    },
  ];
}

const claims = {
  version: "1.0.0",
  note_ar:
    "كل ادعاء مولّد من حقول السجل نفسه ومربوط بمصادر مسجلة بأرقامها. الأساس: موثّق يعني أن السجل ينسبه لمصدره، وتقديري يعني أن السجل نفسه يصفه بالتقدير، واستنتاجي يعني اختيار إعادة تشكيل لا نصّ له في السجل. رقم الصفحة الدقيق داخل كل مصدر ما يزال عملاً لاحقاً؛ المحدد الحالي هو نص المراجع في السجل.",
  monuments,
};
writeFileSync(
  new URL("./claims.json", import.meta.url),
  JSON.stringify(claims, null, 2) + "\n",
);
const total = Object.values(monuments).flat().length;
console.log(`claims: ${total} across ${Object.keys(monuments).length} monuments`);
