/* Módulo Bolsillo Clínico Pediátrico & Urgencias (100% Offline)
 * Calibrado a Manual de Pediatría UC 3ª Ed., MINSAL Chile (GES 22/48/49/55) y AHA/AAP PALS 2025.
 * Uso académico / apoyo docente — verificar siempre dosis y protocolos locales antes de administrar.
 */
(function () {
  'use strict';

  const state = {
    tab: 'fluidos', // fluidos | dosis | pals | scores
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
    kocher: { fever: false, nwb: false, vhs: false, wbc: false, crp: false }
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
        extra: 'Alternativa EV si intolerancia oral: Hidrocortisona 5 mg/kg c/6h (máx 100 mg) o Metilprednisolona 1–2 mg/kg.',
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
        <button type="button" class="chip ${state.tab === 'fluidos' ? 'active' : ''}" data-btab="fluidos">💧 Fluidos & Quemados</button>
        <button type="button" class="chip ${state.tab === 'dosis' ? 'active' : ''}" data-btab="dosis">💊 Dosis (${state.kg} kg)</button>
        <button type="button" class="chip ${state.tab === 'pals' ? 'active' : ''}" data-btab="pals">🚨 PALS 2025</button>
        <button type="button" class="chip ${state.tab === 'scores' ? 'active' : ''}" data-btab="scores">📊 Scores Clínicos</button>
      </div>

      <div id="bolsilloBody" class="stack">
        ${state.tab === 'fluidos' ? renderFluidos() : (state.tab === 'dosis' ? renderDosis() : (state.tab === 'pals' ? renderPals() : renderScores()))}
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
    ageEl.addEventListener('change', () => { state.ageVal = Math.max(0, Math.min(18, parseFloat(ageEl.value) || 0)); render(); });
    unitEl.addEventListener('change', () => { state.ageUnit = unitEl.value; render(); });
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
