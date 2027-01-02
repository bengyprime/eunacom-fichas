/* Módulo Modo Turno Pediátrico UC — Simulador Clínico Ramificado (15 Casos · 4 Etapas c/u)
 * 100% Offline · Vanilla JS · Contraste explícito UC (Manual Ped UC 3ª Ed.) vs EUNACOM / MINSAL / GES / PALS 2025.
 * Uso académico / entrenamiento clínico — 0 PHI (escenarios anonimizados).
 */
(function () {
  'use strict';

  const PROG_KEY = 'eunacom-progress-v2';

  const state = {
    catFilter: 'all',    // all | respiratorio | fluidos | infeccioso | neuro_meta | critico
    statusFilter: 'all', // all | pending | passed | retry
    activeCaseId: null,
    stepIdx: 0,
    answers: {},         // { [stepIdx]: optionIdx }
    stability: 80,       // 0..100
    finished: false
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

  function todayIso() {
    return new Date().toISOString().slice(0, 10);
  }

  function loadProg() {
    try {
      const p = JSON.parse(localStorage.getItem(PROG_KEY) || '{}') || {};
      if (!p.turno) p.turno = {};
      if (!p.activity) p.activity = {};
      return p;
    } catch (e) {
      return { turno: {}, activity: {} };
    }
  }

  function saveProg(p) {
    try { localStorage.setItem(PROG_KEY, JSON.stringify(p)); } catch (e) {}
    if (typeof onProgressCb === 'function') {
      try { onProgressCb(); } catch (e) {}
    }
  }

  function recordTurnoResult(caseObj, score, maxSteps, finalStability) {
    const p = loadProg();
    const prev = p.turno[caseObj.id] || { attempts: 0, bestScore: 0 };
    prev.attempts = (prev.attempts || 0) + 1;
    prev.lastScore = score;
    prev.maxSteps = maxSteps;
    prev.bestScore = Math.max(prev.bestScore || 0, score);
    prev.lastStability = finalStability;
    prev.passed = score >= 3;
    prev.perfect = score === maxSteps;
    prev.title = caseObj.title;
    prev.lastAt = todayIso();
    p.turno[caseObj.id] = prev;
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
  // BANCO DE 15 CASOS RAMIFICADOS MULTI-ETAPA (PEDIATRÍA HOSPITALARIO UC)
  // =========================================================================
  const TURNO_CASES = [
    // -----------------------------------------------------------------------
    // 1. BRONQUIOLITIS GRAVE EN LACTANTE <3 MESES
    // -----------------------------------------------------------------------
    {
      id: 'MT-01',
      cat: 'respiratorio',
      catLabel: '🫁 Respiratorio',
      title: 'Bronquiolitis grave en lactante <3 meses',
      subtitle: 'Urgencia · Invierno · Apneas y falla respiratoria',
      fichaCode: 'HOSP-02',
      patient: {
        age: '6 semanas (RNT)',
        weightKg: 4.2,
        setting: 'Box Reanimación · 03:15 AM'
      },
      steps: [
        {
          stageLabel: 'Paso 1/4 · Triaje y Estabilización',
          vitals: { fc: '168 lpm', fr: '66 rpm', sat: '87% amb', pa: '74/44', temp: '37,3 °C', llene: '2,5 s' },
          alerts: ['fr', 'sat'],
          tep: {
            A: { status: 'warn', text: 'Decaído, llanto débil' },
            R: { status: 'err', text: 'Tiraje marcado + aleteo' },
            C: { status: 'warn', text: 'Palidez leve perioral' },
            impression: 'Falla respiratoria inminente'
          },
          narrative: 'Lactante de 6 semanas (4,2 kg), previamente sano, con 3 días de rinorrea, tos seca y rechazo alimentario en las últimas 12 h. Madre refiere 2 pausas respiratorias breves en casa. Al examen: taquipnea, retracción subcostal/intercostal, crépitos finos difusos y sibilancias espiratorias.',
          prompt: '¿Cuál es tu conducta de estabilización inmediata en los primeros 5 minutos?',
          options: [
            {
              text: 'Aseo nasal suave + O₂ tibio/húmedo (CNAF 1–2 L/kg/min ≈ 6–8 L/min o naricera) para meta SatO₂ ≥92–93% + monitorización cardiorrespiratoria continua',
              correct: true,
              delta: 10,
              feedback: 'Exacto. En bronquiolitis el pilar es soporte respiratorio (aseo nasal, O₂ humidificado/CNAF) y monitorización de apneas en <3 meses.'
            },
            {
              text: 'Salbutamol 2 puffs c/10 min por 5 veces + Betametasona 0,4 mg/kg VO',
              correct: false,
              delta: -20,
              feedback: 'Error clásico EUNACOM/UC: ni broncodilatadores ni corticoides sistémicos están indicados de rutina en bronquiolitis (fisiopatología por edema y tapones mucosos, no broncoespasmo puro). Además la VO con FR 66 conlleva riesgo de aspiración.'
            },
            {
              text: 'Kinesioterapia respiratoria de percusión intensa + nebulización con suero hipertónico 3% y adrenalina',
              correct: false,
              delta: -20,
              feedback: 'La kinesioterapia de percusión/vibración está contraindicada en fase aguda de bronquiolitis (aumenta hipoxemia y fatiga). La adrenalina NBZ no se indica de rutina en hospitalización.'
            },
            {
              text: 'Ampicilina + Cefotaxima EV empírico inmediato por sospecha de neumonía bacteriana',
              correct: false,
              delta: -15,
              feedback: 'Afebril con cuadro catarral típico de bronquiolitis viral: los antibióticos empíricos no reducen complicaciones ni están indicados salvo coinfección bacteriana documentada o sepsis.'
            }
          ]
        },
        {
          stageLabel: 'Paso 2/4 · Estudio y Conducta Diagnóstica',
          vitals: { fc: '154 lpm', fr: '58 rpm', sat: '94% CNAF', pa: '76/46', temp: '37,2 °C', llene: '2 s' },
          alerts: ['fr'],
          tep: {
            A: { status: 'warn', text: 'Más tranquilo con O₂' },
            R: { status: 'warn', text: 'Persiste tiraje moderado' },
            C: { status: 'ok', text: 'Rosado, bien perfundido' },
            impression: 'Dificultad respiratoria moderada-grave'
          },
          narrative: 'Con aseo nasal y CNAF a 8 L/min (FiO₂ 0,35) mejora saturación a 94%. La enfermera pregunta qué exámenes solicita para confirmar el diagnóstico y hospitalizarlo.',
          prompt: '¿Qué estudio complementario está realmente justificado en este paciente?',
          options: [
            {
              text: 'El diagnóstico es clínico; solo panel viral/VRS para cohorte de aislamiento hospitalario y gases venosos si signos de agotamiento/hipercapnia',
              correct: true,
              delta: 5,
              feedback: 'Correcto. Guías AAP/UC/MINSAL: la bronquiolitis es de diagnóstico clínico. Rx de tórax, hemograma y PCR NO se solicitan de rutina (llevan a sobreuso de antibióticos); el panel viral sirve para aislamiento/vigilancia.'
            },
            {
              text: 'Rx de tórax + hemograma + PCR + procalcitonina obligatorios en todo lactante con bronquiolitis hospitalizado',
              correct: false,
              delta: -15,
              feedback: 'Sobreestudio no recomendado: la Rx suele mostrar hiperinsuflación y atelectasias laminares que se confunden con neumonía bacteriana, generando antibióticos innecesarios.'
            },
            {
              text: 'Gasometría arterial radial inmediata antes de iniciar oxigenoterapia',
              correct: false,
              delta: -20,
              feedback: 'Jamás retrasar O₂ por una punción arterial dolorosa que descompensa al lactante; si se evalúa ventilación, bastan gases venosos o capilares junto con la clínica.'
            },
            {
              text: 'Punción lumbar + hemocultivos por el solo hecho de tener 6 semanas, aunque esté afebril',
              correct: false,
              delta: -15,
              feedback: 'El estudio de sepsis completo con PL se reserva para fiebre sin foco o clínica séptica; en bronquiolitis afebril típica el riesgo de infección bacteriana invasiva es muy bajo.'
            }
          ]
        },
        {
          stageLabel: 'Paso 3/4 · Indicación Terapéutica (Peso: 4,2 kg)',
          vitals: { fc: '152 lpm', fr: '62 rpm', sat: '93% CNAF', pa: '75/45', temp: '37,2 °C', llene: '2 s' },
          alerts: ['fr'],
          tep: {
            A: { status: 'warn', text: 'Fatigable' },
            R: { status: 'err', text: 'FR >60 rpm persistente' },
            C: { status: 'ok', text: 'Perfusión conservada' },
            impression: 'Riesgo de aspiración e hiponatremia por SIADH'
          },
          narrative: 'El lactante (4,2 kg) lleva 12 h sin alimentarse bien y mantiene FR 62 rpm con tiraje moderado. Debes indicar hidratación segura mientras se estabiliza su mecánica ventilatoria.',
          prompt: 'Para un peso de 4,2 kg, ¿cuál es la indicación de hidratación más segura?',
          options: [
            {
              text: 'Régimen cero transitorio (o SNG cauta si mejora) + hidratación EV ISOTÓNICA (SG5% con NaCl isotónico) a 75–80% de Holliday-Segar (≈ 13–14 mL/h; 100% = 420 mL/d = 17,5 mL/h) vigilando SIADH',
              correct: true,
              delta: 10,
              feedback: 'Brillante cálculo y fisiopatología: Holliday-Segar 4,2 × 100 = 420 mL/d (17,5 mL/h). Con FR >60 se indica régimen cero para evitar aspiración, y solución EV isotónica (a 75–80% si riesgo SIADH) para prevenir hiponatremia iatrogénica.'
            },
            {
              text: 'Pecho materno a libre demanda inmediato para tranquilizar al lactante',
              correct: false,
              delta: -20,
              feedback: 'Con FR >60 rpm y tiraje marcado el riesgo de aspiración y fatiga respiratoria al succionar es alto; se debe suspender vía oral transitoriamente.'
            },
            {
              text: 'Solución hipotónica (SG5% + NaCl 35 mEq/L) a 150 mL/kg/día (26 mL/h) para fluidificar secreciones',
              correct: false,
              delta: -25,
              feedback: 'Doble peligro: las soluciones hipotónicas en bronquiolitis provocan hiponatremia sintomática por SIADH, y la sobrehidratación empeora el edema pulmonar.'
            },
            {
              text: 'Bolo SF 0,9% 20 mL/kg (84 mL) c/2 horas + Dexametasona 2,5 mg EV',
              correct: false,
              delta: -20,
              feedback: 'No hay shock hipovolémico que justifique bolos repetidos, y los corticoides no tienen beneficio en bronquiolitis.'
            }
          ]
        },
        {
          stageLabel: 'Paso 4/4 · Descompensación y Destino',
          vitals: { fc: '84 lpm', fr: 'Apnea >20s', sat: '81% CNAF', pa: '70/40', temp: '37,1 °C', llene: '3 s' },
          alerts: ['fc', 'fr', 'sat'],
          tep: {
            A: { status: 'err', text: 'Hipotónico tras pausa' },
            R: { status: 'err', text: '2 apneas >20s + PvCO₂ 62' },
            C: { status: 'warn', text: 'Bradicardia refleja' },
            impression: 'Falla respiratoria hipercápnica con apneas'
          },
          narrative: 'A las 2 horas presenta 2 episodios de apnea >20 segundos con bradicardia (84 lpm) y desaturación que requieren estimulación táctil. Gases venosos: pH 7,25, PvCO₂ 62 mmHg, HCO₃⁻ 26 mEq/L.',
          prompt: '¿Cuál es el destino y conducta prioritaria ahora?',
          options: [
            {
              text: 'Traslado inmediato a UPC/UCI Pediátrica para escalamiento a VNI/CPAP (o intubación si apneas recurrentes) + monitorización continua',
              correct: true,
              delta: 10,
              feedback: 'Conducta impecable. Apneas recurrentes con bradicardia + acidosis respiratoria aguda (pH 7,25, PvCO₂ 62) bajo CNAF son criterios absolutos de UPC y soporte ventilatorio con presión positiva.'
            },
            {
              text: 'Hospitalizar en sala básica de pediatría subiendo FiO₂ de la CNAF a 0,60',
              correct: false,
              delta: -25,
              feedback: 'Peligroso: el problema es hipoventilación/apnea central (hipercapnia), no falta de FiO₂. Requiere UPC y presión positiva (CPAP/VNI o VMI).'
            },
            {
              text: 'Indicar Cafeína EV como único cambio y mantener en box de urgencia',
              correct: false,
              delta: -20,
              feedback: 'La cafeína no reemplaza el soporte ventilatorio ni la vigilancia de UPC en un lactante con apneas recurrentes e hipercapnia aguda.'
            },
            {
              text: 'Agregar Salbutamol continuo nebulizado para revertir la hipercapnia',
              correct: false,
              delta: -20,
              feedback: 'Inútil y riesgoso (taquicardia, hipokalemia, agitación) en bronquiolitis con apneas.'
            }
          ]
        }
      ],
      summary: {
        pearls: [
          'En bronquiolitis <3 meses el mayor riesgo vital es la APNEA (incluso antes de hipoxemia grave).',
          'NO indicar SABA, corticoides, ATB ni KTR de percusión de rutina.',
          'Fluidos EV siempre ISOTÓNICOS (y restringidos al 75–80% si riesgo SIADH) cuando FR >60 impide la vía oral.',
          'Desde 2024 Chile incorporó Nirsevimab universal en RN y lactantes para prevenir hospitalizaciones por VRS.'
        ],
        ucVsEunacom: {
          uc: 'Manual Pediatría UC 3ª Ed.: CNAF precoz (1–2 L/kg/min) en esfuerzo moderado-grave, meta SatO₂ ≥92%, fluidos isotónicos con alerta de SIADH y umbral bajo de UPC en <2–3 meses con apneas.',
          eunacom: 'Guía MINSAL IRA Baja: Diagnóstico 100% clínico; NO usar broncodilatadores ni corticoides; O₂ si SatO₂ <93%; hospitalización obligatoria en <3 meses con bronquiolitis moderada-grave o apneas.'
        }
      }
    },

    // -----------------------------------------------------------------------
    // 2. CRISIS BRONQUIAL OBSTRUCTIVA SEVERA / ASMA GRAVE
    // -----------------------------------------------------------------------
    {
      id: 'MT-02',
      cat: 'respiratorio',
      catLabel: '🫁 Respiratorio',
      title: 'Crisis bronquial obstructiva severa / Asma',
      subtitle: 'Urgencia · Score de Tal 11 · Refractaria a 1ª línea',
      fichaCode: 'HOSP-15',
      patient: {
        age: '4 años (Asma sin mantención)',
        weightKg: 16,
        setting: 'Urgencia Pediátrica · 22:40'
      },
      steps: [
        {
          stageLabel: 'Paso 1/4 · Triaje y Score de Tal',
          vitals: { fc: '152 lpm', fr: '48 rpm', sat: '88% amb', pa: '96/58', temp: '36,9 °C', llene: '2 s' },
          alerts: ['fc', 'fr', 'sat'],
          tep: {
            A: { status: 'warn', text: 'Ansioso, habla palabras sueltas' },
            R: { status: 'err', text: 'Tiraje universal + sibilancias audibles' },
            C: { status: 'warn', text: 'Cianosis perioral en reposo' },
            impression: 'Crisis obstructiva SEVERA (Tal 11)'
          },
          narrative: 'Preescolar de 4 años (16 kg) con antecedente de crisis obstructivas recurrentes. Examen: FR 48 rpm (>45 = 3 pts), sibilancias audibles sin fonendoscopio (3 pts), cianosis perioral en reposo (2 pts), retracción subcostal + intercostal + supraesternal (3 pts) → Score Tal modificado = 11/12, SatO₂ 88%.',
          prompt: '¿Qué manejo inmediato corresponde en los primeros minutos?',
          options: [
            {
              text: 'O₂ para SatO₂ ≥94% + Salbutamol IDM c/aerocámara (4–8 puffs c/20 min × 3; o 2 puffs c/10 min protocolo MINSAL) + Bromuro de Ipratropio + corticoide sistémico precoz',
              correct: true,
              delta: 10,
              feedback: 'Excelente. En crisis severa (Tal ≥9 / SatO₂ <90%) se combina O₂ + SABA intensivo + Ipratropio en la 1ª hora + corticoide sistémico desde el inicio.'
            },
            {
              text: 'Solo Salbutamol 2 puffs c/4 h en domicilio y control en sala IRA en 24 h',
              correct: false,
              delta: -30,
              feedback: 'Gravísimo error: un paciente con SatO₂ 88% y Score Tal 11 tiene riesgo de paro respiratorio inminente.'
            },
            {
              text: 'Iniciar Budesonida inhalada 200 mcg c/12 h como único antiinflamatorio agudo',
              correct: false,
              delta: -20,
              feedback: 'El corticoide inhalado es tratamiento controlador crónico, no reemplaza al corticoide sistémico en una crisis asmática severa.'
            },
            {
              text: 'Esperar resultado de Rx de tórax antes de administrar Salbutamol u oxígeno',
              correct: false,
              delta: -25,
              feedback: 'Nunca se retrasa la broncodilatación ni el oxígeno por imágenes en una crisis asmática severa.'
            }
          ]
        },
        {
          stageLabel: 'Paso 2/4 · Decisión de Nivel de Atención (MINSAL)',
          vitals: { fc: '158 lpm', fr: '44 rpm', sat: '93% O₂ 4L', pa: '98/60', temp: '36,9 °C', llene: '2 s' },
          alerts: ['fc', 'fr'],
          tep: {
            A: { status: 'warn', text: 'Inquieto' },
            R: { status: 'err', text: 'Tiraje marcado persistente' },
            C: { status: 'ok', text: 'Sin cianosis con O₂' },
            impression: 'Crisis severa — criterio hospitalización'
          },
          narrative: 'Un colega sugiere aplicar el esquema ambulatorio de Hospitalización Abreviada (HA) de 2 horas para evaluar alta a domicilio si mejora.',
          prompt: 'Según la Norma MINSAL / GES Asma, ¿qué corresponde con un Score de Tal inicial de 11?',
          options: [
            {
              text: 'En Tal ≥9 (Severo) NO aplica HA ambulatoria para alta rápida: se administra terapia inicial (O₂ + SABA + Ipratropio + corticoide) y se gestiona hospitalización',
              correct: true,
              delta: 5,
              feedback: 'Exacto. La Hospitalización Abreviada (HA) MINSAL es para Tal 6–8 (Moderado). Un Tal ≥9 (Severo) tiene indicación directa de hospitalización tras iniciar manejo urgente.'
            },
            {
              text: 'La HA de 1 hora aplica para todos los pacientes independientemente del puntaje Tal',
              correct: false,
              delta: -15,
              feedback: 'Falso: en Tal ≥9 existe alto riesgo de recaída y agotamiento; requiere derivación y hospitalización.'
            },
            {
              text: 'Hospitalizar solo si tiene fiebre >38,5 °C o leucocitosis',
              correct: false,
              delta: -20,
              feedback: 'La mayoría de las crisis asmáticas severas son desencadenadas por virus (rinovirus) y cursan afebriles.'
            },
            {
              text: 'Enviar a domicilio con Prednisona si la SatO₂ supera 92% con oxígeno',
              correct: false,
              delta: -25,
              feedback: 'Requerimiento persistente de oxígeno es criterio absoluto de hospitalización.'
            }
          ]
        },
        {
          stageLabel: 'Paso 3/4 · Corticoide Sistémico (Peso: 16 kg)',
          vitals: { fc: '160 lpm', fr: '45 rpm', sat: '92% O₂ 5L', pa: '96/60', temp: '36,9 °C', llene: '2 s' },
          alerts: ['fc', 'fr'],
          tep: {
            A: { status: 'warn', text: 'Náuseas por esfuerzo tusígeno' },
            R: { status: 'err', text: 'Sibilancias difusas intensas' },
            C: { status: 'ok', text: 'Buena perfusión' },
            impression: 'Crisis severa con intolerancia oral'
          },
          narrative: 'Al intentar dar corticoide oral el niño vomita inmediatamente por la tos intensa. Ya tienes vía venosa periférica instalada (peso 16 kg).',
          prompt: '¿Qué dosis exacta de corticoide EV corresponde para 16 kg?',
          options: [
            {
              text: 'Metilprednisolona EV 1–2 mg/kg (16–32 mg EV carga; luego 1 mg/kg c/6–12 h) o Hidrocortisona EV 5 mg/kg (80 mg c/6 h)',
              correct: true,
              delta: 10,
              feedback: 'Cálculo impecable: 16 kg × 1–2 mg/kg = 16–32 mg Metilprednisolona EV (o Hidrocortisona 5 mg/kg = 80 mg). Cuando tolera VO, Prednisona 1–2 mg/kg/día (16–32 mg, máx 40–60 mg) es igualmente efectiva.'
            },
            {
              text: 'Hidrocortisona EV 1 mg/kg dosis única (16 mg)',
              correct: false,
              delta: -15,
              feedback: 'Subdosis: la potencia antiinflamatoria de Hidrocortisona es 4–5 veces menor que Prednisona/Metilprednisolona; requiere 4–5 mg/kg/dosis.'
            },
            {
              text: 'Metilprednisolona EV 30 mg/kg (480 mg) en bolo',
              correct: false,
              delta: -20,
              feedback: 'Sobredosis masiva (dosis de pulso inmunosupresor de 30 mg/kg, no de crisis asmática).'
            },
            {
              text: 'Diferir el corticoide 6 horas hasta que ceda la tos y pueda tragar Prednisona',
              correct: false,
              delta: -20,
              feedback: 'Los corticoides tardan 3–4 h en ejercer su efecto genómico máximo; retrasarlos empeora el pronóstico y aumenta riesgo de UCI.'
            }
          ]
        },
        {
          stageLabel: 'Paso 4/4 · Crisis Refractaria (Rescate)',
          vitals: { fc: '166 lpm', fr: '50 rpm', sat: '89% FiO₂ 0,5', pa: '94/56', temp: '36,9 °C', llene: '2,5 s' },
          alerts: ['fc', 'fr', 'sat'],
          tep: {
            A: { status: 'err', text: 'Somnoliento, agotamiento' },
            R: { status: 'err', text: 'Disminución MP ("tórax silente" incipiente)' },
            C: { status: 'warn', text: 'Taquicardia marcada' },
            impression: 'Estado asmático refractario — riesgo paro'
          },
          narrative: 'A los 60 minutos de SABA continuo + 3 dosis de Ipratropio + Metilprednisolona EV, disminuye el murmullo pulmonar, aumenta la somnolencia y la SatO₂ cae a 89% pese a FiO₂ 0,5.',
          prompt: '¿Cuál es el fármaco de rescate EV de elección para 16 kg y el destino?',
          options: [
            {
              text: 'Sulfato de Magnesio EV 50 mg/kg (800 mg en 16 kg, máx 2 g) en 20–30 min + traslado inmediato a UPC (evaluar Salbutamol EV / VNI)',
              correct: true,
              delta: 10,
              feedback: '¡De manual! Sulfato de Magnesio 40–50 mg/kg (800 mg) EV en 20–30 min relaja músculo liso bronquial y reduce hospitalización/intubación. "Tórax silente" + somnolencia exige UPC inmediata.'
            },
            {
              text: 'Sedación con Midazolam EV para calmar la agitación respiratoria',
              correct: false,
              delta: -30,
              feedback: '¡Peligro mortal! Los sedantes deprimen el centro respiratorio y precipitan paro respiratorio en el asmático agotado.'
            },
            {
              text: 'Suspender Salbutamol porque la FC está en 166 lpm',
              correct: false,
              delta: -25,
              feedback: 'La taquicardia en estado asmático se debe sobre todo a hipoxemia y trabajo respiratorio; suspender SABA empeora el broncoespasmo.'
            },
            {
              text: 'Aminofilina en bolo rápido sin monitorización en sala básica',
              correct: false,
              delta: -20,
              feedback: 'La aminofilina tiene estrecho margen terapéutico y toxicidad arrítmica; hoy es 3ª línea reservada a UPC tras MgSO₄ y beta-2 EV.'
            }
          ]
        }
      ],
      summary: {
        pearls: [
          'Score de Tal modificado: Leve ≤5, Moderado 6–8 (Hospitalización Abreviada), Severo ≥9 (hospitalización directa).',
          'En crisis severa: O₂ + SABA + Ipratropio (solo primeras 1–2 h) + corticoide sistémico precoz.',
          'Rescate refractario: Sulfato de Magnesio 40–50 mg/kg EV (máx 2 g) en 20–30 min + UPC.',
          'Signos ominosos: tórax silente, somnolencia/confusión, normocapnia o hipercapnia en gases.'
        ],
        ucVsEunacom: {
          uc: 'Manual Ped UC / GINA: 4–8 puffs SABA c/20 min + Ipratropio 4 puffs c/20 min × 3 en crisis severa; MgSO₄ 50 mg/kg EV precoz si no responde en 1ª hora; meta SatO₂ ≥94%.',
          eunacom: 'MINSAL (GES 61 Asma <15a): Hospitalización Abreviada (Tal 6–8) usa 2 puffs Salbutamol c/10 min × 5 veces (1ª hora) + Prednisona 1–2 mg/kg; Tal ≥9 deriva/hospitaliza de inmediato.'
        }
      }
    },

    // -----------------------------------------------------------------------
    // 3. DESHIDRATACIÓN GRAVE + SHOCK HIPOVOLÉMICO POR DIARREA AGUDA
    // -----------------------------------------------------------------------
    {
      id: 'MT-03',
      cat: 'fluidos',
      catLabel: '💧 Fluidos & ELP',
      title: 'Deshidratación grave + shock hipovolémico',
      subtitle: 'GEA profusa · Plan C · Transición a K⁺ y SRO',
      fichaCode: 'HOSP-08',
      patient: {
        age: '10 meses',
        weightKg: 9.0,
        setting: 'Box Urgencia · 14:20'
      },
      steps: [
        {
          stageLabel: 'Paso 1/4 · Triaje y Resucitación (Peso: 9 kg)',
          vitals: { fc: '178 lpm', fr: '46 rpm', sat: '96% amb', pa: '64/36', temp: '37,6 °C', llene: '4,5 s' },
          alerts: ['fc', 'pa', 'llene'],
          tep: {
            A: { status: 'err', text: 'Letárgico, ojos muy hundidos' },
            R: { status: 'warn', text: 'Respiración profunda (acidótica)' },
            C: { status: 'err', text: 'Llene 4,5 s, extremidades frías' },
            impression: 'Shock hipovolémico descompensado (>10%)'
          },
          narrative: 'Lactante de 10 meses (peso habitual 9 kg) con 48 h de diarrea acuosa (>12/día) y vómitos. Mucosas secas, sin lágrimas, signo del pliegue >2 seg, PA 64/36 mmHg (hipotensión en <1a: PAS <70 mmHg), llene capilar 4,5 seg.',
          prompt: '¿Cuál es la indicación de volumen inmediata exacta para 9 kg?',
          options: [
            {
              text: 'Acceso EV (o IO si falla en 90 s) + Bolo SF 0,9% 20 mL/kg = 180 mL EV rápido (5–20 min) + HGT capilar inmediato',
              correct: true,
              delta: 10,
              feedback: 'Impecable: 9 kg × 20 mL/kg = 180 mL de cristaloide isotónico (SF 0,9% o RL) rápido, más HGT obligatorio en todo niño letárgico/shock.'
            },
            {
              text: 'Instalar SNG e iniciar SRO 100 mL/kg en 4 horas (Plan B)',
              correct: false,
              delta: -25,
              feedback: 'Contraindicado: con letargia y shock hipovolémico (PA 64/36) la vía enteral no perfunde y tiene alto riesgo de aspiración. Requiere resucitación EV inmediata (Plan C).'
            },
            {
              text: 'Bolo SG5% 20 mL/kg (180 mL) con KCl 20 mEq/L',
              correct: false,
              delta: -30,
              feedback: 'Doble error letal: jamás se pasa glucosa sola en bolo (hiponatremia/edema) y NUNCA se administra potasio en bolo rápido (paro en asistolia/FV).'
            },
            {
              text: 'Bolo SF 0,9% 5 mL/kg (45 mL) en 1 hora para no sobrecargar',
              correct: false,
              delta: -20,
              feedback: 'Subtratamiento grave de un shock hipovolémico descompensado en un lactante sin cardiopatía.'
            }
          ]
        },
        {
          stageLabel: 'Paso 2/4 · Reevaluación Post-Bolo y Estudio',
          vitals: { fc: '158 lpm', fr: '42 rpm', sat: '98% amb', pa: '74/44', temp: '37,4 °C', llene: '3,5 s' },
          alerts: ['fc', 'llene'],
          tep: {
            A: { status: 'warn', text: 'Abre los ojos al estímulo' },
            R: { status: 'warn', text: 'Taquipnea moderada' },
            C: { status: 'warn', text: 'Llene capilar aún 3,5 s' },
            impression: 'Respuesta parcial al 1º bolo'
          },
          narrative: 'HGT resultó 78 mg/dL. Tras el 1º bolo de 180 mL, la PA subió a 74/44, sin hepatomegalia ni crépitos, pero persiste con FC 158 y llene capilar 3,5 seg.',
          prompt: '¿Qué conducta sigue ahora?',
          options: [
            {
              text: 'Administrar 2º bolo de SF 0,9% 20 mL/kg (180 mL EV) reevaluando perfusión + solicitar ELP, GSV, creatinina y BUN',
              correct: true,
              delta: 10,
              feedback: 'Exacto: si persiste mala perfusión sin signos de sobrecarga (sin hepatomegalia/crépitos), se repite bolo isotónico 20 mL/kg y se controlan ELP y estado ácido-base.'
            },
            {
              text: 'Iniciar Noradrenalina inmediata sin más volumen',
              correct: false,
              delta: -20,
              feedback: 'Solo ha recibido 20 mL/kg en un shock hipovolémico masivo por diarrea; primero se completa la reposición de precarga.'
            },
            {
              text: 'Administrar Loperamida + Ciprofloxacino EV para cortar la diarrea',
              correct: false,
              delta: -25,
              feedback: 'Loperamida está CONTRAINDICADA en pediatría (íleo paralítico, depresión SNC); y la GEA acuosa suele ser viral sin indicación de ATB.'
            },
            {
              text: 'Dar Bicarbonato de sodio 2 mEq/kg empírico antes de ver gases',
              correct: false,
              delta: -15,
              feedback: 'La acidosis metabólica de la diarrea/hipoperfusión se corrige restaurando volumen y perfusión; el bicarbonato no se da de rutina.'
            }
          ]
        },
        {
          stageLabel: 'Paso 3/4 · Reposición y Potasio (Peso: 9 kg)',
          vitals: { fc: '132 lpm', fr: '34 rpm', sat: '99% amb', pa: '86/52', temp: '37,1 °C', llene: '2 s' },
          alerts: [],
          tep: {
            A: { status: 'ok', text: 'Alerta, irritable' },
            R: { status: 'ok', text: 'Sin apremio' },
            C: { status: 'ok', text: 'Buena perfusión' },
            impression: 'Shock revertido · Fase de reposición'
          },
          narrative: 'Tras 2 bolos (360 mL totales) el niño está alerta y bien perfundido. Llegan labs: Na⁺ 136 mEq/L, K⁺ 3,3 mEq/L, Cl⁻ 109 mEq/L, HCO₃⁻ 15 mEq/L, pH 7,29. Aún no ha orinado en urgencia.',
          prompt: '¿Cómo indicas la fase de reposición EV (9 kg) y el manejo del K⁺ de 3,3 mEq/L?',
          options: [
            {
              text: 'Reposición isotónica (Plan C OMS: 30 mL/kg en 1h + 70 mL/kg en 5h; o déficit restante ~540 mL + mantención 900 mL en 24h ≈ 60 mL/h), agregando KCl (20–30 mEq/L) SOLO tras confirmar diuresis',
              correct: true,
              delta: 10,
              feedback: 'Rigor total: déficit 10% (900 mL) − bolos (360 mL) = 540 mL + Holliday-Segar (900 mL) = 1.440 mL/24 h (60 mL/h). Regla de oro en pediatría: NUNCA agregar K⁺ antes de confirmar diuresis (riesgo hiperkalemia si IRA prerrenal).'
            },
            {
              text: 'Agregar KCl 60 mEq/L de inmediato antes de que orine porque K⁺ está en 3,3',
              correct: false,
              delta: -25,
              feedback: 'Peligroso: 60 mEq/L excede el límite por vía periférica (40 mEq/L) y sin diuresis confirmada puede causar hiperkalemia fatal.'
            },
            {
              text: 'Dejar solo mantención 900 mL/24h (37,5 mL/h) sin reponer el déficit restante',
              correct: false,
              delta: -15,
              feedback: 'Quedará subhidratado porque los bolos cubrieron solo 40 mL/kg de un déficit de ~100 mL/kg (y además persisten pérdidas fecales).'
            },
            {
              text: 'Indicar SG5% sin electrolitos a 60 mL/h para evitar hipernatremia',
              correct: false,
              delta: -25,
              feedback: 'El agua libre en un paciente con ADH elevada por hipovolemia desencadena hiponatremia aguda con convulsiones.'
            }
          ]
        },
        {
          stageLabel: 'Paso 4/4 · Realimentación y Destino',
          vitals: { fc: '124 lpm', fr: '30 rpm', sat: '99% amb', pa: '88/54', temp: '36,9 °C', llene: '1,5 s' },
          alerts: [],
          tep: {
            A: { status: 'ok', text: 'Despierto, toma pecho' },
            R: { status: 'ok', text: 'Normal' },
            C: { status: 'ok', text: 'Diuresis abundante' },
            impression: 'Estable en recuperación'
          },
          narrative: 'A las 4 horas moja un pañal abundante, agrega KCl en infusión, tolera sorbos de SRO sin vomitar y pide pecho. Aún tiene 4 deposiciones líquidas en las últimas 6 horas.',
          prompt: '¿Qué conducta corresponde respecto a alimentación y destino?',
          options: [
            {
              text: 'Hospitalizar en sala para completar rehidratación/vigilar pérdidas, mantener lactancia materna y alimentación habitual precoz + reposición de pérdidas con SRO (10 mL/kg = 90 mL post cada deposición)',
              correct: true,
              delta: 5,
              feedback: 'Perfecto. Tras un shock hipovolémico requiere observación hospitalaria hasta balance positivo; la realimentación precoz (sin diluir leche ni suspender lactancia) acorta la diarrea y regenera el enterocito.'
            },
            {
              text: 'Suspender lactancia materna por 48 h y cambiar a fórmula sin lactosa diluida al 50%',
              correct: false,
              delta: -15,
              feedback: 'Mito obsoleto: JAMÁS suspender lactancia materna ni diluir fórmulas en diarrea aguda (empeora estado nutricional y prolonga el cuadro).'
            },
            {
              text: 'Dar alta inmediata apenas orina aunque mantenga diarrea abundante',
              correct: false,
              delta: -20,
              feedback: 'Un lactante que ingresó en shock hipovolémico y mantiene alto débito fecal necesita consolidar balance hidroelectrolítico en sala.'
            },
            {
              text: 'Indicar dieta estricta de "sopa de arroz y bebida isotónica deportiva"',
              correct: false,
              delta: -15,
              feedback: 'Las bebidas deportivas tienen exceso de azúcar (hiperosmolares → diarrea osmótica) y muy poco sodio; se usa SRO hipoosmolar (75 mEq/L Na⁺).'
            }
          ]
        }
      ],
      summary: {
        pearls: [
          'Shock hipovolémico: bolo SF 0,9% o RL 20 mL/kg rápido + HGT obligatorio.',
          'NUNCA agregar K⁺ a soluciones EV antes de confirmar diuresis (máx 40 mEq/L por vía periférica).',
          'Plan C OMS: en <12 meses = 30 mL/kg en 1 h + 70 mL/kg en 5 h; en ≥12 meses = 30 mL/kg en 30 min + 70 mL/kg en 2,5 h.',
          'Realimentación precoz + mantener lactancia materna + Ondansetrón 0,15 mg/kg VO si vómitos incoercibles.'
        ],
        ucVsEunacom: {
          uc: 'Manual Ped UC: Resucitación con SF 0,9%/RL 20 mL/kg, luego déficit + Holliday-Segar (restando bolos) con solución isotónica + KCl post-diuresis y transición precoz a SRO.',
          eunacom: 'MINSAL/OMS: Pregunta clásica de Plan A/B/C; en <1 año Plan C son 6 horas (30 mL/kg en 1 h + 70 mL/kg en 5 h), en ≥1 año son 3 horas (30 en 30 min + 70 en 2,5 h). SRO baja osmolaridad = 75 mEq/L Na⁺.'
        }
      }
    },

    // -----------------------------------------------------------------------
    // 4. HIPONATREMIA SINTOMÁTICA CON CONVULSIÓN
    // -----------------------------------------------------------------------
    {
      id: 'MT-04',
      cat: 'fluidos',
      catLabel: '💧 Fluidos & ELP',
      title: 'Hiponatremia sintomática con convulsión',
      subtitle: 'Urgencia · Na⁺ 116 · Encefalopatía hiponatrémica',
      fichaCode: 'HOSP-12',
      patient: {
        age: '8 meses',
        weightKg: 8.0,
        setting: 'Reanimador · 19:10'
      },
      steps: [
        {
          stageLabel: 'Paso 1/4 · Estabilización Inicial',
          vitals: { fc: '156 lpm', fr: '32 rpm', sat: '91% amb', pa: '86/50', temp: '36,7 °C', llene: '2 s' },
          alerts: ['sat'],
          tep: {
            A: { status: 'err', text: 'Convulsión tónico-clónica activa' },
            R: { status: 'warn', text: 'Respiración irregular' },
            C: { status: 'ok', text: 'Bien perfundido' },
            impression: 'Disfunción primaria del SNC'
          },
          narrative: 'Lactante de 8 meses (8 kg) con GEA manejada en casa durante 48 h exclusivamente con agua hervida y té de manzanilla sin sales. Ingresa convulsionando generalizado, afebril.',
          prompt: '¿Qué secuencia inmediata realizas al ingreso?',
          options: [
            {
              text: 'ABC + O₂ alto flujo + HGT capilar + acceso EV/gases y ELP urgentes + Benzodiazepina (Midazolam 0,1–0,2 mg/kg EV/IM)',
              correct: true,
              delta: 10,
              feedback: 'Correcto. Ante convulsión activa siempre estabilizar vía aérea/O₂, descartar hipoglicemia (HGT) y tomar ELP de urgencia junto con la 1ª dosis de benzodiazepina.'
            },
            {
              text: 'Solicitar TAC de cerebro de inmediato antes de administrar fármacos o tomar HGT',
              correct: false,
              delta: -25,
              feedback: 'Jamás llevar a un paciente convulsionando inestable al escáner sin estabilizar ni descartar hipoglicemia/disionía.'
            },
            {
              text: 'Administrar bolo de SG10% 5 mL/kg sin medir glicemia ni ELP',
              correct: false,
              delta: -15,
              feedback: 'Sin hipoglicemia documentada, aportar agua libre empeorará la hiponatremia severa.'
            },
            {
              text: 'Indicar Paracetamol supositorio asumiendo convulsión febril',
              correct: false,
              delta: -25,
              feedback: 'El lactante está afebril (36,7 °C) y con antecedente de ingesta de agua libre: altísima sospecha de hiponatremia.'
            }
          ]
        },
        {
          stageLabel: 'Paso 2/4 · Diagnóstico de Urgencia',
          vitals: { fc: '150 lpm', fr: '30 rpm', sat: '96% O₂', pa: '88/52', temp: '36,7 °C', llene: '2 s' },
          alerts: [],
          tep: {
            A: { status: 'err', text: 'Persiste convulsión focal pese a BZD' },
            R: { status: 'warn', text: 'O₂ mascarilla' },
            C: { status: 'ok', text: 'Estable' },
            impression: 'Encefalopatía hiponatrémica aguda'
          },
          narrative: 'HGT 92 mg/dL. Gases venosos con ELP rápido muestran: Na⁺ 116 mEq/L, K⁺ 3,8 mEq/L, Cl⁻ 86 mEq/L, HCO₃⁻ 20 mEq/L. Tras 1ª dosis de Midazolam sigue con sacudidas clónicas.',
          prompt: '¿Por qué no cede la convulsión y cuál es el diagnóstico fisiopatológico exacto?',
          options: [
            {
              text: 'Hiponatremia hipoosmolar sintomática grave con edema cerebral; las convulsiones hiponatrémicas son refractarias a anticonvulsivantes hasta elevar el Na⁺ sérico',
              correct: true,
              delta: 5,
              feedback: 'Clave fisiopatológica: la caída brusca de osmolaridad plasmática genera entrada de agua a la neurona (edema cerebral). Solo corregir rápido 3–5 mEq/L de Na⁺ frena la crisis.'
            },
            {
              text: 'Pseudohiponatremia por hiperglicemia — el Na⁺ real es normal',
              correct: false,
              delta: -25,
              feedback: 'La glicemia es normal (92 mg/dL); es una hiponatremia hipotónica verdadera y potencialmente mortal.'
            },
            {
              text: 'Estatus epiléptico idiopático — el Na⁺ de 116 es un hallazgo incidental',
              correct: false,
              delta: -25,
              feedback: 'Un Na⁺ de 116 mEq/L con convulsiones es una emergencia neurológica directa hasta demostrar lo contrario.'
            },
            {
              text: 'SIADH crónico que debe tratarse solo con restricción hídrica',
              correct: false,
              delta: -25,
              feedback: 'En presencia de síntomas neurológicos graves (convulsión/coma), la restricción hídrica es insuficiente y tardía.'
            }
          ]
        },
        {
          stageLabel: 'Paso 3/4 · Bolo Hipertónico (Peso: 8 kg)',
          vitals: { fc: '148 lpm', fr: '28 rpm', sat: '96% O₂', pa: '88/54', temp: '36,7 °C', llene: '2 s' },
          alerts: [],
          tep: {
            A: { status: 'err', text: 'Convulsión persistente' },
            R: { status: 'warn', text: 'Vigilar vía aérea' },
            C: { status: 'ok', text: 'Vía venosa permeable' },
            impression: 'Indicación absoluta de NaCl 3%'
          },
          narrative: 'Necesitas indicar de inmediato la terapia específica para revertir el edema cerebral agudo en este lactante de 8 kg con Na⁺ 116 mEq/L.',
          prompt: '¿Qué solución y volumen exacto indicas para 8 kg?',
          options: [
            {
              text: 'Bolo de NaCl 3% (513 mEq/L) 2–3 mL/kg = 16–24 mL EV en 10–15 minutos (repetible 1–2 veces si persiste convulsión, meta subir Na⁺ 3–5 mEq/L)',
              correct: true,
              delta: 10,
              feedback: 'Cálculo perfecto: 8 kg × 2–3 mL/kg = 16–24 mL de NaCl 3% EV en 10–15 min. Cada 1 mL/kg de NaCl 3% sube el Na⁺ aprox ~1 mEq/L (2–3 mL/kg suben ~2–4 mEq/L).'
            },
            {
              text: 'Bolo de SF 0,9% 20 mL/kg (160 mL) como única medida para la convulsión',
              correct: false,
              delta: -20,
              feedback: 'SF 0,9% es demasiado lento (y en SIADH puede incluso empeorar la hiponatremia por desalación); la hiponatremia con convulsión exige NaCl 3%.'
            },
            {
              text: 'NaCl 10% (ampolla concentrada) 20 mL en bolo directo sin diluir',
              correct: false,
              delta: -30,
              feedback: 'Extremadamente peligroso: hiperosmolaridad extrema, flebitis/necrosis y sobrecorrección masiva con mielinólisis pontina.'
            },
            {
              text: 'Levetiracetam 60 mg/kg (480 mg) sin administrar sodio hipertónico',
              correct: false,
              delta: -20,
              feedback: 'Sin corregir el gradiente osmótico con NaCl 3%, el edema cerebral progresará hacia herniación.'
            }
          ]
        },
        {
          stageLabel: 'Paso 4/4 · Límite de Seguridad y Destino',
          vitals: { fc: '128 lpm', fr: '30 rpm', sat: '99% amb', pa: '84/50', temp: '36,8 °C', llene: '2 s' },
          alerts: [],
          tep: {
            A: { status: 'warn', text: 'Post-ictal, sin nuevas crisis' },
            R: { status: 'ok', text: 'Espontánea regular' },
            C: { status: 'ok', text: 'Estable' },
            impression: 'Crisis yugulada · Control estricto de Na⁺'
          },
          narrative: 'A los 10 minutos de finalizado el bolo de 24 mL de NaCl 3%, la convulsión cede por completo. El control de ELP muestra Na⁺ 121 mEq/L (+5 mEq/L desde ingreso).',
          prompt: '¿Cuál es el límite máximo de corrección en 24 horas y el destino del paciente?',
          options: [
            {
              text: 'Ingreso a UPC/Intermedio con ELP c/2–4 h; límite máximo de corrección ≤8–10 mEq/L en las primeras 24 horas (es decir, no superar ~124–126 mEq/L en día 1) para prevenir mielinólisis pontina',
              correct: true,
              delta: 10,
              feedback: 'Excelente. Tras frenar la emergencia aguda (+4–5 mEq/L), hay que frenar el ascenso total a ≤8 mEq/L/24 h (máx 10) y vigilar diuresis acuosa brusca (si poliuria repentina, incluso usar agua libre/DDAVP para evitar sobrecorrección).'
            },
            {
              text: 'Llevar el Na⁺ rápidamente a 140 mEq/L antes de 12 horas para normalizar laboratorio',
              correct: false,
              delta: -30,
              feedback: 'Catastrófico: un ascenso de +24 mEq/L en 12 h causa Síndrome de Desmielinización Osmótica (mielinólisis pontina central), frecuentemente irreversible.'
            },
            {
              text: 'Observar 2 horas en urgencia y dar alta con SRO a domicilio',
              correct: false,
              delta: -25,
              feedback: 'Un lactante con hiponatremia de 116 y convulsión requiere monitorización en UPC/Intermedio y control seriado de ELP por 24–48 h.'
            },
            {
              text: 'Mantener infusión continua de NaCl 3% a 10 mL/kg/h durante 24 horas',
              correct: false,
              delta: -30,
              feedback: 'Causaría hipernatremia extrema y daño neurológico osmótico grave.'
            }
          ]
        }
      ],
      summary: {
        pearls: [
          'En lactantes con GEA, jamás rehidratar con agua pura o té: riesgo clásico de hiponatremia convulsiva.',
          'Bolo de emergencia: NaCl 3% 2–3 mL/kg EV en 10–15 min (máx 100 mL) → sube Na⁺ ~3–5 mEq/L y detiene el edema cerebral.',
          'Techo de seguridad: ≤8–10 mEq/L en 24 h (≤18 mEq/L en 48 h) para evitar mielinólisis pontina.',
          'Si ocurre diuresis acuosa brusca (autocorrección rápida), monitorizar c/2h y frenar con aporte de agua libre/SG5%.'
        ],
        ucVsEunacom: {
          uc: 'Manual Ped UC: NaCl 3% 2–3 mL/kg en 10–15 min ante convulsión/coma; objetivo inicial +4–5 mEq/L; techo estricto ≤8 mEq/L/24 h en UPC con ELP c/2–4 h.',
          eunacom: 'Clásico de urgencias: convulsión + Na⁺ <120 → respuesta es NaCl 3% EV inmediato; complicación de corrección excesiva = mielinólisis pontina (desmielinización osmótica).'
        }
      }
    },

    // -----------------------------------------------------------------------
    // 5. HIPERNATREMIA SEVERA (DESHIDRATACIÓN HIPERNATRÉMICA NEONATAL)
    // -----------------------------------------------------------------------
    {
      id: 'MT-05',
      cat: 'fluidos',
      catLabel: '💧 Fluidos & ELP',
      title: 'Hipernatremia severa en neonato (Na⁺ 164)',
      subtitle: 'Hipoalimentación · Déficit agua libre · Riesgo edema cerebral',
      fichaCode: 'HOSP-12',
      patient: {
        age: '18 días (RNT · PN 3,4 kg)',
        weightKg: 2.85,
        setting: 'Urgencia Pediátrica · 11:00'
      },
      steps: [
        {
          stageLabel: 'Paso 1/4 · Estabilización Hemodinámica (2,85 kg)',
          vitals: { fc: '174 lpm', fr: '48 rpm', sat: '97% amb', pa: '56/32', temp: '37,8 °C', llene: '3,5 s' },
          alerts: ['fc', 'pa', 'llene'],
          tep: {
            A: { status: 'err', text: 'Letárgico / llanto agudo al estímulo' },
            R: { status: 'warn', text: 'Taquipnea leve' },
            C: { status: 'err', text: 'Piel pastosa, llene 3,5 s, PA baja' },
            impression: 'Deshidratación severa (>16% baja de peso) con hipoperfusión'
          },
          narrative: 'RN de 18 días con lactancia materna exclusiva de mala técnica y escasa diuresis (1 pañal con cristales de urato en 24 h). Peso nacimiento 3,4 kg → peso actual 2,85 kg (-16%). Piel "en masa de pan", mucosas secas, fontanela deprimida.',
          prompt: 'Con signos de hipoperfusión (llene 3,5 s, PA 56/32), ¿qué bolo inicial indicas?',
          options: [
            {
              text: 'Bolo de SF 0,9% 10–20 mL/kg (30–55 mL EV en 20–30 min) + HGT + toma de ELP/GSV/bilirrubina',
              correct: true,
              delta: 10,
              feedback: '¡Clave vital! Aun sospechando hipernatremia severa, la resucitación de volumen inicial SIEMPRE se hace con fluido ISOTÓNICO (SF 0,9%, Na⁺ 154 mEq/L), que ya es relativamente hipotónico frente a un Na⁺ >160 sin desplomar la osmolaridad.'
            },
            {
              text: 'Bolo rápido de SG5% sin sodio 20 mL/kg (57 mL) para aportar agua libre inmediata',
              correct: false,
              delta: -30,
              feedback: '¡Error catastrófico! Un bolo de agua libre en hipernatremia crónica genera edema cerebral fulminante y convulsiones.'
            },
            {
              text: 'Indicar solo relleno con fórmula de inicio 60 mL por mamadera y observar',
              correct: false,
              delta: -20,
              feedback: 'Con baja de peso >16%, letargia e hipoperfusión requiere acceso venoso, ELP urgentes y estabilización hemodinámica EV.'
            },
            {
              text: 'Bolo de NaCl 3% 3 mL/kg',
              correct: false,
              delta: -25,
              feedback: 'Agravaría drásticamente la hipernatremia.'
            }
          ]
        },
        {
          stageLabel: 'Paso 2/4 · Cálculo Fisiopatológico',
          vitals: { fc: '150 lpm', fr: '42 rpm', sat: '98% amb', pa: '68/40', temp: '37,5 °C', llene: '2 s' },
          alerts: [],
          tep: {
            A: { status: 'warn', text: 'Irritable al examen' },
            R: { status: 'ok', text: 'Estable' },
            C: { status: 'ok', text: 'Perfusión recuperada' },
            impression: 'Hipernatremia severa (Na⁺ 164 mEq/L)'
          },
          narrative: 'Tras 40 mL de SF 0,9% mejora la perfusión. Llegan labs: Na⁺ 164 mEq/L, K⁺ 4,7 mEq/L, Cl⁻ 132 mEq/L, BUN 52 mg/dL, Creatinina 1,2 mg/dL, HGT 72 mg/dL.',
          prompt: '¿Qué principio fisiopatológico rige la velocidad de corrección en hipernatremia crónica (>48 h)?',
          options: [
            {
              text: 'El cerebro generó osmoles idiogénicos para proteger su volumen; bajar el Na⁺ >0,5 mEq/L/h (>10–12 mEq/L/24 h) provoca entrada brusca de agua neuronal y edema cerebral',
              correct: true,
              delta: 10,
              feedback: 'Fisiopatología 10/10. Las neuronas sintetizan osmoles orgánicos (taurina, mioinositol, glutamina) que tardan >48 h en eliminarse; por eso la corrección debe ser LENTA (48–72 h).'
            },
            {
              text: 'Se debe corregir rápidamente (>2 mEq/L/h) para evitar mielinólisis pontina',
              correct: false,
              delta: -25,
              feedback: 'Invertiste el concepto: la mielinólisis pontina es por corregir RÁPIDO la HIPOnatremia; en HIPERnatremia, bajar rápido causa EDEMA CEREBRAL.'
            },
            {
              text: 'El déficit de agua libre se repone íntegro en las primeras 6 horas',
              correct: false,
              delta: -25,
              feedback: 'Reponer todo el déficit en 6 h desplomaría el Na⁺ ~20 mEq/L con altísimo riesgo de convulsión y herniación.'
            },
            {
              text: 'La piel pastosa indica exceso de volumen extracelular, por lo que requiere Furosemida EV',
              correct: false,
              delta: -25,
              feedback: 'La piel pastosa ("doughy skin") es signo semiológico clásico de deshidratación hipernatrémica (pérdida intracelular). Furosemida empeoraría el shock.'
            }
          ]
        },
        {
          stageLabel: 'Paso 3/4 · Prescripción de Fluidos (Peso: 2,85 kg)',
          vitals: { fc: '146 lpm', fr: '40 rpm', sat: '98% amb', pa: '68/42', temp: '37,3 °C', llene: '2 s' },
          alerts: [],
          tep: {
            A: { status: 'warn', text: 'Despierto irritable' },
            R: { status: 'ok', text: 'Normal' },
            C: { status: 'ok', text: 'Estable' },
            impression: 'Corrección lenta en 48–72 h'
          },
          narrative: 'El déficit estimado de agua libre (ACT 0,7 × 2,85 × [(164/145)−1]) es ~260 mL (para llevar hacia 145). Debes indicar la solución EV de reposición + mantención.',
          prompt: '¿Qué prescripción de fluidos y ritmo de descenso es la correcta para este RN de 2,85 kg?',
          options: [
            {
              text: 'Corregir déficit en 48–72 h con solución con Na⁺ moderado-alto inicial (ej. SG5% + NaCl 75–110 mEq/L o SF 0,9% con dextrosa) para descenso ≤0,5 mEq/L/h (≤10–12 mEq/L/24 h) + ELP c/4–6 h',
              correct: true,
              delta: 10,
              feedback: 'Excelente criterio UC/Tapia: en Na⁺ >160 mEq/L se parte con soluciones con Na⁺ cercano a 100–150 mEq/L (o 75–100 según cálculo Adrogué-Madias), titulando con ELP cada 4–6 h para no bajar más de 0,5 mEq/L/h.'
            },
            {
              text: 'SG5% puro sin electrolitos a 150 mL/kg/día (18 mL/h) durante 24 horas',
              correct: false,
              delta: -25,
              feedback: 'Bajará el Na⁺ demasiado rápido (riesgo extremo de edema cerebral convulsivo).'
            },
            {
              text: 'Mantener bolos de SF 0,9% 20 mL/kg c/4 horas hasta normalizar Na⁺',
              correct: false,
              delta: -15,
              feedback: 'No aporta mantención glucosada ni corrección controlada y genera sobrecarga de volumen.'
            },
            {
              text: 'Restricción hídrica al 50% de mantención para evitar edema',
              correct: false,
              delta: -20,
              feedback: 'El paciente tiene una deshidratación severa de 16% con IRA prerrenal; restringir agua empeorará la hipernatremia y la falla renal.'
            }
          ]
        },
        {
          stageLabel: 'Paso 4/4 · Complicación Aguda en Sala',
          vitals: { fc: '94 lpm', fr: '26 rpm', sat: '90% amb', pa: '78/48', temp: '37,2 °C', llene: '2,5 s' },
          alerts: ['fc', 'sat'],
          tep: {
            A: { status: 'err', text: 'Convulsión sutil + fontanela abombada' },
            R: { status: 'err', text: 'Pausas respiratorias' },
            C: { status: 'warn', text: 'Bradicardia relativa' },
            impression: 'Edema cerebral por sobrecorrección'
          },
          narrative: 'A las 10 horas, por una programación errónea de bomba, el Na⁺ cayó de 164 a 150 mEq/L (-14 mEq/L en 10 h!). El RN presenta convulsión, fontanela tensa/abombada y bradicardia.',
          prompt: '¿Cuál es el manejo de emergencia inmediato ante esta complicación?',
          options: [
            {
              text: 'Detener solución hipotónica + administrar bolo de NaCl 3% 2–3 mL/kg (6–9 mL EV en 10–15 min) para frenar edema cerebral + traslado a UCIN/UPC',
              correct: true,
              delta: 10,
              feedback: '¡Brillante! Paradójicamente, aunque el Na⁺ sea 150, la caída rápida de -14 mEq/L causó edema cerebral osmótico; el antídoto inmediato es subir brevemente la tonicidad con NaCl 3% 2–3 mL/kg y manejar en UCIN.'
            },
            {
              text: 'Acelerar el agua libre porque el Na⁺ todavía está alto (150 mEq/L)',
              correct: false,
              delta: -30,
              feedback: 'Fatal: agravaría el edema cerebral y llevaría a herniación.'
            },
            {
              text: 'Dar solo Fenobarbital sin modificar la hidratación',
              correct: false,
              delta: -20,
              feedback: 'Sin revertir el gradiente osmótico agudo, el edema cerebral seguirá empeorando.'
            },
            {
              text: 'Realizar punción lumbar inmediata para descartar meningitis',
              correct: false,
              delta: -25,
              feedback: 'Con fontanela tensa/abombada y sospecha de hipertensión endocraneana por edema cerebral, la PL está contraindicada.'
            }
          ]
        }
      ],
      summary: {
        pearls: [
          'En hipoalimentación neonatal con baja >10–12% de peso, buscar activamente hipernatremia e hipoglicemia.',
          'Bolo inicial si hipoperfusión: SIEMPRE SF 0,9% (isotónico), jamás SG5% en bolo.',
          'Velocidad máxima segura de descenso: ≤0,5 mEq/L/h (≤10–12 mEq/L/24 h), completando en 48–72 h.',
          'Si convulsiona durante la corrección por caída rápida del Na⁺ → sospechar edema cerebral → NaCl 3% 2–3 mL/kg EV.'
        ],
        ucVsEunacom: {
          uc: 'Manual Neo Tapia / Ped UC: Bolo SF 0,9% si shock; corrección en 48–72 h (≤0,5 mEq/L/h) con ELP c/4–6 h; uso de fórmula de Adrogué-Madias y NaCl 3% si edema cerebral por sobrecorrección.',
          eunacom: 'Trampa clásica: en hipernatremia bajar rápido el Na⁺ produce EDEMA CEREBRAL (al revés que hiponatremia → mielinólisis). Siempre educar técnica de lactancia antes del alta.'
        }
      }
    },

    // -----------------------------------------------------------------------
    // 6. FIEBRE SIN FOCO EN NEONATO <28 DÍAS
    // -----------------------------------------------------------------------
    {
      id: 'MT-06',
      cat: 'infeccioso',
      catLabel: '🦠 Infeccioso',
      title: 'Fiebre sin foco en neonato de 19 días',
      subtitle: 'Alto riesgo automático · Full sepsis workup · ATB neonatal',
      fichaCode: 'HOSP-05',
      patient: {
        age: '19 días (RNT)',
        weightKg: 3.6,
        setting: 'Urgencia Pediátrica · 01:00 AM'
      },
      steps: [
        {
          stageLabel: 'Paso 1/4 · Estratificación de Riesgo',
          vitals: { fc: '164 lpm', fr: '44 rpm', sat: '99% amb', pa: '72/44', temp: '38,4 °C', llene: '2 s' },
          alerts: ['temp'],
          tep: {
            A: { status: 'ok', text: 'Despierto, algo irritable' },
            R: { status: 'ok', text: 'Sin apremio' },
            C: { status: 'ok', text: 'Rosado, llene 2 s' },
            impression: 'TEP estable · ALTO RIESGO POR EDAD'
          },
          narrative: 'Recién nacido de 19 días (3,6 kg), parto vaginal de término sin complicaciones, madre SGB negativo. Consulta por 4 horas de fiebre axilar 38,4 °C. Examen físico completo sin foco evidente y TEP normal.',
          prompt: 'Dado que luce "de buen aspecto" y el examen físico es normal, ¿cómo estratificas el riesgo?',
          options: [
            {
              text: 'Alto riesgo automático por edad ≤21–28 días: la apariencia clínica NO descarta infección bacteriana grave (IBG 10–15%) ni meningitis; requiere estudio completo y hospitalización',
              correct: true,
              delta: 10,
              feedback: 'Regla de oro de la pediatría: en <28 días (y especialmente ≤21 días en AAP 2021) ningún score clínico permite dar el alta; incluso luciendo bien tienen alto riesgo de bacteriemia, ITU o meningitis.'
            },
            {
              text: 'Bajo riesgo por criterios de Rochester — dar alta con Paracetamol y control en 24 h',
              correct: false,
              delta: -30,
              feedback: 'Error gravísimo: los criterios de bajo riesgo NO autorizan manejo ambulatorio en neonatos <28 días.'
            },
            {
              text: 'Esperar 24 horas en casa para ver si aparece algún foco respiratorio',
              correct: false,
              delta: -30,
              feedback: 'Retrasar el estudio y tratamiento en un neonato febril aumenta drásticamente la mortalidad y secuelas neurológicas.'
            },
            {
              text: 'Hacer solo examen de orina y si es normal dar de alta',
              correct: false,
              delta: -25,
              feedback: 'En neonatos una orina normal no descarta bacteriemia ni meningitis (que pueden cursar sin signos meníngeos clásicos).'
            }
          ]
        },
        {
          stageLabel: 'Paso 2/4 · Batería Diagnóstica',
          vitals: { fc: '162 lpm', fr: '42 rpm', sat: '99% amb', pa: '72/44', temp: '38,3 °C', llene: '2 s' },
          alerts: ['temp'],
          tep: {
            A: { status: 'ok', text: 'Estable' },
            R: { status: 'ok', text: 'Normal' },
            C: { status: 'ok', text: 'Normal' },
            impression: 'Indicación de Full Sepsis Workup'
          },
          narrative: 'Explicas a los padres que debe hospitalizarse y estudiarse antes de iniciar antibióticos.',
          prompt: '¿Qué exámenes integran el estudio obligatorio en este neonato de 19 días?',
          options: [
            {
              text: 'Hemograma + PCR/PCT + 2 Hemocultivos + Orina completa y Urocultivo (sondeo vesical o punción suprapúbica) + Punción Lumbar (citoquímico, Gram, cultivo ± PCR viral)',
              correct: true,
              delta: 10,
              feedback: 'Estudio completo impecable ("Full Sepsis Workup"). Recordar que el urocultivo en lactantes sin control de esfínter debe ser por sondeo o PSP (jamás bolsa recolectora para cultivo por contaminación).'
            },
            {
              text: 'Hemograma + PCR + Urocultivo por bolsa recolectora, omitiendo Punción Lumbar porque no tiene rigidez de nuca',
              correct: false,
              delta: -25,
              feedback: 'Doble error: los neonatos con meningitis rara vez tienen rigidez de nuca (la PL es obligatoria en ≤21–28 días), y la bolsa recolectora NO sirve para urocultivo.'
            },
            {
              text: 'Rx de tórax + coprocultivo + panel viral únicamente',
              correct: false,
              delta: -25,
              feedback: 'La Rx de tórax sin síntomas respiratorios no es obligatoria, y omitir sangre/orina/LCR dejaría sin diagnóstico una IBG letal.'
            },
            {
              text: 'Iniciar antibióticos ahora y hacer la Punción Lumbar recién mañana si sigue con fiebre',
              correct: false,
              delta: -15,
              feedback: 'En un neonato hemodinámicamente estable, la PL debe realizarse ANTES del ATB para no esterilizar el cultivo y definir duración del tratamiento (14–21 d si meningitis).'
            }
          ]
        },
        {
          stageLabel: 'Paso 3/4 · Esquema Antibiótico Empírico (3,6 kg)',
          vitals: { fc: '160 lpm', fr: '42 rpm', sat: '98% amb', pa: '70/42', temp: '38,4 °C', llene: '2 s' },
          alerts: ['temp'],
          tep: {
            A: { status: 'ok', text: 'Estable post-PL' },
            R: { status: 'ok', text: 'Normal' },
            C: { status: 'ok', text: 'Normal' },
            impression: 'Cobertura empírica SGB + E. coli + Listeria'
          },
          narrative: 'Se tomaron todos los cultivos y PL sin incidentes. Debes indicar antibióticos empíricos EV para este RN de 19 días (3,6 kg) cubriendo S. agalactiae, E. coli y Listeria monocytogenes.',
          prompt: '¿Cuál es el esquema antibiótico empírico correcto y su dosis para 3,6 kg?',
          options: [
            {
              text: 'Ampicilina 50 mg/kg/dosis (180 mg EV c/6–8 h; dosis meníngea 200–300 mg/kg/d) + Cefotaxima 50 mg/kg/dosis (180 mg EV c/8 h) [o Gentamicina 4–5 mg/kg/d si sin sospecha SNC]',
              correct: true,
              delta: 10,
              feedback: '¡Exacto! Ampicilina cubre Listeria, SGB y Enterococcus; Cefotaxima cubre Gram negativos (E. coli) con excelente penetración a SNC y sin toxicidad biliar/bilirrubínica.'
            },
            {
              text: 'Ceftriaxona 100 mg/kg/día (360 mg EV c/24 h) en monoterapia',
              correct: false,
              delta: -30,
              feedback: '¡Trampa clásica de EUNACOM! Ceftriaxona está CONTRAINDICADA en <28 días (desplaza bilirrubina de albúmina → kernícterus y precipita con calcio en pulmón/riñón) y además NO cubre Listeria.'
            },
            {
              text: 'Amoxicilina-Ácido Clavulánico 80 mg/kg/día VO por 7 días',
              correct: false,
              delta: -30,
              feedback: 'Jamás terapia oral empírica en sepsis neonatal sospechada.'
            },
            {
              text: 'Cefazolina + Azitromicina EV',
              correct: false,
              delta: -25,
              feedback: 'No cruzan BHE ni cubren Listeria ni bacilos Gram negativos resistentes.'
            }
          ]
        },
        {
          stageLabel: 'Paso 4/4 · Interpretación de LCR y Destino',
          vitals: { fc: '158 lpm', fr: '42 rpm', sat: '98% amb', pa: '70/42', temp: '38,1 °C', llene: '2 s' },
          alerts: [],
          tep: {
            A: { status: 'warn', text: 'Irritable' },
            R: { status: 'ok', text: 'Normal' },
            C: { status: 'ok', text: 'Estable' },
            impression: 'Meningitis neonatal confirmada en citoquímico'
          },
          narrative: 'A la hora llega el citoquímico de LCR: 220 leucocitos/µL (82% PMN), glucosa 26 mg/dL (glicemia 88 mg/dL, razón <0,3), proteínas 155 mg/dL. Sin vesículas cutáneas, transaminasas normales.',
          prompt: '¿Qué ajuste y destino corresponde ahora?',
          options: [
            {
              text: 'Hospitalizar en UCIN/Intermedio con aislamiento, mantener Ampicilina + Cefotaxima a dosis meníngeas (ajustar según cultivo; agregar Aciclovir 20 mg/kg c/8h solo si sospecha VHS: vesículas, convulsiones, transaminitis o LCR linfocítico)',
              correct: true,
              delta: 10,
              feedback: 'Manejo de excelencia: pleocitosis PMN + hipoglucorraquia + hiperproteinorraquia confirma meningitis bacteriana neonatal. Dosis meníngeas de Ampicilina + Cefotaxima en UCIN/Intermedio, atentos a signos de VHS.'
            },
            {
              text: 'Suspender Cefotaxima y dejar solo Gentamicina por menor costo',
              correct: false,
              delta: -25,
              feedback: 'Error grave: los aminoglucósidos tienen mala penetración a LCR; ante meningitis neonatal se requiere Cefotaxima (NO Gentamicina sola).'
            },
            {
              text: 'Agregar Dexametasona 0,15 mg/kg c/6 h de rutina',
              correct: false,
              delta: -15,
              feedback: 'En meningitis NEONATAL (<28–60 días) la dexametasona NO está recomendada de rutina (a diferencia de niños mayores con sospecha de H. influenzae/neumococo).'
            },
            {
              text: 'Cambiar a Ceftriaxona para facilitar dosis única diaria',
              correct: false,
              delta: -25,
              feedback: 'Sigue contraindicada en <28 días.'
            }
          ]
        }
      ],
      summary: {
        pearls: [
          'Todo RN <28 días (y especialmente ≤21 días) con fiebre ≥38 °C requiere estudio completo (incluye PL) + hospitalización + ATB EV.',
          'Urocultivo en lactantes: sondeo vesical o PSP (nunca bolsa recolectora para cultivo).',
          'Esquema empírico neonatal: Ampicilina + Cefotaxima (obligatoria si sospecha SNC) o Gentamicina.',
          'Ceftriaxona CONTRAINDICADA en <28 días (kernícterus y precipitación con Ca²⁺).'
        ],
        ucVsEunacom: {
          uc: 'Manual Ped UC / AAP 2021: En ≤21 días siempre PL + hospitalización + Ampicilina + Cefotaxima/Gentamicina; en 22–28 días AAP permite modular según biomarcadores (PCT/ANC/PCR), pero en UC se mantiene conducta conservadora hospitalaria.',
          eunacom: 'Corte clásico EUNACOM: <1 mes (<28 d) con FSF = hospitalizar siempre + Full Sepsis Workup + Ampicilina + Cefotaxima (jamás Ceftriaxona). Entre 1–3 meses aplicar criterios de bajo riesgo (Rochester/Step-by-Step).'
        }
      }
    },

    // -----------------------------------------------------------------------
    // 7. MENINGITIS BACTERIANA AGUDA + MENINGOCOCCEMIA
    // -----------------------------------------------------------------------
    {
      id: 'MT-07',
      cat: 'infeccioso',
      catLabel: '🦠 Infeccioso',
      title: 'Meningitis bacteriana + púrpura febril',
      subtitle: 'Urgencia vital · Contraindicación PL · ENO inmediata',
      fichaCode: 'HOSP-06',
      patient: {
        age: '6 años',
        weightKg: 20,
        setting: 'Reanimador · 04:40 AM'
      },
      steps: [
        {
          stageLabel: 'Paso 1/4 · Acción de Primeros Minutos (20 kg)',
          vitals: { fc: '154 lpm', fr: '34 rpm', sat: '94% amb', pa: '80/44', temp: '39,6 °C', llene: '3,5 s' },
          alerts: ['fc', 'pa', 'temp', 'llene'],
          tep: {
            A: { status: 'err', text: 'Somnoliento (GCS 12), rigidez nuca' },
            R: { status: 'warn', text: 'Taquipnea' },
            C: { status: 'err', text: 'Púrpura petequial progresiva + shock' },
            impression: 'Shock séptico + Meningococcemia / MBA'
          },
          narrative: 'Escolar de 6 años (20 kg) con 12 h de fiebre 39,6 °C, cefalea intensa, vómitos y rápida aparición en la última hora de petequias y equimosis que NO blanquean a la vitropresión en tronco y piernas. PA 80/44 (límite hipotensión para 6 años: 70+12=82 mmHg).',
          prompt: '¿Cuál es tu conducta prioritaria en los primeros 15 minutos?',
          options: [
            {
              text: 'Aislamiento de gotitas + O₂ + 2 accesos EV + hemocultivos + bolo SF 0,9% 20 mL/kg (400 mL) + antibiótico EV INMEDIATO (<30 min) SIN retrasar por PL ni TAC',
              correct: true,
              delta: 10,
              feedback: 'Impecable. En púrpura febril / meningococcemia con shock, cada minuto sin antibiótico aumenta la mortalidad. Aislamiento de gotitas, resucitación con fluidos y ATB EV inmediato tras hemocultivos.'
            },
            {
              text: 'Realizar TAC de cerebro y luego Punción Lumbar antes de iniciar antibióticos',
              correct: false,
              delta: -30,
              feedback: 'Error mortal: retrasar el antibiótico por TAC o PL en una meningococcemia con shock dispara la mortalidad.'
            },
            {
              text: 'Tomar hemograma/coagulación y esperar resultados 1 hora para decidir si dar ATB',
              correct: false,
              delta: -30,
              feedback: 'La sospecha clínica de meningococcemia (fiebre + petequias progresivas + compromiso estado general) exige ATB empírico inmediato sin esperar laboratorio.'
            },
            {
              text: 'Aislar solo por contacto y administrar Amoxicilina VO',
              correct: false,
              delta: -30,
              feedback: 'N. meningitidis se transmite por GOTITAS y requiere antibiótico EV de acción rápida en reanimador.'
            }
          ]
        },
        {
          stageLabel: 'Paso 2/4 · Decisión sobre Punción Lumbar',
          vitals: { fc: '146 lpm', fr: '32 rpm', sat: '98% O₂', pa: '86/48', temp: '39,3 °C', llene: '3 s' },
          alerts: ['fc', 'temp', 'llene'],
          tep: {
            A: { status: 'err', text: 'GCS 12, fotofobia' },
            R: { status: 'warn', text: 'Con O₂' },
            C: { status: 'err', text: 'Equimosis en expansión' },
            impression: 'Contraindicaciones claras de PL'
          },
          narrative: 'Un colega insiste en realizar una Punción Lumbar ahora mismo antes de pasar el antibiótico para asegurar el cultivo de LCR.',
          prompt: '¿Por qué está CONTRAINDICADA la Punción Lumbar en este momento?',
          options: [
            {
              text: 'Presenta inestabilidad hemodinámica/shock séptico + compromiso de conciencia (GCS 12) + púrpura/posible coagulopatía (riesgo de herniación cerebral y hematoma espinal)',
              correct: true,
              delta: 10,
              feedback: 'Exacto. Contraindicaciones absolutas de PL inmediata: shock/inestabilidad, focalidad neurológica o signos de HTE/GCS bajo, coagulopatía/púrpura extensa o infección cutánea lumbar. Se difiere la PL y NO se retrasa el ATB.'
            },
            {
              text: 'Porque en mayores de 5 años ya no se realiza PL en meningitis',
              correct: false,
              delta: -20,
              feedback: 'Falso: cuando está estable y sin contraindicaciones, la PL es el examen confirmatorio a cualquier edad.'
            },
            {
              text: 'Porque la rigidez de nuca por sí sola contraindica la PL',
              correct: false,
              delta: -20,
              feedback: 'Falso: la rigidez de nuca es indicación de estudiar meningitis, no contraindicación de PL.'
            },
            {
              text: 'No está contraindicada: se debe hacer la PL inmediatamente',
              correct: false,
              delta: -25,
              feedback: 'Hacer PL en shock séptico con púrpura fulminante puede precipitar paro cardiorrespiratorio y sangrado intraraquídeo.'
            }
          ]
        },
        {
          stageLabel: 'Paso 3/4 · Antibióticos y Corticoide (Peso: 20 kg)',
          vitals: { fc: '142 lpm', fr: '30 rpm', sat: '98% O₂', pa: '90/52', temp: '39,0 °C', llene: '2,5 s' },
          alerts: ['fc', 'temp'],
          tep: {
            A: { status: 'err', text: 'GCS 12–13' },
            R: { status: 'ok', text: 'Estable con O₂' },
            C: { status: 'warn', text: 'Mejorando con 400 mL SF' },
            impression: 'Inicio de terapia empírica meníngea'
          },
          narrative: 'Hemocultivos y PCR meningococo en sangre ya fueron tomados. Debes indicar el esquema antimicrobiano y coadyuvante exacto para 20 kg.',
          prompt: '¿Qué combinación y dosis exactas indicas para un escolar de 20 kg?',
          options: [
            {
              text: 'Dexametasona 0,15 mg/kg (3 mg EV) antes o con 1ª dosis ATB + Ceftriaxona 50 mg/kg/dosis (1.000 mg EV c/12 h = 100 mg/kg/d) + Vancomicina 15 mg/kg/dosis (300 mg EV c/6 h = 60 mg/kg/d)',
              correct: true,
              delta: 10,
              feedback: 'Dosis meníngeas exactas: Ceftriaxona 100 mg/kg/d (2 g/d en 20 kg) cubre N. meningitidis y S. pneumoniae sensible; Vancomicina 60 mg/kg/d cubre neumococo resistente. Dexametasona reduce sordera/secuelas (se suspende si se confirma meningococo puro).'
            },
            {
              text: 'Ceftriaxona 50 mg/kg/día (1.000 mg c/24 h) sin Vancomicina',
              correct: false,
              delta: -20,
              feedback: 'Error de dosis y cobertura: la dosis meníngea es 100 mg/kg/día (dividida c/12 h), y en esquema empírico >3 meses siempre se suma Vancomicina hasta descartar S. pneumoniae resistente.'
            },
            {
              text: 'Ampicilina + Gentamicina EV',
              correct: false,
              delta: -25,
              feedback: 'Ese es el esquema del neonato (<28 días), no cubre neumococo resistente ni es de elección en escolar.'
            },
            {
              text: 'Meropenem + Aciclovir sin Ceftriaxona',
              correct: false,
              delta: -15,
              feedback: 'No es la primera línea estándar en MBA comunitaria inmunocompetente (salvo neurocirugía/nosocomial o alergia severa).'
            }
          ]
        },
        {
          stageLabel: 'Paso 4/4 · Medidas ENO (DS N° 7) y Profilaxis',
          vitals: { fc: '130 lpm', fr: '26 rpm', sat: '98% O₂', pa: '94/56', temp: '38,4 °C', llene: '2 s' },
          alerts: [],
          tep: {
            A: { status: 'warn', text: 'Estabilizado, ingresa a UPC' },
            R: { status: 'ok', text: 'Estable' },
            C: { status: 'ok', text: 'Perfusión recuperada' },
            impression: 'Traslado a UPC + Gestión Epidemiológica'
          },
          narrative: 'El paciente ingresa a UPC y PCR en sangre confirma Neisseria meningitidis serogrupo B. Sus padres y hermano de 3 años estuvieron toda la noche con él en casa.',
          prompt: 'Según normativa MINSAL Chile (DS N° 7), ¿qué medidas epidemiológicas son obligatorias?',
          options: [
            {
              text: 'Notificación INMEDIATA a SEREMI + aislamiento de gotitas hasta 24 h de ATB efectivo + quimioprofilaxis a contactos estrechos (Rifampicina 10 mg/kg c/12h × 2 d; adultos Ciprofloxacino 500 mg DU o Rifampicina 600 mg c/12h × 2 d; embarazadas Ceftriaxona 250 mg IM DU)',
              correct: true,
              delta: 10,
              feedback: '¡100% EUNACOM Chile! Enfermedad meningocócica es ENO de notificación INMEDIATA. Aislamiento gotitas por 24 h de ATB efectivo y quimioprofilaxis idealmente <24 h a contactos estrechos (hogar, jardín, exposición directa a secreciones).'
            },
            {
              text: 'Notificación diaria semanal (ENO diaria) sin profilaxis si los contactos están asintomáticos',
              correct: false,
              delta: -25,
              feedback: 'Error grave de Salud Pública: es notificación INMEDIATA y la quimioprofilaxis busca erradicar portación nasofaríngea en contactos asintomáticos.'
            },
            {
              text: 'Indicar Amoxicilina por 7 días a toda la familia',
              correct: false,
              delta: -25,
              feedback: 'Amoxicilina/Penicilina NO erradica el estado de portador nasofaríngeo de N. meningitidis.'
            },
            {
              text: 'Vacunar con MenACWY como única medida profiláctica para el serogrupo B',
              correct: false,
              delta: -20,
              feedback: 'La vacuna no otorga protección inmediata para contactos agudos (y MenACWY no cubre serogrupo B; Chile incorporó Bexsero MenB en PNI lactantes desde 2023).'
            }
          ]
        }
      ],
      summary: {
        pearls: [
          'Fiebre + petequias que no blanquean a la vitropresión = meningococcemia hasta demostrar lo contrario.',
          'JAMÁS retrasar ATB EV por TAC ni PL; si shock/coagulopatía/GCS bajo, la PL se difiere.',
          'Empírico MBA >3 m: Ceftriaxona 100 mg/kg/d + Vancomicina 60 mg/kg/d + Dexametasona 0,15 mg/kg c/6h (suspender si se confirma meningococo).',
          'ENO notificación INMEDIATA + gotitas 24 h + profilaxis contactos (Rifampicina / Ciprofloxacino / Ceftriaxona).'
        ],
        ucVsEunacom: {
          uc: 'Manual Ped UC: Ceftriaxona 100 mg/kg/d + Vancomicina 60 mg/kg/d; Dexametasona antes/con 1ª dosis (beneficio probado en H. influenzae y neumococo); PCR multiplex en sangre/LCR útil cuando ATB precedió a PL.',
          eunacom: 'MINSAL DS N° 7: Enfermedad meningocócica = notificación INMEDIATA; profilaxis contactos estrechos con Rifampicina (niños/adultos), Ciprofloxacino 500 mg DU (adultos no embarazadas) o Ceftriaxona IM DU (embarazadas).'
        }
      }
    },

    // -----------------------------------------------------------------------
    // 8. CETOACIDOSIS DIABÉTICA (CAD) PEDIÁTRICA
    // -----------------------------------------------------------------------
    {
      id: 'MT-08',
      cat: 'neuro_meta',
      catLabel: '⚡ Neuro / Meta',
      title: 'Cetoacidosis diabética (CAD) pediátrica',
      subtitle: 'Bolo cauto · Insulina diferida · Alerta edema cerebral',
      fichaCode: 'HOSP-47',
      patient: {
        age: '9 años (Debut DM1)',
        weightKg: 30,
        setting: 'Urgencia Pediátrica · 16:00'
      },
      steps: [
        {
          stageLabel: 'Paso 1/4 · Diagnóstico y Bolo Inicial (30 kg)',
          vitals: { fc: '132 lpm', fr: '32 Kussmaul', sat: '99% amb', pa: '98/62', temp: '36,8 °C', llene: '2,5 s' },
          alerts: ['fc', 'fr'],
          tep: {
            A: { status: 'warn', text: 'Decaído (GCS 14), ojos hundidos' },
            R: { status: 'warn', text: 'Respiración profunda (Kussmaul)' },
            C: { status: 'ok', text: 'Sin shock (PA normal, llene 2,5 s)' },
            impression: 'CAD moderada sin shock'
          },
          narrative: 'Escolar de 9 años (30 kg) con 2 semanas de poliuria, polidipsia y baja de peso; hoy vómitos y dolor abdominal. Labs: Glicemia 490 mg/dL, pH 7,12, HCO₃⁻ 8 mEq/L, cetonemia 5,2 mmol/L, Na⁺ 131 mEq/L (Na⁺ corr Katz ≈ 137), K⁺ 4,2 mEq/L.',
          prompt: 'Con CAD moderada SIN shock en un niño de 30 kg, ¿cuál es el aporte inicial de fluidos?',
          options: [
            {
              text: 'Bolo cauteloso de SF 0,9% 10 mL/kg = 300 mL EV en 30–60 minutos (evitar bolos agresivos repetidos sin shock por riesgo de edema cerebral)',
              correct: true,
              delta: 10,
              feedback: 'Impecable (ISPAD 2022 / UC): en CAD sin shock se indica un bolo inicial de 10 mL/kg (300 mL en 30 kg) en 30–60 min. Solo si hay shock verdadero se usa 20 mL/kg.'
            },
            {
              text: '2 bolos rápidos de SF 0,9% 20 mL/kg (1.200 mL en 20 min) + bolo Insulina EV 0,1 UI/kg',
              correct: false,
              delta: -30,
              feedback: 'Doble trampa letal: los bolos agresivos repetidos y el bolo de insulina EV en niños son los mayores gatillantes de edema cerebral en CAD.'
            },
            {
              text: 'Hidratación oral con agua y dar Insulina NPH subcutánea',
              correct: false,
              delta: -25,
              feedback: 'Con pH 7,12 y vómitos requiere hidratación EV e insulina cristalina en BIC bajo monitorización estricta.'
            },
            {
              text: 'Iniciar inmediatamente SG5% + Bicarbonato de sodio EV',
              correct: false,
              delta: -25,
              feedback: 'Con glicemia 490 mg/dL aún no se agrega glucosa (se agrega cuando baja a 250–300 mg/dL), y el bicarbonato está contraindicado.'
            }
          ]
        },
        {
          stageLabel: 'Paso 2/4 · Timing de Insulina y Potasio (30 kg)',
          vitals: { fc: '124 lpm', fr: '30 rpm', sat: '99% amb', pa: '100/64', temp: '36,8 °C', llene: '2 s' },
          alerts: ['fr'],
          tep: {
            A: { status: 'warn', text: 'GCS 14, cooperador' },
            R: { status: 'warn', text: 'Kussmaul' },
            C: { status: 'ok', text: 'Buena diuresis' },
            impression: 'Fase de inicio de insulina y reposición K⁺'
          },
          narrative: 'Ha completado su primera hora de hidratación (300 mL SF 0,9%) y ya presentó diuresis espontánea. K⁺ basal era 4,2 mEq/L (déficit corporal total de K⁺ es severo pese a K⁺ sérico normal).',
          prompt: '¿Cómo indicas exactamente la insulina EV y el potasio para 30 kg?',
          options: [
            {
              text: 'Iniciar BIC Insulina Cristalina EV 0,05–0,1 UI/kg/h (1,5–3 UI/h) SIN bolo EV (tras 1–2 h de hidratación) + agregar KCl 40 mEq/L al fluido tras confirmar diuresis y K⁺ <5,5',
              correct: true,
              delta: 10,
              feedback: '¡Exactitud de especialista! Retrasar la insulina 1–2 h (sin bolo) permite que la expansión inicial baje suavemente la osmolaridad, y reponer K⁺ (40 mEq/L) desde que K⁺ <5,5 con diuresis previene arritmias por hipokalemia.'
            },
            {
              text: 'Bolo EV de Insulina Cristalina 3 UI + BIC 0,2 UI/kg/h y NO agregar K⁺ hasta que baje de 3,0',
              correct: false,
              delta: -30,
              feedback: 'Catastrófico: la insulina sin reposición precoz de K⁺ provocará hipokalemia severa (arritmia/paro) y el bolo de insulina aumenta edema cerebral.'
            },
            {
              text: 'No iniciar insulina hasta que la glicemia baje sola a <250 mg/dL',
              correct: false,
              delta: -20,
              feedback: 'La hidratación baja parcialmente la glicemia, pero sin insulina no se detiene la cetogénesis ni la acidosis.'
            },
            {
              text: 'Administrar Insulina Glargina SC única dosis y observar',
              correct: false,
              delta: -25,
              feedback: 'La CAD requiere insulina regular EV continua en BIC para titular caída de glicemia (50–100 mg/dL/h) y cierre de cetonemia/acidosis.'
            }
          ]
        },
        {
          stageLabel: 'Paso 3/4 · Fluidos de Reposición y Bicarbonato',
          vitals: { fc: '118 lpm', fr: '26 rpm', sat: '99% amb', pa: '100/62', temp: '36,7 °C', llene: '2 s' },
          alerts: [],
          tep: {
            A: { status: 'ok', text: 'GCS 15, menos náuseas' },
            R: { status: 'warn', text: 'Mejorando' },
            C: { status: 'ok', text: 'Estable' },
            impression: 'Evolución esperada a las 3 h'
          },
          narrative: 'A las 3 horas: glicemia bajó de 490 a 265 mg/dL, pH subió a 7,19, HCO₃⁻ 11 mEq/L, K⁺ 3,8 mEq/L, Na⁺ 136 mEq/L. Un interno sugiere dar Bicarbonato de sodio para acelerar el pH y suspender la insulina porque la glicemia llegó a 265.',
          prompt: '¿Qué conducta corresponde a las 3 horas con glicemia 265 y pH 7,19?',
          options: [
            {
              text: 'Agregar Dextrosa (SG5% con SF/NaCl isotónico + KCl) al llegar a 250–300 mg/dL MANTENIENDO la insulina EV hasta resolver la acidosis (pH >7,30 / HCO₃⁻ >15); NO dar bicarbonato',
              correct: true,
              delta: 10,
              feedback: 'Concepto fundamental de CAD: la glicemia corrige antes que la cetosis! Al bajar de 250–300 mg/dL se agrega glucosa para poder SEGUIR pasando insulina hasta cerrar el Anión Gap/acidosis. El bicarbonato aumenta riesgo de edema cerebral.'
            },
            {
              text: 'Suspender la insulina EV ahora que la glicemia está en 265 y dar Bicarbonato 2 mEq/kg',
              correct: false,
              delta: -30,
              feedback: 'Doble error grave: suspender insulina con pH 7,19 reactivará la cetogénesis, y el bicarbonato se asocia fuertemente a edema cerebral e hipokalemia.'
            },
            {
              text: 'Aumentar la insulina al doble para llevar glicemia rápido a 90 mg/dL',
              correct: false,
              delta: -25,
              feedback: 'Caídas rápidas de glicemia (>100 mg/dL/h) o hipoglicemia disparan riesgo de edema cerebral.'
            },
            {
              text: 'Cambiar a agua libre sin electrolitos para bajar el Na⁺ de 136',
              correct: false,
              delta: -25,
              feedback: 'El Na⁺ medido DEBE subir a medida que baja la glicemia (si el Na⁺ medido cae o no sube, es signo de alarma de edema cerebral!).'
            }
          ]
        },
        {
          stageLabel: 'Paso 4/4 · EMERGENCIA: Deterioro Neurológico',
          vitals: { fc: '62 lpm', fr: '18 irreg', sat: '95% amb', pa: '134/88', temp: '36,7 °C', llene: '2 s' },
          alerts: ['fc', 'pa'],
          tep: {
            A: { status: 'err', text: 'Cefalea súbita, GCS cae a 11, anisocoria leve' },
            R: { status: 'warn', text: 'Patrón irregular' },
            C: { status: 'err', text: 'Bradicardia 62 + HTA 134/88 (Cushing)' },
            impression: 'EDEMA CEREBRAL EN CAD (Emergencia Vital)'
          },
          narrative: 'A la 5ª hora el escolar refiere cefalea brusca muy intensa, presenta vómito explosivo, confusión (GCS cae de 15 a 11), FC cae de 118 a 62 lpm y PA sube a 134/88 mmHg.',
          prompt: '¿Qué haces EN ESTE SEGUNDO para salvar la vida del paciente (30 kg)?',
          options: [
            {
              text: 'Tratar clínicamente Edema Cerebral SIN esperar TAC: elevar cabecera 30°, reducir fluidos en 1/3 y administrar Manitol 0,5–1 g/kg EV (15–30 g en 15 min) o NaCl 3% 2,5–5 mL/kg EV (75–150 mL) + UPC',
              correct: true,
              delta: 10,
              feedback: '¡Salvaste al paciente! El edema cerebral en CAD es diagnóstico CLÍNICO (Tríada de Cushing + cefalea/GCS bajo) y se trata de inmediato con terapia hiperosmolar (Manitol o NaCl 3%) ANTES de cualquier imagen.'
            },
            {
              text: 'Trasladar de inmediato a TAC cerebral antes de administrar ningún medicamento',
              correct: false,
              delta: -30,
              feedback: 'Error fatal: hasta un 40% de los edemas cerebrales iniciales tienen TAC normal y retrasar el Manitol/NaCl 3% por la TAC aumenta drásticamente la muerte/secuelas.'
            },
            {
              text: 'Administrar bolo SF 0,9% 20 mL/kg por sospecha de nueva deshidratación',
              correct: false,
              delta: -30,
              feedback: 'Agravaría el edema cerebral y la hipertensión endocraneana.'
            },
            {
              text: 'Hiperventilar agresivamente a PaCO₂ <20 mmHg tras intubación profiláctica',
              correct: false,
              delta: -20,
              feedback: 'La hiperventilación agresiva (PaCO₂ <22 mmHg) causa vasoconstricción isquémica cerebral y peor pronóstico en edema cerebral de CAD.'
            }
          ]
        }
      ],
      summary: {
        pearls: [
          'Bolo inicial en CAD sin shock: 10 mL/kg SF 0,9% en 30–60 min; reposición lenta en 36–48 h.',
          'Insulina Cristalina EV (0,05–0,1 UI/kg/h) SOLO tras 1–2 h de hidratación y NUNCA en bolo EV.',
          'Agregar glucosa al bajar glicemia a 250–300 mg/dL para mantener insulina hasta cerrar acidosis; KCl 40 mEq/L tras diuresis y K⁺ <5,5.',
          'Edema cerebral (cefalea súbita, bradicardia, HTA, GCS ↓): Manitol 0,5–1 g/kg o NaCl 3% 2,5–5 mL/kg INMEDIATO sin esperar TAC.'
        ],
        ucVsEunacom: {
          uc: 'ISPAD 2022 / Manual Ped UC: Bolo 10 mL/kg, retraso insulina 1–2 h (0,05–0,1 UI/kg/h sin bolo), fluidos en 36–48 h, prohibido bicarbonato salvo pH <6,9 con shock/hiperK⁺ extrema, terapia hiperosmolar inmediata ante clínica de edema cerebral.',
          eunacom: 'GES 5 (DM1) / EUNACOM: Diagnóstico CAD = glicemia >200 + pH <7,3 o HCO₃⁻ <15 + cetosis; principal causa de mortalidad pediátrica = edema cerebral (vigilar Na⁺ corregido y descenso suave de glicemia).'
        }
      }
    },

    // -----------------------------------------------------------------------
    // 9. ESTATUS EPILÉPTICO CONVULSIVO PEDIÁTRICO
    // -----------------------------------------------------------------------
    {
      id: 'MT-09',
      cat: 'neuro_meta',
      catLabel: '⚡ Neuro / Meta',
      title: 'Estatus epiléptico convulsivo (0–5–10–20 min)',
      subtitle: 'Algoritmo temporal · BZD → ESETT 2ª línea → Refractario',
      fichaCode: 'HOSP-26',
      patient: {
        age: '3 años',
        weightKg: 15,
        setting: 'Box Reanimación · 02:05 AM'
      },
      steps: [
        {
          stageLabel: 'Paso 1/4 · Minuto 0–5 (1ª Línea · Sin vía venosa)',
          vitals: { fc: '162 lpm', fr: 'Irregular', sat: '90% amb', pa: '96/60', temp: '38,9 °C', llene: '2 s' },
          alerts: ['fc', 'sat', 'temp'],
          tep: {
            A: { status: 'err', text: 'Convulsión TCG activa hace 7 min' },
            R: { status: 'warn', text: 'Secreciones, desaturación leve' },
            C: { status: 'ok', text: 'Bien perfundido' },
            impression: 'Estatus epiléptico convulsivo establecido (≥5 min)'
          },
          narrative: 'Preescolar de 3 años (15 kg) traído por ambulancia con convulsión tónico-clónica generalizada continua hace 7 minutos y fiebre 38,9 °C. Aún NO tiene vía venosa instalada.',
          prompt: '¿Qué haces en el minuto 0–5 para 15 kg sin retrasar el tratamiento por vía venosa?',
          options: [
            {
              text: 'Posición seguridad + O₂ 100% + HGT capilar + 1ª dosis de Benzodiazepina NO EV inmediata: Midazolam IM 0,2 mg/kg = 3 mg en muslo (o bucal/intranasal 0,2–0,3 mg/kg)',
              correct: true,
              delta: 10,
              feedback: 'Impecable (RAMPART / UC / PALS): jamás perder minutos valiosos intentando canalizar vía venosa para la 1ª dosis; Midazolam IM 0,2 mg/kg (3 mg) o bucal/IN es igual o más rápido que esperar vía EV. HGT obligatorio en minuto 0.'
            },
            {
              text: 'Intentar instalar vía venosa durante 10 minutos antes de dar cualquier fármaco',
              correct: false,
              delta: -25,
              feedback: 'Retrasar la 1ª dosis de benzodiazepina aumenta la refractariedad (internalización de receptores GABA-A).'
            },
            {
              text: 'Administrar Fenitoína IM 20 mg/kg (300 mg)',
              correct: false,
              delta: -30,
              feedback: 'Fenitoína es 2ª línea y JAMÁS se da IM (precipita y produce necrosis muscular severa).'
            },
            {
              text: 'Observar 10 minutos más porque es una convulsión febril simple',
              correct: false,
              delta: -30,
              feedback: 'Una crisis ≥5 min ya es Estatus Epiléptico operativo (y >15 min es compleja); requiere tratamiento inmediato.'
            }
          ]
        },
        {
          stageLabel: 'Paso 2/4 · Minuto 5–10 (Persiste crisis)',
          vitals: { fc: '164 lpm', fr: '28 rpm', sat: '96% O₂', pa: '98/62', temp: '38,8 °C', llene: '2 s' },
          alerts: ['fc', 'temp'],
          tep: {
            A: { status: 'err', text: 'Continúa convulsionando tras 5 min' },
            R: { status: 'warn', text: 'Con mascarilla O₂' },
            C: { status: 'ok', text: 'Acceso EV recién instalado' },
            impression: 'Persistencia tras 1ª dosis de BZD'
          },
          narrative: 'HGT 104 mg/dL. Logran vía venosa periférica permeable. A los 5 minutos de la 1ª dosis de Midazolam IM, el paciente continúa convulsionando activamente.',
          prompt: '¿Qué conducta corresponde en el minuto 5–10 (15 kg)?',
          options: [
            {
              text: 'Administrar 2ª (y última) dosis de Benzodiazepina EV: Lorazepam 0,1 mg/kg (1,5 mg EV) o Midazolam 0,1 mg/kg (1,5 mg EV) y preparar de inmediato fármaco de 2ª línea',
              correct: true,
              delta: 10,
              feedback: 'Algoritmo temporal exacto: máximo 2 dosis de benzodiazepinas separadas por 5 minutos (contando dosis prehospitalarias si las hubo) mientras se prepara la 2ª línea.'
            },
            {
              text: 'Repetir 4 dosis seguidas de Midazolam EV cada 2 minutos hasta que ceda',
              correct: false,
              delta: -25,
              feedback: 'Más de 2 dosis de BZD tienen muy baja probabilidad de éxito adicional y disparan el riesgo de apnea/depresión respiratoria.'
            },
            {
              text: 'Bajar la fiebre con Metamizol EV y esperar 20 minutos',
              correct: false,
              delta: -25,
              feedback: 'Los antipiréticos no detienen un estatus epiléptico activo.'
            },
            {
              text: 'Pasar directo a Tiopental en bolo sin haber usado 2ª dosis BZD ni anticonvulsivante 2ª línea',
              correct: false,
              delta: -20,
              feedback: 'Salta etapas seguras y somete a hipotensión/IOT innecesaria antes de agotar 1ª y 2ª línea.'
            }
          ]
        },
        {
          stageLabel: 'Paso 3/4 · Minuto 10–20 (2ª Línea ESETT · 15 kg)',
          vitals: { fc: '160 lpm', fr: '26 rpm', sat: '95% O₂', pa: '96/58', temp: '38,7 °C', llene: '2 s' },
          alerts: ['fc', 'temp'],
          tep: {
            A: { status: 'err', text: 'Persiste convulsionando tras 2 BZD' },
            R: { status: 'warn', text: 'Vía aérea permeable con cánula' },
            C: { status: 'ok', text: 'Estable hemodinámicamente' },
            impression: 'Estatus epiléptico establecido (requiere 2ª línea)'
          },
          narrative: 'A los 5 minutos de la 2ª dosis de benzodiazepina, persiste con convulsión tónico-clónica activa. Debes administrar el fármaco de 2ª línea EV.',
          prompt: 'Según el ensayo ESETT / Manual Ped UC, ¿qué fármaco y dosis exacta eliges para 15 kg?',
          options: [
            {
              text: 'Levetiracetam 60 mg/kg EV = 900 mg en 10–15 min [alternativas equivalentes: Fenitoína 20 mg/kg = 300 mg EV lento ≤1 mg/kg/min con ECG, o Valproato 40 mg/kg = 600 mg EV]',
              correct: true,
              delta: 10,
              feedback: '¡Exacto! El ensayo ESETT (NEJM 2019) demostró eficacia equivalente (~45–47%) entre Levetiracetam 60 mg/kg, Fosfenitoína/Fenitoína 20 mg/kg y Valproato 40 mg/kg. En UC se prefiere Levetiracetam por menor hipotensión/arritmias y rapidez de infusión.'
            },
            {
              text: 'Levetiracetam 10 mg/kg (150 mg EV)',
              correct: false,
              delta: -20,
              feedback: 'Subdosis severa: la dosis de carga en estatus epiléptico es 60 mg/kg (máx 4.500 mg), NO 10–20 mg/kg.'
            },
            {
              text: 'Fenitoína 20 mg/kg (300 mg) en bolo EV rápido en 1 minuto diluida en SG5%',
              correct: false,
              delta: -30,
              feedback: 'Doble error letal: Fenitoína precipita en dextrosa (solo en SF 0,9%) y el bolo rápido causa bradicardia, hipotensión y paro cardíaco (máx 1 mg/kg/min o 50 mg/min).'
            },
            {
              text: 'Carbamazepina por sonda nasogástrica',
              correct: false,
              delta: -25,
              feedback: 'No sirve en estatus convulsivo agudo.'
            }
          ]
        },
        {
          stageLabel: 'Paso 4/4 · Minuto >25 (Estatus Refractario)',
          vitals: { fc: '166 lpm', fr: '14 superf', sat: '86% O₂', pa: '92/54', temp: '38,6 °C', llene: '2,5 s' },
          alerts: ['fc', 'fr', 'sat'],
          tep: {
            A: { status: 'err', text: 'Persiste estatus (>25 min)' },
            R: { status: 'err', text: 'Hipoventilación y desaturación 86%' },
            C: { status: 'warn', text: 'Taquicardia sostenida' },
            impression: 'Estatus Epiléptico Refractario (EER)'
          },
          narrative: 'A los 10 minutos de finalizada la carga de Levetiracetam, el niño persiste con sacudidas clónicas continuas y comienza a desaturar a 86% por hipoventilación.',
          prompt: '¿Qué etapa terapéutica y destino corresponde ahora?',
          options: [
            {
              text: 'Estatus Epiléptico Refractario → asegurar vía aérea con Secuencia de Intubación Rápida (SIR) + infusión continua anestésica (Midazolam BIC, Ketamina o Propofol/Tiopental) + UPC + estudio etiológico (neuroimagen/PL al estabilizar)',
              correct: true,
              delta: 10,
              feedback: 'Perfecto. Tras fracaso de BZD + 2ª línea (o compromiso ventilatorio), se define Estatus Refractario: requiere manejo avanzado de vía aérea, coma/infusión anestésica continua en UPC (idealmente con monitorización EEG continua) y búsqueda etiológica (SNC/infección).'
            },
            {
              text: 'Hospitalizar en sala común con O₂ por naricera y observar evolución',
              correct: false,
              delta: -30,
              feedback: 'Con hipoventilación (SatO₂ 86%) y estatus refractario el riesgo de hipoxia cerebral y paro es inminente.'
            },
            {
              text: 'Realizar Punción Lumbar ahora mismo mientras sigue convulsionando con SatO₂ 86%',
              correct: false,
              delta: -30,
              feedback: 'Primero se asegura la vía aérea y se yugula la crisis; la PL se realiza una vez estabilizado.'
            },
            {
              text: 'Esperar 1 hora a que haga efecto el Levetiracetam sin apoyar ventilación',
              correct: false,
              delta: -25,
              feedback: 'La hipoxemia y convulsión prolongada >30 min producen daño neuronal excitotóxico irreversible.'
            }
          ]
        }
      ],
      summary: {
        pearls: [
          'Definición operativa de estatus convulsivo: ≥5 min continuos (o ≥2 crisis sin recuperar conciencia).',
          'Min 0–5: ABC + O₂ + HGT + 1ª BZD (Midazolam IM 0,2 mg/kg si sin vía EV). Máx 2 dosis de BZD.',
          'Min 10–20 (ESETT): Levetiracetam 60 mg/kg, Fenitoína 20 mg/kg (en SF lento) o Valproato 40 mg/kg (evitar <2a).',
          'Refractario (>20–30 min): SIR + BIC anestésica (Midazolam/Ketamina/Tiopental) en UPC + estudio de causa.'
        ],
        ucVsEunacom: {
          uc: 'Manual Ped UC / ESETT: Levetiracetam 60 mg/kg EV es el 2ª línea preferido por seguridad hemodinámica; en estatus febril evaluar meningitis/encefalitis al estabilizar.',
          eunacom: 'Clásico EUNACOM: siempre HGT en minuto 0; Midazolam IM/bucal o Diazepam rectal si no hay vía venosa; máximo 2 dosis de BZD antes de pasar a Fenitoína/Levetiracetam/Fenobarbital (neonatos: Fenobarbital 20 mg/kg sigue siendo 1ª línea!).'
        }
      }
    },

    // -----------------------------------------------------------------------
    // 10. LARINGITIS AGUDA OBSTRUCTIVA (CRUP) GRADO II-III
    // -----------------------------------------------------------------------
    {
      id: 'MT-10',
      cat: 'respiratorio',
      catLabel: '🫁 Respiratorio',
      title: 'Laringitis aguda obstructiva (Crup) Grado III',
      subtitle: 'GES 19 · Dexametasona + Adrenalina NBZ · Rebote',
      fichaCode: 'AMB-05',
      patient: {
        age: '2 años',
        weightKg: 12,
        setting: 'Urgencia · 03:30 AM'
      },
      steps: [
        {
          stageLabel: 'Paso 1/4 · Clasificación MINSAL y Manejo Inicial',
          vitals: { fc: '142 lpm', fr: '38 rpm', sat: '95% amb', pa: '92/56', temp: '37,6 °C', llene: '2 s' },
          alerts: ['fc', 'fr'],
          tep: {
            A: { status: 'warn', text: 'Ansioso en brazos de su madre' },
            R: { status: 'err', text: 'Estridor en reposo + tiraje intenso + MP ↓' },
            C: { status: 'ok', text: 'Rosado, sin cianosis' },
            impression: 'Obstrucción vía aérea superior · Crup Grado III'
          },
          narrative: 'Lactante mayor de 2 años (12 kg) que despierta bruscamente a las 3 AM con tos perruna, disfonía y estridor inspiratorio audible en reposo. Al auscultar sin molestarlo: tiraje supraesternal y subcostal marcado y disminución leve del murmullo pulmonar, SatO₂ 95%.',
          prompt: '¿Qué grado MINSAL tiene y cuál es la primera medida ambiental obligatoria?',
          options: [
            {
              text: 'Laringitis Grado III (estridor reposo + tiraje intenso + MP disminuido); mantener tranquilo en brazos de su madre evitando llanto, bajalenguas o punciones innecesarias',
              correct: true,
              delta: 10,
              feedback: 'Excelente. El llanto aumenta el flujo turbulento subglótico y puede precipitar obstrucción crítica. Grado I: solo con llanto; II: estridor reposo + tiraje leve/mod; III: + tiraje intenso/MP ↓; IV: agotamiento/cianosis/compromiso conciencia.'
            },
            {
              text: 'Grado I leve; examinar orofaringe con bajalenguas de inmediato para descartar faringitis',
              correct: false,
              delta: -25,
              feedback: 'Error doble: tiene estridor en reposo + tiraje intenso (Grado III), y usar bajalenguas provoca llanto y puede desencadenar laringoespasmo crítico.'
            },
            {
              text: 'Grado IV; intubación endotraqueal inmediata sin terapia médica previa',
              correct: false,
              delta: -20,
              feedback: 'No presenta cianosis, agotamiento ni compromiso de conciencia (Grado IV); primero responde rápidamente a adrenalina NBZ + corticoide.'
            },
            {
              text: 'Separarlo de la madre e instalar vía venosa inmediatamente antes de nebulizar',
              correct: false,
              delta: -20,
              feedback: 'La punción venosa genera llanto extremo y empeora la obstrucción dinámica; en Crup la vía oral y la nebulización son de elección.'
            }
          ]
        },
        {
          stageLabel: 'Paso 2/4 · Diagnóstico Diferencial Crítico',
          vitals: { fc: '140 lpm', fr: '38 rpm', sat: '95% amb', pa: '92/56', temp: '37,6 °C', llene: '2 s' },
          alerts: ['fc', 'fr'],
          tep: {
            A: { status: 'warn', text: 'Alerta, sin aspecto tóxico' },
            R: { status: 'err', text: 'Tos perruna + estridor reposo' },
            C: { status: 'ok', text: 'Normal' },
            impression: 'Crup viral típico (Parainfluenza)'
          },
          narrative: 'Un estudiante pregunta si debemos pedir una radiografía de cuello AP ("signo de la aguja/campanario") para confirmar Crup y descartar Epiglotitis.',
          prompt: '¿Qué conducta diagnóstica es la correcta?',
          options: [
            {
              text: 'El diagnóstico de Crup es CLÍNICO (NO pedir Rx de cuello de rutina); se sospecharía Epiglotitis solo ante fiebre alta tóxica + sialorrea/babeo + disfagia + posición en trípode sin tos perruna',
              correct: true,
              delta: 5,
              feedback: 'Exacto. La Rx de cuello no es necesaria en Crup típico (y movilizar al niño puede empeorar la vía aérea). Diferenciar siempre la clínica de Epiglotitis (sialorrea, trípode, tóxico, sin tos perruna) y Traqueítis bacteriana (tóxico, no responde a adrenalina).'
            },
            {
              text: 'Pedir Rx de cuello lateral y AP obligatoria antes de administrar corticoides',
              correct: false,
              delta: -20,
              feedback: 'Innecesario y retrasa el tratamiento.'
            },
            {
              text: 'Laringoscopía directa en box de urgencia para descartar cuerpo extraño',
              correct: false,
              delta: -25,
              feedback: 'Peligroso e innecesario ante cuadro clásico catarral nocturno con tos perruna.'
            },
            {
              text: 'Solicitar cultivo faríngeo y PCR para estreptococo',
              correct: false,
              delta: -15,
              feedback: 'El Crup es viral (>75% virus Parainfluenza 1–3); no corresponde buscar estreptococo.'
            }
          ]
        },
        {
          stageLabel: 'Paso 3/4 · Terapia Farmacológica Exacta (12 kg)',
          vitals: { fc: '142 lpm', fr: '38 rpm', sat: '94% amb', pa: '92/56', temp: '37,6 °C', llene: '2 s' },
          alerts: ['fc', 'fr'],
          tep: {
            A: { status: 'warn', text: 'Inquieto' },
            R: { status: 'err', text: 'Grado III activo' },
            C: { status: 'ok', text: 'Sin cianosis' },
            impression: 'Corticoide sistémico + Adrenalina NBZ'
          },
          narrative: 'Debes indicar de inmediato el tratamiento farmacológico exacto para este niño de 12 kg con Laringitis Grado III.',
          prompt: '¿Qué combinación y dosis son las indicadas para 12 kg?',
          options: [
            {
              text: 'Dexametasona 0,6 mg/kg VO dosis única = 7,2 mg (o 0,15–0,6 mg/kg; Betametasona 0,4 mg/kg VO en MINSAL) + Nebulización con Adrenalina corriente 4–5 mL (0,5 mL/kg, máx 5 mL = 5 mg) o racémica 0,5 mL en 3 mL SF',
              correct: true,
              delta: 10,
              feedback: '¡Impecable! En Grado II–III siempre se asocia corticoide sistémico (inicio efecto ~2–4 h, duración ~48–72 h) + adrenalina nebulizada (vasoconstricción inmediata en 10–30 min, dura ~2 h).'
            },
            {
              text: 'Salbutamol nebulizado + Amoxicilina VO',
              correct: false,
              delta: -25,
              feedback: 'Doble error: el Crup es obstrucción subglótica por edema (requiere vasoconstrictor alfa = adrenalina, NO beta-2 = salbutamol) y es viral (NO antibióticos).'
            },
            {
              text: 'Solo vapor de agua tibia en domicilio sin fármacos',
              correct: false,
              delta: -25,
              feedback: 'El aire humidificado no tiene eficacia demostrada y en Grado III requiere adrenalina NBZ + corticoide de inmediato.'
            },
            {
              text: 'Adrenalina corriente 0,5 mL (0,5 mg) diluida en 4 mL SF + Prednisona 0,2 mg/kg',
              correct: false,
              delta: -20,
              feedback: 'Dosis muy insuficiente: en nebulización la adrenalina corriente (1:1000) se usa a 0,5 mL/kg (máx 4–5 mL = 4–5 mg), NO 0,5 mL!'
            }
          ]
        },
        {
          stageLabel: 'Paso 4/4 · Observación Post-Adrenalina y Destino',
          vitals: { fc: '122 lpm', fr: '26 rpm', sat: '98% amb', pa: '90/54', temp: '37,2 °C', llene: '2 s' },
          alerts: [],
          tep: {
            A: { status: 'ok', text: 'Tranquilo, sonríe' },
            R: { status: 'ok', text: 'Sin estridor en reposo ni tiraje' },
            C: { status: 'ok', text: 'Normal' },
            impression: 'Excelente respuesta a 30 min · Vigilar rebote'
          },
          narrative: 'A los 30 minutos de la nebulización con adrenalina el estridor en reposo desapareció por completo, el tiraje cedió y el niño está tranquilo. La madre pregunta si ya pueden irse a casa.',
          prompt: '¿Qué conducta de observación/destino es obligatoria tras usar Adrenalina nebulizada?',
          options: [
            {
              text: 'Mantener en observación en urgencia al menos 2–3 horas (UC: 3–4 h) tras la última adrenalina por riesgo de efecto rebote; dar alta solo si persiste sin estridor en reposo ni tiraje (hospitalizar si requiere ≥2 dosis)',
              correct: true,
              delta: 10,
              feedback: 'Regla de oro del Crup! La adrenalina dura ~2 horas y puede haber rebote del edema antes del efecto máximo de la dexametasona. Si vuelve el estridor en reposo o requiere ≥2 NBZ, hospitalizar.'
            },
            {
              text: 'Dar de alta inmediata a los 30 minutos porque ya no tiene estridor',
              correct: false,
              delta: -25,
              feedback: 'Error muy preguntado en EUNACOM: dar el alta antes de 2–3 h expone a obstrucción crítica en casa por efecto rebote.'
            },
            {
              text: 'Trasladar a UCI Pediátrica de inmediato a pesar de estar asintomático',
              correct: false,
              delta: -15,
              feedback: 'Si responde completamente a una dosis y se mantiene sin estridor tras 3–4 h de observación, no requiere UCI (incluso puede egresar con signos de alarma).'
            },
            {
              text: 'Indicar adrenalina nebulizada cada 4 horas en casa por 3 días',
              correct: false,
              delta: -25,
              feedback: 'La adrenalina nebulizada es de uso estrictamente intrahospitalario/urgencia bajo monitorización.'
            }
          ]
        }
      ],
      summary: {
        pearls: [
          'Crup es clínico (Parainfluenza); evitar llanto, bajalenguas y Rx de cuello innecesaria.',
          'Dexametasona VO 0,15–0,6 mg/kg DU (Grado III: 0,6 mg/kg) reduce reconsultas y hospitalización en todos los grados.',
          'Adrenalina NBZ corriente = 0,5 mL/kg (máx 4–5 mL = 4–5 mg) o racémica 2,25% 0,05 mL/kg (máx 0,5 mL).',
          'Observación OBLIGATORIA ≥2–3 h (UC: 3–4 h) post-adrenalina por efecto rebote.'
        ],
        ucVsEunacom: {
          uc: 'Manual Ped UC: Dexametasona 0,6 mg/kg en moderado-severo (0,15 mg/kg en leve) + Adrenalina NBZ corriente (4–5 mL) o racémica + observación 3–4 horas.',
          eunacom: 'GES 19 / Guía MINSAL IRA Baja: Escala Grados I–IV; Betametasona 0,4 mg/kg VO o Dexametasona 0,15–0,6 mg/kg; Adrenalina NBZ desde Grado II–III + observación mínimo 2 horas; Grado IV → IOT inmediata.'
        }
      }
    },

    // -----------------------------------------------------------------------
    // 11. SHOCK SÉPTICO REFRACTARIO A FLUIDOS (PALS 2025)
    // -----------------------------------------------------------------------
    {
      id: 'MT-11',
      cat: 'critico',
      catLabel: '🚨 Crítico / Quirúrgico',
      title: 'Shock séptico refractario a fluidos (PALS 2025)',
      subtitle: 'Hora dorada · Sobrecarga hídrica · Vasoactivo periférico',
      fichaCode: 'HOSP-21',
      patient: {
        age: '5 años',
        weightKg: 18,
        setting: 'Reanimador · 23:15'
      },
      steps: [
        {
          stageLabel: 'Paso 1/4 · Hora Dorada (Peso: 18 kg)',
          vitals: { fc: '168 lpm', fr: '38 rpm', sat: '93% amb', pa: '72/40', temp: '39,5 °C', llene: '5 s' },
          alerts: ['fc', 'fr', 'pa', 'temp', 'llene'],
          tep: {
            A: { status: 'err', text: 'Somnoliento, confuso' },
            R: { status: 'warn', text: 'Taquipnea sin tiraje' },
            C: { status: 'err', text: 'Piel moteada fría, llene 5 s, hipotenso' },
            impression: 'Shock séptico frío descompensado'
          },
          narrative: 'Preescolar de 5 años (18 kg) con 48 h de fiebre alta; hoy letargia, extremidades frías moteadas, pulsos filiformes, llene capilar 5 seg y PA 72/40 mmHg (PAS mínima normal para 5 años = 70 + 2×5 = 80 mmHg).',
          prompt: '¿Qué paquete de la 1ª hora (PALS 2025) ejecutas inmediatamente para 18 kg?',
          options: [
            {
              text: 'O₂ + 2 accesos EV/IO + Hemocultivos/lactato/HGT/Ca²⁺ + ATB amplio espectro EV (<1 h) + bolo cristaloide balanceado (Ringer Lactato) o SF 0,9% 10–20 mL/kg (180–360 mL en 10–20 min)',
              correct: true,
              delta: 10,
              feedback: 'Impecable (PALS 2025 / Surviving Sepsis Ped): cristaloides balanceados preferidos sobre SF (menor acidosis hiperclorémica), bolos de 10–20 mL/kg reevaluando signos de sobrecarga, y ATB EV en <1 hora.'
            },
            {
              text: 'Esperar 2 horas resultados de hemograma y radiografía antes de pasar antibiótico o fluidos',
              correct: false,
              delta: -30,
              feedback: 'En shock séptico cada hora de retraso en ATB aumenta significativamente la mortalidad.'
            },
            {
              text: 'Pasar 60 mL/kg (1.080 mL) en un solo bolo rápido sin reevaluar hígado ni pulmón',
              correct: false,
              delta: -25,
              feedback: 'PALS 2025 insiste en bolos fraccionados de 10–20 mL/kg con reevaluación clínica obligatoria tras cada bolo (hígado, crépitos, trabajo respiratorio).'
            },
            {
              text: 'Administrar Albúmina 20% como único fluido inicial',
              correct: false,
              delta: -20,
              feedback: 'Los cristaloides isotónicos (idealmente balanceados como RL) son la 1ª línea en shock séptico pediátrico.'
            }
          ]
        },
        {
          stageLabel: 'Paso 2/4 · Reevaluación y Signos de Sobrecarga',
          vitals: { fc: '162 lpm', fr: '44 rpm', sat: '92% O₂', pa: '74/42', temp: '39,2 °C', llene: '4 s' },
          alerts: ['fc', 'fr', 'pa', 'llene'],
          tep: {
            A: { status: 'err', text: 'Persiste obnubilado' },
            R: { status: 'err', text: 'Crépitos bibasales nuevos' },
            C: { status: 'err', text: 'Hígado 3 cm BRC + PA 74/42' },
            impression: 'Shock refractario a fluidos + sobrecarga'
          },
          narrative: 'Tras 2 bolos de 20 mL/kg (total 40 mL/kg = 720 mL) y ATB EV administrado, sigue hipotenso (PA 74/42), llene capilar 4 seg, PERO al examinar detectas borde hepático nuevo a 3 cm bajo reborde costal y crépitos finos bibasales.',
          prompt: '¿Qué decisión crítica tomas ahora frente a estos hallazgos?',
          options: [
            {
              text: 'DETENER nuevos bolos de volumen por signos de sobrecarga hídrica (hepatomegalia + crépitos) y escalar de inmediato a soporte vasoactivo',
              correct: true,
              delta: 10,
              feedback: 'Decisión maestra PALS 2025: hepatomegalia nueva y crépitos indican límite de curva de Frank-Starling / sobrecarga. Seguir dando bolos empeorará el edema pulmonar y la mortalidad.'
            },
            {
              text: 'Dar 2 bolos más de 20 mL/kg (hasta completar 80 mL/kg) porque sigue hipotenso',
              correct: false,
              delta: -30,
              feedback: 'Grave error: en presencia de hepatomegalia y crépitos, más volumen provocará edema pulmonar agudo y falla ventilatoria.'
            },
            {
              text: 'Administrar Furosemida EV en bolo inmediato mientras está hipotenso',
              correct: false,
              delta: -25,
              feedback: 'Dar diurético a un paciente en shock hipotenso sin soporte vasoactivo agravará el colapso circulatorio.'
            },
            {
              text: 'Observar 30 minutos para ver si el antibiótico sube la presión arterial',
              correct: false,
              delta: -25,
              feedback: 'La hipotensión sostenida provoca isquemia multiorgánica; requiere inotrópico/vasopresor inmediato.'
            }
          ]
        },
        {
          stageLabel: 'Paso 3/4 · Vasoactivo de Elección (Peso: 18 kg)',
          vitals: { fc: '164 lpm', fr: '44 rpm', sat: '93% O₂', pa: '72/40', temp: '39,0 °C', llene: '4,5 s' },
          alerts: ['fc', 'fr', 'pa', 'llene'],
          tep: {
            A: { status: 'err', text: 'Compromiso de conciencia' },
            R: { status: 'err', text: 'O₂ mascarilla no reinhalación' },
            C: { status: 'err', text: 'Shock frío (extremidades frías, pulsos débiles)' },
            impression: 'Indicación de vasoactivo periférico precoz'
          },
          narrative: 'Aún NO hay catéter venoso central (CVC) instalado, solo 2 vías venosas periféricas de buen calibre. El cuadro corresponde a shock séptico frío (vasoconstricto/bajo gasto).',
          prompt: 'Según PALS 2025, ¿qué droga vasoactiva y vía eliges para 18 kg?',
          options: [
            {
              text: 'Adrenalina en infusión continua (0,05–0,3 mcg/kg/min = 0,9–5,4 mcg/min) diluida por VÍA PERIFÉRICA (o IO) de inmediato mientras se gestiona CVC',
              correct: true,
              delta: 10,
              feedback: '¡Actualización PALS 2025 pura! En shock séptico frío pediátrico, ADRENALINA es 1ª línea (Noradrenalina si shock caliente/vasopléjico) y se inicia precozmente por vía periférica diluida (NO retrasar esperando CVC). Dopamina dejó de ser 1ª línea.'
            },
            {
              text: 'Esperar 45 minutos a que anestesia instale CVC antes de preparar cualquier vasoactivo',
              correct: false,
              delta: -25,
              feedback: 'Retraso inaceptable: la infusión periférica diluida de adrenalina/noradrenalina es segura a corto plazo y salva vidas mientras se obtiene acceso central.'
            },
            {
              text: 'Dopamina 5 mcg/kg/min como primera línea obligatoria',
              correct: false,
              delta: -15,
              feedback: 'Obsoleto: estudios aleatorizados pediátricos (Ventura 2015) mostraron mayor mortalidad con Dopamina frente a Adrenalina; PALS 2020/2025 recomienda Adrenalina o Noradrenalina.'
            },
            {
              text: 'Milrinona en carga rápida EV',
              correct: false,
              delta: -25,
              feedback: 'Milrinona es vasodilatador (inodilatador) y desplomará aún más la presión arterial en un paciente hipotenso.'
            }
          ]
        },
        {
          stageLabel: 'Paso 4/4 · Shock Refractario a Catecolaminas y Destino',
          vitals: { fc: '154 lpm', fr: '42 rpm', sat: '94% O₂', pa: '78/44', temp: '38,8 °C', llene: '3,5 s' },
          alerts: ['fc', 'fr', 'pa'],
          tep: {
            A: { status: 'err', text: 'Letárgico' },
            R: { status: 'warn', text: 'Esfuerzo aumentado' },
            C: { status: 'err', text: 'Lactato 5,4 mmol/L, Ca²⁺ iónico 0,95' },
            impression: 'Shock refractario → UPC + coadyuvantes'
          },
          narrative: 'Con Adrenalina en aumento (0,2 mcg/kg/min), PA apenas alcanza 78/44, lactato venoso 5,4 mmol/L y Ca²⁺ iónico 0,95 mmol/L (hipocalcemia).',
          prompt: '¿Qué medidas complementarias y destino corresponden?',
          options: [
            {
              text: 'Traslado inmediato a UPC Pediátrica + corregir hipocalcemia/hipoglicemia + considerar Hidrocortisona de estrés (2 mg/kg = 36 mg EV) si refractario a catecolaminas + preparar soporte ventilatorio precoz',
              correct: true,
              delta: 10,
              feedback: 'Manejo de intensivista! El Ca²⁺ iónico bajo deprime la contractilidad miocárdica y la respuesta a catecolaminas; en shock refractario a catecolaminas (o uso previo de corticoides/púrpura) se agrega Hidrocortisona, además de intubación precoz con Ketamina (evitar Etomidato/Propofol).'
            },
            {
              text: 'Intubar con Propofol en bolo alto para sedación profunda',
              correct: false,
              delta: -30,
              feedback: '¡Peligro de paro cardíaco en la inducción! Propofol causa vasodilatación severa; en shock séptico se prefiere Ketamina (± Fentanilo cauto) manteniendo vasoactivo.'
            },
            {
              text: 'Mantener en observación en urgencia hasta normalizar lactato sin llamar a UPC',
              correct: false,
              delta: -25,
              feedback: 'Un shock séptico dependiente de adrenalina y con lactato >5 requiere ingreso inmediato a UPC.'
            },
            {
              text: 'No corregir el calcio iónico porque no tiene tetania',
              correct: false,
              delta: -15,
              feedback: 'En shock séptico pediátrico la hipocalcemia iónica (<1,0–1,1 mmol/L) deteriora directamente la función cardíaca.'
            }
          ]
        }
      ],
      summary: {
        pearls: [
          'Hipotensión pediátrica (1–10 años): PAS < 70 + (2 × edad en años). En shock compensado la PA es normal (el signo precoz es taquicardia + llene capilar prolongado!).',
          'PALS 2025: cristaloides balanceados (RL) 10–20 mL/kg en bolos fraccionados, deteniendo si aparecen hepatomegalia o crépitos.',
          'Vasoactivos 1ª línea: Adrenalina (shock frío) o Noradrenalina (shock caliente) por vía PERIFÉRICA diluida precoz sin esperar CVC.',
          'Corregir siempre HGT y Ca²⁺ iónico; considerar Hidrocortisona en shock refractario a catecolaminas; Ketamina para SIR.'
        ],
        ucVsEunacom: {
          uc: 'PALS 2025 / Manual Ped UC: Ringer Lactato preferido sobre SF; bolos 10–20 mL/kg (máx 40–60 en 1ª h si hay acceso a UCI); Adrenalina/Noradrenalina periférica precoz; Dopamina obsoleta como 1ª línea.',
          eunacom: 'EUNACOM: Reconocer fórmula de hipotensión (70 + 2×edad), iniciar bolos 20 mL/kg + ATB <1 h, detener volumen ante hepatomegalia/estertores y pasar a vasoactivos + UPC.'
        }
      }
    },

    // -----------------------------------------------------------------------
    // 12. NEUMONÍA COMPLICADA CON DERRAME PARANEUMÓNICO / EMPIEMA
    // -----------------------------------------------------------------------
    {
      id: 'MT-12',
      cat: 'respiratorio',
      catLabel: '🫁 Respiratorio',
      title: 'Neumonía complicada con empiema pleural',
      subtitle: 'Falla a Amoxicilina · Eco pleural · Criterios drenaje',
      fichaCode: 'HOSP-03',
      patient: {
        age: '7 años',
        weightKg: 24,
        setting: 'Urgencia Pediátrica · 18:30'
      },
      steps: [
        {
          stageLabel: 'Paso 1/4 · Sospecha e Imagen Clave',
          vitals: { fc: '134 lpm', fr: '36 rpm', sat: '91% amb', pa: '102/64', temp: '39,2 °C', llene: '2 s' },
          alerts: ['fc', 'fr', 'sat', 'temp'],
          tep: {
            A: { status: 'warn', text: 'Decaído, dolor pleurítico derecho' },
            R: { status: 'err', text: 'Taquipnea + matidez 2/3 hemitórax der.' },
            C: { status: 'ok', text: 'Bien perfundido' },
            impression: 'Neumonía complicada con derrame pleural'
          },
          narrative: 'Escolar de 7 años (24 kg) diagnosticado de NAC hace 72 h, en tratamiento con Amoxicilina 90 mg/kg/d VO. Reconsulta por persistencia de fiebre 39,2 °C, puntada de costado y disnea. Rx tórax muestra velamiento homogéneo en 2/3 inferiores derechos con borramiento costofrénico.',
          prompt: 'Tras estabilizar con O₂ y analgesia, ¿cuál es el examen de imagen de elección para definir conducta pleural?',
          options: [
            {
              text: 'Ecografía torácica (pleural) para cuantificar volumen, evaluar tabiques/loculaciones (fase fibrinopurulenta) y guiar toracocentesis',
              correct: true,
              delta: 10,
              feedback: 'Exacto! La ecografía pleural supera a la Rx y evita la radiación de la TAC en primera instancia; permite ver fibrina/tabiques y guiar la punción con seguridad.'
            },
            {
              text: 'TAC de tórax con contraste inmediato en todo derrame antes de hacer ecografía',
              correct: false,
              delta: -15,
              feedback: 'La TAC irradia innecesariamente como 1ª línea y es inferior a la ecografía para ver tabiques finos; se reserva para sospecha de neumonía necrotizante, absceso o fracaso quirúrgico.'
            },
            {
              text: 'No hacer imágenes adicionales y solo rotar a Azitromicina VO',
              correct: false,
              delta: -25,
              feedback: 'Falta de respuesta a 72 h con matidez extensa + hipoxemia exige estudio de derrame paraneumónico complicado y hospitalización.'
            },
            {
              text: 'Fibrobroncoscopía urgente',
              correct: false,
              delta: -20,
              feedback: 'No es el estudio para un derrame pleural paraneumónico.'
            }
          ]
        },
        {
          stageLabel: 'Paso 2/4 · Interpretación del Líquido Pleural',
          vitals: { fc: '128 lpm', fr: '34 rpm', sat: '96% O₂ 2L', pa: '100/62', temp: '38,9 °C', llene: '2 s' },
          alerts: ['fr', 'temp'],
          tep: {
            A: { status: 'warn', text: 'Estable con analgesia' },
            R: { status: 'warn', text: 'Requiere O₂' },
            C: { status: 'ok', text: 'Estable' },
            impression: 'Toracocentesis diagnóstica realizada'
          },
          narrative: 'La ecografía muestra derrame de 28 mm con múltiples bandas de fibrina/tabiques. Se realiza punción pleural: líquido turbio, pH 7,08, glucosa 26 mg/dL, LDH 1.520 UI/L, proteínas 4,8 g/dL, Gram con cocáceas Gram positivas.',
          prompt: '¿Cómo clasificas este derrame pleural?',
          options: [
            {
              text: 'Derrame paraneumónico complicado / Empiema (cumple criterios absolutos de drenaje: pH <7,20, glucosa <40 mg/dL, LDH >1.000, Gram positivo y tabiques)',
              correct: true,
              delta: 10,
              feedback: 'Criterios exactos de Light/BTS/UC para derrame complicado/empiema: pus franco, Gram o cultivo +, pH <7,20, glucosa <40 mg/dL o LDH >1.000 UI/L (además de tabiques ecográficos).'
            },
            {
              text: 'Derrame paraneumónico simple no complicado (trasudado) que resuelve solo con ATB',
              correct: false,
              delta: -25,
              feedback: 'Un pH de 7,08 con glucosa de 26 y Gram positivo es la definición de derrame complicado/empiema que NO resolverá solo con antibióticos.'
            },
            {
              text: 'Quilotórax congénito',
              correct: false,
              delta: -25,
              feedback: 'No corresponde a la clínica febril ni al Gram bacteriano.'
            },
            {
              text: 'Derrame pleural tuberculoso confirmado',
              correct: false,
              delta: -15,
              feedback: 'Un Gram con cocáceas Gram (+) y evolución aguda de 72 h apunta a S. pneumoniae, S. aureus o S. pyogenes (no excluye TB en subagudos linfocíticos con ADA >40).'
            }
          ]
        },
        {
          stageLabel: 'Paso 3/4 · Antibioterapia Empírica EV (Peso: 24 kg)',
          vitals: { fc: '126 lpm', fr: '32 rpm', sat: '96% O₂ 2L', pa: '100/62', temp: '38,8 °C', llene: '2 s' },
          alerts: ['temp'],
          tep: {
            A: { status: 'warn', text: 'Estable' },
            R: { status: 'warn', text: 'O₂ 2L' },
            C: { status: 'ok', text: 'Normal' },
            impression: 'Cobertura S. pneumoniae + S. aureus'
          },
          narrative: 'Debes escalar el antibiótico a vía endovenosa para cubrir S. pneumoniae (más frecuente) + S. aureus / S. pyogenes en este escolar de 24 kg con neumonía complicada.',
          prompt: '¿Qué esquema empírico EV (dosis para 24 kg) corresponde?',
          options: [
            {
              text: 'Cefotaxima 150 mg/kg/d (1.200 mg EV c/8 h) o Ceftriaxona 80–100 mg/kg/d (2 g/d) + Cloxacilina 150–200 mg/kg/d [o Clindamicina 40 mg/kg/d = 320 mg c/8 h; Vancomicina si grave/sospecha SAMR]',
              correct: true,
              delta: 10,
              feedback: '¡Exacto! En neumonía complicada con derrame/empiema siempre se agrega cobertura antiestafilocócica (Cloxacilina/Clindamicina o Vancomicina si compromiso séptico/SAMR) a la cefalosporina de 3ª generación.'
            },
            {
              text: 'Penicilina sódica EV en monoterapia',
              correct: false,
              delta: -20,
              feedback: 'Insuficiente en derrame complicado empírico: no cubre S. aureus productor de betalactamasas ni neumococo resistente.'
            },
            {
              text: 'Mantener Amoxicilina VO 90 mg/kg/d agregando Paracetamol',
              correct: false,
              delta: -25,
              feedback: 'Ya fracasó a 72 h de Amoxicilina VO y presenta empiema con hipoxemia.'
            },
            {
              text: 'Azitromicina VO + Prednisona',
              correct: false,
              delta: -25,
              feedback: 'Los macrólidos tienen alta resistencia neumocócica y no cubren S. aureus ni tratan empiema.'
            }
          ]
        },
        {
          stageLabel: 'Paso 4/4 · Manejo del Espacio Pleural y Destino',
          vitals: { fc: '124 lpm', fr: '32 rpm', sat: '96% O₂', pa: '100/62', temp: '38,6 °C', llene: '2 s' },
          alerts: ['temp'],
          tep: {
            A: { status: 'ok', text: 'Estable' },
            R: { status: 'warn', text: 'Derrame tabicado 28 mm' },
            C: { status: 'ok', text: 'Estable' },
            impression: 'Indicación de drenaje + fibrinolisis o VATS'
          },
          narrative: 'El equipo de Cirugía Pediátrica evalúa el derrame tabicado de 28 mm con pH 7,08 para definir el procedimiento definitivo.',
          prompt: '¿Qué manejo del espacio pleural y destino es el estándar actual?',
          options: [
            {
              text: 'Hospitalización + instalación de tubo de drenaje pleural (pleurostomía) + fibrinolíticos intrapleurales (Alteplasa/Urokinasa) o videotoracoscopía (VATS) precoz',
              correct: true,
              delta: 10,
              feedback: 'Estándar UC/BTS/APS: en empiema tabicado, el tubo pleural pequeño + fibrinolíticos intrapleurales tiene eficacia equivalente a la VATS con menor invasividad quirúrgica (ambas opciones son válidas según protocolo local).'
            },
            {
              text: 'Realizar toracocentesis evacuadoras repetidas cada 48 horas sin tubo pleural',
              correct: false,
              delta: -20,
              feedback: 'En un derrame tabicado/empiema las punciones repetidas son traumáticas, ineficaces y prolongan la hospitalización.'
            },
            {
              text: 'Manejo ambulatorio con Ceftriaxona IM diaria sin drenaje',
              correct: false,
              delta: -30,
              feedback: 'Peligroso: el empiema sin drenaje evoluciona a sepsis, pulmón atrapado y fístula broncopleural.'
            },
            {
              text: 'Toracotomía abierta con lobectomía pulmonar inmediata',
              correct: false,
              delta: -25,
              feedback: 'Excesivamente mutilante; la gran mayoría de los niños recupera función pulmonar normal con drenaje + fibrinolisis o VATS.'
            }
          ]
        }
      ],
      summary: {
        pearls: [
          'Persistencia de fiebre >48–72 h en NAC → sospechar derrame paraneumónico/empiema o neumonía necrotizante.',
          'Eco pleural = examen clave para medir volumen y detectar tabiques (evitar TAC inicial de rutina).',
          'Criterios de drenaje: pus, Gram/cultivo +, pH <7,20, glucosa <40 mg/dL, LDH >1.000 UI/L o tabiques.',
          'ATB empírico: Cefalosporina 3ª gen + antiestafilocócico (Cloxacilina/Clindamicina; Vancomicina si grave/SAMR) + tubo + fibrinolíticos o VATS.'
        ],
        ucVsEunacom: {
          uc: 'Manual Ped UC: Eco pleural obligatoria; tubo pleural + fibrinolíticos intrapleurales (Alteplasa) como 1ª línea menos invasiva vs VATS; cobertura empírica Cefotaxima/Ceftriaxona + Cloxacilina/Clindamicina (o Vancomicina si UPC).',
          eunacom: 'Clásico EUNACOM: diferenciar derrame paraneumónico simple (pH >7,2, glucosa >40, solo ATB) vs complicado/empiema (pH <7,2, glucosa <40, LDH >1.000, pus/Gram + → drenaje pleural + ATB EV).'
        }
      }
    },

    // -----------------------------------------------------------------------
    // 13. INVAGINACIÓN INTESTINAL EN LACTANTE
    // -----------------------------------------------------------------------
    {
      id: 'MT-13',
      cat: 'critico',
      catLabel: '🚨 Crítico / Quirúrgico',
      title: 'Invaginación intestinal en lactante',
      subtitle: 'Dolor cólico + letargia · Eco "diana" · Enema vs cirugía',
      fichaCode: 'HOSP-42',
      patient: {
        age: '9 meses',
        weightKg: 8.5,
        setting: 'Urgencia Pediátrica · 20:15'
      },
      steps: [
        {
          stageLabel: 'Paso 1/4 · Sospecha y Estabilización (8,5 kg)',
          vitals: { fc: '150 lpm', fr: '34 rpm', sat: '98% amb', pa: '86/52', temp: '37,0 °C', llene: '2,5 s' },
          alerts: ['fc'],
          tep: {
            A: { status: 'warn', text: 'Letargia intercalada con crisis de llanto' },
            R: { status: 'ok', text: 'Normal' },
            C: { status: 'warn', text: 'Palidez en crisis, llene 2,5 s' },
            impression: 'Sospecha alta de invaginación intestinal'
          },
          narrative: 'Lactante de 9 meses (8,5 kg) con 10 h de crisis súbitas de llanto inconsolable con flexión de piernas cada 15–20 min, intercaladas con letargia llamativa. Presentó 2 vómitos biliosos y recién elimina mucosidad con sangre ("jalea de grosella"). Abdomen blando con masa en hipocondrio derecho, SIN peritonismo.',
          prompt: '¿Qué medidas de estabilización inicial indicas mientras confirmas el diagnóstico?',
          options: [
            {
              text: 'Régimen cero + acceso EV + hidratación isotónica (bolo SF 0,9% 10–20 mL/kg = 85–170 mL si deshidratado + mantención) + SNG si vómitos biliosos/distensión + aviso precoz a Cirugía Pediátrica',
              correct: true,
              delta: 10,
              feedback: 'Exacto! Todo cuadro obstructivo con vómito bilioso requiere régimen cero, descompresión si distensión/vómitos, hidratación EV y evaluación temprana de Cirugía Pediátrica.'
            },
            {
              text: 'Dar prueba de tolerancia oral con SRO y alta si no vomita en 1 hora',
              correct: false,
              delta: -30,
              feedback: 'Error grave: vómitos biliosos + dolor cólico + letargia + jalea de grosella es emergencia obstructiva (riesgo de isquemia/necrosis intestinal).'
            },
            {
              text: 'Iniciar Ciprofloxacino + Metronidazol asumiendo disentería por Shigella',
              correct: false,
              delta: -25,
              feedback: 'Afebril con episodios cólicos rítmicos y letargia progresiva: es invaginación, no disentería bacteriana.'
            },
            {
              text: 'Indicar enema evacuante de Fleet (fosfato sódico) por sospecha de constipación',
              correct: false,
              delta: -30,
              feedback: 'Absolutamente contraindicado (riesgo de perforación y toxicidad severa por fosfato en lactantes).'
            }
          ]
        },
        {
          stageLabel: 'Paso 2/4 · Estudio Diagnóstico de Elección',
          vitals: { fc: '140 lpm', fr: '32 rpm', sat: '99% amb', pa: '88/54', temp: '37,0 °C', llene: '2 s' },
          alerts: [],
          tep: {
            A: { status: 'warn', text: 'Decaído pero estable' },
            R: { status: 'ok', text: 'Normal' },
            C: { status: 'ok', text: 'Bien perfundido' },
            impression: 'Confirmación por imagen'
          },
          narrative: 'El lactante está estable hemodinámicamente tras 150 mL de SF 0,9%, sin irritación peritoneal.',
          prompt: '¿Cuál es el examen diagnóstico de 1ª línea y qué signo patognomónico buscas?',
          options: [
            {
              text: 'Ecografía abdominal (S ~98–100%, sin radiación), buscando el "signo de la diana / donut / target" en corte transversal (y pseudoriñón en longitudinal)',
              correct: true,
              delta: 10,
              feedback: '¡Gold standard indiscutible! La ecografía abdominal es rápida, inocua y evalúa además flujo Doppler del asa invaginada y líquido libre.'
            },
            {
              text: 'TAC de abdomen y pelvis con doble contraste',
              correct: false,
              delta: -20,
              feedback: 'Irradiación innecesaria e inferior en practicidad frente a la ecografía en lactantes.'
            },
            {
              text: 'Colonoscopía diagnóstica de urgencia',
              correct: false,
              delta: -25,
              feedback: 'Contraindicada por riesgo de perforación y sin rol diagnóstico en invaginación.'
            },
            {
              text: 'Rx de abdomen simple como único examen capaz de descartar invaginación',
              correct: false,
              delta: -20,
              feedback: 'Una Rx de abdomen normal NO descarta invaginación (baja sensibilidad); solo sirve si se sospecha perforación (neumoperitoneo).'
            }
          ]
        },
        {
          stageLabel: 'Paso 3/4 · Terapia Definitiva y Soporte (8,5 kg)',
          vitals: { fc: '136 lpm', fr: '30 rpm', sat: '99% amb', pa: '88/54', temp: '37,0 °C', llene: '2 s' },
          alerts: [],
          tep: {
            A: { status: 'warn', text: 'Tranquilo' },
            R: { status: 'ok', text: 'Normal' },
            C: { status: 'ok', text: 'Estable, abdomen sin peritonismo' },
            impression: 'Invaginación ileocólica no complicada'
          },
          narrative: 'La ecografía confirma invaginación ileocólica clásica con flujo Doppler presente, sin signos de perforación ni peritonismo. Mantención EV Holliday-Segar = 8,5 × 100 = 850 mL/d (35 mL/h).',
          prompt: '¿Cuál es el tratamiento de primera línea ahora?',
          options: [
            {
              text: 'Reducción no quirúrgica mediante enema neumático (aire) o hidrostático (SF) guiado por ecografía/fluoroscopía, con disponibilidad de Cirugía Pediátrica',
              correct: true,
              delta: 10,
              feedback: '¡Exacto! El enema neumático o hidrostático guiado por imagen logra desinvaginación en >85–90% de los casos estables sin peritonismo, evitando laparotomía.'
            },
            {
              text: 'Laparotomía exploradora directa en todos los casos apenas se confirma por ecografía',
              correct: false,
              delta: -20,
              feedback: 'La cirugía de entrada se reserva solo para contraindicaciones del enema (peritonismo, shock, perforación) o fracaso de la reducción radiológica.'
            },
            {
              text: 'Observación expectante 48 horas con analgesia esperando resolución espontánea',
              correct: false,
              delta: -30,
              feedback: 'La invaginación ileocólica no resuelve espontáneamente y progresa a estrangulación, necrosis y perforación intestinal.'
            },
            {
              text: 'Enema de Bario a presión libre sin control de presión',
              correct: false,
              delta: -25,
              feedback: 'El bario se abandonó por peritonitis química grave en caso de perforación; hoy se usa aire (máx 100–120 mmHg) o solución salina eco-guiada.'
            }
          ]
        },
        {
          stageLabel: 'Paso 4/4 · Contraindicación Quirúrgica y Seguimiento',
          vitals: { fc: '124 lpm', fr: '28 rpm', sat: '99% amb', pa: '88/54', temp: '36,9 °C', llene: '1,5 s' },
          alerts: [],
          tep: {
            A: { status: 'ok', text: 'Despierto, desaparece dolor' },
            R: { status: 'ok', text: 'Normal' },
            C: { status: 'ok', text: 'Normal' },
            impression: 'Reducción exitosa · Prevención de recurrencia'
          },
          narrative: 'La reducción hidrostática fue exitosa al primer intento. Antes del egreso de radiología, el docente te hace la pregunta clave de examen.',
          prompt: '¿Qué hallazgo habría contraindicado el enema (cirugía directa) y qué conducta post-reducción corresponde?',
          options: [
            {
              text: 'Contraindicaciones de enema: signos de peritonismo, shock refractario o neumoperitoneo (perforación) → cirugía inmediata. Post-reducción exitosa: observar 12–24 h en sala por riesgo de recurrencia temprana (~5–10%)',
              correct: true,
              delta: 10,
              feedback: '¡Respuestas de nota 7,0! Además, si un niño es >2–3 años o tiene recurrencias múltiples, buscar punto guía patológico (divertículo de Meckel, pólipo, linfoma de Burkitt o PSH).'
            },
            {
              text: 'El vómito bilioso contraindica siempre el enema; post-reducción se da alta inmediata a la 1 hora',
              correct: false,
              delta: -20,
              feedback: 'El vómito bilioso por sí solo no contraindica el enema si no hay peritonismo/perforación/shock; y tras reducir se observa al menos 12–24 h (tolerancia oral y descartar recurrencia precoz).'
            },
            {
              text: 'La deposición en "jalea de grosella" contraindica el enema',
              correct: false,
              delta: -15,
              feedback: 'Indica edema/isquemia mucosa (evolución avanzada), pero sin peritonismo ni perforación aún permite intento de reducción guiada con presión controlada.'
            },
            {
              text: 'Se debe indicar siempre antibióticos profilácticos por 14 días post-enema exitoso',
              correct: false,
              delta: -15,
              feedback: 'No están indicados antibióticos prolongados tras una reducción no complicada.'
            }
          ]
        }
      ],
      summary: {
        pearls: [
          'Causa #1 de obstrucción intestinal entre 3 meses y 3 años (pico 6–12 m); mayoría idiopática (hiperplasia placas de Peyer post-viral).',
          'Ojo clínico: la letargia marcada puede ser el síntoma predominante; NO esperar "jalea de grosella" (es signo tardío).',
          'Diagnóstico: Ecografía abdominal ("signo de la diana"). Tratamiento 1ª línea: enema neumático o hidrostático.',
          'Contraindicaciones de enema → Cirugía: peritonismo, perforación (neumoperitoneo) o shock refractario.'
        ],
        ucVsEunacom: {
          uc: 'Manual Ped UC: Eco abdominal + reducción hidrostática/neumática eco-guiada + observación hospitalaria 12–24 h; buscar punto guía patológico (Meckel, linfoma, PSH) en >2–3 años.',
          eunacom: 'Clásico EUNACOM: lactante 6–12 m con crisis de llanto + flexión piernas + letargia + masa HD → Eco abdominal ("diana") → enema reductor si estable y sin peritonismo.'
        }
      }
    },

    // -----------------------------------------------------------------------
    // 14. ENFERMEDAD DE KAWASAKI / DIFERENCIAL PIMS-TS
    // -----------------------------------------------------------------------
    {
      id: 'MT-14',
      cat: 'infeccioso',
      catLabel: '🦠 Infeccioso',
      title: 'Enfermedad de Kawasaki (criterios y coronarias)',
      subtitle: 'Fiebre ≥5 días · Eco coronarias · IgIV 2 g/kg + AAS',
      fichaCode: 'HOSP-54',
      patient: {
        age: '3 años',
        weightKg: 14,
        setting: 'Sala / Urgencia Pediátrica · 15:10'
      },
      steps: [
        {
          stageLabel: 'Paso 1/4 · Diagnóstico Clínico',
          vitals: { fc: '138 lpm', fr: '26 rpm', sat: '99% amb', pa: '94/58', temp: '39,2 °C', llene: '2 s' },
          alerts: ['fc', 'temp'],
          tep: {
            A: { status: 'warn', text: 'Muy irritable' },
            R: { status: 'ok', text: 'Normal' },
            C: { status: 'ok', text: 'Bien perfundido' },
            impression: 'Síndrome febril agudo de 6 días + mucocutáneo'
          },
          narrative: 'Preescolar de 3 años (14 kg) con 6 días de fiebre alta (39,2 °C) sin respuesta a Amoxicilina. Al examen: inyección conjuntival bilateral SIN exudado, labios rojos fisurados y lengua aframbuesada, exantema maculopapular polimorfo en tronco y eritema/edema en dorso de manos y pies. Sin adenopatía cervical.',
          prompt: '¿Cumple criterios diagnósticos y cuál es el diagnóstico principal?',
          options: [
            {
              text: 'Enfermedad de Kawasaki clásica completa: fiebre ≥5 días + 4/5 criterios clínicos (conjuntivitis no purulenta, cambios orales, exantema y cambios en extremidades)',
              correct: true,
              delta: 10,
              feedback: 'Exacto! Se requiere fiebre ≥5 días + ≥4 de 5 criterios clínicos (sin necesidad de tener los 5). En Chile considerar siempre PIMS-TS en el diagnóstico diferencial si hay shock, síntomas GI severos o antecedente COVID-19.'
            },
            {
              text: 'Se descarta Kawasaki porque no tiene adenopatía cervical ≥1,5 cm',
              correct: false,
              delta: -25,
              feedback: 'La adenopatía cervical unilateral ≥1,5 cm es el criterio MENOS frecuente (~50–60%); basta con 4 de 5 criterios.'
            },
            {
              text: 'Escarlatina clásica — basta cambiar a Penicilina Benzatina IM',
              correct: false,
              delta: -20,
              feedback: 'La escarlatina no suele dar 6 días de fiebre refractaria a Amoxicilina, ni conjuntivitis bilateral, ni edema de manos/pies.'
            },
            {
              text: 'Reacción alérgica a Amoxicilina — suspender ATB y enviar a domicilio',
              correct: false,
              delta: -25,
              feedback: 'Error grave que deja sin tratamiento un Kawasaki en ventana crítica, exponiendo a aneurismas coronarios (25% sin IgIV).'
            }
          ]
        },
        {
          stageLabel: 'Paso 2/4 · Estudio Obligatorio y Timing',
          vitals: { fc: '136 lpm', fr: '26 rpm', sat: '99% amb', pa: '94/58', temp: '39,0 °C', llene: '2 s' },
          alerts: ['temp'],
          tep: {
            A: { status: 'warn', text: 'Irritable' },
            R: { status: 'ok', text: 'Normal' },
            C: { status: 'ok', text: 'Sin soplos ni shock' },
            impression: 'Estudio inflamatorio + evaluación coronaria'
          },
          narrative: 'Labs iniciales: GB 18.400 (neutrofilia), PCR 118 mg/L, VHS 85 mm/h, plaquetas 440.000, albúmina 3,1 g/dL, ALT 78 UI/L, orina completa con 25 leucocitos/campo y cultivo negativo (piuria estéril).',
          prompt: '¿Qué examen cardiovascular es IMPRESCINDIBLE y cuándo iniciar el tratamiento?',
          options: [
            {
              text: 'Ecocardiografía transtorácica basal (medición de arterias coronarias por Z-score y función ventricular) + ECG, SIN retrasar el inicio de IgIV esperando el examen',
              correct: true,
              delta: 10,
              feedback: '¡Clave clínica! La ecocardiografía es obligatoria en el debut (y en control a las 2 y 6–8 semanas), pero jamás se posterga la IgIV si la eco está programada para el día siguiente.'
            },
            {
              text: 'Coronariografía invasiva antes de indicar cualquier fármaco',
              correct: false,
              delta: -25,
              feedback: 'Invasivo e innecesario en la fase aguda; la eco transtorácica es el método de elección en pediatría.'
            },
            {
              text: 'Esperar hasta el día 12 de fiebre a que aparezca la descamación periungueal para tratar',
              correct: false,
              delta: -30,
              feedback: '¡Fatal! La descamación periungueal es subaguda (semana 2–3), cuando ya se formaron los aneurismas; la IgIV debe darse ANTES del día 10 de fiebre.'
            },
            {
              text: 'No se requiere ecocardiografía si el niño no tiene soplo cardíaco',
              correct: false,
              delta: -25,
              feedback: 'Los aneurismas coronarios son silentes al examen físico.'
            }
          ]
        },
        {
          stageLabel: 'Paso 3/4 · Terapia Aguda Exacta (Peso: 14 kg)',
          vitals: { fc: '134 lpm', fr: '26 rpm', sat: '99% amb', pa: '94/56', temp: '39,1 °C', llene: '2 s' },
          alerts: ['temp'],
          tep: {
            A: { status: 'warn', text: 'Irritable' },
            R: { status: 'ok', text: 'Normal' },
            C: { status: 'ok', text: 'Estable' },
            impression: 'Ventana óptima (<día 10) para IgIV + AAS'
          },
          narrative: 'Debes indicar el tratamiento agudo de primera línea para prevenir aneurismas coronarios en este niño de 14 kg (día 6 de fiebre).',
          prompt: '¿Qué combinación y dosis exactas indicas para 14 kg?',
          options: [
            {
              text: 'Inmunoglobulina EV (IgIV) 2 g/kg = 28 gramos EV en infusión continua en 10–12 horas + Ácido Acetilsalicílico (AAS) antiinflamatorio 30–50 mg/kg/día (420–700 mg/d en 4 dosis; clásico 80–100 mg/kg/d)',
              correct: true,
              delta: 10,
              feedback: '¡Dosis exacta! IgIV 2 g/kg (28 g en 14 kg) antes del día 10 reduce el riesgo de aneurismas coronarios de ~25% a <4%. Kawasaki es la gran excepción pediátrica donde se usa AAS pese a riesgo teórico de síndrome de Reye.'
            },
            {
              text: 'IgIV 400 mg/kg (5,6 g) dosis única + Ibuprofeno 10 mg/kg c/8 h',
              correct: false,
              delta: -25,
              feedback: 'Error doble: la dosis efectiva es 2 g/kg en dosis única (no 400 mg/kg), y el Ibuprofeno antagoniza el efecto antiplaquetario de la AAS (evitar AINEs concomitantes).'
            },
            {
              text: 'Prednisona 2 mg/kg/día VO en monoterapia sin IgIV',
              correct: false,
              delta: -25,
              feedback: 'Los corticoides solos sin IgIV no previenen adecuadamente los aneurismas (son adyuvantes en alto riesgo o resistencia).'
            },
            {
              text: 'AAS 3 mg/kg/día sin IgIV esperando que baje la fiebre',
              correct: false,
              delta: -30,
              feedback: 'La AAS sola NO reduce la incidencia de aneurismas coronarios; la IgIV es indispensable.'
            }
          ]
        },
        {
          stageLabel: 'Paso 4/4 · Resistencia a IgIV y Seguimiento',
          vitals: { fc: '132 lpm', fr: '26 rpm', sat: '99% amb', pa: '94/58', temp: '38,8 °C', llene: '2 s' },
          alerts: ['temp'],
          tep: {
            A: { status: 'warn', text: 'Persiste febril 40 h post-IgIV' },
            R: { status: 'ok', text: 'Normal' },
            C: { status: 'ok', text: 'Eco basal: ectasia leve coronaria izq.' },
            impression: 'Kawasaki resistente a 1ª dosis de IgIV'
          },
          narrative: 'A las 40 horas de finalizada la IgIV, el niño vuelve a presentar fiebre de 38,8 °C. La eco basal mostró dilatación leve (Z-score 2,3) de arteria coronaria izquierda.',
          prompt: '¿Qué conducta terapéutica y de seguimiento corresponde ahora?',
          options: [
            {
              text: 'Kawasaki resistente a IgIV (fiebre ≥36 h post-infusión) → 2ª dosis IgIV 2 g/kg ± pulsos de Metilprednisolona / Infliximab; al quedar afebril 48–72 h pasar AAS a 3–5 mg/kg/d (40–70 mg/d) por 6–8 sem + posponer vacunas virus vivos 11 meses',
              correct: true,
              delta: 10,
              feedback: '¡Dominio completo! La resistencia ocurre en 10–20% y eleva el riesgo coronario: requiere 2ª IgIV ± corticoides/Infliximab, eco seriada (2 y 6–8 sem), AAS antiagregante 3–5 mg/kg/d y diferir Tres Vírica/Varicela por 11 meses post-IgIV (interferencia de anticuerpos).'
            },
            {
              text: 'Dar de alta con Paracetamol porque es normal que la fiebre dure 1 semana post-IgIV',
              correct: false,
              delta: -25,
              feedback: 'Fiebre persistente o recurrente ≥36 h tras completar IgIV define resistencia y exige retratamiento para frenar la vasculitis coronaria.'
            },
            {
              text: 'Suspender AAS definitivamente y vacunar con Tres Vírica al alta',
              correct: false,
              delta: -25,
              feedback: 'Suspender AAS expone a trombosis coronaria, y la vacuna Tres Vírica se inactiva si se administra antes de 11 meses post-IgIV en dosis altas.'
            },
            {
              text: 'Iniciar Ceftriaxona + Vancomicina pensando que nunca fue Kawasaki',
              correct: false,
              delta: -20,
              feedback: 'Ya tiene ectasia coronaria (Z-score 2,3) confirmando la vasculitis; el problema es resistencia a IgIV.'
            }
          ]
        }
      ],
      summary: {
        pearls: [
          'Criterios: fiebre ≥5 días + ≥4/5 (conjuntivitis no exudativa, cambios orales, exantema, cambios extremidades, adenopatía ≥1,5 cm).',
          'Tratamiento <día 10: IgIV 2 g/kg DU (10–12 h) + AAS 30–50 mg/kg/d (luego 3–5 mg/kg/d antiagregante 6–8 sem).',
          'Eco coronaria basal (sin retrasar IgIV), a las 2 sem y 6–8 sem.',
          'Posponer vacunas a virus vivos (SRP/Varicela) por 11 meses tras IgIV; vacunar contra Influenza si uso crónico de AAS.'
        ],
        ucVsEunacom: {
          uc: 'AHA / Manual Ped UC: AAS dosis moderada (30–50 mg/kg/d) preferida por menor toxicidad GI que 80–100 mg/kg/d; considerar corticoides tempranos en alto riesgo (<6 m o ectasia basal); diferenciar de PIMS-TS.',
          eunacom: 'Clásico EUNACOM: causa #1 de cardiopatía adquirida infantil en países desarrollados; tratamiento = IgIV 2 g/kg + AAS antes del día 10; complicación temida = aneurisma/trombosis coronaria.'
        }
      }
    },

    // -----------------------------------------------------------------------
    // 15. ANAFILAXIA GRAVE EN URGENCIA PEDIÁTRICA
    // -----------------------------------------------------------------------
    {
      id: 'MT-15',
      cat: 'critico',
      catLabel: '🚨 Crítico / Quirúrgico',
      title: 'Anafilaxia grave post-alimento en urgencia',
      subtitle: 'Adrenalina IM inmediata · 2ª dosis · Observación bifásica',
      fichaCode: 'AMB-23',
      patient: {
        age: '8 años (Alergia al maní)',
        weightKg: 26,
        setting: 'Box Urgencia · 17:45'
      },
      steps: [
        {
          stageLabel: 'Paso 1/4 · Acción de Segundo 0 (Peso: 26 kg)',
          vitals: { fc: '148 lpm', fr: '32 rpm', sat: '91% amb', pa: '74/42', temp: '36,7 °C', llene: '3 s' },
          alerts: ['fc', 'fr', 'sat', 'pa'],
          tep: {
            A: { status: 'warn', text: 'Mareado, angustiado' },
            R: { status: 'err', text: 'Disfonía, estridor leve + sibilancias' },
            C: { status: 'err', text: 'Urticaria difusa + angioedema + PA 74/42' },
            impression: 'ANAFILAXIA GRAVE CON SHOCK'
          },
          narrative: 'Escolar de 8 años (26 kg), antecedente de alergia al maní. Hace 10 minutos comió una galleta en un cumpleaños: desarrolla urticaria generalizada, edema labial, disfonía, sibilancias, vómitos y mareo (PA 74/42 mmHg).',
          prompt: '¿Cuál es tu PRIMERA acción absoluta en el segundo 0 (para 26 kg)?',
          options: [
            {
              text: 'Adrenalina IM 1:1.000 (1 mg/mL) 0,01 mg/kg = 0,26 mg (0,26 mL; máx 0,3 mg niño / 0,5 mg adulto) INMEDIATA en cara anterolateral del muslo (vasto lateral) + decúbito supino piernas elevadas + O₂',
              correct: true,
              delta: 10,
              feedback: '¡Innegociable! Adrenalina IM en muslo (vasto lateral) es el ÚNICO fármaco de 1ª línea que revierte shock, edema laríngeo y broncoespasmo; JAMÁS retrasarla por instalar vía venosa o dar antihistamínicos.'
            },
            {
              text: 'Instalar vía venosa primero y pasar Clorfenamina + Hidrocortisona EV antes de decidir adrenalina',
              correct: false,
              delta: -30,
              feedback: '¡Error mortal clásico EUNACOM! Clorfenamina e Hidrocortisona son fármacos de 2ª línea lentos que NO salvan la vida ni revierten el colapso hemodinámico.'
            },
            {
              text: 'Adrenalina 0,26 mg subcutánea en el deltoides y sentarlo erguido',
              correct: false,
              delta: -25,
              feedback: 'Doble error: la vía SC o deltoidea tiene absorción mucho más lenta y errática que IM en muslo; y poner de pie/sentado a un paciente hipotenso puede provocar muerte súbita ("síndrome del ventrículo vacío").'
            },
            {
              text: 'Adrenalina 1:1.000 0,5 mg en bolo EV directo sin diluir',
              correct: false,
              delta: -30,
              feedback: 'Peligro extremo de taquicardia ventricular, hipertensión maligna e isquemia miocárdica: la vía IM 1:1.000 es la estándar (EV solo en shock refractario/paro en dilución 1:10.000 o BIC en UPC).'
            }
          ]
        },
        {
          stageLabel: 'Paso 2/4 · Respuesta Incompleta a los 5 Minutos',
          vitals: { fc: '150 lpm', fr: '30 rpm', sat: '94% O₂', pa: '78/44', temp: '36,7 °C', llene: '3 s' },
          alerts: ['fc', 'pa'],
          tep: {
            A: { status: 'warn', text: 'Persiste mareado' },
            R: { status: 'err', text: 'Sibilancias marcadas' },
            C: { status: 'err', text: 'PA sigue en 78/44 mmHg' },
            impression: 'Anafilaxia persistente a los 5 min'
          },
          narrative: 'A los 5 minutos de la 1ª dosis de Adrenalina IM en muslo, el estridor disminuyó pero persisten sibilancias audibles e hipotensión (PA 78/44 mmHg). Ya tienes acceso venoso permeable.',
          prompt: '¿Qué conducta corresponde a los 5 minutos (peso 26 kg)?',
          options: [
            {
              text: 'Repetir 2ª dosis de Adrenalina IM 0,26 mg (0,01 mg/kg) en muslo contralateral + bolo rápido de SF 0,9% 20 mL/kg (520 mL EV)',
              correct: true,
              delta: 10,
              feedback: 'Perfecto! La Adrenalina IM puede repetirse cada 5–15 minutos si persiste compromiso respiratorio o hipotensión, y el shock anafiláctico tiene gran vasodilatación/extravasación que responde a bolos de SF 0,9% 20 mL/kg.'
            },
            {
              text: 'No se puede repetir la adrenalina hasta pasados 30 minutos',
              correct: false,
              delta: -25,
              feedback: 'Falso: el intervalo de repetición en anafilaxia refractaria es de 5 a 15 minutos.'
            },
            {
              text: 'Cambiar ahora a Prednisona VO y esperar 1 hora',
              correct: false,
              delta: -25,
              feedback: 'No trata el shock distributivo agudo.'
            },
            {
              text: 'Administrar Furosemida para reducir el angioedema labial',
              correct: false,
              delta: -30,
              feedback: 'Peligroso: empeora la hipovolemia relativa del shock anafiláctico.'
            }
          ]
        },
        {
          stageLabel: 'Paso 3/4 · Terapia Coadyuvante de 2ª Línea (26 kg)',
          vitals: { fc: '126 lpm', fr: '24 rpm', sat: '98% O₂', pa: '102/64', temp: '36,7 °C', llene: '2 s' },
          alerts: [],
          tep: {
            A: { status: 'ok', text: 'Alerta y tranquilo' },
            R: { status: 'warn', text: 'Sibilancias espiratorias leves' },
            C: { status: 'ok', text: 'Normotenso, prurito cutáneo' },
            impression: 'Shock resuelto · Síntomas residuales leves'
          },
          narrative: 'Tras la 2ª Adrenalina IM y el bolo de 520 mL SF 0,9%, la PA sube a 102/64 mmHg y desaparece el estridor, quedando sibilancias leves y prurito con ronchas.',
          prompt: '¿Qué fármacos coadyuvantes de 2ª línea tienen real utilidad ahora (26 kg)?',
          options: [
            {
              text: 'Salbutamol inhalado/nebulizado para el broncoespasmo residual + Antihistamínico H1 (Cetirizina VO o Clorfenamina 0,1 mg/kg = 2,6 mg EV) para alivio de prurito/urticaria (corticoides son opcionales/ya no obligatorios de rutina)',
              correct: true,
              delta: 10,
              feedback: 'Actualización WAO/EAACI/UC: SABA trata broncoespasmo refractario a adrenalina; anti-H1 alivia síntomas cutáneos; las guías recientes señalan que los corticoides NO tienen evidencia sólida de prevenir reacciones bifásicas (solo usar si asma asociada o criterio local).'
            },
            {
              text: 'Mantener 3ª dosis de Adrenalina IM aunque ya esté normotenso y sin estridor',
              correct: false,
              delta: -15,
              feedback: 'Sin síntomas cardiovasculares ni obstrucción de vía aérea superior activos, no se requiere otra adrenalina (SABA cubre sibilancias leves residuales).'
            },
            {
              text: 'Administrar Hidrocortisona como sustituto de toda vigilancia posterior',
              correct: false,
              delta: -20,
              feedback: 'Los corticoides no eliminan el riesgo de reacción bifásica ni sustituyen el período de observación.'
            },
            {
              text: 'Indicar AINEs (Ibuprofeno) para disminuir el edema labial',
              correct: false,
              delta: -20,
              feedback: 'Los AINEs pueden ser cofactores agravantes de anafilaxia/degranulación mastocitaria.'
            }
          ]
        },
        {
          stageLabel: 'Paso 4/4 · Observación Bifásica y Alta Segura',
          vitals: { fc: '98 lpm', fr: '20 rpm', sat: '99% amb', pa: '104/66', temp: '36,7 °C', llene: '1,5 s' },
          alerts: [],
          tep: {
            A: { status: 'ok', text: 'Asintomático completo' },
            R: { status: 'ok', text: 'Pulmón limpio' },
            C: { status: 'ok', text: 'Normal' },
            impression: 'Recuperado · Riesgo de reacción bifásica'
          },
          narrative: 'A la hora el niño se encuentra completamente asintomático y sus padres piden retirarse pronto a casa.',
          prompt: 'Considerando que requirió 2 dosis de Adrenalina IM, ¿qué tiempo de observación e indicaciones al alta son obligatorias?',
          options: [
            {
              text: 'Observación hospitalaria ≥6 horas (hasta 8–12 h por haber sido grave y requerir ≥2 dosis de Adrenalina: mayor riesgo de reacción bifásica) + receta de autoinyector de Adrenalina (0,15 mg para 15–30 kg) + plan de acción escrito + derivación a Alergología/Inmunología',
              correct: true,
              delta: 10,
              feedback: '¡Alta de libro! Requerir ≥2 dosis de adrenalina es el predictor más fuerte de reacción bifásica (4–12 h). Todo paciente con anafilaxia debe egresar con prescripción y entrenamiento en autoinyector (0,15 mg si 15–30 kg; 0,3 mg si ≥30 kg) y plan de acción.'
            },
            {
              text: 'Alta inmediata a la 1 hora con Cetirizina por 3 días sin autoinyector',
              correct: false,
              delta: -25,
              feedback: 'Doble error crítico: riesgo de reacción bifásica letal en domicilio y sin protección ante nueva exposición accidental.'
            },
            {
              text: 'Prescribir autoinyector de 0,3 mg para un niño de 12 kg y no educar a la familia',
              correct: false,
              delta: -15,
              feedback: 'Para 15–30 kg la dosis estándar de autoinyector es 0,15 mg (en ≥30 kg se indica 0,3 mg), siempre con demostración práctica a familia y colegio.'
            },
            {
              text: 'Hospitalizar en UCI por 5 días en todo episodio de anafilaxia resuelto',
              correct: false,
              delta: -15,
              feedback: 'Sin síntomas refractarios ni requerimiento de infusión EV continua, tras 6–12 h asintomático puede egresar con plan de acción y autoinyector.'
            }
          ]
        }
      ],
      summary: {
        pearls: [
          'Criterios anafilaxia: compromiso rápido ≥2 sistemas (piel + resp / CV / GI) O hipotensión aislada tras alérgeno conocido.',
          'Único fármaco 1ª línea: Adrenalina IM 1:1.000 a 0,01 mg/kg (máx 0,3 mg niño / 0,5 mg adulto) en cara anterolateral del muslo.',
          'Repetir cada 5–15 min si persiste; posición supina con piernas elevadas + bolos SF 0,9% 20 mL/kg.',
          'Observar 4–6 h (6–12 h si severa o ≥2 dosis por reacción bifásica) + autoinyector (0,15 mg en 15–30 kg; 0,3 mg en ≥30 kg) + derivar.'
        ],
        ucVsEunacom: {
          uc: 'WAO / EAACI / Manual Ped UC: Adrenalina IM inmediata en muslo; corticoides ya NO se recomiendan de rutina para prevenir bifásica; observación ampliada (≥6–12 h) si ≥2 dosis; plan de acción + autoinyector.',
          eunacom: 'Pregunta fija EUNACOM: ante cualquier cuadro anafiláctico, la primera conducta SIEMPRE es Adrenalina IM en muslo (jamás Clorfenamina ni Hidrocortisona primero).'
        }
      }
    }
  ];

  // =========================================================================
  // LÓGICA DE FILTROS Y NAVEGACIÓN
  // =========================================================================
  function getFilteredCases(prog) {
    return TURNO_CASES.filter(c => {
      if (state.catFilter !== 'all' && c.cat !== state.catFilter) return false;
      const st = prog.turno[c.id];
      if (state.statusFilter === 'pending' && st) return false;
      if (state.statusFilter === 'passed' && (!st || !st.passed)) return false;
      if (state.statusFilter === 'retry' && (!st || st.perfect)) return false;
      return true;
    });
  }

  function startCase(caseId) {
    state.activeCaseId = caseId;
    state.stepIdx = 0;
    state.answers = {};
    state.stability = 80;
    state.finished = false;
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function getActiveCase() {
    return TURNO_CASES.find(c => c.id === state.activeCaseId) || null;
  }

  // =========================================================================
  // RENDERIZADO: LISTA DE CASOS (TABLERO DE GUARDIA)
  // =========================================================================
  function renderList(prog) {
    const total = TURNO_CASES.length;
    const completed = TURNO_CASES.filter(c => prog.turno[c.id] && prog.turno[c.id].passed).length;
    const perfect = TURNO_CASES.filter(c => prog.turno[c.id] && prog.turno[c.id].perfect).length;
    const pct = Math.round((completed / total) * 100);
    const filtered = getFilteredCases(prog);
    const pendingCases = TURNO_CASES.filter(c => !prog.turno[c.id] || !prog.turno[c.id].passed);

    const cats = [
      { id: 'all', lbl: `🏥 Todos (${total})` },
      { id: 'respiratorio', lbl: '🫁 Respiratorio (4)' },
      { id: 'fluidos', lbl: '💧 Fluidos/ELP (3)' },
      { id: 'infeccioso', lbl: '🦠 Infeccioso (3)' },
      { id: 'neuro_meta', lbl: '⚡ Neuro/Meta (2)' },
      { id: 'critico', lbl: '🚨 Crítico/Qx (3)' }
    ];

    const listHtml = filtered.length
      ? filtered.map(c => {
          const st = prog.turno[c.id];
          let badge = '<span class="badge badge-muted">⚪ Pendiente</span>';
          if (st) {
            if (st.perfect) badge = `<span class="badge badge-ok">🏆 ${st.bestScore}/${st.maxSteps || 4} Perfecto</span>`;
            else if (st.passed) badge = `<span class="badge badge-pri">✅ ${st.bestScore}/${st.maxSteps || 4} Aprobado</span>`;
            else badge = `<span class="badge badge-err">⚠️ ${st.lastScore}/${st.maxSteps || 4} Repasar</span>`;
          }
          return `
            <div class="card turno-case-card">
              <div class="row-between">
                <div class="card-badges">
                  <span class="code-tag">${esc(c.id)}</span>
                  <span class="badge badge-muted">${c.catLabel}</span>
                </div>
                ${badge}
              </div>
              <div class="card-title" style="margin-top:6px;">${esc(c.title)}</div>
              <div class="txt-xs txt-muted">${esc(c.subtitle)}</div>
              <div class="row-between" style="margin-top:8px;padding-top:8px;border-top:1px solid var(--card-border);">
                <span class="txt-xs mono txt-muted">👶 ${esc(c.patient.age)} · ⚖️ ${c.patient.weightKg} kg · 4 etapas</span>
                <button type="button" class="btn-primary btn-sm" data-start-case="${esc(c.id)}">${st ? '🔁 Rejugar' : '▶ Iniciar Turno'}</button>
              </div>
            </div>
          `;
        }).join('')
      : '<div class="empty">No hay casos de turno con este filtro.</div>';

    return `
      <div class="card stack-sm">
        <div class="row-between">
          <div>
            <div class="sec-title" style="margin:0;">🏥 Modo Turno Pediátrico UC</div>
            <div class="txt-xs txt-muted">15 escenarios críticos ramificados (4 decisiones secuenciales c/u: Triaje → Estudio → Dosis por peso → Descompensación/Destino).</div>
          </div>
          <span class="badge badge-ok">${completed}/${total} aprob.</span>
        </div>
        <div>
          <div class="row-between txt-xs txt-muted" style="margin-bottom:4px;">
            <span>🏆 ${perfect} guardias impecables (4/4) · ✅ ${completed} estabilizados (≥3/4)</span>
            <span class="fw-bold">${pct}%</span>
          </div>
          <div class="pbar"><div class="pbar-fill" style="width:${pct}%"></div></div>
        </div>
        <div class="row-between" style="margin-top:2px;">
          <button type="button" id="btnRandomTurno" class="btn-primary btn-sm">🎲 ${pendingCases.length ? `Turno aleatorio pendiente (${pendingCases.length})` : 'Turno aleatorio (todos)'}</button>
          <select id="turnoStatusSel" style="width:auto;padding:4px 8px;font-size:12px;">
            <option value="all" ${state.statusFilter === 'all' ? 'selected' : ''}>Todos los estados</option>
            <option value="pending" ${state.statusFilter === 'pending' ? 'selected' : ''}>⚪ Pendientes</option>
            <option value="passed" ${state.statusFilter === 'passed' ? 'selected' : ''}>✅ Aprobados</option>
            <option value="retry" ${state.statusFilter === 'retry' ? 'selected' : ''}>⚠️ Por perfeccionar</option>
          </select>
        </div>
      </div>

      <div class="chip-strip" style="margin-bottom:2px;">
        ${cats.map(cat => `<button type="button" class="chip ${state.catFilter === cat.id ? 'active' : ''}" data-tcat="${cat.id}">${cat.lbl}</button>`).join('')}
      </div>

      <div class="stack-sm">${listHtml}</div>
    `;
  }

  // =========================================================================
  // RENDERIZADO: MONITOR UCI + TEP + PASO ACTIVO
  // =========================================================================
  function renderMonitor(c, step) {
    const alerts = new Set(step.alerts || []);
    const stab = Math.max(0, Math.min(100, state.stability));
    const stabTone = stab >= 70 ? 'ok' : (stab >= 45 ? 'warn' : 'err');
    const stabLabel = stab >= 70 ? 'Estable / En control' : (stab >= 45 ? 'Inestable — vigilar' : 'Crítico — riesgo vital');

    const vTiles = [
      { k: 'fc', lbl: 'FC', val: step.vitals.fc },
      { k: 'fr', lbl: 'FR', val: step.vitals.fr },
      { k: 'sat', lbl: 'SatO₂', val: step.vitals.sat },
      { k: 'pa', lbl: 'PA', val: step.vitals.pa },
      { k: 'temp', lbl: 'T°', val: step.vitals.temp },
      { k: 'llene', lbl: 'Llene', val: step.vitals.llene }
    ];

    const tepChip = (letter, title, obj) => `
      <div class="tep-chip tep-${obj.status}">
        <div class="tep-head"><span class="tep-letter">${letter}</span> ${title}</div>
        <div class="tep-txt">${esc(obj.text)}</div>
      </div>
    `;

    return `
      <div class="turno-monitor stack-sm">
        <div class="row-between">
          <div>
            <div class="turno-mon-title">${esc(c.id)} · ${esc(c.title)}</div>
            <div class="turno-mon-sub">👶 ${esc(c.patient.age)} · ⚖️ <strong>${c.patient.weightKg} kg</strong> · ${esc(c.patient.setting)}</div>
          </div>
          <button type="button" id="btnExitTurno" class="btn-sm turno-exit-btn">✕ Salir</button>
        </div>

        <div class="vital-grid">
          ${vTiles.map(v => `
            <div class="vital-tile ${alerts.has(v.k) ? 'vital-alert' : ''}">
              <div class="vital-lbl">${v.lbl}</div>
              <div class="vital-val mono">${esc(v.val)}</div>
            </div>
          `).join('')}
        </div>

        <div class="tep-wrap">
          <div class="row-between" style="margin-bottom:5px;">
            <span class="txt-xs fw-bold" style="color:#cbd5e1;">🔺 Triángulo de Evaluación Pediátrica (TEP)</span>
            <span class="turno-imp-badge">${esc(step.tep.impression)}</span>
          </div>
          <div class="tep-grid">
            ${tepChip('A', 'Apariencia', step.tep.A)}
            ${tepChip('R', 'Respiración', step.tep.R)}
            ${tepChip('C', 'Circulación', step.tep.C)}
          </div>
        </div>

        <div>
          <div class="row-between txt-xs" style="margin-bottom:4px;color:#cbd5e1;">
            <span>❤️ Estabilidad del paciente: <strong>${stab}%</strong> (${stabLabel})</span>
            <span class="mono">Etapa ${state.stepIdx + 1}/${c.steps.length}</span>
          </div>
          <div class="turno-stab-bar">
            <div class="turno-stab-fill stab-${stabTone}" style="width:${stab}%"></div>
          </div>
        </div>
      </div>
    `;
  }

  function renderStepRunner(c) {
    const step = c.steps[state.stepIdx];
    const chosen = state.answers[state.stepIdx];
    const answered = chosen !== undefined;
    const chosenOpt = answered ? step.options[chosen] : null;
    const correctIdx = step.options.findIndex(o => o.correct);

    const optsHtml = step.options.map((o, idx) => {
      let cls = 'quiz-opt';
      if (answered) {
        if (o.correct) cls += ' opt-correct';
        else if (idx === chosen) cls += ' opt-wrong';
        else cls += ' opt-dim';
      }
      return `<button type="button" class="${cls}" data-topt="${idx}" ${answered ? 'disabled' : ''}>
        <strong class="mono">${String.fromCharCode(65 + idx)})</strong> ${esc(o.text)}
      </button>`;
    }).join('');

    let fbHtml = '';
    if (answered) {
      const isOk = !!chosenOpt.correct;
      const otherExplains = step.options
        .map((o, idx) => ({ o, idx }))
        .filter(x => x.idx !== chosen && (!isOk ? x.idx === correctIdx : !x.o.correct));

      fbHtml = `
        <div class="box-tint ${isOk ? 'tint-ok' : 'tint-err'} stack-sm">
          <div class="row-between">
            <strong>${isOk ? '✓ Conducta óptima de guardia' : '✗ Riesgo clínico — revisa el razonamiento'}</strong>
            <span class="badge ${isOk ? 'badge-ok' : 'badge-err'} mono">${chosenOpt.delta >= 0 ? '+' : ''}${chosenOpt.delta}% estabilidad</span>
          </div>
          <div class="txt-sm">${esc(chosenOpt.feedback)}</div>
          ${!isOk && correctIdx >= 0 ? `
            <div class="subcard txt-xs">
              <div class="txt-ok fw-bold">✓ Por qué corresponde ${String.fromCharCode(65 + correctIdx)}:</div>
              <div style="margin-top:3px;">${esc(step.options[correctIdx].feedback)}</div>
            </div>
          ` : ''}
          ${isOk && otherExplains.length ? `
            <details class="turno-details">
              <summary class="txt-xs fw-bold txt-muted" style="cursor:pointer;">🔍 Por qué descartar las otras alternativas</summary>
              <ul class="visual-list" style="margin-top:6px;">
                ${otherExplains.map(x => `<li><strong>${String.fromCharCode(65 + x.idx)}):</strong> ${esc(x.o.feedback)}</li>`).join('')}
              </ul>
            </details>
          ` : ''}
        </div>
        <div class="row-between">
          <span class="txt-xs txt-muted">${state.stepIdx < c.steps.length - 1 ? 'Avanza a la siguiente evolución del caso' : 'Revisa la epicrisis y contraste UC vs EUNACOM'}</span>
          <button type="button" id="btnNextStep" class="btn-primary">
            ${state.stepIdx < c.steps.length - 1 ? 'Siguiente etapa →' : '🏁 Ver Epicrisis del Turno'}
          </button>
        </div>
      `;
    }

    return `
      ${renderMonitor(c, step)}

      <div class="card stack-sm">
        <div class="row-between">
          <span class="badge badge-pri">${esc(step.stageLabel)}</span>
          <span class="txt-xs mono txt-muted">Peso: ${c.patient.weightKg} kg</span>
        </div>
        <div class="txt-sm" style="line-height:1.52;">${esc(step.narrative)}</div>
        <div class="box-tint tint-pri txt-sm fw-bold">${esc(step.prompt)}</div>
        <div class="stack-sm">${optsHtml}</div>
        ${fbHtml}
      </div>
    `;
  }

  // =========================================================================
  // RENDERIZADO: EPICRISIS FINAL DEL TURNO
  // =========================================================================
  function renderSummary(c, prog) {
    const total = c.steps.length;
    let right = 0;
    const stepReview = c.steps.map((st, idx) => {
      const ch = state.answers[idx];
      const ok = ch !== undefined && !!st.options[ch]?.correct;
      if (ok) right++;
      const cor = st.options.find(o => o.correct);
      return { idx, label: st.stageLabel, ok, chosenText: ch !== undefined ? st.options[ch].text : '—', correctText: cor ? cor.text : '—' };
    });

    const stab = Math.max(0, Math.min(100, state.stability));
    const tone = right === total ? 'tint-ok' : (right >= 3 ? 'tint-pri' : 'tint-err');
    const verdict = right === total
      ? '🏆 Guardia Impecable (4/4)'
      : (right >= 3 ? '✅ Paciente Estabilizado (≥3/4)' : '⚠️ Reforzar Protocolo de Guardia');

    const nextPending = TURNO_CASES.find(x => x.id !== c.id && (!prog.turno[x.id] || !prog.turno[x.id].passed));

    return `
      <div class="box-tint ${tone} stack-sm">
        <div class="row-between">
          <div>
            <div class="sec-title" style="margin:0;">${verdict}</div>
            <div class="txt-xs txt-muted">${esc(c.id)} · ${esc(c.title)} (${esc(c.patient.age)}, ${c.patient.weightKg} kg)</div>
          </div>
          <div class="mono fw-bold" style="font-size:1.5rem;">${right}/${total}</div>
        </div>
        <div class="row-between txt-xs">
          <span>Estabilidad final del paciente: <strong>${stab}%</strong></span>
          ${fichaLinkBtn(c.fichaCode, 'Abrir Ficha ' + c.fichaCode)}
        </div>
      </div>

      <div class="card stack-sm">
        <div class="sec-title" style="margin:0;">💎 Perlas Clínicas de Guardia</div>
        <ul class="visual-list">
          ${c.summary.pearls.map(p => `<li>${esc(p)}</li>`).join('')}
        </ul>
      </div>

      <div class="grid-2">
        <div class="box-tint tint-pri stack-sm">
          <div class="fw-bold txt-pri txt-sm">🏥 Criterio UC (Manual Ped UC / PALS 2025)</div>
          <div class="txt-xs" style="line-height:1.5;">${esc(c.summary.ucVsEunacom.uc)}</div>
        </div>
        <div class="box-tint tint-ok stack-sm">
          <div class="fw-bold txt-ok txt-sm">🇨🇱 Criterio EUNACOM / MINSAL / GES</div>
          <div class="txt-xs" style="line-height:1.5;">${esc(c.summary.ucVsEunacom.eunacom)}</div>
        </div>
      </div>

      <div class="card stack-sm">
        <div class="sec-title" style="margin:0;">📋 Resumen de tus 4 Decisiones</div>
        <div class="stack-sm">
          ${stepReview.map(r => `
            <div class="subcard txt-xs">
              <div class="row-between">
                <span class="fw-bold">${esc(r.label)}</span>
                <span class="badge ${r.ok ? 'badge-ok' : 'badge-err'}">${r.ok ? '✓ Correcto' : '✗ Erróneo'}</span>
              </div>
              ${!r.ok ? `<div class="txt-err" style="margin-top:4px;"><strong>Elegiste:</strong> ${esc(r.chosenText)}</div>` : ''}
              <div class="txt-ok" style="margin-top:3px;"><strong>Conducta clave:</strong> ${esc(r.correctText)}</div>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="row-between" style="flex-wrap:wrap;gap:8px;">
        <button type="button" id="btnBackTurnoList">← Lista de 15 turnos</button>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" id="btnReplayCase">🔁 Repetir caso</button>
          ${nextPending ? `<button type="button" id="btnNextPendingCase" class="btn-primary" data-next-id="${esc(nextPending.id)}">▶ Siguiente pendiente (${esc(nextPending.id)})</button>` : ''}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // RENDER PRINCIPAL Y EVENTOS
  // =========================================================================
  function render() {
    if (!mountContainer) return;
    const prog = loadProg();
    const active = getActiveCase();

    if (!active) {
      mountContainer.innerHTML = renderList(prog);
      bindListEvents(prog);
    } else if (state.finished) {
      mountContainer.innerHTML = renderSummary(active, prog);
      bindSummaryEvents(active);
    } else {
      mountContainer.innerHTML = renderStepRunner(active);
      bindRunnerEvents(active);
    }
  }

  function bindListEvents(prog) {
    mountContainer.querySelectorAll('[data-tcat]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.catFilter = btn.dataset.tcat;
        render();
      });
    });
    const sel = document.getElementById('turnoStatusSel');
    if (sel) {
      sel.addEventListener('change', () => {
        state.statusFilter = sel.value;
        render();
      });
    }
    const rnd = document.getElementById('btnRandomTurno');
    if (rnd) {
      rnd.addEventListener('click', () => {
        const pending = TURNO_CASES.filter(c => !prog.turno[c.id] || !prog.turno[c.id].passed);
        const pool = pending.length ? pending : TURNO_CASES;
        const pick = pool[Math.floor(Math.random() * pool.length)];
        if (pick) startCase(pick.id);
      });
    }
    mountContainer.querySelectorAll('[data-start-case]').forEach(btn => {
      btn.addEventListener('click', () => startCase(btn.dataset.startCase));
    });
  }

  function bindRunnerEvents(c) {
    const exitBtn = document.getElementById('btnExitTurno');
    if (exitBtn) {
      exitBtn.addEventListener('click', () => {
        state.activeCaseId = null;
        state.finished = false;
        render();
      });
    }
    mountContainer.querySelectorAll('[data-topt]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (state.answers[state.stepIdx] !== undefined) return;
        const idx = parseInt(btn.dataset.topt, 10);
        const opt = c.steps[state.stepIdx].options[idx];
        state.answers[state.stepIdx] = idx;
        state.stability = Math.max(10, Math.min(100, state.stability + (opt.delta || 0)));
        render();
      });
    });
    const nxt = document.getElementById('btnNextStep');
    if (nxt) {
      nxt.addEventListener('click', () => {
        if (state.stepIdx < c.steps.length - 1) {
          state.stepIdx++;
          render();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
          let right = 0;
          c.steps.forEach((st, i) => {
            const ch = state.answers[i];
            if (ch !== undefined && st.options[ch] && st.options[ch].correct) right++;
          });
          state.finished = true;
          recordTurnoResult(c, right, c.steps.length, state.stability);
          render();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    }
  }

  function bindSummaryEvents(c) {
    const bBack = document.getElementById('btnBackTurnoList');
    if (bBack) bBack.addEventListener('click', () => { state.activeCaseId = null; state.finished = false; render(); });
    const bRep = document.getElementById('btnReplayCase');
    if (bRep) bRep.addEventListener('click', () => startCase(c.id));
    const bNxt = document.getElementById('btnNextPendingCase');
    if (bNxt) bNxt.addEventListener('click', () => startCase(bNxt.dataset.nextId));
  }

  window.EunacomModoTurno = {
    mount: function (container, sheets, opts) {
      mountContainer = container;
      sheetLookup = new Map();
      (sheets || []).forEach(s => { if (s.code && s.url) sheetLookup.set(s.code, s.url); });
      onProgressCb = (opts && typeof opts.onProgressChange === 'function') ? opts.onProgressChange : null;
      render();
    },
    getTotalCount: function () {
      return TURNO_CASES.length;
    }
  };
})();
