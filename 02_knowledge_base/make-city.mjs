// Deterministic generator for city.json (phase 2, step 2: processional
// street, harbour, markets/workshops, cemeteries, water, vegetation).
// Every element is anchored to an existing monument/geography record and
// declares itself a model: endpoints and anchors are documented, paths,
// stalls, ships and plantings are reconstructed placement, not excavated
// remains. Rerun: node 02_knowledge_base/make-city.mjs (byte-identical).
import { writeFileSync } from "node:fs";

// Seeded PRNG (mulberry32) — same pattern as make-fabric.mjs.
let seed = 20261216;
const rnd = () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const r2 = (n) => Math.round(n * 100) / 100;
// Scatter n points in a disc around (cx, cz), deterministic.
const scatter = (cx, cz, radius, n, minGap = 0) => {
  const pts = [];
  let guard = 0;
  while (pts.length < n && guard++ < n * 60) {
    const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * radius;
    const p = [r2(cx + Math.cos(a) * d), r2(cz + Math.sin(a) * d)];
    if (pts.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) >= minGap)) pts.push(p);
  }
  return pts;
};
// Points offset along a polyline (for palms/reeds beside a path).
const alongPath = (path, offset, step, jitter) => {
  const pts = [];
  for (let i = 0; i < path.length - 1; i++) {
    const [x1, z1] = path[i], [x2, z2] = path[i + 1];
    const len = Math.hypot(x2 - x1, z2 - z1);
    const nx = -(z2 - z1) / len, nz = (x2 - x1) / len;
    for (let d = step / 2; d < len; d += step) {
      const side = pts.length % 2 ? 1 : -1;
      pts.push([
        r2(x1 + ((x2 - x1) * d) / len + nx * offset * side + (rnd() - 0.5) * jitter),
        r2(z1 + ((z2 - z1) * d) / len + nz * offset * side + (rnd() - 0.5) * jitter),
      ]);
    }
  }
  return pts;
};

const streetPath = [[-38.45, -0.7], [-45, -10], [-48, -21], [-51.38, -36.13]];
const quayPath = [[51, 11], [54.5, 18], [57.5, 26], [60, 34]];
const canalPath = [[116, -34], [121, -6], [126, 24], [131, 54], [135, 80]];

const elements = [
  {
    id: "processional_street", kind: "street",
    name_ar: "الشارع الموكبي إلى بيت أكيتو",
    basis: ["tab", "aki"],
    basis_ar: "سجل بوابة تابيرا: الرابط الرئيس بين الحرم وبساتين عشتار وبيت أكيتو، وطريقها ينعطف شمالاً غرباً نحو بيت أكيتو؛ وسجل بيت أكيتو: بوابة موكبه مفتوحة جنوباً شرقياً باتجاه تابيرا. الطرفان موثقان والمسار بينهما نموذج مُعاد بناؤه، لا رصف منقّب",
    era_from: 4, era_to: 4, width: 0.45, path: streetPath,
  },
  {
    id: "akitu_gardens", kind: "vegetation",
    name_ar: "بساتين عشتار على طريق أكيتو",
    basis: ["tab", "aki"],
    basis_ar: "بساتين عشتار مذكورة في سجل بوابة تابيرا بين الحرم وبيت أكيتو؛ مواضع النخيل نموذج زراعة معلن لا أشجار موثقة",
    era_from: 4, era_to: 4,
    items: alongPath(streetPath.slice(1), 1.6, 3.2, 0.8).map(([x, z]) => ({ x, z, s: r2(0.85 + rnd() * 0.4) })),
  },
  {
    id: "harbour_quay", kind: "quay",
    name_ar: "رصيف الميناء على دجلة",
    basis: ["prinzen_palast"],
    basis_ar: "سجل قصر ولي العهد: على ضفة دجلة عند تقاطع السور الداخلي مع رصيف الميناء؛ ويشهد آجر أدد-نيراري الأول المعاد في المدفن البارثي (سجل nt1_tomb) أن رصيفاً نهرياً أقدم قام في آشور. المرسوم هنا رصيف عصر سنحاريب بمحاذاة الضفة، وخطه نموذج لا بناء منقّب",
    era_from: 4, era_to: 4, width: 0.7, path: quayPath,
  },
  {
    id: "river_ships", kind: "ships",
    name_ar: "قفة وكلك وقارب خشبي عند الرصيف",
    basis: ["prinzen_palast"],
    basis_ar: "أنواع موثقة في نقش سنحاريب على دجلة: قفة دائرية مبيّتمة وكلك على قرب جلدية منفوخة وقارب خشبي بمجاديف؛ راسية عند رصيف الميناء الموثق في سجل قصر ولي العهد؛ نموذج معلن، لا أسماء ولا نقوش ولا سفينة بعينها",
    era_from: 4, era_to: 4,
    items: [ // moored east of the quay line, fully in the water
      { x: 57.4, z: 13.5, rot: 0.42, s: 1, type: "quffa" },
      { x: 60.8, z: 21, rot: 0.38, s: 1.25, type: "kelek" },
      { x: 63.6, z: 29.5, rot: 0.34, s: 0.9, type: "boat" },
    ],
  },
  {
    id: "mushlalu_landing", kind: "street",
    name_ar: "المدخل الصاعد من ضفة الفرع الشمالي إلى بوابة موشلالو",
    basis: ["mushlalu_gate", "geo_north_arm"],
    basis_ar: "سجل بوابة موشلالو: مدخل صاعد من ضفة الفرع الشمالي لدجلة إلى الحي المقدس؛ والفرع الشمالي القديم موثق جغرافياً بمحاذاة سفح الجرف. المسار نموذج بين البوابة والضفة",
    era_from: 1, era_to: 4, width: 0.35,
    path: [[17.54, -29.58], [16.4, -34], [15.2, -38.5]],
  },
  {
    id: "nt2_road_drain", kind: "street",
    name_ar: "طريق المدينة الجديدة وبئر تصريفها",
    basis: ["nt2_shaft", "newtown"],
    basis_ar: "سجل NT2: طريق قديم رصدته المسوحات المغناطيسية أمام السور الجنوبي وبئر تصريف صخري عند أخفض نقطة لتسريب مياه الأمطار والصرف؛ خط الطريق والمجرى نموذج بمحاذاة موضع الخندق",
    era_from: 2, era_to: 5, width: 0.4,
    path: [[-16, 50.5], [-4, 49.8], [8, 50.5]],
  },
  {
    id: "east_canal", kind: "canal",
    name_ar: "قناة الري الآشورية في السهل الشرقي",
    basis: ["geo_east_plain"],
    basis_ar: "سجل السهل الفيضي الشرقي: مصطبة نهرية تخترقها بقايا شبكة قنوات الري الآشورية الوسطى والحديثة، وسهل خصب بنحو 2000 هكتار أعال المدينة. خط القناة نموذج موازٍ للمصطبة لا مجرى منقّب بعينه",
    era_from: 2, era_to: 4, width: 0.55, path: canalPath,
  },
  {
    id: "floodplain_fields", kind: "fields",
    name_ar: "حقول السهل الفيضي الشرقي",
    basis: ["geo_east_plain", "geo_tigris"],
    basis_ar: "السهل الفيضي الخصب شرق دجلة موثق جغرافياً ومصدر إمداد المدينة الغذائي؛ رقع الحقول نموذج غطاء معلن لا حدود حقول موثقة",
    era_from: 2, era_to: 4,
    items: scatter(102, 18, 26, 26, 5).concat(scatter(96, 58, 18, 14, 5))
      .map(([x, z]) => ({ x, z, w: r2(4 + rnd() * 5), d: r2(3 + rnd() * 4), rot: r2((rnd() - 0.5) * 0.5) })),
  },
  {
    id: "riverine_vegetation", kind: "vegetation",
    name_ar: "نخيل وقصب على ضفة دجلة والرصيف",
    basis: ["prinzen_palast", "geo_tigris"],
    basis_ar: "غطاء ضفة نهرية نموذجي بمحاذاة رصيف الميناء الموثق ومجرى دجلة؛ مواضع النخيل والقصب نموذج معلن",
    era_from: 4, era_to: 4,
    items: alongPath(quayPath, 1.3, 3.6, 0.7).map(([x, z]) => ({ x: r2(x - 1.2), z, s: r2(0.8 + rnd() * 0.45) })),
  },
  {
    id: "market_stalls", kind: "market",
    name_ar: "أكشاك سوق عند ساحة بوابة تابيرا",
    basis: ["tab"],
    basis_ar: "بوابة تابيرا متصلة بالساحة الخارجية (Platz) في خريطة البعثة الألمانية كما في سجلها، وهي أكبر مداخل آشور؛ الأكشاك نموذج نشاط معلن عند الساحة، لا سوق منقّب ولا مواضع موثقة",
    era_from: 3, era_to: 4,
    items: scatter(-42.5, 5.5, 2.6, 9, 1.5).map(([x, z]) => ({ x, z, rot: r2((rnd() - 0.5) * 0.9) })),
  },
  {
    id: "copper_workshops", kind: "workshops",
    name_ar: "ورش عمال النحاس قرب بوابة تابيرا",
    basis: ["tab"],
    basis_ar: "اسم البوابة نفسه «بوابة عمال النحاس» (Gurgurri) في سجلها يشهد حرفة المعدن عند هذا المدخل؛ مباني الورش وأفرانها نموذج معلن لا ورش منقّبة",
    era_from: 3, era_to: 4,
    items: scatter(-45.5, 10.5, 2.4, 5, 2.2).map(([x, z]) => ({ x, z, rot: r2((rnd() - 0.5) * 0.7) })),
  },
  {
    id: "west_terrace_burials", kind: "cemetery",
    name_ar: "مدافن منزلية في حي المصطبة الغربية",
    basis: ["west_residential_terrace"],
    basis_ar: "سجل حي مصطبة القصر الغربي: تنقيب لدراسة النسيج الحضري والمساكن والمدافن المنزلية؛ علامات القبور نموذج حول نطاق الحي لا قبور بعينها",
    era_from: 2, era_to: 5,
    items: scatter(-27.5, 3.5, 3.2, 14, 1.1).map(([x, z]) => ({ x, z, s: r2(0.7 + rnd() * 0.6) })),
  },
  {
    id: "nt1_burial_ground", kind: "cemetery",
    name_ar: "مدافن بارثية شرق قطاع NT1",
    basis: ["nt1_tomb", "par"],
    basis_ar: "المدفن البارثي المقبب شرق NT1 بأكثر من اثني عشر هيكلاً وأمفورات موثق في سجله، والقصر البارثي يشهد سكنى العصر؛ العلامات المحيطة نموذج لا قبور منقّبة إضافية",
    era_from: 5, era_to: 5,
    items: scatter(24.5, 52.5, 3, 10, 1.2).map(([x, z]) => ({ x, z, s: r2(0.7 + rnd() * 0.6) })),
  },
  {
    // Atmosphere greenery (1.26.0): denser bank planting along the west
    // shore north and south of the quay, from the reference image as
    // visual inspiration only. Bank strip only — the east plain stays
    // fields/canal, no second city, no lush opposite bank.
    id: "bank_greenery", kind: "vegetation",
    name_ar: "نخيل كثيف على ضفة دجلة الغربية",
    basis: ["prinzen_palast", "geo_tigris"],
    basis_ar: "شريط ضفة مزروع بمحاذاة رصيف الميناء الموثق ومجرى دجلة شمالاً وجنوباً؛ كثافة الزراعة ومواضع النخيل نموذج معلن مستوحى بصرياً لا أشجار موثقة، والضفة الشرقية تبقى حقولاً وقناة",
    era_from: 4, era_to: 4,
    items: alongPath(
      [[39.5, -18], [42.5, -10], [46.2, 0], [49.8, 10], [53.2, 20], [56.5, 30], [59.3, 40], [61.8, 50], [62.8, 58]],
      0.55, 4.6, 0.7,
    ).map(([x, z]) => ({ x, z, s: r2(0.8 + rnd() * 0.5) })),
  },
  {
    id: "wall_groves", kind: "vegetation",
    name_ar: "بساتين متناثرة قرب بوابة تابيرا وطريق أكيتو",
    basis: ["tab"],
    basis_ar: "بساتين عشتار بين الحرم وبيت أكيتو مذكورة في سجل بوابة تابيرا؛ تجمعات النخيل المتناثرة قرب البوابة وعلى الطريق نموذج زراعة معلن لا بستان منقّب",
    era_from: 3, era_to: 4,
    items: scatter(-44, -16, 6, 8, 2.2).concat(scatter(-40.5, 4.5, 3, 4, 1.8))
      .map(([x, z]) => ({ x, z, s: r2(0.75 + rnd() * 0.5) })),
  },
  {
    id: "shore_boats", kind: "ships",
    name_ar: "قوارب صغيرة راسية على طول الشاطئ",
    basis: ["prinzen_palast"],
    basis_ar: "أنواع موثقة في نقش سنحاريب: قفة دائرية وقارب خشبي بمجاديف؛ توزيعها راسية على الشاطئ شمال الميناء وجنوبه نموذج معلن مستوحى بصرياً، لا مواضع موثقة ولا سفن بحرية",
    era_from: 4, era_to: 4,
    items: [
      { x: 50.7, z: -6, rot: 0.36, s: 0.85, type: "quffa" },
      { x: 55.7, z: 4, rot: 0.4, s: 0.8, type: "boat" },
      { x: 68.7, z: 42, rot: 0.3, s: 0.9, type: "quffa" },
      { x: 71.2, z: 52, rot: 0.28, s: 0.85, type: "boat" },
    ],
  },
];

const city = {
  status_ar:
    "عناصر مدينة حية نموذجية مرسّخة بسجلات قائمة: الأطراف والمرتكزات موثقة، والمسارات والأكشاك والسفن والزراعة إعادة بناء معلنة لا بقايا منقّبة، ولا يجوز الاستشهاد بمواضعها كدليل",
  generator: "02_knowledge_base/make-city.mjs (seeded, deterministic)",
  units: "engine units, 1u = 10 m",
  omitted_ar:
    "لا مقبرة عامة: المدافن الملكية داخل القصر القديم ليست مقبرة مدينة فلم تُحوّل. لا سوق داخل الأسوار ولا ورش في مواضع أخرى: لا مرتكز سجلياً لها. لا قنوات داخل المدينة: الموثق بئر تصريف NT2 وقنوات السهل الشرقي فقط",
  elements,
};
writeFileSync(new URL("./city.json", import.meta.url), JSON.stringify(city, null, 2) + "\n");
console.log("city elements", elements.length,
  "items", elements.reduce((n, e) => n + (e.items ? e.items.length : 0), 0));
