/* Módulo Bolsillo Clínico Pediátrico & Urgencias (100% Offline)
 * Calibrado a Manual de Pediatría UC 3ª Ed., MINSAL Chile (GES 22/48/49/55) y AHA/AAP PALS 2025.
 * Uso académico / apoyo docente — verificar siempre dosis y protocolos locales antes de administrar.
 */
(function () {
  'use strict';

  const state = {
    tab: 'fluidos', // fluidos | dosis | pals | scores | sano | pages
    kg: 14,
    ageVal: 3,
    ageUnit: 'years', // years | months
    doseFilter: '',
    doseCat: 'all',
    // Quemados
    scq: 15,
    hrsSinceBurn: 1,
    burnA: 5,
    burnAB: 10,
    burnB: 0,
    // Scores
    activeScore: 'tal', // tal | westley | pecarn | gcs | kocher
    talAge: 'ge6',
    talFr: 0, talSib: 0, talCia: 0, talRet: 0,
    wEst: 0, wTir: 0, wAir: 0, wCia: 0, wCon: 0,
    pecAge: 'lt2',
    pecHigh: { gcs: false, mental: false, skull: false },
    pecMod: { loc: false, mech: false, hem: false, parent: false, vom: false, head: false },
    gcsAge: 'ge2',
    gcsE: 4, gcsV: 5, gcsM: 6,
    kocher: { fever: false, nwb: false, vhs: false, wbc: false, crp: false },
    // Control Sano & PNI 2026
    sanoAgeKey: 'auto',
    // PA Flynn 2017 & Buscador GES
    paSex: 'M',
    paAge: 8,
    paHp: 3,
    paVis: 3,
    paSbp: 118,
    paDbp: 74,
    paSym: false,
    gesQuery: ''
  };

  let sheetLookup = new Map();
  let mountContainer = null;

  function round1(x) { return Math.round(x * 10) / 10; }
  function round2(x) { return Math.round(x * 100) / 100; }
  function cap(val, maxVal) { return maxVal ? Math.min(val, maxVal) : val; }
  function ageYears() {
    return state.ageUnit === 'months' ? (state.ageVal / 12) : state.ageVal;
  }
  function ageMonths() {
    return state.ageUnit === 'months' ? state.ageVal : (state.ageVal * 12);
  }
  function estimateWeightApls() {
    const m = ageMonths();
    const y = ageYears();
    if (m < 1) return 3.5;
    if (m < 12) return round1((m + 9) / 2);
    if (y <= 5) return round1(2 * y + 8);
    if (y <= 12) return round1(3 * y + 7);
    return round1(Math.min(70, 3 * y + 7));
  }

  function vitalRanges() {
    const m = ageMonths();
    const y = ageYears();
    if (m < 1) return { label: 'RN (<1 mes)', hr: '100–180', rr: '30–60', sbpMin: 60 };
    if (m < 12) return { label: 'Lactante (1–12 m)', hr: '100–160', rr: '30–53', sbpMin: 70 };
    if (y < 3) return { label: 'Lactante mayor (1–2 a)', hr: '90–150', rr: '22–37', sbpMin: Math.round(70 + 2 * y) };
    if (y < 6) return { label: 'Preescolar (3–5 a)', hr: '80–140', rr: '20–28', sbpMin: Math.round(70 + 2 * y) };
    if (y <= 10) return { label: 'Escolar (6–10 a)', hr: '70–120', rr: '18–25', sbpMin: Math.round(70 + 2 * y) };
    return { label: 'Adolescente (>10 a)', hr: '60–100', rr: '12–20', sbpMin: 90 };
  }

  function fichaLinkBtn(code, label) {
    const url = sheetLookup.get(code);
    if (!url) return '';
    return `<a class="btn-sm" style="text-decoration:none;border:1px solid var(--tint-primary-bd);border-radius:8px;padding:4px 9px;color:var(--primary);background:var(--tint-primary-bg);font-weight:700;" href="./${url}#tab=tab-1min">📖 ${label || 'Ficha ' + code}</a>`;
  }

  // Holliday-Segar
  function calcHollidaySegar(kg) {
    let mlDay = 0;
    if (kg <= 10) mlDay = kg * 100;
    else if (kg <= 20) mlDay = 1000 + (kg - 10) * 50;
    else mlDay = 1500 + (kg - 20) * 20;
    const capped = mlDay > 2400;
    const mlDayEff = Math.min(mlDay, 2400);
    return {
      mlDayRaw: Math.round(mlDay),
      mlDay: Math.round(mlDayEff),
      mlHr: round1(mlDayEff / 24),
      capped
    };
  }

  // Catálogo de dosis pediátricas UC / MINSAL
  function buildDoses(kg, m) {
    const isNeonate = m < 1;
    const items = [
      // Analgesia / Fiebre / Gastro
      {
        cat: 'analgesia', name: 'Paracetamol (VO / EV)',
        formula: '15 mg/kg/dosis c/6 h (máx 1.000 mg/dosis · 75 mg/kg/d)',
        val: `${Math.round(cap(kg * 15, 1000))} mg c/6 h`,
        extra: `Gotas 100 mg/mL: ${round1(cap(kg * 15, 1000) / 100)} mL (${Math.round(cap(kg * 15, 1000) / 100 * 20)}–${Math.round(cap(kg * 15, 1000) / 100 * 30)} gts según gotero) · Jbe 160 mg/5 mL: ${round1(cap(kg * 15, 1000) * 5 / 160)} mL.`,
        tone: 'pri'
      },
      {
        cat: 'analgesia', name: 'Ibuprofeno (VO · >6 meses)',
        formula: '10 mg/kg/dosis c/6–8 h (máx 400 mg/dosis)',
        val: m < 6 ? '⚠️ Evitar <6 meses' : `${Math.round(cap(kg * 10, 400))} mg c/6–8 h`,
        extra: m < 6 ? 'Preferir Paracetamol en lactantes menores de 6 meses.' : `Jbe 100 mg/5 mL: ${round1(cap(kg * 10, 400) * 5 / 100)} mL · Jbe 200 mg/5 mL: ${round1(cap(kg * 10, 400) * 5 / 200)} mL. Evitar en deshidratación/IRA/varicela.`,
        tone: m < 6 ? 'err' : 'pri'
      },
      {
        cat: 'analgesia', name: 'Ondansetrón (VO / EV · GEA)',
        formula: '0,15 mg/kg dosis única (máx 4–8 mg)',
        val: `${round1(cap(kg * 0.15, 8))} mg DU`,
        extra: 'Práctico VO (NEJM 2025 / UC): 8–15 kg = 2 mg · 15–30 kg = 4 mg · >30 kg = 4–8 mg (comp. sublingual).',
        tone: 'pri'
      },
      {
        cat: 'analgesia', name: 'Morfina (EV · Dolor severo)',
        formula: '0,05–0,1 mg/kg EV lento (máx 4–5 mg inicial)',
        val: `${round2(cap(kg * 0.05, 4))} – ${round2(cap(kg * 0.1, 5))} mg EV`,
        extra: 'Titular lento c/10–15 min con monitorización respiratoria y saturometría.',
        tone: 'warn'
      },

      // Respiratorio / Anafilaxia
      {
        cat: 'resp', name: 'Adrenalina IM — Anafilaxia (1:1.000 = 1 mg/mL)',
        formula: '0,01 mg/kg IM muslo anterolateral (máx 0,3 mg niño / 0,5 mg adol.)',
        val: `${round2(cap(kg * 0.01, kg >= 30 ? 0.5 : 0.3))} mg (${round2(cap(kg * 0.01, kg >= 30 ? 0.5 : 0.3))} mL) IM`,
        extra: 'Repetir c/5–15 min si no responde. 1ª línea absoluta — NO retrasar por antihistamínicos ni corticoides.',
        tone: 'err'
      },
      {
        cat: 'resp', name: 'Salbutamol — Crisis Obstructiva',
        formula: 'IDM 100 µg: 2–8 puff c/20 min × 3 · NBZ 5 mg/mL: 0,15 mg/kg (2,5–5 mg)',
        val: `IDM: ${kg < 20 ? '4–6' : '6–8'} puff · NBZ: ${round1(Math.max(2.5, cap(kg * 0.15, 5)))} mg`,
        extra: 'MINSAL HA: 2 puff c/10 min × 5 (1 h) con aerocámara. En crisis moderada-grave agregar Prednisona.',
        tone: 'pri'
      },
      {
        cat: 'resp', name: 'Prednisona (VO · Asma / SBO)',
        formula: '1–2 mg/kg/día en 1 toma (máx 40–60 mg/día) × 3–5 días',
        val: `${Math.round(cap(kg * 1, 40))} – ${Math.round(cap(kg * 2, 60))} mg/día VO`,
        extra: `Jbe 20 mg/5 mL (4 mg/mL): ${round1(cap(kg * 1, 40) / 4)}–${round1(cap(kg * 2, 60) / 4)} mL/d · Alt. EV si intolerancia: Hidrocortisona 5 mg/kg c/6h (máx 100 mg) o Metilprednisolona 1–2 mg/kg.`,
        tone: 'pri'
      },
      {
        cat: 'resp', name: 'Dexametasona — Laringitis / Crup',
        formula: '0,15–0,6 mg/kg dosis única VO/IM/EV (máx 10–16 mg)',
        val: `${round1(cap(kg * 0.15, 10))} – ${round1(cap(kg * 0.6, 16))} mg DU`,
        extra: 'UC/MINSAL: 0,15–0,3 mg/kg (leve-mod) hasta 0,6 mg/kg (grave). Inicio de efecto ~2–4 h.',
        tone: 'pri'
      },
      {
        cat: 'resp', name: 'Adrenalina NBZ — Laringitis Moderada-Grave',
        formula: 'Adrenalina corriente 1:1.000: 0,5 mL/kg (máx 5 mL = 5 amp.)',
        val: `${round1(cap(kg * 0.5, 5))} mL NBZ (+ SF hasta 4–5 mL)`,
        extra: 'Observar mínimo 3–4 h post-NBZ por efecto rebote. Siempre asociar Dexametasona.',
        tone: 'warn'
      },
      {
        cat: 'resp', name: 'Sulfato de Magnesio EV — Crisis Asmática Grave',
        formula: '40–50 mg/kg EV en 20 min (máx 2.000 mg)',
        val: `${Math.round(cap(kg * 40, 2000))} – ${Math.round(cap(kg * 50, 2000))} mg EV`,
        extra: 'Vigilar hipotensión y rubor durante la infusión.',
        tone: 'warn'
      },

      // Antibióticos UC / MINSAL
      {
        cat: 'atb', name: 'Amoxicilina VO — Alta Dosis (NAC / OMA)',
        formula: '80–90 mg/kg/día c/8–12 h (máx 3.000 mg/d) · Estándar: 50 mg/kg/d',
        val: `${Math.round(cap(kg * 85, 3000))} mg/día (${Math.round(cap(kg * 85, 3000) / 2)} mg c/12 h)`,
        extra: `Susp. 500 mg/5 mL: ${round1((cap(kg * 85, 3000) / 2) * 5 / 500)} mL c/12 h (o ${round1((cap(kg * 85, 3000) / 3) * 5 / 500)} mL c/8 h). Estándar 50 mg/kg/d = ${Math.round(cap(kg * 50, 1500))} mg/d.`,
        tone: 'pri'
      },
      {
        cat: 'atb', name: 'Cefadroxilo VO (ITU baja / Piel)',
        formula: '30–50 mg/kg/día c/12 h (máx 2.000 mg/d)',
        val: `${Math.round(cap(kg * 30, 1000))} – ${Math.round(cap(kg * 50, 2000))} mg/día`,
        extra: `En c/12 h: ${Math.round(cap(kg * 50, 2000) / 2)} mg c/12 h (Susp. 250 mg/5 mL: ${round1((cap(kg * 50, 2000) / 2) * 5 / 250)} mL).`,
        tone: 'pri'
      },
      {
        cat: 'atb', name: 'Cefotaxima EV (RN / Sepsis / MBA)',
        formula: '150–200 mg/kg/d c/6–8 h (MBA: 200–300 mg/kg/d · máx 12 g/d)',
        val: `${Math.round(cap(kg * 150, 8000) / 4)} – ${Math.round(cap(kg * 200, 12000) / 4)} mg c/6 h`,
        extra: 'Elección segura en <28 días / ictericia neonatal (NO desplaza bilirrubina ni precipita con calcio).',
        tone: 'ok'
      },
      {
        cat: 'atb', name: 'Ceftriaxona EV / IM (>28 días)',
        formula: '50–75 mg/kg/d c/24 h (máx 2 g) · MBA: 100 mg/kg/d c/12–24 h (máx 4 g)',
        val: isNeonate ? '🚫 CONTRAINDICADA <28 días' : `${Math.round(cap(kg * 75, 2000))} mg c/24 h (MBA: ${Math.round(cap(kg * 100, 4000))} mg/d)`,
        extra: isNeonate ? 'USAR CEFOTAXIMA: Ceftriaxona desplaza bilirrubina de albúmina (kernícterus) y precipita con calcio EV.' : 'Meningococcemia / MBA: dosis inmediata sin retrasar por PL (NICE NG240 / UC).',
        tone: isNeonate ? 'err' : 'pri'
      },
      {
        cat: 'atb', name: 'Ampicilina EV (RN / Apendicitis / NAC hosp)',
        formula: '150–200 mg/kg/d c/6 h (MBA/Listeria: 300 mg/kg/d · máx 12 g/d)',
        val: `${Math.round(cap(kg * 200, 8000) / 4)} mg c/6 h (MBA: ${Math.round(cap(kg * 300, 12000) / 4)} mg c/6 h)`,
        extra: 'Cubre Listeria monocytogenes y Enterococcus en <1–3 meses.',
        tone: 'pri'
      },
      {
        cat: 'atb', name: 'Cloxacilina EV (SAMS / Osteoarticular / Piel)',
        formula: '150–200 mg/kg/d c/6 h (máx 8–12 g/d)',
        val: `${Math.round(cap(kg * 150, 8000) / 4)} – ${Math.round(cap(kg * 200, 12000) / 4)} mg c/6 h`,
        extra: '1ª línea en Chile para S. aureus meticilino-sensible (baja tasa SAMR comunitario vs EEUU).',
        tone: 'pri'
      },
      {
        cat: 'atb', name: 'Metronidazol EV / VO (Anaerobios / Peritonitis)',
        formula: '30 mg/kg/d c/8 h (máx 500 mg/dosis · 1.500 mg/d)',
        val: `${Math.round(cap(kg * 30 / 3, 500))} mg c/8 h`,
        extra: 'Combinado con Ceftriaxona o Ampicilina+Gentamicina en apendicitis perforada (UC p. 738).',
        tone: 'pri'
      },
      {
        cat: 'atb', name: 'Gentamicina EV (ITU / Sepsis / Apendicitis)',
        formula: '5–7,5 mg/kg/dosis c/24 h (máx 240–300 mg/d)',
        val: `${Math.round(cap(kg * 5, 240))} – ${Math.round(cap(kg * 7.5, 300))} mg c/24 h`,
        extra: 'Vigilar función renal (NINJA) y niveles si uso >48–72 h.',
        tone: 'warn'
      },
      {
        cat: 'atb', name: 'Azitromicina VO (Coqueluche / Atípicos)',
        formula: '10 mg/kg día 1 (máx 500 mg) → 5 mg/kg días 2–5 (<6 m Coqueluche: 10 mg/kg × 5 d)',
        val: `Día 1: ${Math.round(cap(kg * 10, 500))} mg · D2–5: ${Math.round(cap(kg * (m < 6 ? 10 : 5), m < 6 ? 500 : 250))} mg`,
        extra: 'En <1 mes vigilar riesgo leve de estenosis hipertrófica de píloro (aun así es 1ª línea en coqueluche).',
        tone: 'pri'
      },
      {
        cat: 'atb', name: 'Aciclovir EV — Encefalitis Herpética',
        formula: '<3 m: 60 mg/kg/d · 3 m–12 a: 45 mg/kg/d · >12 a: 30 mg/kg/d (c/8 h)',
        val: `${Math.round((kg * (m < 3 ? 60 : (m <= 144 ? 45 : 30))) / 3)} mg EV c/8 h`,
        extra: 'Infundir en 1 h con buena hidratación (nefrotoxicidad por cristales).',
        tone: 'warn'
      },

      // Neuro / Convulsión
      {
        cat: 'neuro', name: 'Midazolam — 1ª Línea Estatus Convulsivo (GES 22)',
        formula: 'EV: 0,1–0,2 mg/kg (máx 5 mg) · IM/IN/Bucal: 0,2 mg/kg (máx 10 mg)',
        val: `EV: ${round1(cap(kg * 0.1, 5))}–${round1(cap(kg * 0.2, 5))} mg · IM/IN: ${round1(cap(kg * 0.2, 10))} mg`,
        extra: 'Si no hay VVP en <2 min, usar IM o intranasal/bucal de inmediato. Repetir 1 vez a los 5 min.',
        tone: 'err'
      },
      {
        cat: 'neuro', name: 'Levetiracetam EV — 2ª Línea Estatus (ESETT)',
        formula: 'Carga 60 mg/kg EV en 10–15 min (máx 4.500 mg)',
        val: `${Math.round(cap(kg * 60, 4500))} mg EV carga`,
        extra: 'Equivalente en eficacia a Fenitoína y Valproato (ESETT) con mejor perfil hemodinámico.',
        tone: 'pri'
      },
      {
        cat: 'neuro', name: 'Fenitoína EV — 2ª Línea Estatus',
        formula: 'Carga 20 mg/kg EV lento ≤1 mg/kg/min (máx 1.500 mg)',
        val: `${Math.round(cap(kg * 20, 1500))} mg EV en ≥20 min`,
        extra: 'Diluir solo en SF 0,9% (precipita en glucosa). Monitor ECG y PA continuo.',
        tone: 'warn'
      },
      {
        cat: 'neuro', name: 'Suero Hipertónico 3% — HIC Aguda / Herniación',
        formula: '3–5 mL/kg EV en 10–20 min (máx 250 mL)',
        val: `${Math.round(cap(kg * 3, 250))} – ${Math.round(cap(kg * 5, 250))} mL de NaCl 3%`,
        extra: 'Preferido sobre Manitol en shock/hipovolemia y en edema cerebral de CAD. Elevar cabeza 30° línea media.',
        tone: 'err'
      },

      // Ambulatorio / Policlínico (Jarabes y Gotas en mL)
      {
        cat: 'amb', name: 'Amoxicilina-Clavulánico VO (14:1 · OMA falla / Sinusitis / Mordedura)',
        formula: '80–90 mg/kg/d de Amoxicilina c/12 h (máx 2.000–3.000 mg/d)',
        val: `${Math.round(cap(kg * 85, 2000) / 2)} mg c/12 h`,
        extra: `Susp. 400/57 mg/5 mL: ${round1((cap(kg * 85, 2000) / 2) * 5 / 400)} mL c/12 h · Susp. 800/57 mg/5 mL: ${round1((cap(kg * 85, 2000) / 2) * 5 / 800)} mL c/12 h. Ideal en síndrome conjuntivitis-otitis o falla a amoxicilina.`,
        tone: 'pri'
      },
      {
        cat: 'amb', name: 'Cefixima VO — ITU Febril Ambulatoria (>3 meses)',
        formula: '8 mg/kg/d c/24 h (máx 400 mg/d) · Día 1 opcional 16 mg/kg/d c/12 h',
        val: `${Math.round(cap(kg * 8, 400))} mg c/24 h`,
        extra: `Susp. 100 mg/5 mL: ${round1(cap(kg * 8, 400) * 5 / 100)} mL c/24 h (× 7–10 d). Recordar: en <3 meses SIEMPRE hospitalizar + ATB EV.`,
        tone: 'pri'
      },
      {
        cat: 'amb', name: 'Flucloxacilina VO — Impétigo Extenso / Celulitis SAMS Chile',
        formula: '50–100 mg/kg/d c/6–8 h (máx 2.000 mg/d)',
        val: `${Math.round(cap(kg * 50, 2000) / 3)} – ${Math.round(cap(kg * 100, 2000) / 3)} mg c/8 h`,
        extra: `Susp. 250 mg/5 mL: ${round1((cap(kg * 50, 2000) / 3) * 5 / 250)}–${round1((cap(kg * 100, 2000) / 3) * 5 / 250)} mL c/8 h (1 h antes de comidas). Alt. Cefadroxilo 30–50 mg/kg/d c/12 h.`,
        tone: 'pri'
      },
      {
        cat: 'amb', name: 'Penicilina Benzatina IM — Faringoamigdalitis SGA',
        formula: '<27 kg: 600.000 UI IM DU · ≥27 kg: 1.200.000 UI IM DU',
        val: kg < 27 ? '600.000 UI IM dosis única' : '1.200.000 UI IM dosis única',
        extra: `Alternativa VO 1ª línea: Amoxicilina 50 mg/kg/d en 1 toma diaria (${Math.round(cap(kg * 50, 1000))} mg c/24 h × 10 d, máx 1.000 mg/d).`,
        tone: 'ok'
      },
      {
        cat: 'amb', name: 'Cetirizina VO — Urticaria Aguda / Rinitis Alérgica',
        formula: '6 m–2 a: 2,5 mg/d · 2–5 a: 2,5–5 mg/d · ≥6 a: 5–10 mg/d',
        val: m < 6 ? '⚠️ Evaluar <6 m' : (m < 24 ? '2,5 mg c/24 h' : (m < 72 ? '2,5–5 mg c/24 h' : '5–10 mg c/24 h')),
        extra: 'Jbe 5 mg/5 mL (1 mg/mL) o Gotas 10 mg/mL (20 gts = 10 mg → 5 gts = 2,5 mg). H1 2ª gen sin corticoides en urticaria simple.',
        tone: 'pri'
      },
      {
        cat: 'amb', name: 'Hierro Elemental VO — Profilaxis & Anemia Ferropriva',
        formula: 'Profilaxis (4–12 m): 1 mg/kg/d (RNPT 2) · Anemia: 3–5 mg/kg/d (máx 150 mg)',
        val: `Prof: ${round1(cap(kg * 1, 15))} mg/d · Anemia: ${Math.round(cap(kg * 3, 150))}–${Math.round(cap(kg * 5, 150))} mg/d`,
        extra: `Sulfato ferroso gotas (25 mg Fe/mL ≈ 1,25 mg/gota): Anemia ${Math.round(cap(kg * 3, 150) / 1.25)}–${Math.round(cap(kg * 5, 150) / 1.25)} gts/d. Tratar 3–6 m (reponer ferritina); alejar de leche.`,
        tone: 'ok'
      },
      {
        cat: 'amb', name: 'PEG 3350 sin electrolitos — Constipación (ESPGHAN 2026)',
        formula: 'Mantención: 0,4–0,8 g/kg/d · Desimpactación: 1–1,5 g/kg/d × 3–6 d',
        val: `Mant: ${round1(cap(kg * 0.4, 17))}–${round1(cap(kg * 0.8, 17))} g/d · Desimp: ${round1(cap(kg * 1, 34))}–${round1(cap(kg * 1.5, 51))} g/d`,
        extra: 'Disolver en agua o jugo (1 sobre adulto = 17 g; sobre pediátrico = 8,5 g). 1ª línea absoluta; mantener meses tras regularizar.',
        tone: 'pri'
      },
      {
        cat: 'amb', name: 'Permetrina 5% / Vaselina Azufrada 6% — Escabiosis (MINSAL 3-4-3)',
        formula: '<2 meses o embarazo: Vaselina azufrada 6% · ≥2 meses: Permetrina 5%',
        val: m < 2 ? '⚠️ Vaselina azufrada 6% (3-4-3)' : 'Permetrina 5% crema (esquema 3-4-3)',
        extra: 'Aplicar 3 noches seguidas → descansar 4 días → repetir 3 noches. Tratar simultáneamente a TODOS los contactos estrechos + lavar ropa >60 °C o bolsa cerrada 72 h.',
        tone: m < 2 ? 'warn' : 'ok'
      },
      {
        cat: 'amb', name: 'Mebendazol VO — Oxiuriasis (Enterobius vermicularis)',
        formula: '≥2 años: 100 mg VO dosis única y repetir a los 14 días',
        val: m < 24 ? '⚠️ <2 años: higiene estricta / evaluar pediatra' : '100 mg VO DU + repetir día 14',
        extra: 'Tratar a TODO el grupo familiar el mismo día + lavado de sábanas/pijamas y uñas cortas. Diagnóstico: Test de Graham (cinta adhesiva matinal × 3 d).',
        tone: 'pri'
      },
      {
        cat: 'amb', name: 'Vitamina D3 (Colecalciferol) — Profilaxis MINSAL',
        formula: '400 UI/día VO desde 1 mes hasta 12 meses (600 UI si >1 a con FR)',
        val: m <= 12 ? '400 UI/día VO' : '600 UI/día si déficit/FR',
        extra: 'Indicar a todos los lactantes <1 año independiente de lactancia materna o fórmula (verificar concentración UI/gota según marca).',
        tone: 'ok'
      },
      {
        cat: 'amb', name: 'Nirsevimab IM — Inmunización Universal VRS Chile (NIRSE-CL)',
        formula: '<5 kg: 50 mg IM DU · ≥5 kg: 100 mg IM DU (2ª temporada riesgo: 200 mg)',
        val: m > 24 ? 'Solo <24 m en campaña VRS' : (kg < 5 ? '50 mg IM dosis única' : '100 mg IM dosis única'),
        extra: 'Anticuerpo monoclonal de vida media larga gratuito en campaña VRS Chile (RN en maternidad + lactantes nacidos desde oct previo). Compatible con vacunas PNI.',
        tone: 'ok'
      }
    ];
    return items;
  }

  function renderFluidos() {
    const kg = state.kg;
    const y = ageYears();
    const hs = calcHollidaySegar(kg);
    const bolo20 = Math.round(cap(kg * 20, 1000));
    const bolo10 = Math.round(cap(kg * 10, 500));
    const sroMin = Math.round(kg * 50);
    const sroMax = Math.round(kg * 100);

    // Parkland & Garcés
    const parklandTotal = Math.round(4 * kg * state.scq);
    const first8 = Math.round(parklandTotal / 2);
    const remHrs = Math.max(1, 8 - state.hrsSinceBurn);
    const rateFirst8 = Math.round(first8 / remHrs);
    const rateNext16 = Math.round((parklandTotal - first8) / 16);

    const edadG = Math.min(20, Math.max(0, Math.floor(y)));
    const garcesBase = (40 - edadG) + (state.burnA * 1) + (state.burnAB * 2) + (state.burnB * 3);
    const garces = y < 2 ? garcesBase + 20 : garcesBase;
    const garcesCat = garces > 100 ? 'CRÍTICO (>100)' : (garces >= 71 ? 'GRAVE (71–100)' : (garces >= 41 ? 'MODERADO (41–70)' : 'LEVE (≤40)'));
    const isGes55 = garces > 70 || (y < 2 && (state.burnAB + state.burnB) >= 10);

    return `
      <div class="card stack-sm">
        <div class="row-between">
          <div class="sec-title" style="margin:0;">💧 Mantención Holliday-Segar + Bolos (${kg} kg)</div>
          ${fichaLinkBtn('HOSP-08', 'Deshidratación')}
        </div>
        <div class="grid-4">
          <div class="stat-tile">
            <div class="txt-xs txt-muted">Mantención / 24 h</div>
            <div class="stat-val txt-pri">${hs.mlDay} mL/d</div>
            <div class="txt-xs txt-muted">${hs.capped ? 'Tope 2.400 mL' : 'Holliday-Segar'}</div>
          </div>
          <div class="stat-tile">
            <div class="txt-xs txt-muted">Bomba BIC</div>
            <div class="stat-val txt-pri">${hs.mlHr} mL/h</div>
            <div class="txt-xs txt-muted">Solución isotónica</div>
          </div>
          <div class="stat-tile">
            <div class="txt-xs txt-muted">Bolo Shock (20 mL/kg)</div>
            <div class="stat-val txt-err">${bolo20} mL</div>
            <div class="txt-xs txt-muted">SF 0,9% o RL rápido</div>
          </div>
          <div class="stat-tile">
            <div class="txt-xs txt-muted">Bolo Cauto (10 mL/kg)</div>
            <div class="stat-val txt-warn">${bolo10} mL</div>
            <div class="txt-xs txt-muted">Cardiopatía / CAD</div>
          </div>
        </div>
        <div class="box-tint tint-pri txt-xs">
          <strong>AAP 2018 / UC:</strong> Mantención EV con <strong>solución isotónica</strong> (SG 5% en SF 0,9% + KCl 20 mEq/L solo tras verificar diuresis). <strong>Plan B Deshidratación moderada (SRO 4 h):</strong> <strong>${sroMin}–${sroMax} mL</strong> (${Math.round(sroMin / 16)}–${Math.round(sroMax / 16)} mL c/15 min).
        </div>
      </div>

      <div class="card stack-sm">
        <div class="row-between">
          <div class="sec-title" style="margin:0;">🔥 Quemados — Parkland + Índice de Garcés (GES N° 55)</div>
          ${fichaLinkBtn('HOSP-20', 'Quemaduras')}
        </div>
        <div class="grid-4">
          <div><label class="field-lbl">% SCQ (Parkland)</label><input type="number" id="bScq" min="1" max="100" value="${state.scq}" /></div>
          <div><label class="field-lbl">Horas desde T₀</label><input type="number" id="bHrs" min="0" max="7" step="0.5" value="${state.hrsSinceBurn}" /></div>
          <div><label class="field-lbl">% Tipo A (×1)</label><input type="number" id="bA" min="0" max="100" value="${state.burnA}" /></div>
          <div><label class="field-lbl">% AB (×2) / B (×3)</label>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;">
              <input type="number" id="bAB" min="0" max="100" value="${state.burnAB}" title="% Tipo AB" />
              <input type="number" id="bB" min="0" max="100" value="${state.burnB}" title="% Tipo B" />
            </div>
          </div>
        </div>
        <div class="grid-4">
          <div class="stat-tile">
            <div class="txt-xs txt-muted">Parkland 24 h</div>
            <div class="stat-val txt-pri">${parklandTotal} mL</div>
            <div class="txt-xs txt-muted">Ringer Lactato</div>
          </div>
          <div class="stat-tile">
            <div class="txt-xs txt-muted">1ª mitad (${remHrs} h rest.)</div>
            <div class="stat-val txt-err">${rateFirst8} mL/h</div>
            <div class="txt-xs txt-muted">${first8} mL desde T₀</div>
          </div>
          <div class="stat-tile">
            <div class="txt-xs txt-muted">Siguientes 16 h</div>
            <div class="stat-val txt-warn">${rateNext16} mL/h</div>
            <div class="txt-xs txt-muted">Meta diuresis ≥1 mL/kg/h</div>
          </div>
          <div class="stat-tile">
            <div class="txt-xs txt-muted">Índice Garcés ${y < 2 ? '(<2a +20)' : ''}</div>
            <div class="stat-val ${garces > 70 ? 'txt-err' : (garces > 40 ? 'txt-warn' : 'txt-ok')}">${garces}</div>
            <div class="txt-xs txt-muted">${garcesCat}</div>
          </div>
        </div>
        <div class="box-tint ${isGes55 ? 'tint-err' : 'tint-ok'} txt-xs">
          ${isGes55
            ? '<strong>🚨 GRAN QUEMADO GES N° 55:</strong> Garcés >70 (o <2 años con ≥10% AB/B) → estabilizar ABC, analgesia EV, Ringer Lactato y derivar a Centro de Referencia Gran Quemado. Recordar agregar mantención glucosada en <20–30 kg.'
            : '<strong>ℹ️ Revisar criterios GES N° 55 independientes del Garcés:</strong> quemadura vía aérea, eléctrica alta tensión, politrauma/TEC asociado o zonas especiales (cara, manos, pies, genitales, pliegues).'}
        </div>
      </div>
    `;
  }

  function renderDosis() {
    const kg = state.kg;
    const m = ageMonths();
    const all = buildDoses(kg, m);
    const q = state.doseFilter.trim().toLowerCase();
    const filtered = all.filter(d => {
      if (state.doseCat !== 'all' && d.cat !== state.doseCat) return false;
      if (q && !(d.name.toLowerCase().includes(q) || d.formula.toLowerCase().includes(q) || d.extra.toLowerCase().includes(q))) return false;
      return true;
    });

    return `
      <div class="card stack-sm">
        <div class="row-between">
          <div class="sec-title" style="margin:0;">💊 Dosis Calculadas para ${kg} kg (${state.ageVal} ${state.ageUnit === 'months' ? 'meses' : 'años'})</div>
        </div>
        <input type="search" id="doseSearch" class="search-box" style="padding:8px 11px;font-size:14px;" placeholder="Filtrar fármaco (ej. amoxi, ceftriaxona, adrenalina, midazolam)..." value="${state.doseFilter.replace(/"/g, '&quot;')}" />
        <div class="chip-strip" style="margin-bottom:0;">
          <button type="button" class="chip ${state.doseCat === 'all' ? 'active' : ''}" data-dcat="all">Todos (${all.length})</button>
          <button type="button" class="chip ${state.doseCat === 'amb' ? 'active' : ''}" data-dcat="amb">🩺 Ambulatorio</button>
          <button type="button" class="chip ${state.doseCat === 'analgesia' ? 'active' : ''}" data-dcat="analgesia">🌡️ Fiebre/Dolor</button>
          <button type="button" class="chip ${state.doseCat === 'resp' ? 'active' : ''}" data-dcat="resp">🫁 Resp/Anafilaxia</button>
          <button type="button" class="chip ${state.doseCat === 'atb' ? 'active' : ''}" data-dcat="atb">🦠 Antibióticos</button>
          <button type="button" class="chip ${state.doseCat === 'neuro' ? 'active' : ''}" data-dcat="neuro">⚡ Convulsión/HIC</button>
        </div>
      </div>
      <div class="stack-sm">
        ${filtered.map(d => `
          <div class="dose-row" style="${d.tone === 'err' ? 'border-color:var(--tint-error-bd);' : ''}">
            <div class="dose-head">
              <span class="dose-name">${d.name}</span>
              <span class="dose-calc ${d.tone === 'err' ? 'txt-err' : (d.tone === 'warn' ? 'txt-warn' : '')}">${d.val}</span>
            </div>
            <div class="txt-xs txt-muted">${d.formula}</div>
            <div class="txt-xs">${d.extra}</div>
          </div>
        `).join('')}
      </div>
    `;
  }

  function renderPals() {
    const kg = state.kg;
    const y = ageYears();
    const m = ageMonths();
    const vr = vitalRanges();

    const epiMg = round2(cap(kg * 0.01, 1));
    const epiMl = round1(cap(kg * 0.1, 10));
    const defib1 = Math.round(cap(kg * 2, 200));
    const defib2 = Math.round(cap(kg * 4, 200));
    const defibMax = Math.round(cap(kg * 10, 200));
    const cv1 = Math.round(cap(kg * 0.5, 50));
    const cv2 = Math.round(cap(kg * 2, 200));
    const amio = Math.round(cap(kg * 5, 300));
    const aden1 = round1(cap(kg * 0.1, 6));
    const aden2 = round1(cap(kg * 0.2, 12));
    const sg10Min = Math.round(cap(kg * 2, 100));
    const sg10Max = Math.round(cap(kg * 5, 250));

    let tetCuff = 3.5;
    if (m < 1) tetCuff = kg < 2 ? 2.5 : 3.0;
    else if (m < 12) tetCuff = 3.5;
    else tetCuff = Math.min(8.0, Math.round(((y / 4) + 3.5) * 2) / 2);
    const tetDepth = round1(tetCuff * 3);

    return `
      <div class="box-tint tint-err stack-sm">
        <div class="row-between">
          <div class="sec-title txt-err" style="margin:0;">🚨 Tarjeta PALS 2025 — ${kg} kg (${vr.label})</div>
          ${fichaLinkBtn('HOSP-17', 'PCR PALS')}
        </div>
        <div class="grid-4">
          <div class="stat-tile">
            <div class="txt-xs txt-muted">Adrenalina EV/IO (1:10.000)</div>
            <div class="stat-val txt-err">${epiMl} mL</div>
            <div class="txt-xs txt-muted">${epiMg} mg c/3–5 min</div>
          </div>
          <div class="stat-tile">
            <div class="txt-xs txt-muted">Desfibrilación (FV/TVsp)</div>
            <div class="stat-val txt-err">${defib1} J → ${defib2} J</div>
            <div class="txt-xs txt-muted">Luego hasta ${defibMax} J</div>
          </div>
          <div class="stat-tile">
            <div class="txt-xs txt-muted">Tubo ET (con cuff)</div>
            <div class="stat-val txt-pri">${tetCuff} mm</div>
            <div class="txt-xs txt-muted">Profundidad: ${tetDepth} cm</div>
          </div>
          <div class="stat-tile">
            <div class="txt-xs txt-muted">PAS Mínima (p5)</div>
            <div class="stat-val txt-warn">≥ ${vr.sbpMin} mmHg</div>
            <div class="txt-xs txt-muted">FC ${vr.hr} · FR ${vr.rr}</div>
          </div>
        </div>
      </div>

      <div class="card stack-sm">
        <div class="sec-title" style="margin:0;">⚡ Fármacos Críticos PALS 2025 (${kg} kg)</div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Intervención</th><th>Dosis Calculada</th><th>Nota Clave</th></tr></thead>
            <tbody>
              <tr><td><strong>Amiodarona EV/IO</strong></td><td class="mono fw-bold txt-pri">${amio} mg</td><td>5 mg/kg (máx 300 mg) en FV/TV refractaria (hasta 3 dosis)</td></tr>
              <tr><td><strong>Cardioversión sinc.</strong></td><td class="mono fw-bold txt-pri">${cv1}–${Math.round(cap(kg * 1, 100))} J → ${cv2} J</td><td>0,5–1 J/kg → 2 J/kg en taquiarritmia inestable</td></tr>
              <tr><td><strong>Adenosina EV rápida</strong></td><td class="mono fw-bold txt-pri">${aden1} mg → ${aden2} mg</td><td>0,1 mg/kg (máx 6) → 0,2 mg/kg (máx 12) + bolo SF rápido</td></tr>
              <tr><td><strong>Hipoglicemia (SG 10%)</strong></td><td class="mono fw-bold txt-pri">${sg10Min}–${sg10Max} mL</td><td>2–5 mL/kg (RN: 2 mL/kg = ${Math.round(kg * 2)} mL)</td></tr>
              <tr><td><strong>Atropina (Bradicardia vagal)</strong></td><td class="mono fw-bold txt-pri">${round2(cap(kg * 0.02, 0.5))} mg</td><td>0,02 mg/kg (máx 0,5 mg niño / 1 mg adol.)</td></tr>
              <tr><td><strong>RCP Calidad (PALS 2025)</strong></td><td class="mono fw-bold">15:2 (2 rean.) / 30:2 (1)</td><td>100–120/min · Con TET: 1 vent c/2–3 s (20–30/min)</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderScores() {
    const scoreTabs = `
      <div class="chip-strip">
        <button type="button" class="chip ${state.activeScore === 'tal' ? 'active' : ''}" data-sc="tal">🫁 Tal (MINSAL)</button>
        <button type="button" class="chip ${state.activeScore === 'westley' ? 'active' : ''}" data-sc="westley">🗣️ Westley (Crup)</button>
        <button type="button" class="chip ${state.activeScore === 'pecarn' ? 'active' : ''}" data-sc="pecarn">🧠 PECARN (TEC)</button>
        <button type="button" class="chip ${state.activeScore === 'gcs' ? 'active' : ''}" data-sc="gcs">👁️ Glasgow Ped</button>
        <button type="button" class="chip ${state.activeScore === 'kocher' ? 'active' : ''}" data-sc="kocher">🦴 Kocher/Caird</button>
      </div>
    `;

    let body = '';
    if (state.activeScore === 'tal') {
      const tot = state.talFr + state.talSib + state.talCia + state.talRet;
      const sev = tot >= 9 ? 'SEVERO (9–12)' : (tot >= 6 ? 'MODERADO (6–8)' : 'LEVE (≤5)');
      const tone = tot >= 9 ? 'tint-err' : (tot >= 6 ? 'tint-warn' : 'tint-ok');
      const plan = tot >= 9
        ? 'O₂ para SatO₂ ≥93–94% + Salbutamol (2 puff c/10 min o NBZ) + Corticoide sistémico (Prednisona 1–2 mg/kg) + Hospitalizar / Derivar a Urgencia.'
        : (tot >= 6
          ? 'Hospitalización Abreviada (MINSAL): Salbutamol 2 puff c/10 min × 5 (1ª hora) + evaluar Prednisona 1–2 mg/kg. Reevaluar a la 1ª y 2ª hora (si sigue ≥6 → hospitalizar).'
          : 'Manejo ambulatorio: Salbutamol 2 puff c/4–6 h con aerocámara + educación signos de alarma + control en 24 h.');
      const frOpts = state.talAge === 'lt6'
        ? ['<40 rpm (0)', '41–55 (1)', '56–70 (2)', '>70 (3)']
        : ['<30 rpm (0)', '31–45 (1)', '46–60 (2)', '>60 (3)'];
      body = `
        <div class="card stack-sm">
          <div class="row-between">
            <div class="sec-title" style="margin:0;">🫁 Score de Tal Modificado (MINSAL Chile)</div>
            ${fichaLinkBtn('HOSP-15', 'Crisis Obstructiva')}
          </div>
          <div class="seg">
            <button type="button" data-tal-age="lt6" class="${state.talAge === 'lt6' ? 'active' : ''}">&lt; 6 meses</button>
            <button type="button" data-tal-age="ge6" class="${state.talAge === 'ge6' ? 'active' : ''}">≥ 6 meses</button>
          </div>
          <div class="grid-2">
            <div><label class="field-lbl">Frecuencia Respiratoria</label><select id="scTalFr">${frOpts.map((t, i) => `<option value="${i}" ${state.talFr === i ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
            <div><label class="field-lbl">Sibilancias</label><select id="scTalSib">
              <option value="0" ${state.talSib === 0 ? 'selected' : ''}>No (0)</option>
              <option value="1" ${state.talSib === 1 ? 'selected' : ''}>Fin espiración c/fonendo (1)</option>
              <option value="2" ${state.talSib === 2 ? 'selected' : ''}>Insp. + Esp. c/fonendo (2)</option>
              <option value="3" ${state.talSib === 3 ? 'selected' : ''}>Audibles a distancia o tórax silente (3)</option>
            </select></div>
            <div><label class="field-lbl">Cianosis</label><select id="scTalCia">
              <option value="0" ${state.talCia === 0 ? 'selected' : ''}>No (0)</option>
              <option value="1" ${state.talCia === 1 ? 'selected' : ''}>Perioral al llorar (1)</option>
              <option value="2" ${state.talCia === 2 ? 'selected' : ''}>Perioral en reposo (2)</option>
              <option value="3" ${state.talCia === 3 ? 'selected' : ''}>Generalizada en reposo (3)</option>
            </select></div>
            <div><label class="field-lbl">Retracción</label><select id="scTalRet">
              <option value="0" ${state.talRet === 0 ? 'selected' : ''}>No (0)</option>
              <option value="1" ${state.talRet === 1 ? 'selected' : ''}>Subcostal (+) (1)</option>
              <option value="2" ${state.talRet === 2 ? 'selected' : ''}>Intercostal (++) (2)</option>
              <option value="3" ${state.talRet === 3 ? 'selected' : ''}>Supraclavicular / Universal (+++) (3)</option>
            </select></div>
          </div>
          <div class="box-tint ${tone} stack-sm">
            <div class="row-between"><strong>Tal: ${tot} / 12</strong><span class="badge ${tot >= 9 ? 'badge-err' : (tot >= 6 ? 'badge-warn' : 'badge-ok')}">${sev}</span></div>
            <div class="txt-xs">${plan}</div>
          </div>
        </div>
      `;
    } else if (state.activeScore === 'westley') {
      const tot = state.wEst + state.wTir + state.wAir + state.wCia + state.wCon;
      const sev = tot >= 8 ? 'GRAVE (≥8)' : (tot >= 3 ? 'MODERADO (3–7)' : 'LEVE (≤2)');
      const tone = tot >= 8 ? 'tint-err' : (tot >= 3 ? 'tint-warn' : 'tint-ok');
      const dex = round1(cap(state.kg * 0.6, 16));
      const dexLow = round1(cap(state.kg * 0.15, 10));
      const adr = round1(cap(state.kg * 0.5, 5));
      const plan = tot >= 8
        ? `O₂ + <strong>Adrenalina NBZ ${adr} mL</strong> (1:1.000) INMEDIATA + <strong>Dexametasona ${dex} mg</strong> (0,6 mg/kg) EV/IM + monitorización UCIP / vía aérea avanzada.`
        : (tot >= 3
          ? `<strong>Dexametasona ${dexLow}–${dex} mg</strong> VO/IM + <strong>Adrenalina NBZ ${adr} mL</strong> (1:1.000) si estridor en reposo/tiraje importante + observar 3–4 h post-NBZ.`
          : `<strong>Dexametasona ${dexLow} mg</strong> (0,15 mg/kg) VO dosis única + medidas de confort + signos de alarma.`);
      body = `
        <div class="card stack-sm">
          <div class="row-between">
            <div class="sec-title" style="margin:0;">🗣️ Score de Westley (Laringitis / Crup)</div>
            ${fichaLinkBtn('HOSP-16', 'OVAS / Crup')}
          </div>
          <div class="grid-2">
            <div><label class="field-lbl">Estridor Inspiratorio</label><select id="scWEst">
              <option value="0" ${state.wEst === 0 ? 'selected' : ''}>Ausente (0)</option>
              <option value="1" ${state.wEst === 1 ? 'selected' : ''}>Con agitación (1)</option>
              <option value="2" ${state.wEst === 2 ? 'selected' : ''}>En reposo (2)</option>
            </select></div>
            <div><label class="field-lbl">Tiraje</label><select id="scWTir">
              <option value="0" ${state.wTir === 0 ? 'selected' : ''}>Ausente (0)</option>
              <option value="1" ${state.wTir === 1 ? 'selected' : ''}>Leve (1)</option>
              <option value="2" ${state.wTir === 2 ? 'selected' : ''}>Moderado (2)</option>
              <option value="3" ${state.wTir === 3 ? 'selected' : ''}>Grave (3)</option>
            </select></div>
            <div><label class="field-lbl">Entrada de Aire</label><select id="scWAir">
              <option value="0" ${state.wAir === 0 ? 'selected' : ''}>Normal (0)</option>
              <option value="1" ${state.wAir === 1 ? 'selected' : ''}>Disminuida (1)</option>
              <option value="2" ${state.wAir === 2 ? 'selected' : ''}>Muy disminuida (2)</option>
            </select></div>
            <div><label class="field-lbl">Cianosis</label><select id="scWCia">
              <option value="0" ${state.wCia === 0 ? 'selected' : ''}>Ausente (0)</option>
              <option value="4" ${state.wCia === 4 ? 'selected' : ''}>Con agitación (4)</option>
              <option value="5" ${state.wCia === 5 ? 'selected' : ''}>En reposo (5)</option>
            </select></div>
            <div><label class="field-lbl">Conciencia</label><select id="scWCon">
              <option value="0" ${state.wCon === 0 ? 'selected' : ''}>Normal (0)</option>
              <option value="5" ${state.wCon === 5 ? 'selected' : ''}>Alterada / Desorientado (5)</option>
            </select></div>
          </div>
          <div class="box-tint ${tone} stack-sm">
            <div class="row-between"><strong>Westley: ${tot} / 17</strong><span class="badge ${tot >= 8 ? 'badge-err' : (tot >= 3 ? 'badge-warn' : 'badge-ok')}">${sev}</span></div>
            <div class="txt-xs">${plan}</div>
          </div>
        </div>
      `;
    } else if (state.activeScore === 'pecarn') {
      const anyHigh = state.pecHigh.gcs || state.pecHigh.mental || state.pecHigh.skull;
      const anyMod = state.pecAge === 'lt2'
        ? (state.pecMod.loc || state.pecMod.mech || state.pecMod.hem || state.pecMod.parent)
        : (state.pecMod.loc || state.pecMod.mech || state.pecMod.vom || state.pecMod.head);
      const tone = anyHigh ? 'tint-err' : (anyMod ? 'tint-warn' : 'tint-ok');
      const resTitle = anyHigh ? '🚨 ALTO RIESGO (~4,3% ciTBI) → TAC CEREBRO INMEDIATO'
        : (anyMod ? '⚠️ RIESGO INTERMEDIO (~0,9%) → Observación 4–6 h vs TAC'
          : '✅ MUY BAJO RIESGO (<0,05%) → NO SOLICITAR TAC');
      const resTxt = anyHigh
        ? 'Solicitar TAC cerebro sin contraste de inmediato + evaluación neuroquirúrgica si alteración (GES N° 49).'
        : (anyMod
          ? 'Preferir observación clínica 4–6 h (o TAC si múltiples factores, empeoramiento, <3 meses o preferencia clínica).'
          : 'Alta segura tras observación breve con pauta escrita de signos de alarma TEC.');
      body = `
        <div class="card stack-sm">
          <div class="row-between">
            <div class="sec-title" style="margin:0;">🧠 Regla PECARN — TEC Leve (GCS 14–15)</div>
            ${fichaLinkBtn('HOSP-24', 'TEC / GES 49')}
          </div>
          <div class="seg">
            <button type="button" data-pec-age="lt2" class="${state.pecAge === 'lt2' ? 'active' : ''}">&lt; 2 años</button>
            <button type="button" data-pec-age="ge2" class="${state.pecAge === 'ge2' ? 'active' : ''}">≥ 2 años</button>
          </div>
          <div class="txt-xs fw-bold txt-err">Criterios de Alto Riesgo:</div>
          <div class="stack-sm">
            <label class="check-item"><input type="checkbox" data-ph="gcs" ${state.pecHigh.gcs ? 'checked' : ''} /> GCS = 14 (o ≤14)</label>
            <label class="check-item"><input type="checkbox" data-ph="mental" ${state.pecHigh.mental ? 'checked' : ''} /> Alteración estado mental (agitación, somnolencia, preguntas repetitivas, respuesta lenta)</label>
            <label class="check-item"><input type="checkbox" data-ph="skull" ${state.pecHigh.skull ? 'checked' : ''} /> ${state.pecAge === 'lt2' ? 'Fractura de cráneo palpable' : 'Signos de fractura de base de cráneo (ojos mapache, Battle, hemotímpano, licuorrea)'}</label>
          </div>
          <div class="txt-xs fw-bold txt-warn" style="margin-top:4px;">Criterios de Riesgo Intermedio:</div>
          <div class="stack-sm">
            <label class="check-item"><input type="checkbox" data-pm="loc" ${state.pecMod.loc ? 'checked' : ''} /> ${state.pecAge === 'lt2' ? 'Pérdida de conciencia ≥ 5 segundos' : 'Cualquier pérdida de conciencia'}</label>
            <label class="check-item"><input type="checkbox" data-pm="mech" ${state.pecMod.mech ? 'checked' : ''} /> Mecanismo severo (accidente auto con eyección/muerte/volcamiento, atropello sin casco, caída >${state.pecAge === 'lt2' ? '0,9 m' : '1,5 m'}, golpe alta energía)</label>
            ${state.pecAge === 'lt2' ? `
              <label class="check-item"><input type="checkbox" data-pm="hem" ${state.pecMod.hem ? 'checked' : ''} /> Hematoma en cuero cabelludo NO frontal (occipital, parietal o temporal)</label>
              <label class="check-item"><input type="checkbox" data-pm="parent" ${state.pecMod.parent ? 'checked' : ''} /> No actúa normal según los padres</label>
            ` : `
              <label class="check-item"><input type="checkbox" data-pm="vom" ${state.pecMod.vom ? 'checked' : ''} /> Historia de vómitos</label>
              <label class="check-item"><input type="checkbox" data-pm="head" ${state.pecMod.head ? 'checked' : ''} /> Cefalea severa</label>
            `}
          </div>
          <div class="box-tint ${tone} stack-sm">
            <div class="fw-bold txt-sm">${resTitle}</div>
            <div class="txt-xs">${resTxt}</div>
          </div>
        </div>
      `;
    } else if (state.activeScore === 'gcs') {
      const tot = state.gcsE + state.gcsV + state.gcsM;
      const tone = tot <= 8 ? 'tint-err' : (tot <= 12 ? 'tint-warn' : 'tint-ok');
      const vOpts = state.gcsAge === 'lt2'
        ? [[5, 'Balbucea / sonríe / sigue (5)'], [4, 'Llanto consolable (4)'], [3, 'Llanto inconsolable / irritable (3)'], [2, 'Gemido al dolor (2)'], [1, 'Sin respuesta (1)']]
        : [[5, 'Orientado / conversa (5)'], [4, 'Confuso (4)'], [3, 'Palabras inapropiadas (3)'], [2, 'Sonidos incomprensibles (2)'], [1, 'Sin respuesta (1)']];
      body = `
        <div class="card stack-sm">
          <div class="row-between">
            <div class="sec-title" style="margin:0;">👁️ Escala de Coma de Glasgow Pediátrica</div>
            ${fichaLinkBtn('HOSP-27', 'Compromiso Conciencia')}
          </div>
          <div class="seg">
            <button type="button" data-gcs-age="lt2" class="${state.gcsAge === 'lt2' ? 'active' : ''}">&lt; 2 años</button>
            <button type="button" data-gcs-age="ge2" class="${state.gcsAge === 'ge2' ? 'active' : ''}">≥ 2 años</button>
          </div>
          <div class="grid-3">
            <div><label class="field-lbl">Ocular (1–4)</label><select id="scGcsE">
              <option value="4" ${state.gcsE === 4 ? 'selected' : ''}>Espontánea (4)</option>
              <option value="3" ${state.gcsE === 3 ? 'selected' : ''}>Al estímulo verbal (3)</option>
              <option value="2" ${state.gcsE === 2 ? 'selected' : ''}>Al dolor (2)</option>
              <option value="1" ${state.gcsE === 1 ? 'selected' : ''}>Ninguna (1)</option>
            </select></div>
            <div><label class="field-lbl">Verbal (1–5)</label><select id="scGcsV">
              ${vOpts.map(([v, t]) => `<option value="${v}" ${state.gcsV === v ? 'selected' : ''}>${t}</option>`).join('')}
            </select></div>
            <div><label class="field-lbl">Motora (1–6)</label><select id="scGcsM">
              <option value="6" ${state.gcsM === 6 ? 'selected' : ''}>Obedece / mov. espont. normal (6)</option>
              <option value="5" ${state.gcsM === 5 ? 'selected' : ''}>Localiza el dolor (5)</option>
              <option value="4" ${state.gcsM === 4 ? 'selected' : ''}>Retira al dolor (4)</option>
              <option value="3" ${state.gcsM === 3 ? 'selected' : ''}>Flexión anormal / decorticación (3)</option>
              <option value="2" ${state.gcsM === 2 ? 'selected' : ''}>Extensión / descerebración (2)</option>
              <option value="1" ${state.gcsM === 1 ? 'selected' : ''}>Ninguna (1)</option>
            </select></div>
          </div>
          <div class="box-tint ${tone} stack-sm">
            <div class="row-between"><strong>Glasgow: ${tot} / 15 (O${state.gcsE} V${state.gcsV} M${state.gcsM})</strong><span class="badge ${tot <= 8 ? 'badge-err' : (tot <= 12 ? 'badge-warn' : 'badge-ok')}">${tot <= 8 ? 'GRAVE (≤8)' : (tot <= 12 ? 'MODERADO (9–12)' : 'LEVE (13–15)')}</span></div>
            <div class="txt-xs">${tot <= 8 ? '🚨 GCS ≤8: Proteger vía aérea (intubación) + neuroprotección + activar GES N° 49 si TEC.' : (tot <= 12 ? '⚠️ Compromiso moderado: ABC + HGT inmediato + monitorización continua + imágenes.' : 'Reevaluar seriadamente y descartar causas reversibles (HGT, tóxicos, postictal).')}</div>
          </div>
        </div>
      `;
    } else if (state.activeScore === 'kocher') {
      const k4 = (state.kocher.fever ? 1 : 0) + (state.kocher.nwb ? 1 : 0) + (state.kocher.vhs ? 1 : 0) + (state.kocher.wbc ? 1 : 0);
      const k5 = k4 + (state.kocher.crp ? 1 : 0);
      const probs = ['< 0,2%', '~3%', '~40%', '~93%', '~99,6%'];
      const tone = k5 >= 3 ? 'tint-err' : (k5 >= 2 ? 'tint-warn' : 'tint-ok');
      body = `
        <div class="card stack-sm">
          <div class="row-between">
            <div class="sec-title" style="margin:0;">🦴 Criterios de Kocher + Caird (Artritis Séptica Cadera)</div>
            ${fichaLinkBtn('HOSP-33', 'Osteoarticulares')}
          </div>
          <div class="stack-sm">
            <label class="check-item"><input type="checkbox" data-kc="fever" ${state.kocher.fever ? 'checked' : ''} /> Fiebre &gt; 38,5 °C</label>
            <label class="check-item"><input type="checkbox" data-kc="nwb" ${state.kocher.nwb ? 'checked' : ''} /> Rechazo a apoyar carga (cojera / impotencia funcional)</label>
            <label class="check-item"><input type="checkbox" data-kc="vhs" ${state.kocher.vhs ? 'checked' : ''} /> VHS &gt; 40 mm/h</label>
            <label class="check-item"><input type="checkbox" data-kc="wbc" ${state.kocher.wbc ? 'checked' : ''} /> Leucocitos &gt; 12.000 /mm³</label>
            <label class="check-item"><input type="checkbox" data-kc="crp" ${state.kocher.crp ? 'checked' : ''} /> <strong>Caird:</strong> PCR &gt; 20 mg/L (2 mg/dL)</label>
          </div>
          <div class="box-tint ${tone} stack-sm">
            <div class="row-between"><strong>Kocher: ${k4}/4 · Con Caird: ${k5}/5</strong><span class="badge ${k5 >= 3 ? 'badge-err' : (k5 >= 2 ? 'badge-warn' : 'badge-ok')}">Prob. artritis séptica: ${probs[k4]}</span></div>
            <div class="txt-xs"><strong>Conducta:</strong> ${k5 >= 3 ? '🚨 Alta probabilidad → Eco cadera + artrocentesis/aseo quirúrgico urgente + hemocultivos + ATB EV (Cloxacilina / Cefazolina).' : (k5 === 2 ? '⚠️ Probabilidad intermedia → Ecografía de cadera y evaluación traumatológica.' : 'Baja probabilidad (considerar sinovitis transitoria).')} <em>Ojo en 6–48 meses: Kingella kingae suele cursar con fiebre baja y PCR/GB casi normales.</em></div>
          </div>
        </div>
      `;
    }

    return scoreTabs + body;
  }

  // =========================================================================
  // TAB 5: CONTROL SANO NT 218 & CALENDARIO PNI CHILE 2026
  // =========================================================================
  const CONTROL_SANO_DATA = [
    { key: 'rn', maxM: 0.9, label: 'Recién Nacido (0–28 d)', vacs: 'BCG (si ≥2.000 g) + Hepatitis B (1ª dosis) + Nirsevimab VRS en maternidad (temporada)',
      screen: 'EMP RN Ampliado (NT 251: 2→26 patologías, ≥40 h vida) · OEA/PEAT-A hipoacusia · Oximetría pre/postductal · Rojo pupilar 50 cm · Ortolani/Barlow · Evaluar ictericia y baja de peso (<10%)',
      supl: 'LME a libre demanda · Vit K IM 1 mg al nacer · Iniciar Vit D 400 UI/d al mes · Sueño supino seguro en superficie firme',
      dsm: 'Fija mirada breve, reacciona a sonidos, reflejos arcaicos simétricos (Moro, succión, prensión). Red flag: hipotonía marcada, asimetría, ictericia <24 h o >14 d (pedir BD!).',
      ficha: 'AMB-33' },
    { key: '1m', maxM: 1.9, label: '1 Mes', vacs: 'Verificar BCG/VHB al día · Nirsevimab si nació en temporada y no recibió en maternidad',
      screen: 'Rojo pupilar · Ortolani/Barlow · Score de Riesgo de Morir por Neumonía (IRA) · Evaluar técnica LM y curva peso (+20–30 g/d)',
      supl: 'Iniciar Vitamina D3 400 UI/d VO (hasta 12 m) · LME exclusiva',
      dsm: 'Sonrisa social incipiente (4–6 sem), levanta mentón en prono, sigue objetos a línea media. Red flag: ausencia de rojo pupilar, ictericia >14–21 d (descartar atresia vía biliar!).',
      ficha: 'AMB-33' },
    { key: '2m', maxM: 3.5, label: '2–3 Meses', vacs: '2 m: Hexavalente (1ª) + PCV20 (1ª · hito sept 2026) + MenB (1ª · considerar paracetamol si fiebre) · Extra-PNI: Rotavirus (1ª)',
      screen: '2 m: Escala Edimburgo (depresión postparto materna) · Ortolani/Barlow · 3 m: Rx pelvis AP universal DDC (GES N° 65) o Eco 6–8 sem si FR mayor (podálica, AF 1er grado)',
      supl: 'Vit D 400 UI/d · Si RNPT <37 s: iniciar Hierro 2 mg/kg/d desde 2 m · LME exclusiva',
      dsm: '2 m: sonrisa social franca, gorjeo, sostén cefálico parcial. 3 m: manos a línea media, afirma cabeza. Red flag: no sonríe a los 3 m, no fija mirada, abducción caderas <60°.',
      ficha: 'AMB-33' },
    { key: '4m', maxM: 5.5, label: '4–5 Meses', vacs: '4 m: Hexavalente (2ª) + PCV20 (2ª) + MenB (2ª) · Extra-PNI: Rotavirus (2ª)',
      screen: 'Pauta Breve DSM (4 m) · Revisar resultado Rx pelvis 3 m (GES 65: ángulo acetabular <30°, arco Shenton) · Rojo pupilar + Hirschberg',
      supl: 'Vit D 400 UI/d · RNT LME: iniciar Hierro profiláctico 1 mg/kg/d desde 4 m hasta 12 m (MINSAL)',
      dsm: 'Sostén cefálico completo, gira supino-lateral, toma objetos, ríe a carcajadas. Red flag: persistencia de puños cerrados, no sostiene cabeza, asimetría motora.',
      ficha: 'AMB-33' },
    { key: '6m', maxM: 7.9, label: '6–7 Meses', vacs: '6 m: Hexavalente (3ª) + PCV20 (SOLO prematuros!) + Influenza anual (2 dosis sep. 4 sem el 1er año)',
      screen: 'Escala Edimburgo materna (2ª aplicación) · Rojo pupilar · Evaluar erupción dental (Programa CERO: cepillo + pasta 1.000–1.500 ppm tamaño grano arroz)',
      supl: 'Iniciar alimentación complementaria (papilla + agua, 0 azúcar/miel <1–2 a, introducir alérgenos sin retraso) · Mantener Vit D + Fe',
      dsm: 'Sedestación con apoyo (→ sin apoyo 7–8 m), transfiere objetos entre manos, balbuceo consonántico. Red flag: no se sienta a los 8–9 m, no gira, no busca sonido.',
      ficha: 'AMB-33' },
    { key: '8m', maxM: 11.9, label: '8–11 Meses', vacs: 'Influenza estacional si corresponde · Verificar esquema 2-4-6 m completo (prematuros por edad cronológica)',
      screen: '8 m: EEDP obligatorio (Evaluación Desarrollo Psicomotor) · Evaluar estado nutricional P/T (<5 a: +1 SP, +2 OB MINSAL) · Programa CERO',
      supl: '2ª comida desde 8 m + legumbres/pescado/huevo · Mantener Vit D 400 UI/d + Fe hasta 12 m · NUNCA miel <1 año (botulismo)',
      dsm: 'Sedestación firme, pinza fina (9–10 m), permanencia del objeto, bisílabos inespecíficos, angustia de separación. Red flag: no balbucea, no responde a su nombre.',
      ficha: 'AMB-33' },
    { key: '12m', maxM: 17.9, label: '12–17 Meses', vacs: '12 m: Tres Vírica SRP (1ª) + MenACWY (dosis única) + PCV20 (refuerzo) · Influenza anual',
      screen: '12 m: Pauta Breve DSM · Evaluar marcha y lenguaje · Programa CERO · Suspender mamadera nocturna',
      supl: 'Alimentación familiar saludable (0 azúcar <2 a) · Leche Purita Cereal / leche entera 2–3 tazas/d · Suspender Vit D/Fe profiláctico si dieta variada',
      dsm: 'Camina con/sin apoyo (12–15 m), 1–3 palabras con sentido, señala con índice para compartir interés (atención conjunta!). Red flag: NO señala a los 12–15 m, regresión (emergencia TEA/neuro!).',
      ficha: 'AMB-33' },
    { key: '18m', maxM: 23.9, label: '18–23 Meses', vacs: '18 m: Hexavalente (refuerzo) + Hepatitis A (dosis única) + Varicela (1ª) + MenB (refuerzo · cohorte ≥may 2023) · *Fiebre Amarilla solo Rapa Nui',
      screen: '18 m: EEDP obligatorio + Tamizaje TEA M-CHAT-R/F (16–30 m; ≥3 entrevista F, ≥8 deriva directo; descartar hipoacusia GES 77!) · Programa CERO',
      supl: 'Comida de la casa en horarios fijos · Sin pantallas (<2 a cero pantallas salvo videollamada)',
      dsm: 'Camina solo seguro, apila 2–3 cubos, ≥10–20 palabras, obedece órdenes simples, juego simbólico inicial. Red flag: <6 palabras o ausencia de atención conjunta/señalar.',
      ficha: 'AMB-92' },
    { key: '24m', maxM: 35.9, label: '2 Años (24–35 m)', vacs: 'Influenza anual · Puesta al día PNI si atrasos',
      screen: '24 m: Pauta Breve DSM + M-CHAT-R/F (2ª ventana AAP) · Control dental Programa CERO · Antropometría de pie (estatímetro desde ≥2 a, ±0,7 cm vs infantómetro)',
      supl: 'Leche semidescremada/descremada desde ≥2 a · Máx 1 h/d pantallas educativas acompañadas',
      dsm: 'Corre, patea pelota, frases de 2 palabras, ≥50 palabras, sigue órdenes de 2 pasos. Red flag: no junta 2 palabras a los 24 m → descartar hipoacusia (GES 77) y TEA!',
      ficha: 'AMB-34' },
    { key: '36m', maxM: 47.9, label: '3 Años (36–47 m)', vacs: '36 m: Tres Vírica SRP (2ª) + Varicela (2ª) · Influenza anual',
      screen: '36 m: TEPSI obligatorio · Iniciar PA anual (≥3 a, brazo derecho, Flynn 2017) · Agudeza visual Tumbling E (derivar si ≤20/40 o ≥2 líneas diferencia) · Estrabismo (GES 30 <9 a)',
      supl: 'Dieta familiar, agua libre, actividad física ≥180 min/d (60 min moderada-vigorosa), sueño 10–13 h',
      dsm: 'Pedalea triciclo, copia círculo, frases 3–4 palabras comprensibles (>75%), control esfínter diurno. Pie plano flexible y genu valgo son fisiológicos (NO plantillas!).',
      ficha: 'AMB-34' },
    { key: '4y', maxM: 71.9, label: '4–5 Años (Preescolar)', vacs: 'Influenza anual hasta 5° básico · Revisar 2ª dosis SRP y Varicela',
      screen: 'PA anual · Agudeza visual Tumbling E/Snellen (anual) · Evaluación nutricional: desde ≥5 años se usa IMC/E OMS (+1 SP, +2 OB, +3 OB severa) · Programa CERO (1.000–1.500 ppm tamaño arveja)',
      supl: 'Hábitos de sueño (10–13 h), prevención accidentes (SRI <9 a / 135 cm / 33 kg), limitar pantallas ≤1 h/d',
      dsm: '4 a: salta en 1 pie, dibuja persona 3 partes, cuenta historias. 5 a: lenguaje 100% inteligible (dislalia /r/ normal hasta 7 a), apresto escolar. Enuresis se diagnostica ≥5 a (Tx ≥6 a).',
      ficha: 'AMB-34' },
    { key: '6y', maxM: 107.9, label: '6–8 Años (1°–3° Básico)', vacs: '1° Básico: dTpa (acelular baja carga) · Influenza anual hasta 5° básico',
      screen: '6 años: Salud Oral Integral GES N° 23 (sellantes 1er molar permanente + barniz flúor) · PA anual · Snellen (derivar ≤20/30 o ≥2 líneas) · IMC/E + PCintura (>p90) · Buscar pubertad precoz (<8 a F / <9 a M!)',
      supl: 'Actividad física ≥60 min/d OMS · Sueño 9–12 h · Desayuno diario y colaciones sin sellos (Ley 20.606)',
      dsm: 'Lectoescritura, atención sostenida (si falla escolar: descartar visión, audición, sueño/SAOS, hierro, TSH antes de TDAH/PIE Dto. 170).',
      ficha: 'AMB-35' },
    { key: '9y', maxM: 143.9, label: '9–11 Años (4°–6° Básico)', vacs: '4° Básico: VPH Nonavalente (VPH9) DOSIS ÚNICA (niños y niñas) · Influenza hasta 5° básico',
      screen: 'Test de Adams anual (escoliómetro ≥5–7° → Rx columna; Qx escoliosis <25 a = GES N° 10) · Estadios de Tanner (ajustar evaluación nutricional por edad biológica si desfase >1 a) · Dislipidemia tamizaje UC/NHLBI 9–11 a (MINSAL selectivo) · PA anual',
      supl: 'Educación puberal y privacidad · Prevención vapeo/pantallas/ciberacoso',
      dsm: 'Pensamiento concreto→abstracto, autonomía escolar. Tamizar ansiedad (USPSTF 8–18 a).',
      ficha: 'AMB-35' },
    { key: 'adol', maxM: 300, label: '12–18 Años (Adolescente)', vacs: '8° Básico: dTpa · Puesta al día VPH9 si no vacunado · Embarazo: dTpa ≥28 sem en cada gestación',
      screen: 'Entrevista CLAP / HEADDSSS en 3 tiempos (espacio A SOLAS confidencial: Leyes 20.584, 21.430, 20.418 [≥14 a MAC autónomo], 20.987 [≥14 a test VIH]) · PHQ-9 Chile (≥11) + ASQ suicidio (*4141) · CRAFFT (≥2 → GES 53) · PA (≥13 a cortes fijos 130/80 y 140/90; ≥15 a GES 21) · Adams',
      supl: 'Consejería MAC (LARC 1ª línea) + preservativo · Sueño 8–10 h · Salud mental (GES 34 ≥15 a / GES 89 hosp. <15 a)',
      dsm: 'Identidad, pares, proyecto de vida. Banderas rojas: NSSI/ideación suicida, TCA/AN atípica, consumo diario cannabis (PEP OR 4,8), abuso (<14 a Art. 362 CP / GES 86).',
      ficha: 'AMB-36' }
  ];

  function pickControlSanoByMonths(m) {
    for (let i = 0; i < CONTROL_SANO_DATA.length; i++) {
      if (m <= CONTROL_SANO_DATA[i].maxM) return CONTROL_SANO_DATA[i];
    }
    return CONTROL_SANO_DATA[CONTROL_SANO_DATA.length - 1];
  }

  function renderControlSano() {
    const m = ageMonths();
    const item = state.sanoAgeKey === 'auto'
      ? pickControlSanoByMonths(m)
      : (CONTROL_SANO_DATA.find(x => x.key === state.sanoAgeKey) || CONTROL_SANO_DATA[0]);

    return `
      <div class="card stack-sm">
        <div class="row-between">
          <div class="sec-title" style="margin:0;">🩺 Control Sano NT 218 & PNI Chile 2026</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${fichaLinkBtn('AMB-31', 'PNI 2026')}
            ${fichaLinkBtn(item.ficha, 'Supervisión')}
          </div>
        </div>
        <div>
          <label class="field-lbl" for="sanoAgeSel">Edad del Control (auto-sincronizado con barra superior o elegir hito)</label>
          <select id="sanoAgeSel">
            <option value="auto" ${state.sanoAgeKey === 'auto' ? 'selected' : ''}>🪄 Automático según perfil (${state.ageVal} ${state.ageUnit === 'months' ? 'm' : 'a'} → ${pickControlSanoByMonths(m).label})</option>
            ${CONTROL_SANO_DATA.map(c => `<option value="${c.key}" ${state.sanoAgeKey === c.key ? 'selected' : ''}>${c.label}</option>`).join('')}
          </select>
        </div>

        <div class="box-tint tint-pri stack-sm">
          <div class="fw-bold txt-pri txt-sm">💉 Vacunas PNI 2026 — ${item.label}</div>
          <div class="txt-xs">${item.vacs}</div>
        </div>

        <div class="box-tint tint-ok stack-sm">
          <div class="fw-bold txt-ok txt-sm">🔍 Tamizajes, Exámenes y Pautas Obligatorias</div>
          <div class="txt-xs">${item.screen}</div>
        </div>

        <div class="grid-2">
          <div class="subcard stack-sm">
            <div class="fw-bold txt-sm">🍼 Alimentación, Suplementos y Cuidados</div>
            <div class="txt-xs">${item.supl}</div>
          </div>
          <div class="subcard stack-sm">
            <div class="fw-bold txt-warn txt-sm">🧠 Hitos DSM (p75) & Banderas Rojas</div>
            <div class="txt-xs">${item.dsm}</div>
          </div>
        </div>

        <div class="txt-xs txt-muted">
          <strong>Regla prematuros:</strong> vacunas PNI siempre por <strong>edad cronológica</strong> (única excepción peso: BCG ≥2.000 g); DSM y antropometría corregida hasta los 2 años (PC hasta 18 m).
        </div>
      </div>
    `;
  }

  // =========================================================================
  // TAB 6: CALCULADORA PA FLYNN 2017 + BUSCADOR RÁPIDO GES PEDIÁTRICOS
  // =========================================================================
  const PA_FLYNN = {"F":{"1":{"h":[75.4,76.6,78.6,80.8,83.0,84.9,86.1],"s90":[98,99,99,100,101,102,102],"s95":[101,102,102,103,104,105,105],"s12":[113,114,114,115,116,117,117],"d90":[54,55,56,56,57,58,58],"d95":[59,59,60,60,61,62,62],"d12":[71,71,72,72,73,74,74]},"2":{"h":[84.9,86.3,88.6,91.1,93.7,96.0,97.4],"s90":[101,101,102,103,104,105,106],"s95":[104,105,106,106,107,108,109],"s12":[116,117,118,118,119,120,121],"d90":[58,58,59,60,61,62,62],"d95":[62,63,63,64,65,66,66],"d12":[74,75,75,76,77,78,78]},"3":{"h":[91.0,92.4,94.9,97.6,100.5,103.1,104.6],"s90":[102,103,104,104,105,106,107],"s95":[106,106,107,108,109,110,110],"s12":[118,118,119,120,121,122,122],"d90":[60,61,61,62,63,64,65],"d95":[64,65,65,66,67,69,69],"d12":[76,77,77,78,79,80,81]},"4":{"h":[97.2,98.8,101.4,104.5,107.6,110.5,112.2],"s90":[103,104,105,106,107,108,108],"s95":[107,108,109,109,110,111,112],"s12":[119,120,121,121,122,123,124],"d90":[62,63,64,65,66,67,67],"d95":[66,67,68,69,70,70,71],"d12":[78,79,80,81,82,82,83]},"5":{"h":[103.6,105.3,108.2,111.5,114.9,118.1,120.0],"s90":[104,105,106,107,108,109,110],"s95":[108,109,109,110,111,112,113],"s12":[120,121,121,122,123,124,125],"d90":[64,65,66,67,68,69,70],"d95":[68,69,70,71,72,73,73],"d12":[80,81,82,83,84,85,85]},"6":{"h":[110.0,111.8,114.9,118.4,122.1,125.6,127.7],"s90":[105,106,107,108,109,110,111],"s95":[109,109,110,111,112,113,114],"s12":[121,121,122,123,124,125,126],"d90":[67,67,68,69,70,71,71],"d95":[70,71,72,72,73,74,74],"d12":[82,83,84,84,85,86,86]},"7":{"h":[115.9,117.8,121.1,124.9,128.8,132.5,134.7],"s90":[106,106,107,109,110,111,112],"s95":[109,110,111,112,113,114,115],"s12":[121,122,123,124,125,126,127],"d90":[68,68,69,70,71,72,72],"d95":[72,72,73,73,74,74,75],"d12":[84,84,85,85,86,86,87]},"8":{"h":[121.0,123.0,126.5,130.6,134.7,138.5,140.9],"s90":[107,107,108,110,111,112,113],"s95":[110,111,112,113,115,116,117],"s12":[122,123,124,125,127,128,129],"d90":[69,70,71,72,72,73,73],"d95":[72,73,74,74,75,75,75],"d12":[84,85,86,86,87,87,87]},"9":{"h":[125.3,127.6,131.3,135.6,140.1,144.1,146.6],"s90":[108,108,109,111,112,113,114],"s95":[112,112,113,114,116,117,118],"s12":[124,124,125,126,128,129,130],"d90":[71,71,72,73,73,73,73],"d95":[74,74,75,75,75,75,75],"d12":[86,86,87,87,87,87,87]},"10":{"h":[129.7,132.2,136.3,141.0,145.8,150.2,152.8],"s90":[109,110,111,112,113,115,116],"s95":[113,114,114,116,117,119,120],"s12":[125,126,126,128,129,131,132],"d90":[72,73,73,73,73,73,73],"d95":[75,75,76,76,76,76,76],"d12":[87,87,88,88,88,88,88]},"11":{"h":[135.6,138.3,142.8,147.8,152.8,157.3,160.0],"s90":[111,112,113,114,116,118,120],"s95":[115,116,117,118,120,123,124],"s12":[127,128,129,130,132,135,136],"d90":[74,74,74,74,74,75,75],"d95":[76,77,77,77,77,77,77],"d12":[88,89,89,89,89,89,89]},"12":{"h":[142.8,145.5,149.9,154.8,159.6,163.8,166.4],"s90":[114,115,116,118,120,122,122],"s95":[118,119,120,122,124,125,126],"s12":[130,131,132,134,136,137,138],"d90":[75,75,75,75,76,76,76],"d95":[78,78,78,78,79,79,79],"d12":[90,90,90,90,91,91,91]}},"M":{"1":{"h":[77.2,78.3,80.2,82.4,84.6,86.7,87.9],"s90":[98,99,99,100,100,101,101],"s95":[102,102,103,103,104,105,105],"s12":[114,114,115,115,116,117,117],"d90":[52,52,53,53,54,54,54],"d95":[54,54,55,55,56,57,57],"d12":[66,66,67,67,68,69,69]},"2":{"h":[86.1,87.4,89.6,92.1,94.7,97.1,98.5],"s90":[100,100,101,102,103,103,104],"s95":[104,105,105,106,107,107,108],"s12":[116,117,117,118,119,119,120],"d90":[55,55,56,56,57,58,58],"d95":[57,58,58,59,60,61,61],"d12":[69,70,70,71,72,73,73]},"3":{"h":[92.5,93.9,96.3,99.0,101.8,104.3,105.8],"s90":[101,102,102,103,104,105,106],"s95":[106,106,107,107,108,109,109],"s12":[118,118,119,119,120,121,121],"d90":[58,58,59,59,60,61,61],"d95":[60,61,61,62,63,64,64],"d12":[72,73,73,74,75,76,76]},"4":{"h":[98.5,100.2,102.9,105.9,108.9,111.5,113.2],"s90":[102,103,104,105,105,106,107],"s95":[107,107,108,108,109,110,110],"s12":[119,119,120,120,121,122,122],"d90":[60,61,62,62,63,64,64],"d95":[63,64,65,66,67,67,68],"d12":[75,76,77,78,79,79,80]},"5":{"h":[104.4,106.2,109.1,112.4,115.7,118.6,120.3],"s90":[103,104,105,106,107,108,108],"s95":[107,108,109,109,110,111,112],"s12":[119,120,121,121,122,123,124],"d90":[63,64,65,65,66,67,67],"d95":[66,67,68,69,70,70,71],"d12":[78,79,80,81,82,82,83]},"6":{"h":[110.3,112.2,115.3,118.9,122.4,125.6,127.5],"s90":[105,105,106,107,109,110,110],"s95":[108,109,110,111,112,113,114],"s12":[120,121,122,123,124,125,126],"d90":[66,66,67,68,68,69,69],"d95":[69,70,70,71,72,72,73],"d12":[81,82,82,83,84,84,85]},"7":{"h":[116.1,118.0,121.4,125.1,128.9,132.4,134.5],"s90":[106,107,108,109,110,111,111],"s95":[110,110,111,112,114,115,116],"s12":[122,122,123,124,126,127,128],"d90":[68,68,69,70,70,71,71],"d95":[71,71,72,73,73,74,74],"d12":[83,83,84,85,85,86,86]},"8":{"h":[121.4,123.5,127.0,131.0,135.1,138.8,141.0],"s90":[107,108,109,110,111,112,112],"s95":[111,112,112,114,115,116,117],"s12":[123,124,124,126,127,128,129],"d90":[69,70,70,71,72,72,73],"d95":[72,73,73,74,75,75,75],"d12":[84,85,85,86,87,87,87]},"9":{"h":[126.0,128.3,132.1,136.3,140.7,144.7,147.1],"s90":[107,108,109,110,112,113,114],"s95":[112,112,113,115,116,118,119],"s12":[124,124,125,127,128,130,131],"d90":[70,71,72,73,74,74,74],"d95":[74,74,75,76,76,77,77],"d12":[86,86,87,88,88,89,89]},"10":{"h":[130.2,132.7,136.7,141.3,145.9,150.1,152.7],"s90":[108,109,111,112,113,115,116],"s95":[112,113,114,116,118,120,121],"s12":[124,125,126,128,130,132,133],"d90":[72,73,74,74,75,75,76],"d95":[76,76,77,77,78,78,78],"d12":[88,88,89,89,90,90,90]},"11":{"h":[134.7,137.3,141.5,146.4,151.3,155.8,158.6],"s90":[110,111,112,114,116,117,118],"s95":[114,114,116,118,120,123,124],"s12":[126,126,128,130,132,135,136],"d90":[74,74,75,75,75,76,76],"d95":[77,78,78,78,78,78,78],"d12":[89,90,90,90,90,90,90]},"12":{"h":[140.3,143.0,147.5,152.7,157.9,162.6,165.5],"s90":[113,114,115,117,119,121,122],"s95":[116,117,118,121,124,126,128],"s12":[128,129,130,133,136,138,140],"d90":[75,75,75,75,75,76,76],"d95":[78,78,78,78,78,79,79],"d12":[90,90,90,90,90,91,91]}}};

  const GES_PED_CATALOG = [
    { n: 'GES N° 1', name: 'Enfermedad Renal Crónica Etapa 4 y 5', age: 'Toda edad', plazos: 'Confirmación y acceso a diálisis/trasplante según indicación', trap: false, code: 'AMB-87' },
    { n: 'GES N° 2', name: 'Cardiopatías Congénitas Operables', age: '< 15 años', plazos: 'Dx prenatal/postnatal y Qx según gravedad (2–180 d)', trap: false, code: 'AMB-60' },
    { n: 'GES N° 6', name: 'Diabetes Mellitus Tipo 1', age: 'Toda edad', plazos: 'Descompensación: inmediato · Confirmación ≤7 d · Insulina ≤24 h', trap: false, code: 'HOSP-47' },
    { n: 'GES N° 7', name: 'Diabetes Mellitus Tipo 2', age: 'Toda edad', plazos: 'Dx ≤45 d · Inicio Tx ≤24 h tras confirmación', trap: false, code: 'AMB-52' },
    { n: 'GES N° 9', name: 'Disrafias Espinales (Espina Bífida)', age: 'Toda edad', plazos: 'Abierta: cierre ≤72 h · Cerrada: Dx ≤90 d', trap: false, code: 'AMB-15' },
    { n: 'GES N° 10', name: 'Tratamiento Quirúrgico de Escoliosis', age: '< 25 años', plazos: 'Cirugía ≤270 d · Control post-op ≤10 d (MINSAL <15 a >40°)', trap: false, code: 'AMB-73' },
    { n: 'GES N° 13', name: 'Fisura Labiopalatina', age: 'Nacidos ≥jul 2005', plazos: 'Ortopedia ≤15 d · Qx primaria labio/paladar según edad', trap: false, code: 'AMB-82' },
    { n: 'GES N° 14', name: 'Cáncer en Menores de 15 Años', age: '< 15 años', plazos: 'Leucemia Dx ≤14 d / Quimio ≤24 h · Tumor sólido Dx ≤37 d', trap: false, code: 'AMB-63' },
    { n: 'GES N° 15', name: 'Esquizofrenia (Primer Episodio Psicótico)', age: 'Toda edad', plazos: 'Especialista ≤20 d · Inicio Tx inmediato desde confirmación', trap: false, code: 'AMB-96' },
    { n: 'GES N° 17', name: 'Linfoma en Personas de 15 Años y Más', age: '≥ 15 años', plazos: 'Dx ≤35 d · Etapificación ≤30 d · Tx ≤10 d', trap: false, code: 'AMB-63' },
    { n: 'GES N° 18', name: 'VIH / SIDA', age: 'Toda edad', plazos: 'TARV ≤7 d (embarazadas/RN inmediato; LM contraindicada en Chile)', trap: false, code: 'AMB-27' },
    { n: 'GES N° 19', name: 'IRA Baja de Manejo Ambulatorio', age: '< 5 años', plazos: 'Fármacos y kine desde sospecha (NAC, SBO, laringitis)', trap: false, code: 'AMB-06' },
    { n: 'GES N° 21', name: 'Hipertensión Arterial Primaria ⚠️ TRAMPA', age: 'SOLO ≥ 15 años', plazos: 'NO cubre <15 años (derivar por OT MINSAL 2023 salvo ERC/CoAo/DM)', trap: true, code: 'AMB-61' },
    { n: 'GES N° 22', name: 'Epilepsia No Refractaria', age: '1 a < 15 años', plazos: 'Especialista ≤60 d · Fármacos ≤7 d (GES 60 en ≥15 a)', trap: false, code: 'AMB-68' },
    { n: 'GES N° 23', name: 'Salud Oral Integral para Niños de 6 Años', age: '6 años', plazos: 'Inicio atención ≤90 d (sellantes 1er molar + barniz flúor)', trap: false, code: 'AMB-32' },
    { n: 'GES N° 29', name: 'Vicios de Refracción ⚠️ TRAMPA', age: 'SOLO ≥ 65 años', plazos: 'NO cubre niños! Lentes escolares van vía Programa JUNAEB', trap: true, code: 'AMB-78' },
    { n: 'GES N° 30', name: 'Estrabismo en Menores de 9 Años', age: '< 9 años', plazos: 'Dx ≤90 d · Tx médico ≤30 d · Cirugía ≤90 d', trap: false, code: 'AMB-77' },
    { n: 'GES N° 31 / 33', name: 'Hemofilia', age: 'Toda edad', plazos: 'Dx ≤15 d · Factor VIII/IX inmediato en sangrado agudo', trap: false, code: 'AMB-91' },
    { n: 'GES N° 34', name: 'Depresión en Personas de 15 Años y Más', age: '≥ 15 años', plazos: 'Tx inmediato en APS · Especialista ≤30 d (<15 a ver GES 89)', trap: false, code: 'AMB-93' },
    { n: 'GES N° 39', name: 'Asma Bronquial Moderada y Grave', age: '< 15 años', plazos: 'Dx ≤20 d · Inicio inhaladores inmediato (GES 61 en ≥15 a)', trap: false, code: 'AMB-06' },
    { n: 'GES N° 44', name: 'Hernias de Pared Abdominal ⚠️ TRAMPA', age: 'SOLO ≥ 15 años', plazos: 'NO cubre hernia inguinal pediátrica! Igual derivar a Cirugía Inf. al Dx', trap: true, code: 'AMB-47' },
    { n: 'GES N° 46', name: 'Urgencia Odontológica Ambulatoria', age: 'Toda edad', plazos: 'Atención inmediata (incluye avulsión diente permanente)', trap: false, code: 'AMB-32' },
    { n: 'GES N° 49', name: 'Traumatismo Craneoencefálico Moderado/Grave', age: 'Toda edad', plazos: 'TAC/confirmación ≤12 h · Manejo neuroquirúrgico ≤24 h', trap: false, code: 'HOSP-24' },
    { n: 'GES N° 50', name: 'Trauma Ocular Grave', age: 'Toda edad', plazos: 'Dx especialista ≤12 h · Tx ≤60 h (causticación: irrigar 15–30 min ya!)', trap: false, code: 'AMB-90' },
    { n: 'GES N° 51', name: 'Fibrosis Quística', age: 'Toda edad', plazos: 'Test sudor / Tx inmediato tras confirmación', trap: false, code: 'AMB-86' },
    { n: 'GES N° 53', name: 'Consumo Perjudicial / Dependencia Alcohol y Drogas', age: '< 20 años', plazos: 'Confirmación ≤10 d · Inicio Tx ≤10 d (CRAFFT ≥2)', trap: false, code: 'AMB-39' },
    { n: 'GES N° 55', name: 'Gran Quemado', age: 'Toda edad', plazos: 'Ingreso centro referencia inmediato (Garcés >70 o <2 a ≥10% AB/B)', trap: false, code: 'HOSP-20' },
    { n: 'GES N° 57 / 58 / 59', name: 'Prematuro (<32 sem o <1.500 g): DBP, ROP, Hipoacusia', age: 'RNPT extremo', plazos: 'Screening ROP/PEAT-A garantizado y tratamiento oportuno', trap: false, code: 'AMB-81' },
    { n: 'GES N° 63', name: 'Artritis Idiopática Juvenil (AIJ)', age: '< 17 años', plazos: 'Especialista ≤30 d · Tamizaje uveítis c/3 m', trap: false, code: 'AMB-90' },
    { n: 'GES N° 65', name: 'Displasia Luxante de Caderas (DDC)', age: '< 1 año (Dx)', plazos: 'Rx pelvis 3 m · Ortopedista ≤30 d · Arnés Pavlik ≤15 d', trap: false, code: 'AMB-71' },
    { n: 'GES N° 76', name: 'Hipotiroidismo ⚠️ TRAMPA', age: 'SOLO ≥ 15 años', plazos: 'NO cubre HC/pediatría (tamizaje RN va por NT 251 EMP Ampliado)', trap: true, code: 'AMB-56' },
    { n: 'GES N° 77', name: 'Hipoacusia Moderada/Severa/Profunda', age: '< 4 años (≥40 dB)', plazos: 'Dx/audífonos ≤90 d · Implante coclear ≤180 d · Rehab ≤30 d', trap: false, code: 'AMB-81' },
    { n: 'GES N° 86', name: 'Atención Integral Agresión Sexual Aguda (≤72 h)', age: 'Toda edad', plazos: 'Inmediato (profilaxis ITS/VIH/AOE) · Seguimiento salud mental ≤35 d', trap: false, code: 'AMB-36' },
    { n: 'GES N° 89', name: 'Hospitalización Depresión Grave / Riesgo Suicida', age: '< 15 años', plazos: 'Hospitalización inmediata · Especialista ≤30 d (complementa GES 34)', trap: false, code: 'AMB-93' }
  ];

  function renderPaGes() {
    const age = Math.min(17, Math.max(1, Math.round(state.paAge || 8)));
    const hpIdx = state.paHp;
    const sbp = state.paSbp;
    const dbp = state.paDbp;

    let s90, s95, s12, d90, d95, d12, refLabel;
    if (age >= 13) {
      s90 = 120; s95 = 130; s12 = 140; d90 = 80; d95 = 80; d12 = 90;
      refLabel = 'Adolescente ≥13 a (AAP 2017 fijos): Normal <120/<80 · Elevada 120–129/<80 · Etapa 1: 130–139/80–89 · Etapa 2: ≥140/90';
    } else {
      const row = PA_FLYNN[state.paSex][String(age)];
      s90 = Math.min(row.s90[hpIdx], 120); s95 = Math.min(row.s95[hpIdx], 130); s12 = Math.min(row.s12[hpIdx], 140);
      d90 = Math.min(row.d90[hpIdx], 80); d95 = Math.min(row.d95[hpIdx], 80); d12 = Math.min(row.d12[hpIdx], 90);
      refLabel = `${state.paSex === 'M' ? 'Niño' : 'Niña'} ${age} a (talla ref. ${row.h[hpIdx]} cm): p90=${row.s90[hpIdx]}/${row.d90[hpIdx]} · p95=${row.s95[hpIdx]}/${row.d95[hpIdx]} · p95+12=${row.s12[hpIdx]}/${row.d12[hpIdx]} mmHg`;
    }

    let cat = 'NORMAL', tone = 'tint-ok', action = 'Control anual desde los 3 años (o en cada control si FR).';
    if (state.paSym) {
      cat = '🚨 EMERGENCIA HIPERTENSIVA'; tone = 'tint-err';
      action = 'Síntomas DOB → traslado inmediato a Urgencias/UCIP para descenso controlado EV (≤25% primeras 8 h).';
    } else if (sbp >= s12 || dbp >= d12) {
      cat = 'HTA ETAPA 2'; tone = 'tint-err';
      action = 'Descartar causa SECUNDARIA (eco renal/Doppler, Cr/ELP, orina/IPC, PA 4 extremidades), pedir MAPA (≥5 a) + Ecocardiograma, restringir deporte competitivo y derivar urgente a Nefrología.';
    } else if (sbp >= s95 || dbp >= d95) {
      cat = 'HTA ETAPA 1'; tone = 'tint-warn';
      action = state.paVis < 3
        ? 'Cambios estilo de vida (DASH + AF) y repetir auscultatoria en 1–2 sem (confirmar en 3 visitas).'
        : 'HTA Etapa 1 confirmada: MAPA (≥5 a), estudio inicial APS, dieta DASH + AF (sin restringir deporte) y derivar a Nefrología.';
    } else if ((age >= 13 && sbp >= 120 && dbp < 80) || (age < 13 && (sbp >= s90 || dbp >= d90))) {
      cat = 'PA ELEVADA'; tone = 'tint-pri';
      action = 'Dieta DASH + actividad física + reevaluar en 6 meses (si persiste 1 año → MAPA ≥5 a).';
    }

    const q = (state.gesQuery || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const gesFiltered = GES_PED_CATALOG.filter(g => {
      if (!q) return true;
      const hay = `${g.n} ${g.name} ${g.age} ${g.plazos}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      return hay.includes(q);
    });

    return `
      <div class="card stack-sm">
        <div class="row-between">
          <div class="sec-title" style="margin:0;">❤️ Calculadora PA Pediátrica (Flynn 2017 / AAP / MINSAL)</div>
          ${fichaLinkBtn('AMB-61', 'HTA Pediátrica')}
        </div>
        <div class="grid-4">
          <div><label class="field-lbl">Sexo</label><select id="bPaSex"><option value="M" ${state.paSex === 'M' ? 'selected' : ''}>Niño</option><option value="F" ${state.paSex === 'F' ? 'selected' : ''}>Niña</option></select></div>
          <div><label class="field-lbl">Edad (1–17 a)</label><input type="number" id="bPaAge" min="1" max="17" value="${age}" /></div>
          <div><label class="field-lbl">Percentil Talla</label><select id="bPaHp">
            ${['p5', 'p10', 'p25', 'p50', 'p75', 'p90', 'p95'].map((l, i) => `<option value="${i}" ${hpIdx === i ? 'selected' : ''}>${l}</option>`).join('')}
          </select></div>
          <div><label class="field-lbl">Visitas</label><select id="bPaVis">
            <option value="1" ${state.paVis === 1 ? 'selected' : ''}>1ª visita</option>
            <option value="3" ${state.paVis === 3 ? 'selected' : ''}>≥3 visitas</option>
          </select></div>
        </div>
        <div class="grid-3">
          <div><label class="field-lbl">PAS (mmHg)</label><input type="number" id="bPaSbp" min="60" max="220" value="${sbp}" /></div>
          <div><label class="field-lbl">PAD (mmHg)</label><input type="number" id="bPaDbp" min="30" max="140" value="${dbp}" /></div>
          <label class="check-item" style="align-self:end;"><input type="checkbox" id="bPaSym" ${state.paSym ? 'checked' : ''} /> Síntomas DOB</label>
        </div>
        <div class="box-tint ${tone} stack-sm txt-xs">
          <div class="row-between"><strong class="txt-sm">${cat}</strong><span class="badge badge-muted mono">${sbp}/${dbp} mmHg</span></div>
          <div><strong>Referencia:</strong> ${refLabel}</div>
          <div><strong>Conducta:</strong> ${action}</div>
          <div><strong>Normativa Chile:</strong> ${age >= 15 ? '≥15 a: si HTA primaria ≥140/90 → <strong>ACTIVA GES N° 21</strong>.' : '<15 a: <strong>NO activa GES N° 21</strong> (solo ≥15 a); usar OT MINSAL 2023.'}</div>
        </div>
      </div>

      <div class="card stack-sm">
        <div class="row-between">
          <div class="sec-title" style="margin:0;">🇨🇱 Buscador Rápido GES Pediátricos & Trampas (${gesFiltered.length})</div>
        </div>
        <input type="search" id="gesSearch" class="search-box" style="padding:8px 11px;font-size:14px;" placeholder="Buscar GES por número o patología (ej. 65, cadera, trampa, depresión, asma, 21)..." value="${(state.gesQuery || '').replace(/"/g, '&quot;')}" />
        <div class="stack-sm">
          ${gesFiltered.map(g => `
            <div class="dose-row" style="${g.trap ? 'border-color:var(--tint-error-bd);background:var(--tint-error-bg);' : ''}">
              <div class="dose-head">
                <span class="dose-name">${g.n} · ${g.name}</span>
                <span class="badge ${g.trap ? 'badge-err' : 'badge-pri'}">${g.age}</span>
              </div>
              <div class="txt-xs">${g.plazos}</div>
              <div>${fichaLinkBtn(g.code, 'Ver ficha ' + g.code)}</div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  function render() {
    if (!mountContainer) return;
    const vr = vitalRanges();
    mountContainer.innerHTML = `
      <div class="patient-bar stack-sm">
        <div class="row-between">
          <span class="fw-bold txt-sm">⚖️ Perfil Rápido del Paciente</span>
          <button type="button" id="btnEstKg" class="btn-sm">🪄 Estimar peso APLS</button>
        </div>
        <div class="patient-inputs">
          <div>
            <label class="field-lbl" for="patKg">Peso (kg)</label>
            <input type="number" id="patKg" min="0.5" max="120" step="0.5" value="${state.kg}" />
          </div>
          <div>
            <label class="field-lbl" for="patAge">Edad</label>
            <input type="number" id="patAge" min="0" max="18" step="1" value="${state.ageVal}" />
          </div>
          <div>
            <label class="field-lbl" for="patUnit">Unidad</label>
            <select id="patUnit">
              <option value="years" ${state.ageUnit === 'years' ? 'selected' : ''}>Años</option>
              <option value="months" ${state.ageUnit === 'months' ? 'selected' : ''}>Meses</option>
            </select>
          </div>
        </div>
        <div class="txt-xs txt-muted">
          <strong>${vr.label}:</strong> FC ${vr.hr} lpm · FR ${vr.rr} rpm · PAS mín (p5): <strong>≥${vr.sbpMin} mmHg</strong>
        </div>
      </div>

      <div class="chip-strip" style="margin-bottom:4px;">
        <button type="button" class="chip ${state.tab === 'fluidos' ? 'active' : ''}" data-btab="fluidos">💧 Fluidos</button>
        <button type="button" class="chip ${state.tab === 'dosis' ? 'active' : ''}" data-btab="dosis">💊 Dosis (${state.kg} kg)</button>
        <button type="button" class="chip ${state.tab === 'sano' ? 'active' : ''}" data-btab="sano">🩺 Control Sano/PNI</button>
        <button type="button" class="chip ${state.tab === 'pages' ? 'active' : ''}" data-btab="pages">❤️ PA Flynn & GES</button>
        <button type="button" class="chip ${state.tab === 'pals' ? 'active' : ''}" data-btab="pals">🚨 PALS 2025</button>
        <button type="button" class="chip ${state.tab === 'scores' ? 'active' : ''}" data-btab="scores">📊 Scores</button>
      </div>

      <div id="bolsilloBody" class="stack">
        ${state.tab === 'fluidos' ? renderFluidos() : (state.tab === 'dosis' ? renderDosis() : (state.tab === 'sano' ? renderControlSano() : (state.tab === 'pages' ? renderPaGes() : (state.tab === 'pals' ? renderPals() : renderScores()))))}
      </div>

      <div class="txt-xs txt-muted" style="text-align:center;padding:4px;">
        ⚠️ Apoyo académico basado en Manual Pediatría UC 3ª Ed., MINSAL y PALS 2025. Verificar siempre dosis y diluciones locales antes de administrar.
      </div>
    `;

    bindEvents();
  }

  function bindEvents() {
    const kgEl = document.getElementById('patKg');
    const ageEl = document.getElementById('patAge');
    const unitEl = document.getElementById('patUnit');
    kgEl.addEventListener('change', () => { state.kg = Math.max(0.5, Math.min(120, parseFloat(kgEl.value) || 14)); render(); });
    ageEl.addEventListener('change', () => {
      state.ageVal = Math.max(0, Math.min(18, parseFloat(ageEl.value) || 0));
      state.paAge = Math.max(1, Math.min(17, Math.round(ageYears()) || 1));
      render();
    });
    unitEl.addEventListener('change', () => {
      state.ageUnit = unitEl.value;
      state.paAge = Math.max(1, Math.min(17, Math.round(ageYears()) || 1));
      render();
    });
    document.getElementById('btnEstKg').addEventListener('click', () => {
      state.kg = estimateWeightApls();
      render();
    });

    mountContainer.querySelectorAll('[data-btab]').forEach(b => {
      b.addEventListener('click', () => { state.tab = b.dataset.btab; render(); });
    });

    // Fluidos / Quemados
    const bScq = document.getElementById('bScq');
    if (bScq) {
      bScq.addEventListener('change', () => { state.scq = Math.max(1, Math.min(100, parseFloat(bScq.value) || 15)); render(); });
      document.getElementById('bHrs').addEventListener('change', e => { state.hrsSinceBurn = Math.max(0, Math.min(7, parseFloat(e.target.value) || 0)); render(); });
      document.getElementById('bA').addEventListener('change', e => { state.burnA = Math.max(0, Math.min(100, parseFloat(e.target.value) || 0)); render(); });
      document.getElementById('bAB').addEventListener('change', e => { state.burnAB = Math.max(0, Math.min(100, parseFloat(e.target.value) || 0)); render(); });
      document.getElementById('bB').addEventListener('change', e => { state.burnB = Math.max(0, Math.min(100, parseFloat(e.target.value) || 0)); render(); });
    }

    // Dosis
    const ds = document.getElementById('doseSearch');
    if (ds) {
      ds.addEventListener('input', () => {
        state.doseFilter = ds.value;
        const pos = ds.selectionStart;
        render();
        const ds2 = document.getElementById('doseSearch');
        if (ds2) { ds2.focus(); try { ds2.setSelectionRange(pos, pos); } catch (e) {} }
      });
      mountContainer.querySelectorAll('[data-dcat]').forEach(c => {
        c.addEventListener('click', () => { state.doseCat = c.dataset.dcat; render(); });
      });
    }

    // Scores
    mountContainer.querySelectorAll('[data-sc]').forEach(c => {
      c.addEventListener('click', () => { state.activeScore = c.dataset.sc; render(); });
    });
    mountContainer.querySelectorAll('[data-tal-age]').forEach(b => b.addEventListener('click', () => { state.talAge = b.dataset.talAge; render(); }));
    const talMap = { scTalFr: 'talFr', scTalSib: 'talSib', scTalCia: 'talCia', scTalRet: 'talRet', scWEst: 'wEst', scWTir: 'wTir', scWAir: 'wAir', scWCia: 'wCia', scWCon: 'wCon', scGcsE: 'gcsE', scGcsV: 'gcsV', scGcsM: 'gcsM' };
    Object.entries(talMap).forEach(([id, key]) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', () => { state[key] = parseInt(el.value, 10) || 0; render(); });
    });
    mountContainer.querySelectorAll('[data-pec-age]').forEach(b => b.addEventListener('click', () => { state.pecAge = b.dataset.pecAge; render(); }));
    mountContainer.querySelectorAll('[data-ph]').forEach(cb => cb.addEventListener('change', () => { state.pecHigh[cb.dataset.ph] = cb.checked; render(); }));
    mountContainer.querySelectorAll('[data-pm]').forEach(cb => cb.addEventListener('change', () => { state.pecMod[cb.dataset.pm] = cb.checked; render(); }));
    mountContainer.querySelectorAll('[data-gcs-age]').forEach(b => b.addEventListener('click', () => { state.gcsAge = b.dataset.gcsAge; render(); }));
    mountContainer.querySelectorAll('[data-kc]').forEach(cb => cb.addEventListener('change', () => { state.kocher[cb.dataset.kc] = cb.checked; render(); }));

    // Control Sano & PNI 2026
    const sanoSel = document.getElementById('sanoAgeSel');
    if (sanoSel) {
      sanoSel.addEventListener('change', () => { state.sanoAgeKey = sanoSel.value; render(); });
    }

    // PA Flynn 2017 & GES
    const paSex = document.getElementById('bPaSex');
    if (paSex) {
      paSex.addEventListener('change', () => { state.paSex = paSex.value; render(); });
      document.getElementById('bPaAge').addEventListener('change', e => { state.paAge = Math.max(1, Math.min(17, parseInt(e.target.value, 10) || 8)); render(); });
      document.getElementById('bPaHp').addEventListener('change', e => { state.paHp = parseInt(e.target.value, 10) || 3; render(); });
      document.getElementById('bPaVis').addEventListener('change', e => { state.paVis = parseInt(e.target.value, 10) || 3; render(); });
      document.getElementById('bPaSbp').addEventListener('change', e => { state.paSbp = parseInt(e.target.value, 10) || 110; render(); });
      document.getElementById('bPaDbp').addEventListener('change', e => { state.paDbp = parseInt(e.target.value, 10) || 70; render(); });
      document.getElementById('bPaSym').addEventListener('change', e => { state.paSym = e.target.checked; render(); });
    }
    const gs = document.getElementById('gesSearch');
    if (gs) {
      gs.addEventListener('input', () => {
        state.gesQuery = gs.value;
        const pos = gs.selectionStart;
        render();
        const gs2 = document.getElementById('gesSearch');
        if (gs2) { gs2.focus(); try { gs2.setSelectionRange(pos, pos); } catch (e) {} }
      });
    }
  }

  window.EunacomBolsillo = {
    mount: function (container, sheets) {
      mountContainer = container;
      sheetLookup = new Map();
      (sheets || []).forEach(s => { if (s.code && s.url) sheetLookup.set(s.code, s.url); });
      render();
    }
  };
})();
