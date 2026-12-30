/* EUNACOM 2027 PWA — Guía Interactiva del Método de Estudio (Según Impacto + Post-Ficha + Rutina 90 min) */
(function () {
  'use strict';

  const IMPACT_GUIDE = {
    '6': {
      key: '6',
      badge: '🔴 Imp 6',
      title: 'Impacto 6 · Núcleo Duro',
      time: '25–30 min',
      tone: 'err',
      exige: 'Diagnóstico específico + Tratamiento completo + Seguimiento autónomo.',
      tabs: [
        { id: 'tab-1min', label: '⚡ 1-Minuto' },
        { id: 'tab-dx', label: '🔍 Clínica y Dx' },
        { id: 'tab-tx', label: '💊 Tratamiento' },
        { id: 'tab-decisor', label: '🧭 Decisor' },
        { id: 'tab-compare', label: '⚖️ UC vs EUNACOM' },
        { id: 'tab-quiz', label: '🎯 5 Casos' }
      ],
      study: 'Estudia TODO: cortes diagnósticos, dosis y fármacos de 1ª línea, contraindicaciones, criterios de gravedad/seguimiento, tabla UC vs EUNACOM y los 5 casos.',
      skip: 'No leas el manual completo de tapa a tapa cuando la ficha ya está destilada; invierte el tiempo en recuperar clozes y responder casos.',
      tip: 'Prioridad máxima EUNACOM v3: apunta a ≥ 85% de acierto en MiEUNACOM antes de marcar 🟢 Dominada.'
    },
    '5': {
      key: '5',
      badge: '🟠 Imp 5',
      title: 'Impacto 5 · Manejo Agudo',
      time: '20–25 min',
      tone: 'warn',
      exige: 'Diagnóstico específico + Estabilización/manejo completo o inicial + Derivar.',
      tabs: [
        { id: 'tab-1min', label: '⚡ 1-Minuto' },
        { id: 'tab-dx', label: '🔍 Clínica y Dx' },
        { id: 'tab-tx', label: '💊 Manejo Agudo' },
        { id: 'tab-decisor', label: '🧭 Decisor' },
        { id: 'tab-compare', label: '⚖️ UC vs EUNACOM' },
        { id: 'tab-quiz', label: '🎯 5 Casos' }
      ],
      study: 'Mismo foco que Imp 6 en diagnóstico rápido, manejo agudo de urgencia y criterios de gravedad/hospitalización + divergencias UC vs MINSAL/GES.',
      skip: 'Menos énfasis en seguimiento crónico ambulatorio o protocolos de subespecialista a largo plazo.',
      tip: 'Prueba al menos 2 escenarios extremos en [🧭 Decisor] (leve vs grave/inestable) para automatizar la conducta.'
    },
    '4': {
      key: '4',
      badge: '🔵 Imp 4',
      title: 'Impacto 4 · Estabilizar y Derivar',
      time: '12–15 min',
      tone: 'pri',
      exige: 'Diagnóstico específico + Manejo inicial (primeras 2 h) + Derivar.',
      tabs: [
        { id: 'tab-1min', label: '⚡ 1-Minuto' },
        { id: 'tab-dx', label: '🔍 Reconocimiento y Ex. Iniciales' },
        { id: 'tab-tx', label: '💊 Primeras 2 h' },
        { id: 'tab-compare', label: '⚖️ UC vs EUNACOM' },
        { id: 'tab-quiz', label: '🎯 5 Casos' }
      ],
      study: 'Domina el reconocimiento clínico, los exámenes iniciales clave, la estabilización de las primeras 2 horas y el criterio exacto de derivación/hospitalización.',
      skip: 'NO memorices esquemas complejos de subespecialista, quimioterapia ni manejo crónico terciario.',
      tip: 'Pregúntate siempre: "¿Qué hago en los primeros 30–120 min en urgencia/APS antes de trasladar?"'
    },
    '3': {
      key: '3',
      badge: '🟢 Imp 3',
      title: 'Impacto 3 · Sospecha y Alarma',
      time: '6–10 min',
      tone: 'ok',
      exige: 'Sospecha clínica + Primera medida segura + Derivar.',
      tabs: [
        { id: 'tab-1min', label: '⚡ 1-Minuto' },
        { id: 'tab-compare', label: '⚖️ UC vs EUNACOM' },
        { id: 'tab-quiz', label: '🎯 5 Casos' }
      ],
      study: 'Solo [⚡ 1-Minuto] con clozes, banderas rojas (qué NO hacer / cuándo sospechar), [⚖️ UC vs EUNACOM] y los [🎯 5 Casos].',
      skip: 'Cero tiempo en fisiopatología fina ni protocolos de subespecialidad. Si te toma >10 min, estás sobrestudiando.',
      tip: 'Excepciones rentables en Pediatría (dale 12–15 min): Kawasaki, PSH, Leucemia, Wilms vs Neuroblastoma, TPSV y TEA.'
    },
    'proc': {
      key: 'proc',
      badge: '🛠️ Proc',
      title: 'Procedimiento EUNACOM',
      time: '12–15 min',
      tone: 'pri',
      exige: 'Realizar de forma segura (indicaciones, técnica, contraindicaciones y complicaciones).',
      tabs: [
        { id: 'tab-1min', label: '⚡ 1-Minuto' },
        { id: 'tab-decisor', label: '🧭 Paso a Paso' },
        { id: 'tab-tx', label: '💊 Técnica y Compl.' },
        { id: 'tab-compare', label: '⚖️ UC vs EUNACOM' },
        { id: 'tab-quiz', label: '🎯 5 Casos' }
      ],
      study: 'Domina cuándo indicarlo, contraindicaciones absolutas, secuencia paso a paso (materiales/sitio anatómico/dosis) y manejo inmediato de complicaciones.',
      skip: 'No te quedes solo en teoría: visualiza los pasos en orden y ancla el procedimiento a un paciente o turno real.',
      tip: 'En turnos UC y ECOE, los pasos de seguridad (asepsia, vía aérea, consentimiento, verificación) valen tanto como la técnica.'
    }
  };

  const FOUR_STEPS = [
    { n: '1', name: 'Pre-activación', time: '4–5 min', desc: 'Abre [⚡ 1-Minuto] con Modo Repaso Activo (clozes ocultos) e intenta recordar cada dato antes de destaparlo (o haz 5 preg previas en MiEUNACOM).' },
    { n: '2', name: 'Lectura quirúrgica', time: '8–10 min', desc: 'Recorre SOLO las pestañas de tu Nivel de Impacto. Pon lupa en [⚖️ UC vs EUNACOM] y prueba 2 escenarios en [🧭 Decisor].' },
    { n: '3', name: 'Testeo inmediato', time: '8–10 min', desc: 'Resuelve los 5 casos de [🎯 Casos] y luego 8–15 preguntas del tema en MiEUNACOM (Modo Tutor de lunes a viernes).' },
    { n: '4', name: 'Cierre y SRS', time: '2–3 min', desc: 'Marca tu semáforo en la PWA del PC (+3d / +10d / +30d) y anota máx. 2–3 errores de alto valor en 1 línea en Inbox_Hospital.' }
  ];

  const ERROR_TAGS = [
    { tag: 'LAGUNA', color: 'err', what: 'No conocías el corte, criterio o 1ª línea.', fix: 'Repasar [1-Minuto]/[Tx] y marcar 🟡 Repasar (+3d).' },
    { tag: 'CRITERIO_UC_EUNACOM', color: 'warn', what: 'Respondiste modo HCUCC/subespecialista en vez de APS/MINSAL/GES.', fix: 'Grabar la fila exacta en [⚖️ UC vs EUNACOM].' },
    { tag: 'CONFUNDI_DX', color: 'pri', what: 'Mezclaste dos cuadros parecidos (ej. Bronquiolitis vs Coqueluche).', fix: 'Anotar perla de 3 discriminadores: edad + clínica + examen.' },
    { tag: 'LECTURA', color: 'muted', what: 'Saltaste edad, "EXCEPTO", "primera medida" o signos vitales.', fix: 'Leer primero la pregunta final; subrayar edad + estabilidad.' }
  ];

  let state = {
    open: false,
    tab: 'impact', // impact | after | routine
    impact: '6',
    context: null, // { code, title, impact, exigencia, insideSheet }
    checks: {}
  };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function normalizeImpactKey(val) {
    if (val === 6 || val === '6') return '6';
    if (val === 5 || val === '5') return '5';
    if (val === 4 || val === '4') return '4';
    if (val === 3 || val === '3') return '3';
    if (val === 0 || val === '0' || String(val || '').toLowerCase().indexOf('proc') !== -1) return 'proc';
    return '6';
  }

  function injectStyles() {
    if (document.getElementById('eunacom-metodo-style')) return;
    const st = document.createElement('style');
    st.id = 'eunacom-metodo-style';
    st.textContent = `
      .em-backdrop {
        position: fixed; inset: 0; z-index: 9999;
        background: rgba(15, 23, 42, 0.62);
        backdrop-filter: blur(3px); -webkit-backdrop-filter: blur(3px);
        display: flex; align-items: flex-end; justify-content: center;
        padding: 0;
        animation: emFadeIn 0.14s ease-out;
      }
      @media (min-width: 640px) {
        .em-backdrop { align-items: center; padding: 18px; }
      }
      @keyframes emFadeIn { from { opacity: 0; } to { opacity: 1; } }
      .em-modal {
        width: 100%; max-width: 680px; max-height: 90vh;
        background: var(--bg, #f8fafc); color: var(--fg, #0f172a);
        border: 1px solid var(--border, #cbd5e1);
        border-radius: 18px 18px 0 0;
        box-shadow: 0 20px 50px rgba(0,0,0,0.32);
        display: flex; flex-direction: column; overflow: hidden;
        font-family: var(--font-sans, system-ui, -apple-system, sans-serif);
        font-size: 13.5px; line-height: 1.45;
      }
      @media (min-width: 640px) {
        .em-modal { border-radius: 18px; max-height: 86vh; }
      }
      .em-head {
        background: var(--card, #ffffff);
        border-bottom: 1px solid var(--border, #cbd5e1);
        padding: 12px 14px 10px;
        flex-shrink: 0;
      }
      .em-head-top {
        display: flex; align-items: center; justify-content: space-between; gap: 10px;
      }
      .em-title { font-size: 15.5px; font-weight: 800; margin: 0; letter-spacing: -0.01em; }
      .em-sub { font-size: 11.5px; color: var(--muted, #475569); margin-top: 2px; }
      .em-close {
        width: 30px; height: 30px; padding: 0; border-radius: 999px;
        display: inline-flex; align-items: center; justify-content: center;
        font-size: 14px; font-weight: 700; flex-shrink: 0;
        background: var(--bg, #f8fafc); color: var(--fg, #0f172a);
        border: 1px solid var(--border, #cbd5e1); cursor: pointer;
      }
      .em-ctx {
        margin-top: 8px; padding: 7px 10px; border-radius: 10px;
        background: var(--tint-primary-bg, rgba(37,99,235,0.09));
        border: 1px solid var(--tint-primary-bd, rgba(37,99,235,0.32));
        display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px;
        font-size: 12px;
      }
      .em-tabs {
        display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px;
        margin-top: 10px; padding: 3px; border-radius: 11px;
        background: var(--bg, #f8fafc); border: 1px solid var(--border, #cbd5e1);
      }
      .em-tab {
        border: none; background: transparent; color: var(--muted, #475569);
        padding: 6px 6px; border-radius: 8px; font-size: 11.8px; font-weight: 700;
        cursor: pointer; text-align: center; white-space: nowrap;
      }
      .em-tab.active {
        background: var(--primary, #2563eb); color: var(--primary-fg, #ffffff);
      }
      .em-body {
        padding: 12px 14px calc(18px + env(safe-area-inset-bottom, 0px));
        overflow-y: auto; -webkit-overflow-scrolling: touch;
        display: flex; flex-direction: column; gap: 11px;
      }
      .em-imp-strip {
        display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; padding-bottom: 2px;
      }
      .em-imp-strip::-webkit-scrollbar { display: none; }
      .em-imp-btn {
        white-space: nowrap; padding: 6px 10px; border-radius: 999px;
        font-size: 12px; font-weight: 700; cursor: pointer;
        border: 1px solid var(--border, #cbd5e1);
        background: var(--card, #ffffff); color: var(--muted, #475569);
      }
      .em-imp-btn.active.t-err { background: var(--error, #dc2626); border-color: var(--error, #dc2626); color: #fff; }
      .em-imp-btn.active.t-warn { background: var(--warning, #b45309); border-color: var(--warning, #b45309); color: #fff; }
      .em-imp-btn.active.t-pri { background: var(--primary, #2563eb); border-color: var(--primary, #2563eb); color: #fff; }
      .em-imp-btn.active.t-ok { background: var(--success, #15803d); border-color: var(--success, #15803d); color: #fff; }

      .em-card {
        background: var(--card, #ffffff); border: 1px solid var(--border, #cbd5e1);
        border-radius: 13px; padding: 11px 13px;
        display: flex; flex-direction: column; gap: 8px;
      }
      .em-tint-err { background: var(--tint-error-bg, rgba(220,38,38,0.09)); border-color: var(--tint-error-bd, rgba(220,38,38,0.34)); }
      .em-tint-warn { background: var(--tint-warning-bg, rgba(180,83,9,0.10)); border-color: var(--tint-warning-bd, rgba(180,83,9,0.36)); }
      .em-tint-pri { background: var(--tint-primary-bg, rgba(37,99,235,0.09)); border-color: var(--tint-primary-bd, rgba(37,99,235,0.32)); }
      .em-tint-ok { background: var(--tint-success-bg, rgba(21,128,61,0.09)); border-color: var(--tint-success-bd, rgba(21,128,61,0.34)); }

      .em-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px; }
      .em-sec-ttl { font-size: 13.5px; font-weight: 800; margin: 0; }
      .em-pill {
        display: inline-flex; align-items: center; gap: 4px;
        font-size: 11px; font-weight: 800; padding: 2px 8px; border-radius: 999px;
        border: 1px solid var(--border, #cbd5e1); background: var(--bg, #f8fafc);
      }
      .em-jump-chips { display: flex; flex-wrap: wrap; gap: 5px; }
      .em-jump-chip {
        display: inline-flex; align-items: center; gap: 3px;
        padding: 4px 9px; border-radius: 8px; font-size: 11.8px; font-weight: 700;
        border: 1px solid var(--tint-primary-bd, rgba(37,99,235,0.35));
        background: var(--card, #ffffff); color: var(--primary, #2563eb);
      }
      button.em-jump-chip { cursor: pointer; }
      button.em-jump-chip:hover { background: var(--tint-primary-bg, rgba(37,99,235,0.12)); }

      .em-step {
        display: flex; gap: 9px; align-items: flex-start;
        padding: 8px 10px; border-radius: 10px;
        background: var(--bg, #f8fafc); border: 1px solid var(--card-border, #e2e8f0);
      }
      .em-step-num {
        width: 22px; height: 22px; border-radius: 999px; flex-shrink: 0;
        background: var(--primary, #2563eb); color: #fff;
        font-size: 11.5px; font-weight: 800;
        display: inline-flex; align-items: center; justify-content: center;
        margin-top: 1px;
      }
      .em-check {
        display: flex; align-items: flex-start; gap: 8px;
        padding: 8px 10px; border-radius: 10px;
        background: var(--bg, #f8fafc); border: 1px solid var(--card-border, #e2e8f0);
        cursor: pointer; font-size: 12.8px;
      }
      .em-check input {
        margin-top: 2px; width: 16px; height: 16px; flex-shrink: 0;
        accent-color: var(--primary, #2563eb);
      }
      .em-check.done {
        opacity: 0.72;
        background: var(--tint-success-bg, rgba(21,128,61,0.08));
        border-color: var(--tint-success-bd, rgba(21,128,61,0.3));
      }
      .em-grid-2 { display: grid; gap: 8px; grid-template-columns: 1fr; }
      @media (min-width: 540px) { .em-grid-2 { grid-template-columns: repeat(2, 1fr); } }
      .em-mini {
        padding: 8px 10px; border-radius: 10px;
        background: var(--bg, #f8fafc); border: 1px solid var(--card-border, #e2e8f0);
        font-size: 12.2px;
      }
      .em-btn-pri {
        background: var(--primary, #2563eb); color: #fff;
        border: 1px solid var(--primary, #2563eb);
        border-radius: 9px; padding: 7px 11px; font-size: 12.2px; font-weight: 700; cursor: pointer;
      }
      .em-btn-sec {
        background: var(--card, #ffffff); color: var(--fg, #0f172a);
        border: 1px solid var(--border, #cbd5e1);
        border-radius: 9px; padding: 6px 10px; font-size: 12px; font-weight: 700; cursor: pointer;
      }
      .em-btn-sec:hover { border-color: var(--primary, #2563eb); }
      .em-muted { color: var(--muted, #475569); font-size: 12px; }
      .em-mono { font-family: var(--font-mono, ui-monospace, monospace); }
      .em-tbl { width: 100%; border-collapse: collapse; font-size: 12px; }
      .em-tbl th, .em-tbl td {
        padding: 6px 7px; border-bottom: 1px solid var(--card-border, #e2e8f0);
        text-align: left; vertical-align: top;
      }
      .em-tbl th { color: var(--muted, #475569); font-weight: 700; border-bottom-color: var(--border, #cbd5e1); }
    `;
    document.head.appendChild(st);
  }

  function copyQuick(txt, msg) {
    const done = () => {
      const t = document.getElementById('toast');
      if (t) {
        t.textContent = msg;
        t.classList.add('show');
        setTimeout(() => t.classList.remove('show'), 2100);
      } else {
        const b = document.getElementById('emCopyFeedback');
        if (b) {
          b.textContent = msg;
          setTimeout(() => { if (b) b.textContent = ''; }, 2400);
        }
      }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(done).catch(() => fallbackCopy(txt, done));
    } else {
      fallbackCopy(txt, done);
    }
  }

  function fallbackCopy(txt, cb) {
    const ta = document.createElement('textarea');
    ta.value = txt;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
    cb();
  }

  function jumpToSheetTab(tabId, enableRecall) {
    const btn = document.querySelector('.tab-btn[data-tab="' + tabId + '"]');
    if (btn) btn.click();
    if (enableRecall) {
      const rBtn = document.getElementById('btnRecall');
      if (rBtn && !document.body.classList.contains('recall-mode')) {
        rBtn.click();
      }
    }
    close();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderImpactTab() {
    const g = IMPACT_GUIDE[state.impact] || IMPACT_GUIDE['6'];
    const inside = !!(state.context && state.context.insideSheet);
    const impOrder = ['6', '5', '4', '3', 'proc'];

    const stripHtml = `
      <div class="em-imp-strip" role="tablist" aria-label="Nivel de impacto EUNACOM">
        ${impOrder.map(k => {
          const item = IMPACT_GUIDE[k];
          const active = k === g.key ? `active t-${item.tone}` : '';
          return `<button type="button" class="em-imp-btn ${active}" data-em-imp="${k}">${item.badge} · ${item.time}</button>`;
        }).join('')}
      </div>
    `;

    const tabsHtml = g.tabs.map(t => {
      if (inside) {
        return `<button type="button" class="em-jump-chip" data-em-jump="${t.id}">${t.label} ↗</button>`;
      }
      return `<span class="em-jump-chip">${t.label}</span>`;
    }).join('');

    const quickActionHtml = inside ? `
      <div class="em-row" style="margin-top:2px;">
        <button type="button" class="em-btn-pri" id="emStartStep1">👁️ Iniciar Paso 1 (1-Min + Repaso Activo)</button>
        <button type="button" class="em-btn-sec" data-em-jump="tab-quiz">🎯 Ir a los 5 Casos</button>
      </div>
    ` : '';

    return `
      ${stripHtml}

      <div class="em-card em-tint-${g.tone}">
        <div class="em-row">
          <div class="em-sec-ttl">${g.badge} — ${esc(g.title)}</div>
          <span class="em-pill">⏱️ Tope: ${esc(g.time)}</span>
        </div>
        <div><strong>Qué exige EUNACOM v3:</strong> ${esc(g.exige)}</div>
        <div>
          <div class="em-muted" style="font-weight:700;margin-bottom:5px;">
            ${inside ? 'Pestañas clave para este nivel (toca para saltar directo):' : 'Pestañas clave para este nivel:'}
          </div>
          <div class="em-jump-chips">${tabsHtml}</div>
        </div>
        <div><strong>Foco exacto:</strong> ${esc(g.study)}</div>
        <div class="em-muted"><strong>⛔ No pierdas tiempo en:</strong> ${esc(g.skip)}</div>
        <div class="em-mini"><strong>💡 Regla práctica:</strong> ${esc(g.tip)}</div>
        ${quickActionHtml}
      </div>

      <div class="em-card">
        <div class="em-row">
          <div class="em-sec-ttl">⚡ Protocolo de 4 Pasos (0 lectura pasiva)</div>
          <span class="em-pill">20–25 min</span>
        </div>
        ${FOUR_STEPS.map(s => `
          <div class="em-step">
            <span class="em-step-num">${s.n}</span>
            <div style="flex:1;">
              <div class="em-row">
                <strong>${esc(s.name)}</strong>
                <span class="em-muted em-mono">${esc(s.time)}</span>
              </div>
              <div class="em-muted" style="margin-top:2px;color:var(--fg,inherit);opacity:0.9;">${esc(s.desc)}</div>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  function renderAfterTab() {
    const inside = !!(state.context && state.context.insideSheet);
    const code = (state.context && state.context.code) || 'HOSP-XX';
    const ckPrefix = (code || 'global') + ':';

    const checklist = [
      { id: 'c1', label: 'Resolver los 5 casos de [🎯 Casos] (idealmente sin mirar el título / modo ciego en Simulacro).' },
      { id: 'c2', label: 'Hacer 8–10 preguntas de este tema en MiEUNACOM (Modo Tutor L–V) para fijar el estilo chileno.' },
      { id: 'c3', label: 'Marcar el semáforo en la PWA del PC (1 toque = 🟡 Repasar +3d · 2 toques = 🟢 Dominada +10d/+30d).' },
      { id: 'c4', label: 'Registrar en < 5 min: 1 línea de avance + máx. 2–3 errores de alto valor en Inbox_Hospital (0 PHI).' },
      { id: 'c5', label: 'Mañana en el Viaje AM (24 h después): rematar 15–20 preg de este tema en MiEUNACOM (máxima retención).' }
    ];

    const masteryLiveBtn = inside && document.getElementById('pwa-mastery-btn')
      ? `<button type="button" class="em-btn-sec" id="emTriggerMastery">🚦 Cambiar semáforo (${esc(document.getElementById('pwa-mastery-btn').textContent)})</button>`
      : '';

    return `
      <div class="em-card em-tint-pri">
        <div class="em-row">
          <div class="em-sec-ttl">✅ Checklist inmediato tras terminar la ficha</div>
          <span class="em-pill">Cierre &lt; 10 min</span>
        </div>
        ${checklist.map(item => {
          const isDone = !!state.checks[ckPrefix + item.id];
          return `
            <label class="em-check ${isDone ? 'done' : ''}">
              <input type="checkbox" data-em-ck="${esc(ckPrefix + item.id)}" ${isDone ? 'checked' : ''} />
              <span>${esc(item.label)}</span>
            </label>
          `;
        }).join('')}
        <div class="em-row" style="margin-top:2px;">
          <button type="button" class="em-btn-pri" id="emCopyInboxTpl">📋 Copiar plantilla 1 línea (${esc(code)})</button>
          ${masteryLiveBtn}
        </div>
        <div id="emCopyFeedback" class="em-muted" style="font-weight:700;color:var(--success,#15803d);"></div>
      </div>

      <div class="em-card">
        <div class="em-sec-ttl">🚦 Cómo usar el Semáforo (PC = Centro Oficial)</div>
        <div class="em-grid-2">
          <div class="em-mini">
            <strong>1 toque → 🟡 Repasar (+3 días)</strong><br/>
            <span class="em-muted">Hubo dudas, fallaste ≥ 2 casos o aún te falta MiEUNACOM.</span>
          </div>
          <div class="em-mini">
            <strong>2 toques → 🟢 Dominada (+10d / +30d)</strong><br/>
            <span class="em-muted">1ª–2ª vuelta agenda +10 días; desde la 3ª salta a +30 días.</span>
          </div>
        </div>
        <div class="em-muted">
          <strong>Regla PC vs iPhone:</strong> lleva el semáforo y la exportación a <code>Inbox_Hospital</code> siempre en el <strong>PC</strong>. Usa el <strong>iPhone</strong> libre para consulta en sala, Bolsillo Clínico, Flashcards y MiEUNACOM en el viaje AM.
        </div>
      </div>

      <div class="em-card">
        <div class="em-sec-ttl">🏷️ Las 4 Etiquetas de Error (SÍ registrar máx. 2–3 · NO copiar obvios)</div>
        <div class="em-grid-2">
          ${ERROR_TAGS.map(e => `
            <div class="em-mini">
              <div class="em-mono" style="font-weight:800;margin-bottom:3px;">${e.tag}</div>
              <div>${esc(e.what)}</div>
              <div class="em-muted" style="margin-top:3px;"><strong>Antídoto:</strong> ${esc(e.fix)}</div>
            </div>
          `).join('')}
        </div>
        <div class="em-muted">
          <strong>NO anotes nunca:</strong> preguntas acertadas con seguridad, errores de dedo ni párrafos de 10 líneas. <strong>0 PHI:</strong> jamás nombres, RUTs ni fichas.
        </div>
      </div>

      <div class="em-card em-tint-ok">
        <div class="em-sec-ttl">🔁 Sistema Anti-Olvido en 3 Capas (Retención a Dic 2027)</div>
        <div class="em-mini"><strong>Capa 1 · Diario (5–10 min tiempos muertos):</strong> 10–15 Flashcards en <em>Cola SRS</em> (UC vs EUNACOM y Números 1-Min).</div>
        <div class="em-mini"><strong>Capa 2 · 2–3×/sem (10 min al partir el PC):</strong> Limpiar semáforo <code>⏰ Repaso hoy</code> respondiendo SOLO clozes y casos fallados.</div>
        <div class="em-mini"><strong>Capa 3 · 1×/sem (30–45 min sábado/libre):</strong> <strong>Bloque 20% Mantención</strong> rotativo (GyO → Psi → SP v3 → Neuro/Ped): Ficha Express (5m) + 15–20 preg <em>Modo Examen</em> (1,5 min/preg).</div>
      </div>
    `;
  }

  function renderRoutineTab() {
    return `
      <div class="em-card">
        <div class="em-row">
          <div class="em-sec-ttl">🚌 Viaje AM (30 min · Celular) + 💻 Hora PC (60 min)</div>
          <span class="em-pill">90 min/día</span>
        </div>
        <div class="em-mini">
          <strong>Viaje AM (30 min):</strong> usa solo la mitad de tu hora de trayecto para testeo rápido sin leer muros de texto:<br/>
          • <strong>Lun / Mié:</strong> 15 preg mixtas generales (áreas previas) o Flashcards SRS.<br/>
          • <strong>Mar / Jue:</strong> 15–20 preg MiEUNACOM del tema que estudiaste ayer en el PC (<strong>recuperación a 24 h</strong>).<br/>
          • <strong>Vie:</strong> 20 preg mixtas de TODA tu rotación actual (entrena diferencial).
        </div>
        <div style="overflow-x:auto;">
          <table class="em-tbl">
            <thead>
              <tr><th>Hora PC</th><th>Fase</th><th>Qué hacer exactamente</th></tr>
            </thead>
            <tbody>
              <tr><td class="em-mono"><strong>00–05m</strong></td><td>Arranque</td><td>Revisar vencidos (<code>⏰ Repaso hoy</code> / <code>due-reviews</code>) y 2–3 errores del viaje AM.</td></tr>
              <tr><td class="em-mono"><strong>05–15m</strong></td><td>Limpieza</td><td>Solo clozes/casos fallados vencidos + ficha de 1 paciente real visto hoy en sala.</td></tr>
              <tr><td class="em-mono"><strong>15–45m</strong></td><td>Núcleo Nuevo</td><td>1–2 fichas nuevas con <strong>Protocolo 4 Pasos</strong> (Imp 6 = 1 ficha; Imp 4/3 = 2 fichas).</td></tr>
              <tr><td class="em-mono"><strong>45–55m</strong></td><td>Calentamiento</td><td>8–10 preg del tema en <strong>MiEUNACOM (Modo Tutor)</strong>. El resto mañana en Viaje AM.</td></tr>
              <tr><td class="em-mono"><strong>55–60m</strong></td><td>Cierre</td><td>Semáforo PWA (1 clic) + 1–3 líneas en <code>Inbox_Hospital</code>. Cerrar PC.</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="em-card em-tint-warn">
        <div class="em-sec-ttl">🏥 Regla Anti-Burnout de Turnos y 4 Modos Operativos</div>
        <div class="em-grid-2">
          <div class="em-mini"><strong>🌴 Vacaciones:</strong> 35–45 min en la mañana (solo Top supervivencia Imp 6/5). Resto del día libre.</div>
          <div class="em-mini"><strong>⭐ Semana Oro (0 turnos):</strong> 45–60 min L–V (2 fichas/día + 15 preg) + 45 min Sábado (20%).</div>
          <div class="em-mini"><strong>🔴 Semana Pesada (1–2 turnos):</strong> <strong>Turno</strong> = máx. 10–15 min Flashcards o Bolsillo. <strong>Post-turno = 0 min</strong> (dormir consolida memoria).</div>
          <div class="em-mini"><strong>📝 Pre-Prueba UC (3–5d antes):</strong> 60–90 min con switch en vista <strong>UC</strong> + pruebas históricas UC + Bolsillo Clínico.</div>
        </div>
      </div>

      <div class="em-card">
        <div class="em-sec-ttl">🚀 Dos Aceleradores PUC</div>
        <div class="em-mini"><strong>1. Paciente real del día:</strong> Al salir de visita médica o policlínico, busca el diagnóstico de 1–2 pacientes reales en la PWA y revisa sus 5 casos (fija 3× más rápido; mantén 0 PHI en apuntes).</div>
        <div class="em-mini"><strong>2. Modo Clase Socrática (días cansados):</strong> Escribe en Antigravity <code>"clase socrática de HOSP-XX"</code> para una mini-visita interactiva de 6 preguntas directas en 10 min sin leer pantalla larga.</div>
      </div>
    `;
  }

  function render() {
    let backdrop = document.getElementById('emBackdrop');
    if (!state.open) {
      if (backdrop) backdrop.remove();
      document.body.style.overflow = '';
      return;
    }
    injectStyles();
    if (!backdrop) {
      backdrop = document.createElement('div');
      backdrop.id = 'emBackdrop';
      backdrop.className = 'em-backdrop';
      backdrop.addEventListener('click', e => {
        if (e.target === backdrop) close();
      });
      document.body.appendChild(backdrop);
    }
    document.body.style.overflow = 'hidden';

    const ctx = state.context;
    const ctxHtml = ctx && (ctx.code || ctx.title) ? `
      <div class="em-ctx">
        <div>
          ${ctx.code ? `<strong class="em-mono">${esc(ctx.code)}</strong> · ` : ''}<strong>${esc(ctx.title || '')}</strong>
          ${ctx.exigencia ? `<div class="em-muted" style="font-size:11px;">Perfil v3 (Dx / Tx / Seg): ${esc(ctx.exigencia)}</div>` : ''}
        </div>
        <span class="em-pill">${(IMPACT_GUIDE[normalizeImpactKey(ctx.impact)] || IMPACT_GUIDE['6']).badge}</span>
      </div>
    ` : '';

    let bodyHtml = '';
    if (state.tab === 'impact') bodyHtml = renderImpactTab();
    else if (state.tab === 'after') bodyHtml = renderAfterTab();
    else bodyHtml = renderRoutineTab();

    backdrop.innerHTML = `
      <div class="em-modal" role="dialog" aria-modal="true" aria-label="Método de estudio EUNACOM">
        <div class="em-head">
          <div class="em-head-top">
            <div>
              <h2 class="em-title">📖 Método de Estudio EUNACOM 2027</h2>
              <div class="em-sub">Calibración por Impacto · Qué hacer después · Flujo 90 min</div>
            </div>
            <button type="button" class="em-close" id="emBtnClose" aria-label="Cerrar">✕</button>
          </div>
          ${ctxHtml}
          <div class="em-tabs" role="tablist">
            <button type="button" class="em-tab ${state.tab === 'impact' ? 'active' : ''}" data-em-tab="impact">🎯 Por Impacto</button>
            <button type="button" class="em-tab ${state.tab === 'after' ? 'active' : ''}" data-em-tab="after">✅ Luego de ver</button>
            <button type="button" class="em-tab ${state.tab === 'routine' ? 'active' : ''}" data-em-tab="routine">🗓️ Rutina 90m</button>
          </div>
        </div>
        <div class="em-body">${bodyHtml}</div>
      </div>
    `;

    const closeBtn = document.getElementById('emBtnClose');
    if (closeBtn) closeBtn.addEventListener('click', close);

    backdrop.querySelectorAll('[data-em-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.tab = btn.dataset.emTab;
        render();
      });
    });

    backdrop.querySelectorAll('[data-em-imp]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.impact = btn.dataset.emImp;
        render();
      });
    });

    backdrop.querySelectorAll('[data-em-jump]').forEach(btn => {
      btn.addEventListener('click', () => jumpToSheetTab(btn.dataset.emJump, false));
    });

    const startStep1 = document.getElementById('emStartStep1');
    if (startStep1) {
      startStep1.addEventListener('click', () => jumpToSheetTab('tab-1min', true));
    }

    backdrop.querySelectorAll('[data-em-ck]').forEach(inp => {
      inp.addEventListener('change', () => {
        state.checks[inp.dataset.emCk] = inp.checked;
        render();
      });
    });

    const copyBtn = document.getElementById('emCopyInboxTpl');
    if (copyBtn) {
      copyBtn.addEventListener('click', () => {
        const c = (state.context && state.context.code) || 'HOSP-XX';
        const tpl = `- MiEUNACOM ${c} __ preg __% · Error (LAGUNA/CRITERIO_UC_EUNACOM/CONFUNDI_DX/LECTURA): `;
        copyQuick(tpl, '📋 Plantilla lista para pegar en Inbox_Hospital');
      });
    }

    const mBtn = document.getElementById('emTriggerMastery');
    if (mBtn) {
      mBtn.addEventListener('click', () => {
        const real = document.getElementById('pwa-mastery-btn');
        if (real) real.click();
        render();
      });
    }
  }

  function open(opts) {
    const o = opts || {};
    state.open = true;
    state.tab = o.tab || 'impact';
    state.context = (o.code || o.title || o.insideSheet) ? {
      code: o.code || '',
      title: o.title || '',
      impact: o.impact,
      exigencia: o.exigencia || '',
      insideSheet: !!o.insideSheet
    } : null;
    if (o.impact !== undefined && o.impact !== null && o.impact !== '') {
      state.impact = normalizeImpactKey(o.impact);
    }
    render();
  }

  function close() {
    if (!state.open) return;
    state.open = false;
    render();
  }

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && state.open) close();
  });

  window.EunacomMetodo = { open, close };
})();
