/* Módulo Laboratorio de Fisiopatología Ácido-Base, Gases & ELP (100% Offline)
 * Sub-modo 1: Calculadora & Simulador Fisiopatológico en Vivo (Winter, AG corregido, Delta-Delta, A-a, PaFi, Katz, Agua Libre, Adrogué-Madias)
 * Sub-modo 2: Entrenador de 20 Casos Clínicos Progresivos (Pediatría + Medicina Interna / Geriatría / Urgencias)
 * Uso académico / entrenamiento — 0 PHI (escenarios anonimizados).
 */
(function () {
  'use strict';

  const PROG_KEY = 'eunacom-progress-v2';

  const PROFILES = {
    ped:    { label: 'Pediátrico (ACT 0,60)', act: 0.60, isPed: true },
    adultM: { label: 'Adulto Hombre (ACT 0,60)', act: 0.60, isPed: false },
    adultF: { label: 'Adulto Mujer (ACT 0,50)', act: 0.50, isPed: false },
    elderM: { label: 'Adulto Mayor H (ACT 0,50)', act: 0.50, isPed: false },
    elderF: { label: 'Adulto Mayor M (ACT 0,45)', act: 0.45, isPed: false }
  };

  const SOLUTIONS = {
    nacl3: { label: 'NaCl 3% hipertónico (513 mEq/L)', na: 513 },
    sf09:  { label: 'SF 0,9% isotónico (154 mEq/L)', na: 154 },
    rl:    { label: 'Ringer Lactato (130 mEq/L)', na: 130 },
    sf045: { label: 'SF 0,45% medio normal (77 mEq/L)', na: 77 },
    sg5:   { label: 'SG 5% agua libre (0 mEq/L)', na: 0 }
  };

  const PRESETS = [
    {
      id: 'normal', label: '✅ Normal',
      v: { ph: 7.40, paco2: 40, hco3: 24, pao2: 95, fio2: 21, na: 140, cl: 104, k: 4.0, alb: 4.2, glu: 90, bun: 14, kg: 70, profile: 'adultM', sol: 'sf09' }
    },
    {
      id: 'cad', label: '🍬 CAD clásica',
      v: { ph: 7.17, paco2: 20, hco3: 7, pao2: 104, fio2: 21, na: 129, cl: 91, k: 5.1, alb: 4.0, glu: 540, bun: 28, kg: 28, profile: 'ped', sol: 'sf09' }
    },
    {
      id: 'epoc', label: '🫁 EPOC retenedor',
      v: { ph: 7.27, paco2: 72, hco3: 32, pao2: 52, fio2: 28, na: 138, cl: 96, k: 4.6, alb: 3.6, glu: 115, bun: 22, kg: 72, profile: 'adultM', sol: 'sf09' }
    },
    {
      id: 'sepsis', label: '🔥 Sepsis + Alc. Resp.',
      v: { ph: 7.36, paco2: 22, hco3: 12, pao2: 68, fio2: 40, na: 138, cl: 106, k: 4.3, alb: 2.0, glu: 165, bun: 34, kg: 68, profile: 'adultF', sol: 'rl' }
    },
    {
      id: 'piloro', label: '🤮 Estenosis pilórica',
      v: { ph: 7.53, paco2: 49, hco3: 40, pao2: 86, fio2: 21, na: 135, cl: 83, k: 2.7, alb: 4.2, glu: 84, bun: 24, kg: 4.2, profile: 'ped', sol: 'sf09' }
    },
    {
      id: 'salicilatos', label: '💊 Salicilatos (Mixto)',
      v: { ph: 7.44, paco2: 20, hco3: 13, pao2: 100, fio2: 21, na: 141, cl: 104, k: 3.4, alb: 4.0, glu: 78, bun: 16, kg: 60, profile: 'adultF', sol: 'sf09' }
    },
    {
      id: 'hiperna', label: '💧 HiperNa / DI',
      v: { ph: 7.39, paco2: 38, hco3: 22, pao2: 84, fio2: 21, na: 162, cl: 129, k: 4.1, alb: 3.6, glu: 105, bun: 42, kg: 58, profile: 'elderF', sol: 'sf045' }
    },
    {
      id: 'hiperk', label: '⚡ HiperK⁺ ERC',
      v: { ph: 7.29, paco2: 28, hco3: 13, pao2: 92, fio2: 21, na: 134, cl: 99, k: 6.9, alb: 3.4, glu: 110, bun: 84, kg: 70, profile: 'adultM', sol: 'sf09' }
    }
  ];

  const state = {
    subMode: 'calc', // calc | trainer
    // Calculadora
    calc: { ...PRESETS[1].v }, // Inicia en CAD clásica para impacto visual inmediato
    activePreset: 'cad',
    // Entrenador 20 casos
    areaFilter: 'all',   // all | pediatria | interna | urgencias
    statusFilter: 'all', // all | pending | done | wrong
    activeCaseId: null,
    ans1: null,
    ans2: null
  };

  let mountContainer = null;
  let sheetLookup = new Map();
  let onProgressCb = null;

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function r1(x) { return Math.round(x * 10) / 10; }
  function r2(x) { return Math.round(x * 100) / 100; }
  function todayIso() { return new Date().toISOString().slice(0, 10); }

  function loadProg() {
    try {
      const p = JSON.parse(localStorage.getItem(PROG_KEY) || '{}') || {};
      if (!p.labGases) p.labGases = {};
      if (!p.activity) p.activity = {};
      return p;
    } catch (e) {
      return { labGases: {}, activity: {} };
    }
  }

  function saveProg(p) {
    try { localStorage.setItem(PROG_KEY, JSON.stringify(p)); } catch (e) {}
    if (typeof onProgressCb === 'function') {
      try { onProgressCb(); } catch (e) {}
    }
  }

  function recordLabResult(caseObj, q1Ok, q2Ok) {
    const p = loadProg();
    const prev = p.labGases[caseObj.id] || { attempts: 0 };
    prev.attempts = (prev.attempts || 0) + 1;
    prev.q1Ok = !!q1Ok;
    prev.q2Ok = !!q2Ok;
    prev.completed = !!(q1Ok && q2Ok);
    prev.title = caseObj.title;
    prev.lastAt = todayIso();
    p.labGases[caseObj.id] = prev;
    p.activity[todayIso()] = (p.activity[todayIso()] || 0) + 1;
    saveProg(p);
  }

  function fichaLinkBtn(code, label) {
    if (!code) return '';
    const url = sheetLookup.get(code);
    if (!url) return '';
    return `<a class="btn-sm" style="text-decoration:none;border:1px solid var(--tint-primary-bd);border-radius:8px;padding:4px 9px;color:var(--primary);background:var(--tint-primary-bg);font-weight:700;display:inline-flex;align-items:center;gap:4px;" href="./${url}#tab=tab-1min">📖 ${esc(label || 'Ficha ' + code)}</a>`;
  }

  // =========================================================================
  // MOTOR FISIOPATOLÓGICO EN VIVO (ÁCIDO-BASE + GASES + ELP)
  // =========================================================================
  function analyzePhysiology(v) {
    const ph = Math.max(6.6, Math.min(7.8, Number(v.ph) || 7.40));
    const paco2 = Math.max(8, Math.min(130, Number(v.paco2) || 40));
    const hco3 = Math.max(2, Math.min(60, Number(v.hco3) || 24));
    const pao2 = Math.max(15, Math.min(650, Number(v.pao2) || 95));
    const fio2Pct = Math.max(21, Math.min(100, Number(v.fio2) || 21));
    const fio2 = fio2Pct / 100;
    const na = Math.max(95, Math.min(200, Number(v.na) || 140));
    const cl = Math.max(60, Math.min(160, Number(v.cl) || 104));
    const k = Math.max(1.2, Math.min(10.5, Number(v.k) || 4.0));
    const alb = Math.max(0.5, Math.min(6.0, Number(v.alb) || 4.0));
    const glu = Math.max(20, Math.min(1500, Number(v.glu) || 90));
    const bun = Math.max(2, Math.min(250, Number(v.bun) || 14));
    const kg = Math.max(1, Math.min(180, Number(v.kg) || 70));
    const prof = PROFILES[v.profile] || PROFILES.adultM;
    const sol = SOLUTIONS[v.sol] || SOLUTIONS.sf09;

    // 0. Consistencia Henderson-Hasselbalch (Kassirer-Bleich)
    const phCalc = 6.1 + Math.log10(hco3 / (0.03 * paco2));
    const hhDiff = Math.abs(ph - phCalc);
    const hhWarning = hhDiff > 0.06
      ? `⚠️ Gases internamente inconsistentes por Henderson-Hasselbalch: con PaCO₂ ${paco2} y HCO₃⁻ ${hco3}, el pH teórico es ${r2(phCalc)} (ingresaste ${r2(ph)}). Revisa si son gases venosos o un error de transcripción.`
      : null;

    // 1. Trastorno ácido-base primario + 2. Compensación
    let primary = '';
    let primaryTone = 'ok';
    let compTitle = '';
    let compFormula = '';
    let compResult = '';
    let mixedFlag = null;

    const lowHco3 = hco3 < 22;
    const highHco3 = hco3 > 26;
    const highCo2 = paco2 > 45;
    const lowCo2 = paco2 < 35;

    if (ph < 7.35) {
      primaryTone = 'err';
      if (lowHco3 && highCo2) {
        primary = 'Acidosis MIXTA (Metabólica + Respiratoria)';
        const wMid = 1.5 * hco3 + 8;
        compTitle = 'Doble acidemia primaria';
        compFormula = `Winter = 1,5 × ${hco3} + 8 ± 2 = ${r1(wMid - 2)}–${r1(wMid + 2)} mmHg`;
        compResult = `Tanto HCO₃⁻ bajo (${hco3}) como PaCO₂ elevada (${paco2}) empujan el pH hacia abajo simultáneamente → fallo de compensación respiratoria (agotamiento/hipoventilación agregada).`;
        mixedFlag = 'Trastorno MIXTO grave: Acidosis metabólica + Acidosis respiratoria';
      } else if (lowHco3) {
        primary = 'Acidosis Metabólica Primaria';
        const wMid = 1.5 * hco3 + 8;
        const wLo = r1(wMid - 2);
        const wHi = r1(wMid + 2);
        compTitle = 'Fórmula de Winter (Compensación Respiratoria)';
        compFormula = `PaCO₂ esperada = (1,5 × ${hco3}) + 8 ± 2 = ${wLo} a ${wHi} mmHg`;
        if (paco2 > wHi) {
          compResult = `PaCO₂ real (${paco2}) > esperada (${wHi}) → retención relativa de CO₂ = Acidosis Respiratoria agregada (¡vigilar fatiga ventilatoria!).`;
          mixedFlag = 'Trastorno MIXTO: Acidosis metabólica + Acidosis respiratoria agregada';
        } else if (paco2 < wLo) {
          compResult = `PaCO₂ real (${paco2}) < esperada (${wLo}) → hiperventilación excesiva = Alcalosis Respiratoria agregada (ej. sepsis, salicilatos, dolor/hipoxemia).`;
          mixedFlag = 'Trastorno MIXTO: Acidosis metabólica + Alcalosis respiratoria agregada';
        } else {
          compResult = `PaCO₂ real (${paco2} mmHg) dentro del rango Winter (${wLo}–${wHi}) → compensación respiratoria adecuada (sin trastorno respiratorio agregado).`;
        }
      } else if (highCo2) {
        primary = 'Acidosis Respiratoria Primaria';
        const dCo2 = paco2 - 40;
        const hAc = r1(24 + 1.0 * (dCo2 / 10));
        const hChrLo = r1(24 + 3.5 * (dCo2 / 10));
        const hChrHi = r1(24 + 4.0 * (dCo2 / 10));
        compTitle = 'Compensación Renal (Aguda vs Crónica)';
        compFormula = `Aguda (+1/10): HCO₃⁻ ≈ ${hAc} (±2) · Crónica (+3,5–4/10): HCO₃⁻ ≈ ${hChrLo}–${hChrHi} (±2)`;
        if (hco3 < hAc - 2) {
          compResult = `HCO₃⁻ (${hco3}) menor a lo esperado incluso en fase aguda (${r1(hAc - 2)}) → Acidosis Metabólica agregada.`;
          mixedFlag = 'Trastorno MIXTO: Acidosis respiratoria + Acidosis metabólica';
        } else if (hco3 <= hAc + 2) {
          compResult = `HCO₃⁻ (${hco3}) coincide con compensación AGUDA (~${hAc} mEq/L): cuadro reciente (<24–48 h, ej. opioides, fatiga muscular, obstrucción aguda).`;
        } else if (hco3 < hChrLo - 1.5) {
          compResult = `HCO₃⁻ (${hco3}) está entre el valor agudo (${hAc}) y el crónico (${hChrLo}–${hChrHi}) → patrón clásico de Acidosis Respiratoria AGUDA SOBRE CRÓNICA (ej. EPOC retenedor descompensado).`;
          mixedFlag = 'Acidosis respiratoria AGUDA SOBRE CRÓNICA';
        } else if (hco3 <= hChrHi + 2) {
          compResult = `HCO₃⁻ (${hco3}) coincide con compensación CRÓNICA (>3–5 días, retención renal de bicarbonato).`;
        } else {
          compResult = `HCO₃⁻ (${hco3}) excede incluso la compensación crónica (${r1(hChrHi + 2)}) → Alcalosis Metabólica agregada (ej. uso de diuréticos/corticoides).`;
          mixedFlag = 'Trastorno MIXTO: Acidosis respiratoria crónica + Alcalosis metabólica';
        }
      } else {
        primary = 'Acidemia leve limítrofe';
        compTitle = 'Evaluación ácido-base';
        compFormula = 'pH <7,35 con PaCO₂ y HCO₃⁻ limítrofes';
        compResult = 'Verificar consistencia Henderson-Hasselbalch y Anión Gap.';
      }
    } else if (ph > 7.45) {
      primaryTone = 'warn';
      if (highHco3 && lowCo2) {
        primary = 'Alcalosis MIXTA (Metabólica + Respiratoria)';
        compTitle = 'Doble alcalemia primaria';
        compFormula = `HCO₃⁻ alto (${hco3}) + PaCO₂ baja (${paco2})`;
        compResult = 'Ambos ejes empujan hacia alcalemia severa (riesgo arritmias, tetania por Ca²⁺ iónico bajo y desplazamiento curva Hb a izquierda).';
        mixedFlag = 'Trastorno MIXTO: Alcalosis metabólica + Alcalosis respiratoria';
      } else if (highHco3) {
        primary = 'Alcalosis Metabólica Primaria';
        const dH = hco3 - 24;
        const pExp = r1(40 + 0.7 * dH);
        const pLo = r1(pExp - 5);
        const pHi = r1(Math.min(60, pExp + 5));
        compTitle = 'Compensación Respiratoria de Alcalosis Metabólica';
        compFormula = `PaCO₂ esperada = 40 + 0,7 × (${hco3} − 24) ± 5 = ${pLo} a ${pHi} mmHg (techo fisiológico ~55–60)`;
        if (paco2 < pLo) {
          compResult = `PaCO₂ real (${paco2}) menor a la esperada (${pLo}) → Alcalosis Respiratoria agregada.`;
          mixedFlag = 'Trastorno MIXTO: Alcalosis metabólica + Alcalosis respiratoria';
        } else if (paco2 > pHi) {
          compResult = `PaCO₂ real (${paco2}) mayor a la esperada (${pHi}) → Acidosis Respiratoria agregada (hipoventilación).`;
          mixedFlag = 'Trastorno MIXTO: Alcalosis metabólica + Acidosis respiratoria';
        } else {
          compResult = `PaCO₂ real (${paco2} mmHg) en rango esperado (${pLo}–${pHi}) → compensación respiratoria adecuada.`;
        }
      } else if (lowCo2) {
        primary = 'Alcalosis Respiratoria Primaria';
        const dCo2 = 40 - paco2;
        const hAc = r1(24 - 2.0 * (dCo2 / 10));
        const hChr = r1(24 - 5.0 * (dCo2 / 10));
        compTitle = 'Compensación Renal (Aguda vs Crónica)';
        compFormula = `Aguda (−2/10): HCO₃⁻ ≈ ${hAc} (±2) · Crónica (−4 a −5/10): HCO₃⁻ ≈ ${hChr} (±2)`;
        if (hco3 > hAc + 2) {
          compResult = `HCO₃⁻ (${hco3}) más alto que el esperado agudo (${r1(hAc + 2)}) → Alcalosis Metabólica agregada.`;
          mixedFlag = 'Trastorno MIXTO: Alcalosis respiratoria + Alcalosis metabólica';
        } else if (hco3 >= hAc - 2) {
          compResult = `HCO₃⁻ (${hco3}) consistente con Alcalosis Respiratoria AGUDA (ej. TEP, ansiedad, dolor, hipoxemia aguda).`;
        } else if (hco3 >= hChr - 2) {
          compResult = `HCO₃⁻ (${hco3}) consistente con Alcalosis Respiratoria CRÓNICA (ej. embarazo, altura, hepatopatía, sepsis subaguda) — si el cuadro es agudo (<24 h), sospechar Acidosis Metabólica asociada!`;
        } else {
          compResult = `HCO₃⁻ (${hco3}) aún menor al esperado crónico (${r1(hChr - 2)}) → Acidosis Metabólica agregada (ej. intoxicación por salicilatos o sepsis!).`;
          mixedFlag = 'Trastorno MIXTO: Alcalosis respiratoria + Acidosis metabólica';
        }
      } else {
        primary = 'Alcalemia leve limítrofe';
        compTitle = 'Evaluación ácido-base';
        compFormula = 'pH >7,45 con PaCO₂ y HCO₃⁻ cercanos a rango';
        compResult = 'Verificar consistencia Henderson-Hasselbalch.';
      }
    } else {
      // pH 7.35 - 7.45
      if (lowHco3 && lowCo2) {
        primary = 'Trastorno MIXTO con pH normal: Acidosis Metabólica + Alcalosis Respiratoria';
        primaryTone = 'warn';
        const wMid = 1.5 * hco3 + 8;
        compTitle = 'Regla de Oro: la compensación fisiológica NO normaliza el pH';
        compFormula = `Winter = ${r1(wMid - 2)}–${r1(wMid + 2)} mmHg vs PaCO₂ real ${paco2} mmHg`;
        compResult = `Con HCO₃⁻ ${hco3} y PaCO₂ ${paco2} en pH normal (${r2(ph)}), coexisten dos trastornos primarios opuestos (clásico de intoxicación por salicilatos o sepsis precoz).`;
        mixedFlag = 'Trastorno MIXTO enmascarado en pH normal (Ac. Metabólica + Alc. Respiratoria)';
      } else if (highHco3 && highCo2) {
        primary = 'Trastorno MIXTO con pH normal: Acidosis Respiratoria + Alcalosis Metabólica';
        primaryTone = 'warn';
        compTitle = 'Regla de Oro: la compensación fisiológica NO normaliza el pH';
        compFormula = `PaCO₂ ${paco2} mmHg + HCO₃⁻ ${hco3} mEq/L en pH ${r2(ph)}`;
        compResult = 'Coexisten retención crónica/aguda de CO₂ y alcalosis metabólica primaria (clásico en EPOC tratado con diuréticos o corticoides).';
        mixedFlag = 'Trastorno MIXTO enmascarado en pH normal (Ac. Respiratoria + Alc. Metabólica)';
      } else {
        primary = 'Equilibrio Ácido-Base en Rango Normal (revisar Anión Gap!)';
        primaryTone = 'ok';
        compTitle = 'Sin acidemia ni alcalemia manifiesta';
        compFormula = 'pH 7,35–7,45 · PaCO₂ 35–45 · HCO₃⁻ 22–26';
        compResult = 'Siempre calcular Anión Gap corregido: un AG elevado con pH y HCO₃⁻ normales delata Acidosis Metabólica AG alto + Alcalosis Metabólica simultáneas.';
      }
    }

    // 3. Anión Gap clásico, corregido por albúmina y Delta-Delta
    const ag = r1(na - (cl + hco3));
    const agCorr = r1(ag + 2.5 * (4.0 - alb));
    const isHighAg = agCorr > 14 || (agCorr > 12 && hco3 < 22);
    let agLabel = isHighAg ? 'Anión Gap ELEVADO (>12)' : (agCorr > 12 ? 'Anión Gap Limítrofe (12–14)' : 'Anión Gap NORMAL (8–12)');
    let agNote = '';
    if (alb < 3.5 && ag <= 12 && agCorr > 12) {
      agNote = `🚨 ¡Hipoalbuminemia (${alb} g/dL) enmascaraba un AG elevado! AG clásico ${ag} parecía normal, pero AG corregido = ${agCorr} mEq/L.`;
    } else if (isHighAg) {
      agNote = 'Pensar en GOLDMARK / MUDPILES: Glicoles, Oxoprolina, L-Lactato, D-Lactato, Metanol, Aspirina (salicilatos), Falla Renal (uremia), Cetoacidosis (CAD/alcohólica).';
    } else if (hco3 < 22) {
      agNote = 'Acidosis metabólica con AG normal (hiperclorémica): pérdida GI de HCO₃⁻ (diarrea, fístula), Acidosis Tubular Renal (ATR 1/2/4) o exceso de SF 0,9%.';
    } else {
      agNote = 'Sin acumulación de aniones no medidos.';
    }

    let deltaDelta = null;
    if (isHighAg) {
      const dAg = r1(agCorr - 12);
      const dHco3 = r1(24 - hco3);
      if (dHco3 <= 0) {
        deltaDelta = {
          ratio: '∞ (HCO₃⁻ ≥ 24)',
          dAg,
          dHco3,
          tone: 'warn',
          interp: 'ΔAG elevado con HCO₃⁻ normal o alto → Acidosis Metabólica AG alto + Alcalosis Metabólica oculta (ej. vómitos o diuréticos coexistentes).'
        };
        if (!mixedFlag) mixedFlag = 'Trastorno MIXTO oculto (Delta-Delta): Ac. Met. AG alto + Alcalosis Metabólica';
      } else {
        const ratio = r2(dAg / dHco3);
        if (ratio < 1.0) {
          deltaDelta = {
            ratio: String(ratio),
            dAg,
            dHco3,
            tone: 'warn',
            interp: `ΔAG/ΔHCO₃⁻ = ${ratio} (<1,0): el HCO₃⁻ cayó MÁS de lo que subió el AG → coexiste Acidosis Metabólica Hiperclorémica (AG normal) (ej. diarrea + lactato, o CAD en hidratación con SF 0,9%).`
          };
          if (!mixedFlag) mixedFlag = 'Trastorno MIXTO (Delta-Delta <1): Ac. Met. AG alto + Ac. Met. Hiperclorémica';
        } else if (ratio <= 2.0) {
          deltaDelta = {
            ratio: String(ratio),
            dAg,
            dHco3,
            tone: 'ok',
            interp: `ΔAG/ΔHCO₃⁻ = ${ratio} (1,0–2,0): Acidosis Metabólica de Anión Gap alto PURA (sin otro trastorno metabólico oculto).`
          };
        } else {
          deltaDelta = {
            ratio: String(ratio),
            dAg,
            dHco3,
            tone: 'warn',
            interp: `ΔAG/ΔHCO₃⁻ = ${ratio} (>2,0): el HCO₃⁻ cayó MENOS de lo que subió el AG → coexiste Alcalosis Metabólica oculta (ej. vómitos) o compensación previa de Acidosis Respiratoria crónica.`
          };
          if (!mixedFlag) mixedFlag = 'Trastorno MIXTO oculto (Delta-Delta >2): Ac. Met. AG alto + Alcalosis Metabólica';
        }
      }
    }

    // 4. Oxigenación (Gradiente A-a y PaFi)
    const pAO2 = r1(fio2 * 713 - paco2 / 0.8);
    const aaGrad = r1(pAO2 - pao2);
    const pafi = Math.round(pao2 / fio2);
    let aaInterp = '';
    let aaTone = 'ok';
    if (aaGrad <= 15) {
      aaInterp = pao2 < 80
        ? 'Gradiente A-a NORMAL (≤15 mmHg) con hipoxemia → causa extrapulmonar: HIPOVENTILACIÓN pura (opioides/neuromuscular) o altura.'
        : 'Gradiente A-a normal (intercambio alvéolo-capilar conservado).';
      aaTone = pao2 < 80 ? 'warn' : 'ok';
    } else if (aaGrad <= 25) {
      aaInterp = 'Gradiente A-a levemente elevado (en adulto mayor recordar límite normal ≈ edad/4 + 4).';
      aaTone = 'warn';
    } else {
      aaInterp = 'Gradiente A-a ELEVADO (>25 mmHg) → trastorno intrapulmonar: alteración V/Q (TEP, neumonía, EPOC), shunt o difusión.';
      aaTone = 'err';
    }
    let pafiLabel = pafi >= 300 ? 'Normal (≥300)' : (pafi >= 200 ? 'Hipoxemia / SDRA leve (200–299)' : (pafi >= 100 ? 'SDRA moderado (100–199)' : 'SDRA severo (<100)'));

    // 5. Sodio, Osmolaridad, Katz, Agua Libre, Adrogué-Madias & Potasio
    const osmCalc = r1(2 * na + glu / 18 + bun / 2.8);
    const osmEfec = r1(2 * na + glu / 18);
    const naKatz16 = glu > 100 ? r1(na + 1.6 * ((glu - 100) / 100)) : na;
    const naKatz24 = glu > 400 ? r1(na + 2.4 * ((glu - 100) / 100)) : null;
    const act = r1(prof.act * kg);
    const deltaNaPerL = r1((sol.na - na) / (act + 1));

    let naStatus = 'Normonatremia (135–145 mEq/L)';
    let naTone = 'ok';
    let fwd140 = null;
    let fwd145 = null;
    let naAdvice = '';
    if (na > 145) {
      naStatus = na >= 160 ? 'Hipernatremia SEVERA (≥160)' : 'Hipernatremia (>145)';
      naTone = na >= 160 ? 'err' : 'warn';
      fwd140 = r2(act * (na / 140 - 1));
      fwd145 = r2(act * (na / 145 - 1));
      naAdvice = `Déficit agua libre (meta 140): ${fwd140} L (${Math.round(fwd140 * 1000)} mL) · Meta 145: ${fwd145} L (${Math.round(fwd145 * 1000)} mL). Techo seguridad: bajar ≤10–12 mEq/L/24 h (≤0,5 mEq/L/h) para evitar EDEMA CEREBRAL.`;
    } else if (na < 135) {
      naStatus = na < 120 ? 'Hiponatremia GRAVE (<120)' : (na < 130 ? 'Hiponatremia moderada' : 'Hiponatremia leve');
      naTone = na < 125 ? 'err' : 'warn';
      const boloMin = Math.min(100, Math.round(kg * 2));
      const boloMax = Math.min(100, Math.round(kg * 3));
      naAdvice = `Techo seguridad: subir ≤8 mEq/L en 24 h (máx 10; alto riesgo ≤6–8) contra MIELINÓLISIS PONTINA. Si convulsión/coma → bolo NaCl 3% 2–3 mL/kg = ${boloMin}–${boloMax} mL EV en 10–15 min.`;
      if (glu > 250 && naKatz16 >= 135) {
        naAdvice = `⚠️ Pseudohiponatremia hiperosmolar (translocacional) por hiperglicemia: Na⁺ corregido Katz (1,6) = ${naKatz16} mEq/L${naKatz24 ? ` (con factor 2,4 = ${naKatz24})` : ''} → el sodio real NO está bajo!`;
        naTone = 'pri';
      }
    }

    let adrogueAdvice = '';
    if (Math.abs(deltaNaPerL) >= 0.1) {
      const target = na > 145 ? 10 : 8;
      const volMl = Math.round((target / Math.abs(deltaNaPerL)) * 1000);
      const dir = deltaNaPerL > 0 ? 'SUBIRÍA' : 'BAJARÍA';
      const mismatch = (na > 145 && deltaNaPerL > 0) || (na < 135 && deltaNaPerL < 0);
      adrogueAdvice = `1 L de ${sol.label} ${dir} el Na⁺ en ${deltaNaPerL > 0 ? '+' : ''}${deltaNaPerL} mEq/L.${mismatch ? ' ⚠️ ¡Dirección opuesta a la deseada!' : ` Para variar ${target} mEq/L en 24 h (límite seguro) se requerirían ≈ ${volMl} mL (${Math.round(volMl / 24)} mL/h), ajustando con ELP seriados.`}`;
    } else {
      adrogueAdvice = `1 L de ${sol.label} mantiene el Na⁺ prácticamente neutro (${deltaNaPerL} mEq/L/L).`;
    }

    let kStatus = 'Normokalemia (3,5–5,0 mEq/L)';
    let kTone = 'ok';
    let kNote = '';
    if (k > 5.5) {
      kStatus = k >= 6.5 ? 'Hiperkalemia SEVERA (≥6,5 — Riesgo Paro!)' : 'Hiperkalemia (>5,5)';
      kTone = k >= 6.0 ? 'err' : 'warn';
      kNote = 'ECG inmediato (T picudas → PR largo → QRS ancho → sinusoidal). Secuencia: 1° Estabilizar membrana (Gluconato Ca²⁺ 10%), 2° Shift intracelular (Insulina+Glucosa + Salbutamol NBZ), 3° Eliminar K⁺ (Furosemida / resinas / diálisis).';
    } else if (k < 3.5) {
      kStatus = k < 2.5 ? 'Hipokalemia SEVERA (<2,5 — Riesgo Arritmia)' : 'Hipokalemia (<3,5)';
      kTone = k < 3.0 ? 'err' : 'warn';
      kNote = 'ECG (T aplanada, onda U, QT largo, ST descendido). Reposición periférica máx 40 mEq/L (ped: ≤0,3–0,5 mEq/kg/h; adulto: ≤10–20 mEq/h). Corregir Mg²⁺ si refractaria!';
    }

    return {
      ph, paco2, hco3, pao2, fio2Pct, na, cl, k, alb, glu, bun, kg, prof, sol,
      phCalc, hhWarning,
      primary, primaryTone, compTitle, compFormula, compResult, mixedFlag,
      ag, agCorr, isHighAg, agLabel, agNote, deltaDelta,
      pAO2, aaGrad, aaInterp, aaTone, pafi, pafiLabel,
      osmCalc, osmEfec, naKatz16, naKatz24, act, deltaNaPerL,
      naStatus, naTone, fwd140, fwd145, naAdvice, adrogueAdvice,
      kStatus, kTone, kNote
    };
  }

  // =========================================================================
  // BANCO DE 20 CASOS CLÍNICOS PROGRESIVOS (PEDIATRÍA + MI / GERIATRÍA / URG)
  // =========================================================================
  const LAB_CASES = [
    {
      id: 'LG-01',
      area: 'pediatria',
      areaLabel: '🧒 Pediatría',
      title: 'Cetoacidosis diabética (CAD) pediátrica',
      fichaCode: 'HOSP-47',
      vignette: 'Escolar de 8 años (28 kg) con poliuria 2 semanas, vómitos, respiración de Kussmaul y deshidratación moderada sin shock.',
      preset: { ph: 7.17, paco2: 20, hco3: 7, pao2: 104, fio2: 21, na: 129, cl: 91, k: 5.1, alb: 4.0, glu: 540, bun: 28, kg: 28, profile: 'ped', sol: 'sf09' },
      extras: 'Cetonemia 5,6 mmol/L · Lactato 1,8 mmol/L',
      q1: {
        prompt: '1. ¿Cuál es el diagnóstico ácido-base y del sodio más exacto?',
        options: [
          'Acidosis metabólica de Anión Gap alto pura con compensación respiratoria adecuada + pseudohiponatremia hiperosmolar (Na⁺ corregido normal)',
          'Acidosis metabólica hiperclorémica (AG normal) + hiponatremia hipotónica grave',
          'Acidosis mixta (metabólica + respiratoria) por retención de CO₂',
          'Alcalosis respiratoria primaria con acidosis láctica oculta'
        ],
        correct: 0
      },
      q2: {
        prompt: '2. ¿Cuál es la conducta clínica inicial más segura (peso 28 kg)?',
        options: [
          'Bolo SF 0,9% 10 mL/kg (280 mL en 30–60 min), retrasar BIC insulina 1–2 h (0,05–0,1 UI/kg/h SIN bolo) y agregar KCl al confirmar diuresis (K⁺ <5,5)',
          'Bolo NaCl 3% 3 mL/kg por Na⁺ medido de 129 + bolo insulina EV 0,1 UI/kg',
          'Bicarbonato de sodio 2 mEq/kg EV de inmediato por pH 7,17',
          'No agregar potasio durante las primeras 24 h porque el K⁺ basal está en 5,1'
        ],
        correct: 0
      },
      mathSteps: [
        'pH 7,17 + HCO₃⁻ 7 → Acidosis metabólica primaria.',
        'Winter = (1,5 × 7) + 8 ± 2 = 16,5–20,5 mmHg → PaCO₂ real 20 mmHg = compensación respiratoria adecuada.',
        'AG = 129 − (91 + 7) = 31 (elevado). ΔAG/ΔHCO₃⁻ = (31−12)/(24−7) = 19/17 = 1,12 (entre 1–2 → AG alto pura).',
        'Na⁺ corregido Katz (1,6) = 129 + 1,6 × 4,4 = 136 mEq/L (factor 2,4 en >400 = 139,6 mEq/L) → sodio real NORMAL!'
      ],
      ucVsEunacom: {
        uc: 'ISPAD 2022 / Ped UC: Bolo 10 mL/kg en 30–60 min si sin shock, insulina diferida 1–2 h sin bolo, K⁺ precoz pese a K⁺ basal normal-alto (déficit corporal total de K⁺), jamás bicarbonato de rutina.',
        eunacom: 'Trampa doble frecuente: 1) No tratar el Na⁺ medido de 129 como hiponatremia (corregir por glicemia con Katz); 2) Recordar que el K⁺ cae bruscamente al iniciar insulina.'
      }
    },
    {
      id: 'LG-02',
      area: 'interna',
      areaLabel: '🫀 Med. Interna',
      title: 'Sepsis láctica + Alcalosis respiratoria + Hipoalbuminemia',
      fichaCode: 'HOSP-13',
      vignette: 'Mujer de 68 años (68 kg) con pielonefritis aguda grave, fiebre 39,4 °C, taquipnea 32 rpm, PA 86/50 mmHg, desnutrición proteica.',
      preset: { ph: 7.36, paco2: 22, hco3: 12, pao2: 68, fio2: 40, na: 138, cl: 106, k: 4.3, alb: 2.0, glu: 165, bun: 34, kg: 68, profile: 'adultF', sol: 'rl' },
      extras: 'Lactato 6,4 mmol/L · Albúmina 2,0 g/dL · FiO₂ 40%',
      q1: {
        prompt: '1. ¿Por qué el pH es 7,36 (normal) pese a HCO₃⁻ 12 y PaCO₂ 22?',
        options: [
          'Trastorno MIXTO (Acidosis metabólica AG alto láctica + Alcalosis respiratoria primaria por sepsis) con AG corregido = 25 (hipoalbuminemia suma +5 al AG)',
          'Acidosis metabólica perfectamente compensada (la compensación normalizó el pH)',
          'Gases normales sin trastorno relevante porque pH está entre 7,35 y 7,45',
          'Alcalosis respiratoria crónica pura compensada por el riñón'
        ],
        correct: 0
      },
      q2: {
        prompt: '2. ¿Cuál es la conducta clínica inmediata prioritaria?',
        options: [
          'Paquete sepsis 1ª hora: hemocultivos + ATB EV amplio espectro + resucitación cristaloide balanceado (RL) 30 mL/kg guiado por perfusión/lactato + soporte O₂ (PaFi 170)',
          'Administrar Bicarbonato EV como primera medida porque el lactato es 6,4',
          'Sedación con benzodiazepinas para frenar la hiperventilación y subir la PaCO₂',
          'Observar en sala básica porque el pH es 7,36'
        ],
        correct: 0
      },
      mathSteps: [
        'Regla de oro: la compensación fisiológica NUNCA normaliza el pH en acidosis metabólica severa → pH 7,36 con HCO₃⁻ 12 y PaCO₂ 22 delata trastorno MIXTO.',
        'Winter = (1,5 × 12) + 8 ± 2 = 24–28 mmHg → PaCO₂ real 22 (<24) confirma Alcalosis Respiratoria agregada.',
        'AG clásico = 138 − (106 + 12) = 20; AG corregido = 20 + 2,5 × (4,0 − 2,0) = 25 (hipoalbuminemia restaba 5!). ΔAG/ΔHCO₃⁻ = 13/12 = 1,08.',
        'PaFi = 68 / 0,40 = 170 mmHg (SDRA moderado / hipoxemia significativa) con Gradiente A-a = 189,7 mmHg.'
      ],
      ucVsEunacom: {
        uc: 'Medicina Interna UC / Surviving Sepsis: Corregir siempre el AG por albúmina en pacientes críticos/sépticos (+2,5 por cada -1 g/dL bajo 4); preferir cristaloides balanceados (RL) sobre SF.',
        eunacom: 'Clásico de gases: pH normal + PaCO₂ baja + HCO₃⁻ bajo SIEMPRE indica trastorno mixto (sepsis precoz o salicilatos). Nunca dar bicarbonato en acidosis láctica con pH >7,15–7,20.'
      }
    },
    {
      id: 'LG-03',
      area: 'pediatria',
      areaLabel: '🧒 Pediatría',
      title: 'Diarrea aguda grave: Acidosis hiperclorémica (AG normal)',
      fichaCode: 'HOSP-08',
      vignette: 'Lactante de 11 meses (9,5 kg) con 3 días de diarrea acuosa profusa, ojos hundidos y taquipnea sin dificultad obstructiva.',
      preset: { ph: 7.27, paco2: 27, hco3: 12, pao2: 96, fio2: 21, na: 137, cl: 114, k: 3.1, alb: 4.0, glu: 86, bun: 26, kg: 9.5, profile: 'ped', sol: 'rl' },
      extras: 'Lactato 1,3 mmol/L · K⁺ 3,1 mEq/L',
      q1: {
        prompt: '1. ¿Qué trastorno ácido-base presenta exactamente?',
        options: [
          'Acidosis metabólica con Anión Gap NORMAL (hiperclorémica) adecuadamente compensada + hipokalemia',
          'Acidosis metabólica con Anión Gap alto por acidosis láctica severa',
          'Acidosis respiratoria aguda por fatiga diafragmática',
          'Acidosis metabólica AG normal + acidosis respiratoria agregada'
        ],
        correct: 0
      },
      q2: {
        prompt: '2. ¿Cuál es el manejo hidroelectrolítico de elección?',
        options: [
          'Rehidratación con cristaloide isotónico (idealmente Ringer Lactato o SRO hipoosmolar si tolera) + reposición de K⁺ una vez confirmada diuresis; NO dar bicarbonato de rutina',
          'Bolo de Bicarbonato de sodio 3 mEq/kg sin rehidratar',
          'Solución hipertónica NaCl 3% EV',
          'KCl en bolo rápido EV 1 mEq/kg en 5 minutos por K⁺ de 3,1'
        ],
        correct: 0
      },
      mathSteps: [
        'pH 7,27 + HCO₃⁻ 12 → Acidosis metabólica primaria.',
        'Winter = (1,5 × 12) + 8 ± 2 = 24–28 mmHg → PaCO₂ real 27 mmHg = compensación respiratoria adecuada.',
        'AG = 137 − (114 + 12) = 11 mEq/L (NORMAL: 8–12) con Cl⁻ elevado (114) → Acidosis hiperclorémica por pérdida fecal directa de HCO₃⁻ y K⁺.'
      ],
      ucVsEunacom: {
        uc: 'Ped UC: En acidosis hiperclorémica por GEA, el Ringer Lactato aporta lactato metabolizado a HCO₃⁻ y evita empeorar la hipercloremia respecto a grandes volúmenes de SF 0,9%.',
        eunacom: 'EUNACOM: Diarrea aguda es la causa #1 de acidosis metabólica con Anión Gap NORMAL (hiperclorémica) e hipokalemia; recordar también ATR y exceso de SF 0,9%.'
      }
    },
    {
      id: 'LG-04',
      area: 'pediatria',
      areaLabel: '🧒 Pediatría',
      title: 'Estenosis hipertrófica del píloro (Alcalosis hipoCl/hipoK)',
      fichaCode: 'AMB-14',
      vignette: 'Lactante varón de 5 semanas (4,2 kg) con vómitos explosivos NO biliosos postprandiales progresivos hace 10 días, ávido por succionar.',
      preset: { ph: 7.53, paco2: 49, hco3: 40, pao2: 86, fio2: 21, na: 135, cl: 83, k: 2.7, alb: 4.2, glu: 84, bun: 24, kg: 4.2, profile: 'ped', sol: 'sf09' },
      extras: 'Cl⁻ 83 · K⁺ 2,7 · Eco abdominal confirma canal pilórico engrosado',
      q1: {
        prompt: '1. ¿Qué alteración hidroelectrolítica patognomónica presenta?',
        options: [
          'Alcalosis metabólica hipoclorémica e hipokalémica adecuadamente compensada (aciduria paradójica si se mide pH urinario)',
          'Acidosis metabólica hiperclorémica con hiperkalemia',
          'Alcalosis respiratoria primaria por llanto',
          'Alcalosis metabólica cloro-resistente por hiperaldosteronismo primario'
        ],
        correct: 0
      },
      q2: {
        prompt: '2. ¿Cuál es la secuencia obligatoria respecto a fluidos y cirugía?',
        options: [
          'NO operar de urgencia: primero reanimar y corregir volumen, Cl⁻ y K⁺ con SF 0,9% + KCl (tras diuresis) hasta HCO₃⁻ <30 y Cl⁻ >100; luego piloromiotomía de Ramstedt',
          'Llevar inmediatamente a pabellón antes de corregir ELP para detener los vómitos',
          'Administrar Ácido Clorhídrico EV y operar en 1 hora',
          'Dar bicarbonato y operar sin hidratación previa'
        ],
        correct: 0
      },
      mathSteps: [
        'pH 7,53 + HCO₃⁻ 40 → Alcalosis metabólica severa por pérdida de HCl gástrico + contracción de volumen (hiperaldosteronismo secundario → pérdida renal de K⁺ y H⁺ = aciduria paradójica).',
        'Compensación esperada: PaCO₂ = 40 + 0,7 × (40 − 24) ± 5 = 46,2–56,2 mmHg → PaCO₂ real 49 = compensada.',
        'Cl⁻ 83 y K⁺ 2,7 confirman alcalosis cloro-sensible (responde a SF 0,9% + KCl).'
      ],
      ucVsEunacom: {
        uc: 'Manual Ped UC: La estenosis pilórica es una URGENCIA MÉDICA (hidroelectrolítica), NO quirúrgica inmediata; operar con alcalosis/hipokalemia conlleva apnea postoperatoria y arritmias.',
        eunacom: 'Pregunta fija EUNACOM: RN/lactante 3–6 sem con vómitos no biliosos en proyectil + alcalosis metabólica hipoclorémica hipokalémica → Eco abdominal → corregir ELP con SF + KCl → piloromiotomía.'
      }
    },
    {
      id: 'LG-05',
      area: 'urgencias',
      areaLabel: '🚑 Urgencias',
      title: 'Intoxicación por Salicilatos (Mixto clásico)',
      fichaCode: 'HOSP-25',
      vignette: 'Mujer de 22 años (60 kg) consulta 5 h tras ingesta voluntaria masiva de comprimidos analgésicos: tinnitus, taquipnea 30 rpm, diaforesis y náuseas.',
      preset: { ph: 7.44, paco2: 20, hco3: 13, pao2: 100, fio2: 21, na: 141, cl: 104, k: 3.4, alb: 4.0, glu: 78, bun: 16, kg: 60, profile: 'adultF', sol: 'sf09' },
      extras: 'Salicilemia pendiente · Tinnitus bilateral',
      q1: {
        prompt: '1. ¿Cuál es el patrón ácido-base patognomónico de esta intoxicación?',
        options: [
          'Trastorno MIXTO: Alcalosis respiratoria primaria (estímulo directo del centro respiratorio) + Acidosis metabólica de Anión Gap alto (desacoplamiento fosforilación oxidativa)',
          'Alcalosis respiratoria pura sin trastorno metabólico',
          'Acidosis metabólica AG alto con compensación respiratoria normal',
          'Acidosis metabólica hiperclorémica pura'
        ],
        correct: 0
      },
      q2: {
        prompt: '2. ¿Cuál es el tratamiento específico fundamental para eliminar el tóxico?',
        options: [
          'Alcalinización urinaria con Bicarbonato de sodio EV (meta pH urinario 7,5–8,0 sin superar pH sérico 7,55) + reposición de K⁺ + carbón activado si precoz; hemodiálisis si grave/SNC/edema pulmonar',
          'Acidificación urinaria con Vitamina C para atrapar salicilatos',
          'Intubar y bajar la frecuencia respiratoria a 12 rpm para normalizar PaCO₂ a 40',
          'N-acetilcisteína EV como antídoto específico'
        ],
        correct: 0
      },
      mathSteps: [
        'pH 7,44 (normal-alto!) con PaCO₂ 20 y HCO₃⁻ 13 → doble trastorno primario opuesto.',
        'Winter = (1,5 × 13) + 8 ± 2 = 25,5–29,5 mmHg → PaCO₂ 20 (<25,5) confirma Alcalosis Respiratoria agregada.',
        'AG = 141 − (104 + 13) = 24 (elevado) · ΔAG/ΔHCO₃⁻ = 12/11 = 1,09.',
        'OJO mortal: si intubas y bajas la ventilación minuto, la PaCO₂ sube, el pH cae y el ácido salicílico no ionizado entra masivamente al cerebro!'
      ],
      ucVsEunacom: {
        uc: 'CITUC / Urgencias UC: Alcalinización urinaria (trampa iónica) + mantener normokalemia (si hipoK⁺ el riñón no excreta HCO₃⁻ y no alcaliniza orina!); evitar intubación salvo agotamiento, manteniendo hiperventilación si se intuba.',
        eunacom: 'Clásico toxicología: Tinnitus + taquipnea + pH normal/alcalino + PaCO₂ baja + AG alto = Salicilatos → Bicarbonato EV para alcalinización urinaria (y hemodiálisis si >90–100 mg/dL, coma o falla renal).'
      }
    },
    {
      id: 'LG-06',
      area: 'urgencias',
      areaLabel: '🚑 Urgencias',
      title: 'Intoxicación por Metanol / Etilenglicol (Gap Osmolar + AG)',
      fichaCode: 'HOSP-25',
      vignette: 'Hombre de 45 años (75 kg) traído por visión borrosa ("como tormenta de nieve"), cefalea y agitación tras ingerir licor clandestino hace 14 h.',
      preset: { ph: 7.26, paco2: 23, hco3: 10, pao2: 100, fio2: 21, na: 139, cl: 102, k: 4.5, alb: 4.0, glu: 108, bun: 14, kg: 75, profile: 'adultM', sol: 'sf09' },
      extras: 'Osmolaridad MEDIDA = 326 mOsm/kg · Escotoma central y edema papilar',
      q1: {
        prompt: '1. ¿Qué revela el cálculo del Anión Gap y del Gap Osmolar?',
        options: [
          'Acidosis metabólica de AG alto (27) compensada + Gap Osmolar elevado (+37 mOsm/kg >10), altamente sugestivo de alcohol tóxico (Metanol)',
          'Acidosis metabólica hiperclorémica con Gap Osmolar normal',
          'Intoxicación pura por etanol (no eleva AG de forma severa sin cetoacidosis)',
          'Acidosis respiratoria con hiperosmolaridad por urea'
        ],
        correct: 0
      },
      q2: {
        prompt: '2. ¿Cuál es el tratamiento antídoto de elección inmediato?',
        options: [
          'Bloquear Alcohol Deshidrogenasa con Fomepizol EV (o Etanol EV/VO si no hay Fomepizol) + Ácido Folínico/Fólico (en metanol) + Bicarbonato EV + Hemodiálisis precoz',
          'Flumazenil EV + carbón activado en dosis repetidas',
          'Solo observación e hidratación con SF 0,9% hasta eliminar por orina',
          'Naloxona EV + Tiamina como único tratamiento'
        ],
        correct: 0
      },
      mathSteps: [
        'pH 7,26 + HCO₃⁻ 10 → Winter = 15 + 8 ± 2 = 21–25 mmHg (PaCO₂ 23 = compensada).',
        'AG = 139 − (102 + 10) = 27 (muy elevado por ácido fórmico). ΔAG/ΔHCO₃⁻ = 15/14 = 1,07.',
        'Osm calculada = 2(139) + 108/18 + 14/2,8 = 278 + 6 + 5 = 289 mOsm/kg.',
        'Gap Osmolar = Osm medida (326) − Osm calculada (289) = +37 mOsm/kg (normal <10)!'
      ],
      ucVsEunacom: {
        uc: 'CITUC UC: Fomepizol 15 mg/kg carga es 1ª línea (en Chile si no está disponible inmediato, Etanol EV/VO para mantener alcoholemia 100–150 mg/dL); Ácido Folínico en metanol (Tiamina+Piridoxina en etilenglicol); hemodiálisis si pH <7,25 o compromiso visual.',
        eunacom: 'EUNACOM: Visión borrosa/ceguera + acidosis AG alto + Gap Osmolar >10 = Metanol; cristales de oxalato de calcio en orina + IRA = Etilenglicol. El carbón activado NO absorbe alcoholes!'
      }
    },
    {
      id: 'LG-07',
      area: 'interna',
      areaLabel: '🫀 Med. Interna',
      title: 'EPOC descompensado: Acidosis respiratoria aguda sobre crónica',
      fichaCode: 'HOSP-13',
      vignette: 'Hombre de 71 años (72 kg), fumador 60 paq/año con EPOC GOLD D, ingresa somnoliento con broncoespasmo tras recibir O₂ de alto flujo (mascarilla) en ambulancia.',
      preset: { ph: 7.27, paco2: 72, hco3: 32, pao2: 52, fio2: 28, na: 138, cl: 96, k: 4.6, alb: 3.6, glu: 115, bun: 22, kg: 72, profile: 'adultM', sol: 'sf09' },
      extras: 'FiO₂ actual 28% (Venturi) · PaFi 186',
      q1: {
        prompt: '1. ¿Cómo interpretas el pH 7,27 con PaCO₂ 72 y HCO₃⁻ 32?',
        options: [
          'Acidosis respiratoria AGUDA SOBRE CRÓNICA (HCO₃⁻ 32 está intermedio entre compensación aguda 27,2 y crónica 35,2–36,8)',
          'Acidosis respiratoria aguda pura (sin retención crónica previa)',
          'Alcalosis metabólica primaria con hipoventilación compensatoria',
          'Acidosis metabólica con retención de CO₂'
        ],
        correct: 0
      },
      q2: {
        prompt: '2. ¿Cuál es el manejo ventilatorio y de oxígeno de elección?',
        options: [
          'Titular O₂ controlado para meta SatO₂ 88–92% (evitar hiperoxia) + broncodilatadores + corticoide sistémico + Vent. Mecánica No Invasiva (VMNI / BiPAP) precoz',
          'Poner mascarilla de no reinhalación 15 L/min para subir SatO₂ a 100%',
          'Administrar Bicarbonato de sodio EV para llevar pH a 7,40',
          'Dar de alta con inhaladores sin apoyo ventilatorio'
        ],
        correct: 0
      },
      mathSteps: [
        'pH 7,27 + PaCO₂ 72 → Acidosis respiratoria primaria (ΔPaCO₂ = +32 mmHg).',
        'HCO₃⁻ esperado agudo = 24 + 1 × 3,2 = 27,2 (±2) · Esperado crónico = 24 + 3,5–4 × 3,2 = 35,2–36,8 (±2).',
        'HCO₃⁻ real 32 cae justo entre ambos → retenedor crónico (basal HCO₃⁻ ~30) con agudización reciente de hipercapnia!',
        'PAO₂ = 0,28 × 713 − 72/0,8 = 199,6 − 90 = 109,6 → Gradiente A-a = 57,6 mmHg (alteración V/Q).'
      ],
      ucVsEunacom: {
        uc: 'Medicina Interna UC / GOLD 2025: En EPOC agudizado con acidosis respiratoria (pH ≤7,35 y PaCO₂ ≥45), la VMNI (BiPAP) reduce mortalidad e intubación; meta estricta SatO₂ 88–92% (evita efecto Haldane y empeoramiento V/Q).',
        eunacom: 'GES 38 (EPOC) / EUNACOM: Meta SatO₂ en EPOC retenedor = 88–92%; jamás dar bicarbonato en acidosis respiratoria (genera más CO₂!); indicación clásica de VMNI = pH <7,35 con hipercapnia.'
      }
    },
    {
      id: 'LG-08',
      area: 'interna',
      areaLabel: '🫀 Med. Interna',
      title: 'Tromboembolismo pulmonar (TEP): Alcalosis resp. + A-a alto',
      fichaCode: 'HOSP-13',
      vignette: 'Mujer de 54 años (66 kg), 10 días post-artroplastía de rodilla, presenta disnea súbita, taquicardia 118 lpm y dolor pleurítico, con Rx de tórax normal.',
      preset: { ph: 7.53, paco2: 26, hco3: 21, pao2: 58, fio2: 21, na: 139, cl: 107, k: 3.9, alb: 4.0, glu: 102, bun: 15, kg: 66, profile: 'adultF', sol: 'sf09' },
      extras: 'Aire ambiental (FiO₂ 21%) · Score Wells alto (7,5 pts)',
      q1: {
        prompt: '1. ¿Cuál es el patrón gasométrico clásico de este cuadro?',
        options: [
          'Alcalosis respiratoria AGUDA pura + Hipoxemia con Gradiente A-a marcadamente elevado (59,2 mmHg)',
          'Alcalosis respiratoria crónica con Gradiente A-a normal (hipoventilación)',
          'Alcalosis metabólica primaria por ansiedad',
          'Gases normales porque la Rx de tórax es normal'
        ],
        correct: 0
      },
      q2: {
        prompt: '2. Con probabilidad clínica alta (Wells 7,5) y hemodinamia estable, ¿cuál es el paso diagnóstico/terapéutico?',
        options: [
          'O₂ suplementario + Anticoagulación empírica precoz (HBPM/HNF) si sin contraindicación + AngioTAC de tórax (NO pedir Dímero-D para descartar en Wells alto!)',
          'Solicitar Dímero-D primero y si es negativo descartar TEP',
          'Respirar en bolsa de papel asumiendo crisis de pánico',
          'Trombólisis sistémica con Alteplasa inmediata aunque esté normotensa'
        ],
        correct: 0
      },
      mathSteps: [
        'pH 7,53 + PaCO₂ 26 (ΔPaCO₂ = −14) → Alcalosis respiratoria primaria.',
        'HCO₃⁻ esperado agudo = 24 − 2 × 1,4 = 21,2 (±2) → HCO₃⁻ real 21 = fase AGUDA exacta!',
        'PAO₂ = 0,21 × 713 − 26/0,8 = 149,7 − 32,5 = 117,2 mmHg.',
        'Gradiente A-a = 117,2 − 58 = 59,2 mmHg (muy elevado → descarta crisis de ansiedad pura donde A-a es normal!).'
      ],
      ucVsEunacom: {
        uc: 'Medicina Interna UC / ESC: En TEP de alta probabilidad clínica se va directo a AngioTAC (sin Dímero-D) iniciando anticoagulación mientras se espera imagen; trombólisis solo en TEP masivo (shock/hipotensión).',
        eunacom: 'Perla EUNACOM: Disnea súbita + Rx tórax normal + hipoxemia + alcalosis respiratoria + A-a elevado = TEP hasta demostrar lo contrario.'
      }
    },
    {
      id: 'LG-09',
      area: 'interna',
      areaLabel: '🫀 Med. Interna',
      title: 'Acidosis Tubular Renal Tipo 1 (Distal) vs Tipo 2 y 4',
      fichaCode: 'HOSP-13',
      vignette: 'Mujer de 38 años (58 kg) con síndrome de Sjögren y nefrolitiasis recurrente de fosfato de calcio; debilidad muscular progresiva sin diarrea.',
      preset: { ph: 7.29, paco2: 30, hco3: 14, pao2: 96, fio2: 21, na: 138, cl: 114, k: 2.8, alb: 4.0, glu: 92, bun: 16, kg: 58, profile: 'adultF', sol: 'sf09' },
      extras: 'pH urinario = 6,6 (alcalino pese a acidemia!) · AG urinario POSITIVO (+24) · K⁺ 2,8',
      q1: {
        prompt: '1. ¿Qué diagnóstico exacto confirman el AG sérico normal, AG urinario positivo, K⁺ 2,8 y pH urinario 6,6?',
        options: [
          'Acidosis Tubular Renal Tipo 1 (Distal): incapacidad de excretar H⁺ distal → AG sérico normal, K⁺ bajo, pH urinario persistentemente >5,5 y nefrolitiasis',
          'Acidosis Tubular Renal Tipo 4 (hipoaldosteronismo): cursa con hiperkalemia',
          'Pérdida gastrointestinal oculta de bicarbonato (diarrea): tendría AG urinario negativo',
          'Acidosis Tubular Renal Tipo 2 (proximal): suele lograr pH urinario <5,5 en estado estable'
        ],
        correct: 0
      },
      q2: {
        prompt: '2. ¿Cuál es el tratamiento crónico y agudo de elección?',
        options: [
          'Reposición de Potasio primero (si K⁺ <3,0) + álcali oral (Citrato de Potasio 1–2 mEq/kg/d), que corrige la acidosis, el K⁺ y previene nefrolitiasis',
          'Restricción estricta de potasio y Fludrocortisona',
          'Diuréticos de asa en dosis altas',
          'No requiere álcali porque es autolimitada'
        ],
        correct: 0
      },
      mathSteps: [
        'pH 7,29 + HCO₃⁻ 14 → Winter = 21 + 8 ± 2 = 27–31 (PaCO₂ 30 = compensada).',
        'AG sérico = 138 − (114 + 14) = 10 (NORMAL, hiperclorémica).',
        'Diferencial AG normal: AG urinario (Na⁺u + K⁺u − Cl⁻u): NEGATIVO = riñón excreta bien NH₄⁺ (diarrea); POSITIVO = defecto renal de acidificación (ATR).',
        'ATR 1 (distal): pHu >5,5 + K⁺ bajo + cálculos; ATR 2 (proximal): pHu <5,5 + Fanconi; ATR 4: K⁺ ALTO (diabéticos/IECA).'
      ],
      ucVsEunacom: {
        uc: 'Nefrología UC: Siempre reponer K⁺ antes o junto al bicarbonato en ATR 1 con hipokalemia (el álcali solo puede hundir más el K⁺!); Citrato de Potasio es ideal porque corrige hipocitraturia y litiasis.',
        eunacom: 'Tabla fija EUNACOM: ATR 1 (Sjögren, litiasis, K⁺ bajo, pHu >5,5) vs ATR 2 (Fanconi/mieloma, K⁺ bajo, pHu <5,5) vs ATR 4 (DM/ERC, K⁺ ALTO).'
      }
    },
    {
      id: 'LG-10',
      area: 'urgencias',
      areaLabel: '🚑 Urgencias',
      title: 'Trastorno Mixto Oculto (pH normal, AG 23, Delta-Delta >2)',
      fichaCode: 'HOSP-13',
      vignette: 'Hombre de 52 años (70 kg) con DM1, lleva 3 días con vómitos incoercibles y diarrea; taquicárdico, mucosas muy secas y cetonemia positiva.',
      preset: { ph: 7.38, paco2: 40, hco3: 23, pao2: 92, fio2: 21, na: 138, cl: 92, k: 3.1, alb: 4.0, glu: 340, bun: 40, kg: 70, profile: 'adultM', sol: 'sf09' },
      extras: 'Cl⁻ 92 · Cetonemia 4,1 mmol/L · Lactato 3,4 mmol/L',
      q1: {
        prompt: '1. Al ver pH 7,38, PaCO₂ 40 y HCO₃⁻ 23, ¿hay equilibrio ácido-base normal?',
        options: [
          'NO: tiene Anión Gap 23 (elevado) y Delta-Delta >>2 → coexisten Acidosis Metabólica AG alto (cetosis/lactato) + Alcalosis Metabólica severa por vómitos (que se neutralizaron en el pH!)',
          'Sí, porque pH, PaCO₂ y HCO₃⁻ están todos dentro de rango de referencia',
          'Tiene solo una hipocloremia aislada sin relevancia ácido-base',
          'Tiene acidosis metabólica hiperclorémica pura'
        ],
        correct: 0
      },
      q2: {
        prompt: '2. ¿Qué conducta terapéutica corrige simultáneamente ambos trastornos?',
        options: [
          'Hidratación EV con SF 0,9% + reposición de KCl (corrige alcalosis por contracción/hipoCl/hipoK) + insulina EV (frena cetogénesis/AG alto) + antiemético',
          'Dar de alta con hidratación oral porque el pH es 7,38',
          'Administrar Bicarbonato EV por la cetonemia',
          'Administrar Acetazolamida para botar bicarbonato'
        ],
        correct: 0
      },
      mathSteps: [
        '¡Trampa maestra! pH 7,38, PaCO₂ 40 y HCO₃⁻ 23 parecen normales a simple vista.',
        'AG = 138 − (92 + 23) = 23 mEq/L (muy elevado; ΔAG = +11 mEq/L).',
        'ΔHCO₃⁻ = 24 − 23 = 1 mEq/L → Delta-Delta = 11 / 1 = 11,0 (>>2,0)!',
        'Conclusión: por cada mEq que subió el AG debía caer el HCO₃⁻ (a ~13), pero los vómitos agregaron +10 mEq/L de HCO₃⁻ (alcalosis metabólica oculta).'
      ],
      ucVsEunacom: {
        uc: 'Medicina Interna UC: Regla inquebrantable de gases: SIEMPRE calcular el Anión Gap aunque el pH y el HCO₃⁻ estén normales (cetoacidosis o uremia con vómitos pueden tener pH 7,40!).',
        eunacom: 'Aplicación directa del Delta-Delta: <1 = AG alto + hiperclorémica; 1–2 = AG alto pura; >2 = AG alto + alcalosis metabólica oculta.'
      }
    },
    {
      id: 'LG-11',
      area: 'urgencias',
      areaLabel: '🚑 Urgencias',
      title: 'Hiperkalemia severa en ERC con ECG alterado',
      fichaCode: 'HOSP-39',
      vignette: 'Hombre de 64 años (70 kg) con ERC etapa 5 (faltó a 2 sesiones de hemodiálisis), consulta por debilidad extrema y bradicardia. ECG: ondas T picudas simétricas y QRS ensanchado (140 ms).',
      preset: { ph: 7.29, paco2: 28, hco3: 13, pao2: 92, fio2: 21, na: 134, cl: 99, k: 6.9, alb: 3.4, glu: 110, bun: 84, kg: 70, profile: 'adultM', sol: 'sf09' },
      extras: 'K⁺ 6,9 mEq/L · Creatinina 9,2 mg/dL · ECG: T picudas + QRS 140 ms',
      q1: {
        prompt: '1. ¿Cuál es el trastorno completo y el riesgo vital inmediato?',
        options: [
          'Hiperkalemia severa con toxicidad miocárdica (QRS ancho → riesgo inminente de FV/asistolia) + Acidosis metabólica AG alto urémica compensada',
          'Hiperkalemia asintomática benigna por ERC crónica que no requiere terapia aguda',
          'Alcalosis metabólica con hiperkalemia compensatoria',
          'Pseudohiperkalemia por hemólisis de muestra (el QRS ancho es irrelevante)'
        ],
        correct: 0
      },
      q2: {
        prompt: '2. ¿Cuál es la PRIMERA droga EV que debes administrar en el segundo 0?',
        options: [
          'Gluconato de Calcio 10% 10 mL (1 g) EV en 2–3 min para estabilizar membrana miocárdica (efecto en 1–3 min), seguido de Insulina 10 UI + Glucosa (shift) + Salbutamol NBZ y coordinación de Hemodiálisis',
          'Resina de intercambio (Kayexalate/Poliestireno) VO y controlar K⁺ en 6 horas',
          'Furosemida 20 mg EV como única medida (en paciente anúrico)',
          'Insulina 10 UI EV sola sin glucosa ni calcio'
        ],
        correct: 0
      },
      mathSteps: [
        'K⁺ 6,9 + QRS ancho = emergencia de paro cardíaco inminente.',
        'Orden sagrado de Hiperkalemia: 1° Estabilizar membrana (Calcio EV — NO baja el K⁺ sérico pero evita FV en 1–3 min); 2° Shift intracelular (Insulina+SG + Salbutamol NBZ — baja K⁺ 0,5–1,2 en 15–30 min); 3° Eliminación real (Hemodiálisis en ERC anúrica / Furosemida si orina).',
        'Ácido-base: pH 7,29, HCO₃⁻ 13 (Winter 25,5–29,5 → PaCO₂ 28 OK), AG = 22, AG_corr = 23,5 (ΔΔ = 1,05 → acidosis urémica pura).'
      ],
      ucVsEunacom: {
        uc: 'Urgencias UC: Ante cualquier cambio ECG (sobre todo pérdida de P o QRS ancho), el primer fármaco SIEMPRE es Gluconato de Calcio 10% 1–2 g EV (repetible a los 5 min si persiste QRS ancho); luego Insulina 5–10 UI + Dextrosa vigilando hipoglicemia.',
        eunacom: 'Pregunta repetidísima EUNACOM: ¿Cuál es la primera medida en hiperkalemia con alteración ECG? → Gluconato de Calcio EV (estabiliza potencial umbral de membrana).'
      }
    },
    {
      id: 'LG-12',
      area: 'interna',
      areaLabel: '🫀 Med. Interna',
      title: 'Hipokalemia + Alcalosis + HTA (Hiperaldosteronismo)',
      fichaCode: 'HOSP-12',
      vignette: 'Mujer de 44 años (64 kg) con HTA resistente a 3 fármacos (PA 168/102 mmHg), calambres y nicturia, SIN diuréticos ni vómitos.',
      preset: { ph: 7.48, paco2: 46, hco3: 33, pao2: 88, fio2: 21, na: 144, cl: 100, k: 2.8, alb: 4.2, glu: 96, bun: 12, kg: 64, profile: 'adultF', sol: 'sf09' },
      extras: 'Cl⁻ urinario = 58 mEq/L (>20) · K⁺ urinario elevado · PA 168/102',
      q1: {
        prompt: '1. ¿Qué síndrome explican HTA + hipokalemia + alcalosis metabólica cloro-resistente (Cl⁻u >20)?',
        options: [
          'Hiperaldosteronismo primario (Síndrome de Conn): exceso de aldosterona → retención Na⁺/HTA + excreción renal de K⁺ y H⁺ (alcalosis cloro-resistente)',
          'Alcalosis por vómitos subrepticios (tendría HTA ausente y Cl⁻u <10–20)',
          'Síndrome de Bartter/Gitelman (cursan con PA normal o baja)',
          'Insuficiencia suprarrenal primaria (Addison: hiponatremia + hiperkalemia + hipotensión)'
        ],
        correct: 0
      },
      q2: {
        prompt: '2. ¿Cuál es el examen de tamizaje inicial recomendado?',
        options: [
          'Razón Aldosterona Plasmática / Actividad de Renina Plasmática (ARR: aldosterona alta + renina suprimida), previa corrección de K⁺',
          'TAC de suprarrenales directo sin estudio hormonal previo',
          'Biopsia renal percutánea',
          'Prueba de sobrecarga con SF 0,9% antes de medir renina/aldosterona'
        ],
        correct: 0
      },
      mathSteps: [
        'pH 7,48 + HCO₃⁻ 33 → Alcalosis metabólica primaria (PaCO₂ esperada = 40 + 0,7×9 ± 5 = 41,3–51,3 → PaCO₂ 46 = compensada).',
        'Cl⁻ urinario >20 mEq/L + HTA = Alcalosis metabólica CLORO-RESISTENTE (exceso mineralocorticoide: Conn, estenosis arteria renal, Cushing, Liddle).',
        'Na⁺ en límite alto (144) + K⁺ 2,8 + PA alta = tríada clásica de hiperaldosteronismo primario.'
      ],
      ucVsEunacom: {
        uc: 'Endocrinología UC (grupo Dr. Fardella): Tamizaje con ARR (Aldosterona/Renina), confirmando luego con test de sobrecarga salina y estudiando lateralidad (TAC ± muestreo venoso suprarrenal en >35 años); manejo médico con Espironolactona/Eplerenona.',
        eunacom: 'Clásico MI EUNACOM: HTA refractaria + hipokalemia espontánea + alcalosis metabólica = Hiperaldosteronismo primario → medir relación Aldosterona/Renina.'
      }
    },
    {
      id: 'LG-13',
      area: 'interna',
      areaLabel: '🫀 Med. Interna',
      title: 'SIADH vs Cerebro Perdedor de Sal (Hiponatremia)',
      fichaCode: 'HOSP-12',
      vignette: 'Hombre de 62 años (70 kg) con cáncer pulmonar de células pequeñas, confusión leve, sin edemas, PA 124/76 sin ortostatismo, mucosas húmedas.',
      preset: { ph: 7.40, paco2: 38, hco3: 23, pao2: 92, fio2: 21, na: 120, cl: 88, k: 4.0, alb: 4.0, glu: 94, bun: 8, kg: 70, profile: 'adultM', sol: 'sf09' },
      extras: 'Osm plasmática 252 · Osm urinaria 480 (>100) · Na⁺ urinario 64 (>40) · Ácido úrico 2,4 (bajo)',
      q1: {
        prompt: '1. ¿Qué diagnóstico establecen euvolemia clínica + hiponatremia hipoosmolar + OsmU >100 + Na⁺u >40 + BUN/úrico bajos?',
        options: [
          'SIADH (Secreción Inapropiada de ADH): hiponatremia hipotónica EUVOLÉMICA con orina inapropiadamente concentrada (a diferencia de Cerebro Perdedor de Sal, que es HIPOVOLÉMICO)',
          'Síndrome de Cerebro Perdedor de Sal (CSW): requiere hipovolemia clínica y poliuria',
          'Hiponatremia hipervolémica por insuficiencia cardíaca',
          'Polidipsia primaria (tendría Osm urinaria diluida <100 mOsm/kg)'
        ],
        correct: 0
      },
      q2: {
        prompt: '2. Al no tener convulsiones ni coma, ¿por qué debes EVITAR SF 0,9% y qué tratamiento inicial corresponde?',
        options: [
          'Restricción hídrica estricta (<800–1.000 mL/d) + sal/urea oral (y tratar causa); evitar SF 0,9% porque con OsmU 480 (>308) el riñón excreta el sodio y retiene el agua empeorando la hiponatremia ("desalación")!',
          'Infundir 3 litros de SF 0,9% rápido para subir el sodio',
          'Administrar Desmopresina (DDAVP) nasal',
          'Subir el Na⁺ a 138 mEq/L en las próximas 12 horas'
        ],
        correct: 0
      },
      mathSteps: [
        'Osm plasmática = 2(120) + 94/18 + 8/2,8 = 248 mOsm/kg (hipoosmolar verdadera).',
        'OsmU 480 > 100 mOsm/kg → ADH activa; Na⁺u 64 > 40 + euvolemia + BUN bajo (8) y ácido úrico bajo → SIADH clásico.',
        'Trampa fisiopatológica de SIADH: si OsmU > Osm SF 0,9% (308), dar SF 0,9% BAJA aún más el sodio sérico! En cambio en Cerebro Perdedor de Sal (hipovolémico) sí requiere reposición con SF 0,9%.',
        'Techo seguridad: nunca subir >8 mEq/L en 24 h (mielinólisis pontina).'
      ],
      ucVsEunacom: {
        uc: 'Medicina Interna UC: Diferenciar SIADH (euvolémico → restricción hídrica / NaCl 3% si síntomas graves) vs CSW post-HSA/neurocirugía (hipovolémico con balance negativo → SF 0,9% / fludrocortisona).',
        eunacom: 'Criterios diagnósticos SIADH: hiponatremia hipotónica + euvolemia + OsmU >100 + Na⁺u >30–40 + descartar hipotiroidismo e insuficiencia suprarrenal (cortisol/TSH).'
      }
    },
    {
      id: 'LG-14',
      area: 'interna',
      areaLabel: '👴 Geriatría / MI',
      title: 'Hipernatremia severa en adulto mayor institucionalizado',
      fichaCode: 'HOSP-12',
      vignette: 'Mujer de 84 años (58 kg) con demencia avanzada institucionalizada, 4 días de cuadro febril respiratorio con mínima ingesta de líquidos; somnolienta, mucosas secas, PA 104/62.',
      preset: { ph: 7.39, paco2: 38, hco3: 22, pao2: 84, fio2: 21, na: 162, cl: 129, k: 4.1, alb: 3.6, glu: 105, bun: 42, kg: 58, profile: 'elderF', sol: 'sf045' },
      extras: 'Adulta Mayor Mujer (ACT = 0,45 × peso) · Sin shock franco',
      q1: {
        prompt: '1. Usando ACT = 0,45 × 58 kg = 26,1 L, ¿cuál es su déficit aproximado de agua libre (meta 140) y causa fisiopatológica?',
        options: [
          'Déficit ≈ 4,1 Litros [26,1 × (162/140 − 1)]; causado por pérdida de agua libre + deterioro del mecanismo de la sed y falta de acceso a agua en persona mayor dependiente',
          'Déficit ≈ 0,8 Litros; causado por exceso de ingesta de sal',
          'No tiene déficit de agua libre porque la PA está en 104/62',
          'Déficit ≈ 12 Litros; debe reponerse completo en 6 horas'
        ],
        correct: 0
      },
      q2: {
        prompt: '2. Aplicando Adrogué-Madias con SF 0,45% (Na⁺ 77), ¿cuánto baja el Na⁺ por litro y cuál es el techo seguro en 24 h?',
        options: [
          'Cada 1 L de SF 0,45% baja ≈ −3,1 mEq/L [(77−162)/(26,1+1)]; corregir LENTAMENTE (≤10–12 mEq/L en 24 h = ≤0,5 mEq/L/h) en 48–72 h vigilando ELP c/4–6 h + agua por SNG/VO si es seguro',
          'Bajar rápidamente 22 mEq/L en 12 horas con SG5% en bolo para despertar a la paciente',
          'Usar NaCl 3% porque la paciente tiene delirium',
          'No hidratar porque en adultos mayores todo fluido causa edema pulmonar'
        ],
        correct: 0
      },
      mathSteps: [
        '¡Enfoque Geriatría! Mujer adulta mayor tiene menor agua corporal total: ACT = 0,45 × 58 = 26,1 L.',
        'Déficit agua libre (meta 140) = 26,1 × [(162/140) − 1] = 26,1 × 0,157 = 4,10 L (4.100 mL).',
        'Adrogué-Madias (SF 0,45% = 77 mEq/L): ΔNa/L = (77 − 162) / (26,1 + 1) = −85 / 27,1 = −3,1 mEq/L por litro.',
        'Para bajar ≤10 mEq/L en 24 h (evitando edema cerebral en hipernatremia crónica >48 h) ≈ 3,2 L de SF 0,45% en 24 h (sumando pérdidas insensibles), controlando Na⁺ c/4–6 h!'
      ],
      ucVsEunacom: {
        uc: 'Geriatría / Medicina Interna UC: En adultos mayores usar ACT 0,45 (mujeres) y 0,50 (hombres); preferir vía enteral (agua libre) si tolera/deglución segura, o SG5%/SF 0,45% titulado a ≤0,5 mEq/L/h; evaluar delirium hipernatrémico y redes de cuidado.',
        eunacom: 'EUNACOM: La hipernatremia SIEMPRE implica déficit de agua libre e incapacidad de acceder a agua (lactantes, adultos mayores dependientes, coma); corrección crónica máxima 10–12 mEq/L/24 h.'
      }
    },
    {
      id: 'LG-15',
      area: 'interna',
      areaLabel: '🫀 Med. Interna',
      title: 'Diabetes Insípida Central post-neurocirugía',
      fichaCode: 'HOSP-12',
      vignette: 'Paciente de 34 años (70 kg), 24 h post-resección transesfenoidal de macroadenoma hipofisario; presenta poliuria masiva (450 mL/h = >10 L/d) de orina muy clara y sed intensa.',
      preset: { ph: 7.39, paco2: 39, hco3: 23, pao2: 90, fio2: 21, na: 158, cl: 125, k: 4.0, alb: 4.0, glu: 102, bun: 18, kg: 70, profile: 'adultM', sol: 'sg5' },
      extras: 'Diuresis 450 mL/h · Osm urinaria = 95 mOsm/kg (<200) · Densidad urinaria 1.002',
      q1: {
        prompt: '1. ¿Qué diagnóstico confirma la poliuria hipotónica (OsmU 95) con hipernatremia aguda (158)?',
        options: [
          'Diabetes Insípida Central aguda (déficit de AVP/ADH): incapacidad de concentrar la orina pese a hiperosmolaridad plasmática (328 mOsm/kg)',
          'Diuresis osmótica por hiperglicemia o manitol (tendría OsmU >300)',
          'SIADH post-quirúrgico (causa hiponatremia y orina concentrada)',
          'Polidipsia psicógena (cursa con Na⁺ normal-bajo, nunca hipernatremia 158)'
        ],
        correct: 0
      },
      q2: {
        prompt: '2. ¿Cuál es el tratamiento específico y la prueba diagnóstica funcional?',
        options: [
          'Desmopresina (DDAVP, análogo V2 de ADH) EV/SC/intranasal + reposición de pérdidas de agua libre; en DI central la OsmU aumenta >50% tras DDAVP (a diferencia de DI nefrogénica)',
          'Restricción hídrica absoluta de 24 h en un paciente ya con Na⁺ 158',
          'Furosemida + dieta hiposódica',
          'Hidroclorotiazida como única terapia aguda en UCI'
        ],
        correct: 0
      },
      mathSteps: [
        'Osm plasmática = 2(158) + 102/18 + 18/2,8 = 328 mOsm/kg (hiperosmolar marcada).',
        'Frente a OsmP 328, un riñón con ADH normal concentraría orina a >800 mOsm/kg; OsmU de 95 mOsm/kg confirma DI!',
        'Test de DDAVP: sube OsmU >50% = DI Central; sin respuesta (<10%) = DI Nefrogénica (litio, hipercalcemia, hipokalemia).',
        'OJO: al ser DI aguda (<24 h), vigilar respuesta triple post-neurocirugía (DI → SIADH días 5–7 → DI permanente).'
      ],
      ucVsEunacom: {
        uc: 'Endocrino/UCI UC: En DI central aguda post-hipófisis, iniciar DDAVP 0,5–1 mcg EV/SC (titulando según diuresis y Na⁺ c/4–6 h para evitar hiponatremia de rebote si aparece fase SIADH).',
        eunacom: 'EUNACOM: Poliuria >3 L/d + orina diluida (OsmU <300 / densidad <1.005) + hipernatremia → DI; distinguir Central (responde a Desmopresina) vs Nefrogénica (Litio/hiperCa²⁺ → tiazidas/amiloride/AINEs).'
      }
    },
    {
      id: 'LG-16',
      area: 'urgencias',
      areaLabel: '🚑 Urgencias',
      title: 'Cetoacidosis Alcohólica (Tiamina antes de glucosa!)',
      fichaCode: 'HOSP-13',
      vignette: 'Hombre de 49 años (68 kg) con trastorno por uso de alcohol crónico; tras 4 días de borrachera suspendió ingesta por vómitos y dolor abdominal hace 24 h.',
      preset: { ph: 7.29, paco2: 28, hco3: 13, pao2: 94, fio2: 21, na: 137, cl: 94, k: 3.3, alb: 3.6, glu: 74, bun: 16, kg: 68, profile: 'adultM', sol: 'sf09' },
      extras: 'Glicemia 74 mg/dL · β-hidroxibutirato muy elevado (cetonuria con nitroprusiato puede ser débil!) · Lactato 2,1',
      q1: {
        prompt: '1. ¿Qué explica esta acidosis metabólica de AG muy alto (30; AG_corr 31) con glicemia de 74 mg/dL?',
        options: [
          'Cetoacidosis alcohólica: ayuno + metabolismo de etanol (↑ relación NADH/NAD⁺) dispara producción de β-hidroxibutirato con glicemia normal o baja',
          'Cetoacidosis diabética típica (requiere glicemia >200–250 mg/dL salvo iSGLT2)',
          'Acidosis metabólica hiperclorémica por vómitos',
          'Intoxicación por opioides'
        ],
        correct: 0
      },
      q2: {
        prompt: '2. ¿Cuál es la secuencia terapéutica OBLIGATORIA en urgencias?',
        options: [
          'Tiamina EV (100–500 mg) ANTES o junto con Dextrosa EV (SG5% en SF 0,9%) + reposición de K⁺/Mg²⁺/fósforo (SIN insulina — la glucosa frena la cetogénesis y Tiamina previene Wernicke!)',
          'Iniciar infusión de Insulina Cristalina EV inmediata sin glucosa',
          'Dar SG10% en bolo sin Tiamina',
          'Administrar Bicarbonato EV como único tratamiento'
        ],
        correct: 0
      },
      mathSteps: [
        'pH 7,29 + HCO₃⁻ 13 → Winter = 19,5 + 8 ± 2 = 25,5–29,5 (PaCO₂ 28 = compensada).',
        'AG = 137 − (94 + 13) = 30; AG_corr = 30 + 2,5(0,4) = 31 (muy alto). ΔAG/ΔHCO₃⁻ = 19/11 = 1,73.',
        'Perla bioquímica: el exceso de NADH desvía acetoacetato → β-hidroxibutirato, que la tira reactiva urinaria (nitroprusiato) NO detecta bien (puede dar falsamente negativa/débil).'
      ],
      ucVsEunacom: {
        uc: 'Urgencias UC: Tiamina 100–500 mg EV + SF 0,9% con Dextrosa 5% + corrección de K⁺/Mg²⁺/PO₄ resuelve rápidamente la cetoacidosis alcohólica sin necesidad de insulina (riesgo hipoglicemia grave!).',
        eunacom: 'Regla de oro EUNACOM: En paciente con alcoholismo/desnutrición SIEMPRE administrar TIAMINA antes/junto con glucosa EV para prevenir encefalopatía de Wernicke.'
      }
    },
    {
      id: 'LG-17',
      area: 'urgencias',
      areaLabel: '🚑 Urgencias',
      title: 'Rabdomiólisis con hiperkalemia e hipocalcemia',
      fichaCode: 'HOSP-38',
      vignette: 'Hombre de 76 años (72 kg) encontrado en el suelo tras caída con 18 horas de inmovilidad; dolor muscular intenso en muslo, orina color "té oscuro" (tira sangre +++ sin glóbulos rojos al microscopio).',
      preset: { ph: 7.31, paco2: 31, hco3: 15, pao2: 92, fio2: 21, na: 136, cl: 97, k: 6.2, alb: 3.6, glu: 112, bun: 46, kg: 72, profile: 'elderM', sol: 'sf09' },
      extras: 'CK = 48.000 UI/L · K⁺ 6,2 · Fósforo 7,4 · Ca²⁺ 7,2 mg/dL · Ácido úrico 12',
      q1: {
        prompt: '1. ¿Qué perfil electrolítico y ácido-base caracteriza a la rabdomiólisis severa?',
        options: [
          'Acidosis metabólica AG alto (25) + Hiperkalemia + Hiperfosfatemia + Hiperuricemia + HIPOCALCEMIA (por depósito de fosfato de calcio en músculo lesionado) + mioglobinuria',
          'Alcalosis metabólica + hipokalemia + hipercalcemia',
          'Hematuria glomerular verdadera con cilindros hemáticos',
          'Acidosis respiratoria con hipernatremia'
        ],
        correct: 0
      },
      q2: {
        prompt: '2. ¿Cuál es el pilar terapéutico para prevenir Injuria Renal Aguda (IRA) y manejar la hipocalcemia?',
        options: [
          'Hidratación EV agresiva temprana con SF 0,9%/cristaloide (meta diuresis 200–300 mL/h si tolera CV) + manejar hiperK⁺ (ECG); NO reponer calcio rutinariamente salvo tetania/ECG por hiperK⁺ (calcio precipita y genera hiperCa²⁺ de rebote!)',
          'Administrar calcio EV masivo hasta normalizar calcemia en 8,5 aunque esté asintomático',
          'Restringir fluidos y dar AINEs para el dolor muscular',
          'Dar Manitol + Furosemida sin hidratar previamente'
        ],
        correct: 0
      },
      mathSteps: [
        'Tira reactiva de orina sangre (+) SIN eritrocitos al sedimento = Mioglobinuria (o hemoglobinuria) → pedir CK!',
        'pH 7,31 + HCO₃⁻ 15 → Winter = 22,5 + 8 ± 2 = 28,5–32,5 (PaCO₂ 31 = compensada).',
        'AG = 136 − (97 + 15) = 24; AG_corr = 25 (ácidos orgánicos musculares + IRA). ΔAG/ΔHCO₃⁻ = 13/9 = 1,44.',
        'La lisis masiva de miocitos libera K⁺, PO₄³⁻, ácido úrico y mioglobina; el fosfato secuestra Ca²⁺ → hipocalcemia inicial.'
      ],
      ucVsEunacom: {
        uc: 'Urgencias/Geriatría UC: Pilar único con evidencia sólida = expansión temprana con cristaloides (meta diuresis 2–3 mL/kg/h ajustando a función cardíaca en adultos mayores); bicarbonato/manitol ya NO son obligatorios de rutina si se logra buena diuresis.',
        eunacom: 'Clásico EUNACOM: Orina oscura con dipstick sangre (+) y sedimento sin GR + CK >5 veces lo normal + ↑K⁺/↑P/↓Ca²⁺ = Rabdomiólisis → hidratación EV precoz y evitar AINEs.'
      }
    },
    {
      id: 'LG-18',
      area: 'interna',
      areaLabel: '🫀 Med. Interna',
      title: 'Alcalosis metabólica de contracción por diuréticos de asa',
      fichaCode: 'HOSP-13',
      vignette: 'Mujer de 73 años (62 kg) con insuficiencia cardíaca en tratamiento con dosis altas de Furosemida EV durante 5 días por congestión; hoy sin edemas, algo mareada, PA 102/62.',
      preset: { ph: 7.49, paco2: 47, hco3: 35, pao2: 85, fio2: 21, na: 136, cl: 89, k: 3.0, alb: 4.0, glu: 108, bun: 38, kg: 62, profile: 'elderF', sol: 'sf09' },
      extras: 'Cl⁻ 89 · K⁺ 3,0 · BUN/Crea elevado (prerrenal) · Cl⁻ urinario 12 mEq/L tras suspender furosemida',
      q1: {
        prompt: '1. ¿Qué tipo de alcalosis metabólica explica la Furosemida (y cómo se comporta el Cl⁻ urinario)?',
        options: [
          'Alcalosis metabólica de contracción cloro-sensible (hipoclorémica + hipokalémica): Cl⁻u >20 mientras actúa el diurético, y Cl⁻u <20 una vez que cesa su efecto',
          'Alcalosis respiratoria compensada por insuficiencia cardíaca',
          'Acidosis metabólica hiperclorémica por inhibición de anhidrasa carbónica',
          'Alcalosis cloro-resistente por síndrome de Cushing'
        ],
        correct: 0
      },
      q2: {
        prompt: '2. ¿Qué ajuste terapéutico corrige esta alcalosis en una paciente con IC ya euvolémica/deplecionada?',
        options: [
          'Reducir/suspender transitoriamente Furosemida + reponer KCl (aporta tanto K⁺ como Cl⁻ necesarios para excretar HCO₃⁻!) ± Acetazolamida si aún requiere balance negativo',
          'Duplicar la dosis de Furosemida EV para mejorar la creatinina',
          'Administrar Bicarbonato de sodio VO',
          'Indicar ventilación mecánica invasiva para bajar la PaCO₂ de 47'
        ],
        correct: 0
      },
      mathSteps: [
        'pH 7,49 + HCO₃⁻ 35 → Alcalosis metabólica primaria (PaCO₂ esperada = 40 + 0,7×11 ± 5 = 42,7–52,7 → PaCO₂ 47 = compensada).',
        'Furosemida bloquea NKCC2 → pierde NaCl, K⁺ y volumen → activa SRAA → reabsorbe HCO₃⁻ y secreta H⁺.',
        'Perla renal: sin Cl⁻ luminal en túbulo colector (pendrina) y sin K⁺, el riñón NO puede excretar el exceso de bicarbonato → reponer KCl (¡y ajustar volumen con cautela en IC!).'
      ],
      ucVsEunacom: {
        uc: 'Cardiología / MI UC: En IC con alcalosis de contracción post-diuréticos, reponer KCl (y Mg²⁺) + reducir furosemida si euvolémica; si persiste congestiva con HCO₃⁻ >35, Acetazolamida (ADVOR trial) favorece diuresis y corrige alcalosis.',
        eunacom: 'Diferencial Cl⁻ urinario: <20 = Cloro-sensible (vómitos, SNG, diuréticos pasados → responde a SF + KCl); >20 = Cloro-resistente (hiperaldosteronismo, diurético activo, Bartter/Gitelman).'
      }
    },
    {
      id: 'LG-19',
      area: 'urgencias',
      areaLabel: '🚑 Urgencias',
      title: 'Sobredosis de Opioides: Acidosis respiratoria + A-a NORMAL',
      fichaCode: 'HOSP-25',
      vignette: 'Hombre de 39 años (78 kg) encontrado con GCS 7, pupilas puntiformes (miosis), bradipnea 6 rpm y cianosis periférica; pulmones limpios a la auscultación.',
      preset: { ph: 7.23, paco2: 64, hco3: 26, pao2: 58, fio2: 21, na: 140, cl: 104, k: 4.2, alb: 4.0, glu: 96, bun: 14, kg: 78, profile: 'adultM', sol: 'sf09' },
      extras: 'FR 6 rpm · Miosis bilateral · Aire ambiental (FiO₂ 21%)',
      q1: {
        prompt: '1. ¿Qué revelan el pH 7,23, PaCO₂ 64, HCO₃⁻ 26 y el Gradiente A-a calculado?',
        options: [
          'Acidosis respiratoria AGUDA pura + Hipoxemia con Gradiente A-a NORMAL (11,7 mmHg), confirmando hipoventilación central pura sin daño parenquimatoso',
          'Acidosis respiratoria crónica por EPOC (HCO₃⁻ estaría >32)',
          'Hipoxemia por shunt intrapulmonar masivo (A-a estaría >50)',
          'Acidosis metabólica láctica con compensación inadecuada'
        ],
        correct: 0
      },
      q2: {
        prompt: '2. ¿Cuál es la conducta inmediata que revierte el cuadro?',
        options: [
          'Apoyo ventilatorio con bolsa-mascarilla (Ambu + O₂) inmediato + Naloxona EV/IM/IN titulada (0,04–0,4 mg EV inicial para revertir depresión respiratoria sin gatillar abstinencia violenta)',
          'Flumazenil 1 mg EV en bolo rápido',
          'Solo poner naricera de O₂ a 2 L/min sin apoyar ventilación ni dar antídoto',
          'Administrar Bicarbonato EV por pH 7,23'
        ],
        correct: 0
      },
      mathSteps: [
        'pH 7,23 + PaCO₂ 64 (ΔPaCO₂ = +24) → Acidosis respiratoria primaria.',
        'HCO₃⁻ esperado agudo = 24 + 1 × 2,4 = 26,4 (±2) → HCO₃⁻ real 26 = fase AGUDA pura!',
        'PAO₂ = 0,21 × 713 − 64/0,8 = 149,7 − 80 = 69,7 mmHg.',
        'Gradiente A-a = 69,7 − 58 = 11,7 mmHg (NORMAL <15!) → pulmón sano: toda la hipoxemia es por hipoventilación!'
      ],
      ucVsEunacom: {
        uc: 'Urgencias / CITUC UC: Primero ventilar con bolsa-mascarilla + O₂; titular Naloxona (dosis bajas progresivas en usuarios crónicos para restaurar FR >12 sin síndrome de privación agudo) y observar ≥2–4 h (vida media Naloxona ~30–60 min es menor que opioides como metadona!).',
        eunacom: 'Clásico fisiología EUNACOM: Única gran causa de hipoxemia + hipercapnia con Gradiente A-a NORMAL = Hipoventilación (opioides, BZD, Guillain-Barré, miastenia).'
      }
    },
    {
      id: 'LG-20',
      area: 'interna',
      areaLabel: '🫀 Med. Interna',
      title: 'Acidosis láctica asociada a Metformina (MALA) en IRA',
      fichaCode: 'HOSP-38',
      vignette: 'Mujer de 69 años (66 kg) con DM2 en Metformina 2.550 mg/d + Enalapril; tras 3 días de gastroenteritis y deshidratación desarrolla oliguria, hipotensión, hipotermia 35,4 °C y dolor abdominal.',
      preset: { ph: 7.12, paco2: 19, hco3: 6, pao2: 102, fio2: 21, na: 136, cl: 98, k: 5.8, alb: 3.6, glu: 64, bun: 76, kg: 66, profile: 'elderF', sol: 'rl' },
      extras: 'Lactato = 14,8 mmol/L · Creatinina 6,4 mg/dL (IRA AKIN 3) · Cetonemia negativa',
      q1: {
        prompt: '1. ¿Cuál es el diagnóstico completo de este cuadro metabólico extremo?',
        options: [
          'Acidosis metabólica severa de Anión Gap muy alto (AG_corr 33) por acidosis láctica asociada a Metformina (MALA) secundaria a IRA aguda, con compensación respiratoria adecuada',
          'Cetoacidosis diabética clásica (glicemia 64 y cetonemia negativa la descartan)',
          'Acidosis metabólica hiperclorémica pura por diarrea',
          'Acidosis respiratoria por hipotermia'
        ],
        correct: 0
      },
      q2: {
        prompt: '2. ¿Cuál es el tratamiento definitivo más efectivo que remueve Metformina y corrige la acidosis extrema?',
        options: [
          'Suspender Metformina/IECA + soporte hemodinámico/glucosa (glicemia 64!) + Hemodiálisis intermitente urgente (criterios EXTRIP: lactato >15–20, pH ≤7,0–7,1, shock o IRA)',
          'Mantener Metformina y dar solo hidratación oral',
          'Iniciar insulina EV continua',
          'Observar 24 horas en sala común esperando recuperación espontánea de la diuresis'
        ],
        correct: 0
      },
      mathSteps: [
        'pH 7,12 + HCO₃⁻ 6 → Acidosis metabólica severa.',
        'Winter = (1,5 × 6) + 8 ± 2 = 15–19 mmHg → PaCO₂ real 19 mmHg = compensación máxima alcanzada.',
        'AG = 136 − (98 + 6) = 32; AG_corr = 32 + 2,5(0,4) = 33 (extremo!). ΔAG/ΔHCO₃⁻ = 21/18 = 1,17.',
        'MALA típica: paciente DM2 con Metformina + evento intercurrente (GEA/contraste/AINE/IECA) → IRA → acumulación de Metformina → inhibición cadena respiratoria mitocondrial → lactato >10–15 + hipoglicemia/hipotermia.'
      ],
      ucVsEunacom: {
        uc: 'Nefrología / UCI UC (EXTRIP): La hemodiálisis es el tratamiento de elección en MALA severa (lactato >15–20, pH ≤7,0, shock o falla renal) porque depura Metformina y corrige la acidosis sin sobrecarga de Na⁺; educar "reglas de días de enfermedad" (suspender Metformina/IECA/AINEs/iSGLT2 si GEA/deshidratación!).',
        eunacom: 'Perla EUNACOM: Metformina contraindicada si VFG <30 mL/min (ajustar 30–45) y suspender ante deshidratación aguda, contraste yodado con ERC o sepsis; sospechar MALA ante lactato extremo + IRA + DM2.'
      }
    }
  ];

  // =========================================================================
  // SUB-MODO 1: RENDER DE LA CALCULADORA & SIMULADOR EN VIVO
  // =========================================================================
  function renderCalcResultsHtml(v) {
    const res = analyzePhysiology(v);
    const phPosPct = Math.max(0, Math.min(100, ((res.ph - 6.90) / (7.70 - 6.90)) * 100));

    return `
      ${res.hhWarning ? `<div class="box-tint tint-warn txt-xs fw-bold">${esc(res.hhWarning)}</div>` : ''}

      <!-- RESULTADO 1: ESCALA DE pH + DIAGNÓSTICO PRIMARIO -->
      <div class="card stack-sm">
        <div class="row-between">
          <div class="sec-title" style="margin:0;">1️⃣ Trastorno Ácido-Base Primario &amp; Escala de pH</div>
          <span class="badge ${res.primaryTone === 'ok' ? 'badge-ok' : (res.primaryTone === 'warn' ? 'badge-warn' : 'badge-err')} mono">pH ${r2(res.ph)}</span>
        </div>

        <div class="ph-scale-wrap">
          <div class="ph-scale-bar">
            <div class="ph-zone-acid"></div>
            <div class="ph-zone-norm"></div>
            <div class="ph-zone-alk"></div>
            <div class="ph-needle" style="left:${phPosPct}%;">
              <span class="ph-needle-lbl mono">${r2(res.ph)}</span>
            </div>
          </div>
          <div class="row-between txt-xs mono txt-muted" style="margin-top:4px;">
            <span>6,90 Acidemia</span>
            <span class="txt-ok fw-bold">7,35–7,45</span>
            <span>Alcalemia 7,70</span>
          </div>
        </div>

        <div class="box-tint ${res.primaryTone === 'ok' ? 'tint-ok' : (res.primaryTone === 'warn' ? 'tint-warn' : 'tint-err')}">
          <div class="fw-bold txt-sm">${esc(res.primary)}</div>
          ${res.mixedFlag ? `<div class="txt-xs fw-bold" style="margin-top:4px;">⚡ ${esc(res.mixedFlag)}</div>` : ''}
        </div>

        <div class="subcard stack-sm">
          <div class="txt-xs fw-bold txt-pri">2️⃣ ${esc(res.compTitle)}</div>
          <div class="txt-xs mono">${esc(res.compFormula)}</div>
          <div class="txt-xs">${esc(res.compResult)}</div>
        </div>
      </div>

      <!-- RESULTADO 3: ANIÓN GAP + DELTA-DELTA -->
      <div class="card stack-sm">
        <div class="row-between">
          <div class="sec-title" style="margin:0;">3️⃣ Anión Gap Corregido &amp; Delta-Delta</div>
          <span class="badge ${res.isHighAg ? 'badge-err' : 'badge-ok'}">${esc(res.agLabel)}</span>
        </div>
        <div class="grid-3">
          <div class="stat-tile">
            <div class="txt-xs txt-muted">AG Clásico</div>
            <div class="stat-val mono">${res.ag} <span class="txt-xs">mEq/L</span></div>
            <div class="txt-xs txt-muted">Na − (Cl + HCO₃)</div>
          </div>
          <div class="stat-tile">
            <div class="txt-xs txt-muted">AG Corregido (Alb ${res.alb})</div>
            <div class="stat-val mono ${res.isHighAg ? 'txt-err' : 'txt-ok'}">${res.agCorr} <span class="txt-xs">mEq/L</span></div>
            <div class="txt-xs txt-muted">AG + 2,5×(4 − Alb)</div>
          </div>
          <div class="stat-tile">
            <div class="txt-xs txt-muted">Delta-Delta (ΔAG/ΔHCO₃)</div>
            <div class="stat-val mono ${res.deltaDelta ? (res.deltaDelta.tone === 'ok' ? 'txt-ok' : 'txt-warn') : 'txt-muted'}">${res.deltaDelta ? esc(res.deltaDelta.ratio) : 'N/A'}</div>
            <div class="txt-xs txt-muted">${res.deltaDelta ? `ΔAG ${res.deltaDelta.dAg} / ΔHCO₃ ${res.deltaDelta.dHco3}` : 'Solo si AG corr >12'}</div>
          </div>
        </div>
        <div class="subcard txt-xs">${esc(res.agNote)}</div>
        ${res.deltaDelta ? `<div class="box-tint ${res.deltaDelta.tone === 'ok' ? 'tint-ok' : 'tint-warn'} txt-xs fw-bold">${esc(res.deltaDelta.interp)}</div>` : ''}
      </div>

      <!-- RESULTADO 4: OXIGENACIÓN (A-a y PaFi) -->
      <div class="card stack-sm">
        <div class="sec-title" style="margin:0;">4️⃣ Oxigenación (Gradiente A–a y PaFi)</div>
        <div class="grid-3">
          <div class="stat-tile">
            <div class="txt-xs txt-muted">PAO₂ alveolar</div>
            <div class="stat-val mono">${res.pAO2} <span class="txt-xs">mmHg</span></div>
            <div class="txt-xs txt-muted">FiO₂×713 − PaCO₂/0,8</div>
          </div>
          <div class="stat-tile">
            <div class="txt-xs txt-muted">Gradiente A–a</div>
            <div class="stat-val mono ${res.aaTone === 'ok' ? 'txt-ok' : (res.aaTone === 'warn' ? 'txt-warn' : 'txt-err')}">${res.aaGrad} <span class="txt-xs">mmHg</span></div>
            <div class="txt-xs txt-muted">Normal joven &lt;10–15</div>
          </div>
          <div class="stat-tile">
            <div class="txt-xs txt-muted">Índice PaFi (PaO₂/FiO₂)</div>
            <div class="stat-val mono ${res.pafi >= 300 ? 'txt-ok' : (res.pafi >= 200 ? 'txt-warn' : 'txt-err')}">${res.pafi}</div>
            <div class="txt-xs txt-muted">${esc(res.pafiLabel)}</div>
          </div>
        </div>
        <div class="subcard txt-xs">${esc(res.aaInterp)}</div>
      </div>

      <!-- RESULTADO 5: SODIO, OSMOLARIDAD, KATZ, AGUA LIBRE, ADROGUÉ-MADIAS & K+ -->
      <div class="card stack-sm">
        <div class="row-between">
          <div class="sec-title" style="margin:0;">5️⃣ Sodio, Osmolaridad, Katz, Adrogué-Madias &amp; K⁺</div>
          <span class="badge ${res.naTone === 'ok' ? 'badge-ok' : (res.naTone === 'pri' ? 'badge-pri' : (res.naTone === 'warn' ? 'badge-warn' : 'badge-err'))}">${esc(res.naStatus)}</span>
        </div>
        <div class="grid-4">
          <div class="stat-tile">
            <div class="txt-xs txt-muted">Osm Calculada</div>
            <div class="stat-val mono">${res.osmCalc}</div>
            <div class="txt-xs txt-muted">Normal 275–295</div>
          </div>
          <div class="stat-tile">
            <div class="txt-xs txt-muted">Osm Efectiva</div>
            <div class="stat-val mono">${res.osmEfec}</div>
            <div class="txt-xs txt-muted">2×Na + Gli/18</div>
          </div>
          <div class="stat-tile">
            <div class="txt-xs txt-muted">Na⁺ Katz (1,6${res.naKatz24 ? ' / 2,4' : ''})</div>
            <div class="stat-val mono txt-pri">${res.naKatz16}${res.naKatz24 ? ` / ${res.naKatz24}` : ''}</div>
            <div class="txt-xs txt-muted">Glicemia ${res.glu} mg/dL</div>
          </div>
          <div class="stat-tile">
            <div class="txt-xs txt-muted">ACT (${res.prof.act}×${res.kg}kg)</div>
            <div class="stat-val mono">${res.act} L</div>
            <div class="txt-xs txt-muted">ΔNa/L: <strong>${res.deltaNaPerL > 0 ? '+' : ''}${res.deltaNaPerL}</strong></div>
          </div>
        </div>

        ${res.naAdvice ? `<div class="box-tint ${res.naTone === 'err' ? 'tint-err' : (res.naTone === 'pri' ? 'tint-pri' : 'tint-warn')} txt-xs">${esc(res.naAdvice)}</div>` : ''}
        <div class="subcard txt-xs">
          <strong>🧪 Adrogué-Madias</strong> <span class="mono txt-muted">[ΔNa = (Na_inf − Na_p) / (ACT + 1)]</span>:<br/>
          ${esc(res.adrogueAdvice)}
        </div>

        <div class="box-tint ${res.kTone === 'ok' ? 'tint-ok' : (res.kTone === 'warn' ? 'tint-warn' : 'tint-err')} txt-xs">
          <strong>⚡ Potasio (${res.k} mEq/L) — ${esc(res.kStatus)}</strong>
          ${res.kNote ? `<div style="margin-top:4px;">${esc(res.kNote)}</div>` : ''}
        </div>
      </div>
    `;
  }

  function renderCalc() {
    const v = state.calc;
    return `
      <div class="card stack-sm">
        <div class="row-between">
          <div>
            <div class="sec-title" style="margin:0;">🧮 Simulador Fisiopatológico Ácido-Base &amp; ELP</div>
            <div class="txt-xs txt-muted">Edita cualquier valor o carga un escenario clínico real para ver el razonamiento paso a paso en vivo.</div>
          </div>
        </div>
        <div class="chip-strip" style="margin-bottom:0;">
          ${PRESETS.map(pr => `<button type="button" class="chip ${state.activePreset === pr.id ? 'active' : ''}" data-preset="${pr.id}">${pr.label}</button>`).join('')}
        </div>
      </div>

      <!-- INPUTS -->
      <div class="card stack-sm">
        <div class="txt-xs fw-bold txt-pri">🩸 Gases Arteriales / Venosos</div>
        <div class="lab-input-grid">
          <div><label class="field-lbl" for="lgPh">pH</label><input id="lgPh" data-cfield="ph" type="number" step="0.01" min="6.6" max="7.8" value="${v.ph}" /></div>
          <div><label class="field-lbl" for="lgPco2">PaCO₂ (mmHg)</label><input id="lgPco2" data-cfield="paco2" type="number" step="1" min="8" max="130" value="${v.paco2}" /></div>
          <div><label class="field-lbl" for="lgHco3">HCO₃⁻ (mEq/L)</label><input id="lgHco3" data-cfield="hco3" type="number" step="0.5" min="2" max="60" value="${v.hco3}" /></div>
          <div><label class="field-lbl" for="lgPo2">PaO₂ (mmHg)</label><input id="lgPo2" data-cfield="pao2" type="number" step="1" min="15" max="650" value="${v.pao2}" /></div>
          <div><label class="field-lbl" for="lgFio2">FiO₂ (%)</label><input id="lgFio2" data-cfield="fio2" type="number" step="1" min="21" max="100" value="${v.fio2}" /></div>
        </div>

        <div class="txt-xs fw-bold txt-pri" style="margin-top:4px;">⚗️ Electrolitos &amp; Bioquímica</div>
        <div class="lab-input-grid">
          <div><label class="field-lbl" for="lgNa">Na⁺ (mEq/L)</label><input id="lgNa" data-cfield="na" type="number" step="1" min="95" max="200" value="${v.na}" /></div>
          <div><label class="field-lbl" for="lgCl">Cl⁻ (mEq/L)</label><input id="lgCl" data-cfield="cl" type="number" step="1" min="60" max="160" value="${v.cl}" /></div>
          <div><label class="field-lbl" for="lgK">K⁺ (mEq/L)</label><input id="lgK" data-cfield="k" type="number" step="0.1" min="1.2" max="10.5" value="${v.k}" /></div>
          <div><label class="field-lbl" for="lgAlb">Albúmina (g/dL)</label><input id="lgAlb" data-cfield="alb" type="number" step="0.1" min="0.5" max="6.0" value="${v.alb}" /></div>
          <div><label class="field-lbl" for="lgGlu">Glicemia (mg/dL)</label><input id="lgGlu" data-cfield="glu" type="number" step="5" min="20" max="1500" value="${v.glu}" /></div>
          <div><label class="field-lbl" for="lgBun">BUN (mg/dL)</label><input id="lgBun" data-cfield="bun" type="number" step="1" min="2" max="250" value="${v.bun}" /></div>
        </div>

        <div class="txt-xs fw-bold txt-pri" style="margin-top:4px;">👤 Paciente &amp; Solución (Adrogué-Madias)</div>
        <div class="grid-3">
          <div><label class="field-lbl" for="lgKg">Peso (kg)</label><input id="lgKg" data-cfield="kg" type="number" step="0.5" min="1" max="180" value="${v.kg}" /></div>
          <div>
            <label class="field-lbl" for="lgProf">Perfil (ACT)</label>
            <select id="lgProf" data-cfield="profile">
              ${Object.entries(PROFILES).map(([k, o]) => `<option value="${k}" ${v.profile === k ? 'selected' : ''}>${o.label}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="field-lbl" for="lgSol">Solución EV (Adrogué)</label>
            <select id="lgSol" data-cfield="sol">
              ${Object.entries(SOLUTIONS).map(([k, o]) => `<option value="${k}" ${v.sol === k ? 'selected' : ''}>${o.label}</option>`).join('')}
            </select>
          </div>
        </div>
      </div>

      <div id="labCalcResults" class="stack">${renderCalcResultsHtml(v)}</div>
    `;
  }

  // =========================================================================
  // SUB-MODO 2: ENTRENADOR DE 20 CASOS PROGRESIVOS
  // =========================================================================
  function getFilteredCases(prog) {
    return LAB_CASES.filter(c => {
      if (state.areaFilter !== 'all' && c.area !== state.areaFilter) return false;
      const st = prog.labGases[c.id];
      if (state.statusFilter === 'pending' && st) return false;
      if (state.statusFilter === 'done' && (!st || !st.completed)) return false;
      if (state.statusFilter === 'wrong' && (!st || st.completed)) return false;
      return true;
    });
  }

  function openCase(id) {
    state.activeCaseId = id;
    state.ans1 = null;
    state.ans2 = null;
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderTrainerList(prog) {
    const total = LAB_CASES.length;
    const done = LAB_CASES.filter(c => prog.labGases[c.id] && prog.labGases[c.id].completed).length;
    const pct = Math.round((done / total) * 100);
    const filtered = getFilteredCases(prog);
    const pending = LAB_CASES.filter(c => !prog.labGases[c.id] || !prog.labGases[c.id].completed);

    const areas = [
      { id: 'all', lbl: `🧪 Todos (${total})` },
      { id: 'pediatria', lbl: '🧒 Pediatría (3)' },
      { id: 'interna', lbl: '🫀 MI / Geriatría (10)' },
      { id: 'urgencias', lbl: '🚑 Urgencias (7)' }
    ];

    return `
      <div class="card stack-sm">
        <div class="row-between">
          <div>
            <div class="sec-title" style="margin:0;">🎯 Entrenador de 20 Casos Ácido-Base &amp; ELP</div>
            <div class="txt-xs txt-muted">Cada caso exige 2 decisiones (1° Diagnóstico exacto incluyendo mixtos · 2° Conducta inmediata) con demostración matemática paso a paso.</div>
          </div>
          <span class="badge badge-ok">${done}/${total} dom.</span>
        </div>
        <div>
          <div class="row-between txt-xs txt-muted" style="margin-bottom:4px;">
            <span>Progreso dominio completo (2/2)</span>
            <span class="fw-bold">${pct}%</span>
          </div>
          <div class="pbar"><div class="pbar-fill" style="width:${pct}%"></div></div>
        </div>
        <div class="row-between">
          <button type="button" id="btnRandLabCase" class="btn-primary btn-sm">🎲 ${pending.length ? `Caso aleatorio pendiente (${pending.length})` : 'Caso aleatorio (todos)'}</button>
          <select id="labStatusSel" style="width:auto;padding:4px 8px;font-size:12px;">
            <option value="all" ${state.statusFilter === 'all' ? 'selected' : ''}>Todos</option>
            <option value="pending" ${state.statusFilter === 'pending' ? 'selected' : ''}>⚪ Pendientes</option>
            <option value="done" ${state.statusFilter === 'done' ? 'selected' : ''}>🟢 Dominados (2/2)</option>
            <option value="wrong" ${state.statusFilter === 'wrong' ? 'selected' : ''}>⚠️ Con error</option>
          </select>
        </div>
      </div>

      <div class="chip-strip" style="margin-bottom:2px;">
        ${areas.map(a => `<button type="button" class="chip ${state.areaFilter === a.id ? 'active' : ''}" data-larea="${a.id}">${a.lbl}</button>`).join('')}
      </div>

      <div class="stack-sm">
        ${filtered.length ? filtered.map(c => {
          const st = prog.labGases[c.id];
          let badge = '<span class="badge badge-muted">⚪ Pendiente</span>';
          if (st) {
            badge = st.completed
              ? '<span class="badge badge-ok">🟢 2/2 Dominado</span>'
              : '<span class="badge badge-warn">🟡 Repasar</span>';
          }
          const p = c.preset;
          return `
            <div class="card">
              <div class="row-between">
                <div class="card-badges">
                  <span class="code-tag">${esc(c.id)}</span>
                  <span class="badge badge-muted">${c.areaLabel}</span>
                </div>
                ${badge}
              </div>
              <div class="card-title" style="margin-top:5px;">${esc(c.title)}</div>
              <div class="txt-xs mono txt-muted" style="margin-top:3px;">pH ${p.ph} · PaCO₂ ${p.paco2} · HCO₃⁻ ${p.hco3} · Na⁺ ${p.na} · K⁺ ${p.k} · Cl⁻ ${p.cl}</div>
              <div class="row-between" style="margin-top:8px;padding-top:7px;border-top:1px solid var(--card-border);">
                <button type="button" class="btn-sm" data-load-calc="${esc(c.id)}">🧮 Abrir en Calc</button>
                <button type="button" class="btn-primary btn-sm" data-open-lcase="${esc(c.id)}">${st ? '🔁 Practicar' : '▶ Resolver Caso'}</button>
              </div>
            </div>
          `;
        }).join('') : '<div class="empty">No hay casos con este filtro.</div>'}
      </div>
    `;
  }

  function renderTrainerCase(c, prog) {
    const p = c.preset;
    const bothDone = state.ans1 !== null && state.ans2 !== null;
    const q1Ok = state.ans1 === c.q1.correct;
    const q2Ok = state.ans2 === c.q2.correct;
    const idx = LAB_CASES.findIndex(x => x.id === c.id);
    const nextCase = LAB_CASES[(idx + 1) % LAB_CASES.length];

    const renderOpts = (qObj, ansVal, qNum) => qObj.options.map((opt, oi) => {
      let cls = 'quiz-opt';
      if (ansVal !== null) {
        if (oi === qObj.correct) cls += ' opt-correct';
        else if (oi === ansVal) cls += ' opt-wrong';
        else cls += ' opt-dim';
      }
      return `<button type="button" class="${cls}" data-lq="${qNum}" data-lo="${oi}" ${ansVal !== null ? 'disabled' : ''}>
        <strong class="mono">${String.fromCharCode(65 + oi)})</strong> ${esc(opt)}
      </button>`;
    }).join('');

    return `
      <div class="card stack-sm">
        <div class="row-between">
          <div class="card-badges">
            <span class="code-tag">${esc(c.id)}</span>
            <span class="badge badge-muted">${c.areaLabel}</span>
          </div>
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn-sm" data-load-calc="${esc(c.id)}">🧮 Probar en Calc</button>
            <button type="button" id="btnBackLabList" class="btn-sm">← Lista</button>
          </div>
        </div>
        <div class="sec-title" style="margin:2px 0 0;">${esc(c.title)}</div>
        <div class="txt-sm" style="line-height:1.5;">${esc(c.vignette)}</div>

        <div class="lab-panel">
          <div class="lab-panel-grid">
            <div class="lab-cell"><span>pH</span><strong class="mono">${p.ph}</strong></div>
            <div class="lab-cell"><span>PaCO₂</span><strong class="mono">${p.paco2}</strong></div>
            <div class="lab-cell"><span>HCO₃⁻</span><strong class="mono">${p.hco3}</strong></div>
            <div class="lab-cell"><span>PaO₂/FiO₂</span><strong class="mono">${p.pao2}/${p.fio2}%</strong></div>
            <div class="lab-cell"><span>Na⁺</span><strong class="mono">${p.na}</strong></div>
            <div class="lab-cell"><span>K⁺</span><strong class="mono">${p.k}</strong></div>
            <div class="lab-cell"><span>Cl⁻</span><strong class="mono">${p.cl}</strong></div>
            <div class="lab-cell"><span>Alb / Gli / BUN</span><strong class="mono">${p.alb} / ${p.glu} / ${p.bun}</strong></div>
          </div>
          ${c.extras ? `<div class="lab-extras txt-xs">🔎 ${esc(c.extras)}</div>` : ''}
        </div>
      </div>

      <div class="card stack-sm">
        <div class="fw-bold txt-sm txt-pri">${esc(c.q1.prompt)}</div>
        <div class="stack-sm">${renderOpts(c.q1, state.ans1, 1)}</div>
      </div>

      <div class="card stack-sm">
        <div class="fw-bold txt-sm txt-pri">${esc(c.q2.prompt)}</div>
        <div class="stack-sm">${renderOpts(c.q2, state.ans2, 2)}</div>
      </div>

      ${bothDone ? `
        <div class="box-tint ${(q1Ok && q2Ok) ? 'tint-ok' : 'tint-warn'} stack-sm">
          <div class="row-between">
            <strong>${(q1Ok && q2Ok) ? '🏆 ¡Caso dominado (2/2)!' : `Resultado: ${(q1Ok ? 1 : 0) + (q2Ok ? 1 : 0)}/2 — revisa las cuentas`}</strong>
            ${fichaLinkBtn(c.fichaCode, 'Ficha ' + c.fichaCode)}
          </div>
          <div class="txt-xs fw-bold" style="margin-top:4px;">📐 Cuentas Fisiopatológicas Paso a Paso:</div>
          <ul class="visual-list">
            ${c.mathSteps.map(s => `<li>${esc(s)}</li>`).join('')}
          </ul>
        </div>

        <div class="grid-2">
          <div class="box-tint tint-pri stack-sm">
            <div class="fw-bold txt-pri txt-xs">🏥 Criterio UC</div>
            <div class="txt-xs" style="line-height:1.48;">${esc(c.ucVsEunacom.uc)}</div>
          </div>
          <div class="box-tint tint-ok stack-sm">
            <div class="fw-bold txt-ok txt-xs">🇨🇱 EUNACOM / MINSAL</div>
            <div class="txt-xs" style="line-height:1.48;">${esc(c.ucVsEunacom.eunacom)}</div>
          </div>
        </div>

        <div class="row-between">
          <button type="button" id="btnReplayLab">🔁 Repetir</button>
          <button type="button" id="btnNextLabCase" class="btn-primary" data-open-lcase="${esc(nextCase.id)}">Siguiente caso (${esc(nextCase.id)}) →</button>
        </div>
      ` : `<div class="txt-xs txt-muted" style="text-align:center;">Responde ambas preguntas para revelar las cuentas paso a paso y el contraste UC vs EUNACOM.</div>`}
    `;
  }

  // =========================================================================
  // RENDER PRINCIPAL Y EVENTOS
  // =========================================================================
  function render() {
    if (!mountContainer) return;
    const prog = loadProg();
    const done = LAB_CASES.filter(c => prog.labGases[c.id] && prog.labGases[c.id].completed).length;

    const topBar = `
      <div class="row-between">
        <div class="seg" role="group" aria-label="Modo Lab Gases">
          <button type="button" id="lgTabCalc" class="${state.subMode === 'calc' ? 'active' : ''}">🧮 Calculadora Viva</button>
          <button type="button" id="lgTabTrain" class="${state.subMode === 'trainer' ? 'active' : ''}">🎯 Entrenador (${done}/${LAB_CASES.length})</button>
        </div>
        ${fichaLinkBtn('HOSP-13', 'Ficha Ácido-Base')}
      </div>
    `;

    let body = '';
    if (state.subMode === 'calc') {
      body = renderCalc();
    } else if (state.activeCaseId) {
      const c = LAB_CASES.find(x => x.id === state.activeCaseId);
      body = c ? renderTrainerCase(c, prog) : renderTrainerList(prog);
    } else {
      body = renderTrainerList(prog);
    }

    mountContainer.innerHTML = topBar + body;
    bindEvents(prog);
  }

  function bindEvents(prog) {
    const tCalc = document.getElementById('lgTabCalc');
    const tTrain = document.getElementById('lgTabTrain');
    if (tCalc) tCalc.addEventListener('click', () => { state.subMode = 'calc'; render(); });
    if (tTrain) tTrain.addEventListener('click', () => { state.subMode = 'trainer'; render(); });

    // Eventos Calculadora
    if (state.subMode === 'calc') {
      mountContainer.querySelectorAll('[data-preset]').forEach(btn => {
        btn.addEventListener('click', () => {
          const found = PRESETS.find(p => p.id === btn.dataset.preset);
          if (found) {
            state.calc = { ...found.v };
            state.activePreset = found.id;
            render();
          }
        });
      });

      mountContainer.querySelectorAll('[data-cfield]').forEach(el => {
        const handler = () => {
          const k = el.dataset.cfield;
          if (el.tagName === 'SELECT') {
            state.calc[k] = el.value;
          } else {
            const parsed = parseFloat(el.value);
            if (isNaN(parsed)) return;
            state.calc[k] = parsed;
          }
          state.activePreset = 'custom';
          mountContainer.querySelectorAll('[data-preset]').forEach(b => b.classList.remove('active'));
          const resEl = document.getElementById('labCalcResults');
          if (resEl) resEl.innerHTML = renderCalcResultsHtml(state.calc);
        };
        el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', handler);
      });
      return;
    }

    // Eventos Entrenador
    mountContainer.querySelectorAll('[data-load-calc]').forEach(btn => {
      btn.addEventListener('click', () => {
        const found = LAB_CASES.find(x => x.id === btn.dataset.loadCalc);
        if (found) {
          state.calc = { ...found.preset };
          state.activePreset = 'custom';
          state.subMode = 'calc';
          render();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    });

    mountContainer.querySelectorAll('[data-open-lcase]').forEach(btn => {
      btn.addEventListener('click', () => openCase(btn.dataset.openLcase));
    });

    if (!state.activeCaseId) {
      mountContainer.querySelectorAll('[data-larea]').forEach(btn => {
        btn.addEventListener('click', () => { state.areaFilter = btn.dataset.larea; render(); });
      });
      const sel = document.getElementById('labStatusSel');
      if (sel) sel.addEventListener('change', () => { state.statusFilter = sel.value; render(); });
      const rnd = document.getElementById('btnRandLabCase');
      if (rnd) rnd.addEventListener('click', () => {
        const pending = LAB_CASES.filter(c => !prog.labGases[c.id] || !prog.labGases[c.id].completed);
        const pool = pending.length ? pending : LAB_CASES;
        const pick = pool[Math.floor(Math.random() * pool.length)];
        if (pick) openCase(pick.id);
      });
    } else {
      const c = LAB_CASES.find(x => x.id === state.activeCaseId);
      const bBack = document.getElementById('btnBackLabList');
      if (bBack) bBack.addEventListener('click', () => { state.activeCaseId = null; render(); });
      const bRep = document.getElementById('btnReplayLab');
      if (bRep) bRep.addEventListener('click', () => openCase(c.id));

      mountContainer.querySelectorAll('[data-lq]').forEach(btn => {
        btn.addEventListener('click', () => {
          const qn = parseInt(btn.dataset.lq, 10);
          const oi = parseInt(btn.dataset.lo, 10);
          if (qn === 1 && state.ans1 === null) state.ans1 = oi;
          if (qn === 2 && state.ans2 === null) state.ans2 = oi;
          if (state.ans1 !== null && state.ans2 !== null && c) {
            recordLabResult(c, state.ans1 === c.q1.correct, state.ans2 === c.q2.correct);
          }
          render();
        });
      });
    }
  }

  window.EunacomLabGases = {
    mount: function (container, sheets, opts) {
      mountContainer = container;
      sheetLookup = new Map();
      (sheets || []).forEach(s => { if (s.code && s.url) sheetLookup.set(s.code, s.url); });
      onProgressCb = (opts && typeof opts.onProgressChange === 'function') ? opts.onProgressChange : null;
      render();
    },
    getTotalCount: function () {
      return LAB_CASES.length;
    }
  };
})();
