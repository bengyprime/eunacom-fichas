/* Módulo Entrenador Visual "Ojo Clínico 2.0" — ECG Avanzado (42) + Rx Tórax/Abdomen/ORL (28) = 70 casos
 * 100% Offline · Motor vectorial SVG calibrado + Caliper Interactivo (mm/ms/lpm/QTc Bazett) + Overlays + Contraste UC vs EUNACOM/MINSAL
 * Uso académico / entrenamiento diagnóstico — verificar siempre contexto clínico real y trazados originales.
 */
(function () {
  'use strict';

  const PROG_KEY = 'eunacom-progress-v2';

  // =========================================================================
  // 1. ESTADO Y PERSISTENCIA
  // =========================================================================
  const state = {
    mode: 'train', // train | atlas | guia
    // Filtros
    modFilter: 'all', // all | ecg | rx
    catFilter: 'all', // all | cardio_avanzado | rx_torax_mi | rx_abdomen | via_aerea_orl | pediatria | urgencias | disionias | trampa
    poolFilter: 'all', // all | unseen | wrong | ok
    // Sesión Modo Ciego
    session: null, // { items, idx, answers, revealed, showOverlay, showChecklist, ecgTheme, rxInvert, showRuler }
    // Atlas
    atlasSelectedId: null,
    atlasOverlay: true,
    atlasEcgTheme: 'paper', // paper | monitor
    atlasRxInvert: false,
    atlasRuler: false,
    // Caliper interactivo ECG
    caliper: {
      caseId: null,
      x1: null,
      x2: null,
      savedRR: null,
      savedQT: null
    },
    // Guía
    guiaTab: 'ecg' // ecg | rx
  };

  function getExt() {
    return window.EunacomOjoClinicoExt || null;
  }

  function ensureCaliperCase(caseId) {
    if (state.caliper.caseId !== caseId) {
      state.caliper.caseId = caseId;
      state.caliper.x1 = null;
      state.caliper.x2 = null;
      state.caliper.savedRR = null;
      state.caliper.savedQT = null;
    }
    return state.caliper;
  }

  function caliperMeasure(x1, x2) {
    const ext = getExt();
    if (ext && ext.caliper && ext.caliper.measure) {
      return ext.caliper.measure(x1, x2);
    }
    const dxPx = Math.abs((Number(x2) || 0) - (Number(x1) || 0));
    const mm = Number((dxPx / 5).toFixed(1));
    const ms = Math.round(mm * 40);
    const hr = (ms >= 120 && ms <= 3000) ? Math.round(60000 / ms) : null;
    return { dxPx, mm, ms, hr, interp: { text: ms + ' ms', tone: 'pri' } };
  }

  function caliperCalcQTc(qtMs, rrMs) {
    const ext = getExt();
    if (ext && ext.caliper && ext.caliper.calcQTcBazett) {
      return ext.caliper.calcQTcBazett(qtMs, rrMs);
    }
    if (!qtMs || !rrMs) return null;
    const qtc = Math.round(qtMs / Math.sqrt(rrMs / 1000));
    return { qtc, qt: Math.round(qtMs), rr: Math.round(rrMs), hr: Math.round(60000 / rrMs), label: 'QTc Bazett', tone: qtc >= 500 ? 'err' : (qtc > 450 || qtc < 350 ? 'warn' : 'ok') };
  }

  let mountContainer = null;
  let sheetLookup = new Map();

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtRich(s) {
    return esc(s)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');
  }

  function todayIso() {
    return new Date().toISOString().slice(0, 10);
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function loadProg() {
    try {
      const p = JSON.parse(localStorage.getItem(PROG_KEY) || '{}') || {};
      if (!p.visual) p.visual = {};
      if (!p.activity) p.activity = {};
      return p;
    } catch (e) {
      return { visual: {}, activity: {} };
    }
  }

  function saveProg(p) {
    try { localStorage.setItem(PROG_KEY, JSON.stringify(p)); } catch (e) {}
  }

  function recordVisualResult(item, isCorrect) {
    const p = loadProg();
    const prev = p.visual[item.id] || { attempts: 0, correct: 0 };
    prev.attempts++;
    if (isCorrect) prev.correct++;
    prev.lastCorrect = isCorrect;
    prev.lastAt = todayIso();
    prev.modality = item.modality;
    prev.title = item.title;
    p.visual[item.id] = prev;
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
  // 2. MOTOR ELECTROFISIOLÓGICO VECTORIAL DE ECG (25 mm/s · 10 mm/mV)
  // =========================================================================
  function gauss(t, mu, sigma) {
    const z = (t - mu) / sigma;
    return Math.exp(-0.5 * z * z);
  }

  function asymWave(t, mu, sLeft, sRight) {
    const s = t < mu ? sLeft : sRight;
    const z = (t - mu) / s;
    return Math.exp(-0.5 * z * z);
  }

  /**
   * Evalúa un complejo PQRST fisiológico en tiempo relativo `dt` (segundos desde inicio de P o QRS).
   */
  function evalSingleComplex(dt, cfg) {
    const pAmp = cfg.pAmp !== undefined ? cfg.pAmp : 0.14;
    const pDur = cfg.pDur || 0.09;
    const pr = cfg.pr !== undefined ? cfg.pr : 0.15;
    const prDep = cfg.prDep || 0;
    const qAmp = cfg.qAmp !== undefined ? cfg.qAmp : -0.10;
    const rAmp = cfg.rAmp !== undefined ? cfg.rAmp : 1.15;
    const sAmp = cfg.sAmp !== undefined ? cfg.sAmp : -0.25;
    const r2Amp = cfg.r2Amp || 0;
    const qrsScale = cfg.qrsScale || 1.0;
    const delta = cfg.delta || 0;
    const stElev = cfg.stElev || 0;
    const stShape = cfg.stShape || 'flat'; // flat | concave | convex | coved | down
    const stDur = cfg.stDur || 0.11;
    const tAmp = cfg.tAmp !== undefined ? cfg.tAmp : 0.30;
    const tSigma = cfg.tSigma || 0.042;
    const uAmp = cfg.uAmp || 0;

    let v = 0;

    // Onda P
    if (pAmp !== 0 && !cfg.noP) {
      v += pAmp * gauss(dt, pDur * 0.5, pDur * 0.24);
    }

    // Segmento PR (depresión/elevación en pericarditis)
    if (prDep !== 0 && dt > pDur * 0.85 && dt < pr - 0.01) {
      const env = Math.sin(Math.PI * Math.min(1, Math.max(0, (dt - pDur * 0.85) / Math.max(0.02, pr - pDur * 0.85))));
      v += prDep * env;
    }

    if (cfg.droppedQrs) return v;

    const qrsT0 = pr;

    // Onda Delta (WPW): empastamiento ascendente al inicio del QRS
    if (delta !== 0) {
      const dStart = qrsT0 - 0.045;
      if (dt >= dStart && dt <= qrsT0 + 0.025) {
        const u = (dt - dStart) / 0.070;
        v += delta * Math.pow(Math.sin(u * Math.PI * 0.5), 1.4);
      }
    }

    // Complejo QRS
    const qMu = qrsT0 + 0.012 * qrsScale;
    const rMu = qrsT0 + 0.036 * qrsScale;
    const sMu = qrsT0 + 0.064 * qrsScale;
    const r2Mu = qrsT0 + 0.092 * qrsScale;
    const jPt = qrsT0 + (r2Amp ? 0.115 : (cfg.lbbbBroadR ? 0.095 : 0.082)) * qrsScale;

    if (qAmp !== 0) v += qAmp * gauss(dt, qMu, 0.0075 * qrsScale);
    if (cfg.lbbbBroadR && rAmp !== 0) {
      // R ancha mellada en meseta "en M" (BCRI V5–V6)
      v += rAmp * (0.88 * gauss(dt, qrsT0 + 0.034 * qrsScale, 0.017 * qrsScale) + 0.84 * gauss(dt, qrsT0 + 0.066 * qrsScale, 0.017 * qrsScale));
    } else if (rAmp !== 0) {
      v += rAmp * gauss(dt, rMu, 0.0115 * qrsScale);
    }
    if (sAmp !== 0) v += sAmp * gauss(dt, sMu, 0.011 * qrsScale);
    if (cfg.slurredS) v += cfg.slurredS * gauss(dt, qrsT0 + 0.086 * qrsScale, 0.022 * qrsScale);
    if (r2Amp !== 0) v += r2Amp * gauss(dt, r2Mu, 0.016 * qrsScale);
    if (cfg.jWave) v += cfg.jWave * gauss(dt, jPt + 0.014, 0.016);

    // Segmento ST + Onda T
    const tMu = jPt + stDur + tSigma * 1.45;
    if (stElev !== 0 && dt >= jPt - 0.012 && dt <= tMu + tSigma * 1.2) {
      const span = Math.max(0.05, tMu - jPt);
      const u = Math.min(1, Math.max(0, (dt - jPt) / span));
      if (stShape === 'convex') {
        // Supradesnivel convexo "en lápida" (IAM SDST)
        const rise = dt < jPt ? gauss(dt, jPt, 0.009) : 1;
        const body = Math.pow(Math.sin(Math.min(1, u * 0.92 + 0.08) * Math.PI), 0.55);
        v += stElev * rise * body;
      } else if (stShape === 'coved') {
        // Patrón Brugada Tipo 1: elevación abrupta desde J descendiendo hacia T invertida
        if (dt >= jPt - 0.01 && dt <= tMu + 0.04) {
          const decay = Math.exp(-2.6 * Math.max(0, u));
          v += stElev * decay * (dt < jPt ? gauss(dt, jPt, 0.008) : 1);
        }
      } else if (stShape === 'concave') {
        // Silla de montar cóncava (Pericarditis / Repolarización precoz)
        const sEnv = dt < jPt ? gauss(dt, jPt, 0.01) : (1 - 0.35 * Math.sin(u * Math.PI)) * (1 - 0.6 * u);
        v += stElev * sEnv;
      } else if (stShape === 'dewinter') {
        // Patrón De Winter: infradesnivel del punto J ascendente hacia T picuda simétrica
        const rise = dt < jPt ? gauss(dt, jPt, 0.008) : Math.pow(1 - u, 1.35);
        v += stElev * rise;
      } else if (stShape === 'strain') {
        // Sobrecarga sistólica / strain (HVI / BCRI)
        const stEnv = dt < jPt ? gauss(dt, jPt, 0.01) : Math.sin(u * Math.PI * 0.85);
        v += stElev * stEnv;
      } else {
        const flatEnv = dt < jPt ? gauss(dt, jPt, 0.01) : Math.cos(u * Math.PI * 0.5);
        v += stElev * flatEnv;
      }
    }

    // Onda T (bifásica para Wellens A, simétrica o fisiológica asimétrica)
    if (cfg.tBiphasic) {
      const posAmp = cfg.tBiphasic.pos || 0;
      const negAmp = cfg.tBiphasic.neg || 0;
      v += posAmp * gauss(dt, tMu - 0.032, 0.026) + negAmp * gauss(dt, tMu + 0.034, 0.032);
    } else if (tAmp !== 0) {
      v += cfg.tSym
        ? tAmp * gauss(dt, tMu, tSigma)
        : tAmp * asymWave(dt, tMu, tSigma * 1.18, tSigma * 0.80);
    }

    // Onda U (Hipokalemia)
    if (uAmp !== 0) {
      const uMu = tMu + tSigma * 2.55;
      v += uAmp * gauss(dt, uMu, 0.036);
    }

    return v;
  }

  /**
   * Genera la serie de puntos (t, mV) de una derivación según el patrón rítmico.
   */
  function sampleLeadWaveform(leadSpec, durationSec) {
    const step = 0.006; // 6 ms por muestra -> curva ultra suave
    const pts = [];
    const kind = leadSpec.rhythm || 'sinus';

    if (kind === 'vf') {
      // Fibrilación ventricular caótica gruesa
      for (let t = 0; t <= durationSec; t += step) {
        const env = 0.65 + 0.35 * Math.sin(t * 2.1 + 0.4);
        const y = env * (
          0.42 * Math.sin(2 * Math.PI * 4.3 * t + 0.7 * Math.sin(3.1 * t)) +
          0.28 * Math.sin(2 * Math.PI * 6.8 * t + 1.3) +
          0.18 * Math.cos(2 * Math.PI * 9.5 * t - 0.5)
        );
        pts.push([t, y]);
      }
      return pts;
    }

    if (kind === 'vt') {
      // Taquicardia ventricular monomorfa regular de QRS ancho (~185 lpm)
      const rr = leadSpec.rr || 0.325;
      for (let t = 0; t <= durationSec; t += step) {
        const ph = (t + 0.08) % rr;
        const y =
          1.35 * gauss(ph, 0.095, 0.040) -
          0.65 * gauss(ph, 0.195, 0.038) -
          0.18 * gauss(ph, 0.255, 0.025);
        pts.push([t, y]);
      }
      return pts;
    }

    if (kind === 'torsades') {
      // 2 latidos con QT largo + ESV R-en-T -> Torsades de Pointes helicoidal
      const beatStarts = [0.08, 0.96];
      const tdpStart = 1.62;
      for (let t = 0; t <= durationSec; t += step) {
        let y = 0;
        if (t < tdpStart) {
          for (let i = 0; i < beatStarts.length; i++) {
            const dt = t - beatStarts[i];
            if (dt >= -0.05 && dt <= 0.90) {
              y += evalSingleComplex(dt, { pr: 0.15, stDur: 0.24, tAmp: 0.36, tSigma: 0.055, rAmp: 1.05 });
            }
          }
        } else {
          const tau = t - tdpStart;
          const ramp = Math.min(1, tau / 0.18);
          const twist = Math.sin(2 * Math.PI * tau / 1.95 + 0.35);
          const fast = Math.sin(2 * Math.PI * 4.15 * tau) + 0.28 * Math.sin(2 * Math.PI * 8.3 * tau);
          y = ramp * (1.28 * twist * fast + 0.15 * Math.cos(2 * Math.PI * 3.8 * tau));
        }
        pts.push([t, y]);
      }
      return pts;
    }

    if (kind === 'afib') {
      // Fibrilación auricular: línea basal ondulante (ondas f) + RR irregularmente irregular
      const rrs = [0.40, 0.68, 0.36, 0.56, 0.80, 0.44, 0.62, 0.38, 0.74, 0.46, 0.58, 0.42, 0.66];
      const beats = [];
      let cur = 0.16;
      for (let i = 0; i < rrs.length && cur < durationSec + 0.3; i++) {
        beats.push(cur);
        cur += rrs[i];
      }
      for (let t = 0; t <= durationSec; t += step) {
        let y =
          0.055 * Math.sin(2 * Math.PI * 6.4 * t + 0.4) +
          0.042 * Math.sin(2 * Math.PI * 8.9 * t + 1.7) +
          0.030 * Math.cos(2 * Math.PI * 11.3 * t);
        for (let i = 0; i < beats.length; i++) {
          const dt = t - beats[i];
          if (dt >= -0.02 && dt <= 0.45) {
            y += evalSingleComplex(dt, { noP: true, pr: 0.0, rAmp: 1.12, sAmp: -0.24, tAmp: 0.26, stDur: 0.08 });
          }
        }
        pts.push([t, y]);
      }
      return pts;
    }

    if (kind === 'flutter') {
      // Flutter auricular clásico: ondas F en dientes de sierra a 300/min (0,20 s) + conducción 2:1 (y pausa 3:1/4:1 para exhibir sierra)
      const fPeriod = 0.20;
      // Complejos QRS en 2:1 (0.40 s) y una ventana 4:1 para ver los dientes puros
      const qrsTimes = [0.22, 0.62, 1.02, 1.42, 2.22, 3.02, 3.42, 3.82, 4.22, 4.62, 5.02];
      for (let t = 0; t <= durationSec; t += step) {
        const ph = (t % fPeriod) / fPeriod; // 0..1
        // Diente de sierra clásico negativo en cara inferior II
        const saw = ph < 0.72
          ? (0.12 - 0.42 * (ph / 0.72))
          : (-0.30 + 0.42 * ((ph - 0.72) / 0.28));
        let y = saw;
        for (let i = 0; i < qrsTimes.length; i++) {
          const dt = t - qrsTimes[i];
          if (dt >= -0.02 && dt <= 0.30) {
            y += evalSingleComplex(dt, { noP: true, pr: 0.0, qAmp: -0.06, rAmp: 1.15, sAmp: -0.22, tAmp: 0.14, stDur: 0.07 });
          }
        }
        pts.push([t, y]);
      }
      return pts;
    }

    if (kind === 'wenckebach') {
      // Bloqueo AV 2º grado Mobitz I: PR 0.18 -> 0.26 -> 0.35 -> P bloqueada!
      const pPeriod = 0.74;
      const cyclePR = [0.17, 0.26, 0.36, null];
      const pStarts = [];
      for (let i = 0; i < 10; i++) {
        const t0 = 0.08 + i * pPeriod;
        if (t0 > durationSec + 0.2) break;
        pStarts.push({ t0, pr: cyclePR[i % cyclePR.length] });
      }
      for (let t = 0; t <= durationSec; t += step) {
        let y = 0;
        for (let i = 0; i < pStarts.length; i++) {
          const dt = t - pStarts[i].t0;
          if (dt >= -0.04 && dt <= 0.85) {
            y += evalSingleComplex(dt, {
              pr: pStarts[i].pr || 0.18,
              droppedQrs: pStarts[i].pr === null,
              pAmp: 0.16,
              rAmp: 1.12,
              tAmp: 0.28
            });
          }
        }
        pts.push([t, y]);
      }
      return pts;
    }

    if (kind === 'chb') {
      // Bloqueo AV Completo (3er grado): P regular a ~86/min + Escape ventricular regular a ~39/min
      const pTimes = [];
      for (let tp = 0.10; tp < durationSec + 0.2; tp += 0.70) pTimes.push(tp);
      const vTimes = [];
      for (let tv = 0.38; tv < durationSec + 0.3; tv += 1.54) vTimes.push(tv);
      for (let t = 0; t <= durationSec; t += step) {
        let y = 0;
        for (let i = 0; i < pTimes.length; i++) {
          const dt = t - pTimes[i];
          if (dt >= -0.02 && dt <= 0.16) y += 0.16 * gauss(dt, 0.045, 0.021);
        }
        for (let i = 0; i < vTimes.length; i++) {
          const dt = t - vTimes[i];
          if (dt >= -0.04 && dt <= 0.65) {
            y += evalSingleComplex(dt, {
              noP: true, pr: 0.0, qAmp: -0.12, rAmp: 1.05, sAmp: -0.45,
              qrsScale: 1.55, stDur: 0.11, tAmp: -0.26, tSigma: 0.048
            });
          }
        }
        pts.push([t, y]);
      }
      return pts;
    }

    if (kind === 'mobitz2') {
      // Bloqueo AV 2º grado Mobitz II: PR estrictamente constante (0.16 s) + P bloqueada súbita + QRS ligeramente ancho
      const pPeriod = 0.78;
      const pStarts = [];
      for (let i = 0; i < 9; i++) {
        const t0 = 0.10 + i * pPeriod;
        if (t0 > durationSec + 0.2) break;
        const dropped = (i === 3 || i === 7);
        pStarts.push({ t0, dropped });
      }
      for (let t = 0; t <= durationSec; t += step) {
        let y = 0;
        for (let i = 0; i < pStarts.length; i++) {
          const dt = t - pStarts[i].t0;
          if (dt >= -0.04 && dt <= 0.80) {
            y += evalSingleComplex(dt, {
              pr: 0.16,
              droppedQrs: pStarts[i].dropped,
              pAmp: 0.16,
              rAmp: 1.08,
              sAmp: -0.34,
              qrsScale: 1.28,
              tAmp: 0.24
            });
          }
        }
        pts.push([t, y]);
      }
      return pts;
    }

    if (kind === 'paced') {
      // Marcapasos ventricular normofuncionante: espiga vertical + QRS ancho tipo BCRI 1:1
      const rr = leadSpec.rr || 0.85;
      const spikes = [];
      for (let ts = 0.14; ts < durationSec + 0.3; ts += rr) spikes.push(ts);
      for (let t = 0; t <= durationSec; t += step) {
        let y = 0;
        for (let i = 0; i < spikes.length; i++) {
          const dt = t - spikes[i];
          if (dt >= -0.02 && dt <= 0.02) {
            y += 1.55 * gauss(dt, 0, 0.0042) - 0.30 * gauss(dt, 0.007, 0.0035);
          }
          if (dt >= -0.01 && dt <= 0.72) {
            y += evalSingleComplex(dt - 0.012, Object.assign({ noP: true, pr: 0.0 }, leadSpec));
          }
        }
        pts.push([t, y]);
      }
      return pts;
    }

    if (kind === 'paced_fail') {
      // Falla de captura de marcapasos: 1ª espiga captura, siguientes 4 espigas huérfanas sin QRS + escape ventricular lento
      const spikes = [0.24, 1.09, 1.94, 2.79, 3.64, 4.49, 5.34];
      const escapes = [2.36, 4.10];
      for (let t = 0; t <= durationSec; t += step) {
        let y = 0;
        for (let i = 0; i < spikes.length; i++) {
          const dt = t - spikes[i];
          if (dt >= -0.02 && dt <= 0.02) {
            y += 1.55 * gauss(dt, 0, 0.0042) - 0.30 * gauss(dt, 0.007, 0.0035);
          }
          if (i === 0 && dt >= -0.01 && dt <= 0.72) {
            y += evalSingleComplex(dt - 0.012, {
              noP: true, pr: 0.0, qAmp: 0, rAmp: 0.14, sAmp: -1.10, qrsScale: 1.62, stElev: 0.14, stShape: 'concave', tAmp: 0.30
            });
          }
        }
        for (let i = 0; i < escapes.length; i++) {
          const dt = t - escapes[i];
          if (dt >= -0.04 && dt <= 0.72) {
            y += evalSingleComplex(dt, {
              noP: true, pr: 0.0, qAmp: -0.10, rAmp: 0.92, sAmp: -0.58, qrsScale: 1.75, stDur: 0.11, tAmp: -0.32
            });
          }
        }
        pts.push([t, y]);
      }
      return pts;
    }

    if (kind === 'wpw_afib') {
      // FA preexcitada (WPW): FBI (Fast, Broad, Irregular) con QRS ancho de morfología cambiante latido a latido
      const rrs = [0.28, 0.34, 0.24, 0.40, 0.26, 0.32, 0.23, 0.38, 0.27, 0.24, 0.36, 0.25, 0.31, 0.24, 0.35, 0.27, 0.29, 0.25];
      const scales = [1.85, 1.45, 2.05, 1.35, 1.95, 1.60, 2.10, 1.50, 1.90, 1.70, 1.40, 2.00, 1.65, 1.95, 1.45, 1.85, 1.55, 1.90];
      const amps = [1.32, 1.05, 1.46, 0.95, 1.38, 1.15, 1.48, 1.08, 1.34, 1.24, 0.98, 1.42, 1.18, 1.36, 1.04, 1.30, 1.12, 1.38];
      const beats = [];
      let cur = 0.14;
      for (let i = 0; i < rrs.length && cur < durationSec + 0.3; i++) {
        beats.push({ t0: cur, qrsScale: scales[i % scales.length], rAmp: amps[i % amps.length] });
        cur += rrs[i];
      }
      for (let t = 0; t <= durationSec; t += step) {
        let y = 0.04 * Math.sin(2 * Math.PI * 7.2 * t);
        for (let i = 0; i < beats.length; i++) {
          const dt = t - beats[i].t0;
          if (dt >= -0.04 && dt <= 0.36) {
            y += evalSingleComplex(dt, {
              noP: true, pr: 0.0, delta: 0.45, qAmp: 0, rAmp: beats[i].rAmp, sAmp: -0.35,
              qrsScale: beats[i].qrsScale, stDur: 0.03, tAmp: -0.34, tSigma: 0.028
            });
          }
        }
        pts.push([t, y]);
      }
      return pts;
    }

    if (kind === 'mat') {
      // Taquicardia Auricular Multifocal (TAM): irregular >100 lpm con >=3 morfologías de onda P y línea isoeléctrica
      const spec = [
        { rr: 0.48, pAmp: 0.28, pDur: 0.07, pr: 0.12 }, // P1 alta picuda
        { rr: 0.58, pAmp: 0.12, pDur: 0.12, pr: 0.20 }, // P2 plana ancha
        { rr: 0.45, pAmp: -0.16, pDur: 0.08, pr: 0.14 }, // P3 negativa
        { rr: 0.54, pAmp: 0.26, pDur: 0.07, pr: 0.12 },
        { rr: 0.62, pAmp: 0.11, pDur: 0.12, pr: 0.21 },
        { rr: 0.46, pAmp: -0.15, pDur: 0.08, pr: 0.14 },
        { rr: 0.52, pAmp: 0.27, pDur: 0.07, pr: 0.12 },
        { rr: 0.56, pAmp: -0.16, pDur: 0.08, pr: 0.15 },
        { rr: 0.47, pAmp: 0.12, pDur: 0.11, pr: 0.19 },
        { rr: 0.55, pAmp: 0.28, pDur: 0.07, pr: 0.12 },
        { rr: 0.50, pAmp: -0.15, pDur: 0.08, pr: 0.14 }
      ];
      const beats = [];
      let cur = 0.14;
      for (let i = 0; i < spec.length && cur < durationSec + 0.3; i++) {
        beats.push(Object.assign({ t0: cur }, spec[i]));
        cur += spec[i].rr;
      }
      for (let t = 0; t <= durationSec; t += step) {
        let y = 0;
        for (let i = 0; i < beats.length; i++) {
          const dt = t - beats[i].t0;
          if (dt >= -0.04 && dt <= 0.60) {
            y += evalSingleComplex(dt, {
              pAmp: beats[i].pAmp, pDur: beats[i].pDur, pr: beats[i].pr,
              rAmp: 1.08, sAmp: -0.22, stDur: 0.07, tAmp: 0.24, tSigma: 0.036
            });
          }
        }
        pts.push([t, y]);
      }
      return pts;
    }

    if (kind === 'bigeminy') {
      // Bigeminismo ventricular: 1 sinusal + 1 ESV prematura ancha + pausa compensatoria completa (ciclo total = 1.50 s)
      const pairs = [0.10, 1.60, 3.10, 4.60];
      for (let t = 0; t <= durationSec; t += step) {
        let y = 0;
        for (let i = 0; i < pairs.length; i++) {
          const dtS = t - pairs[i];
          if (dtS >= -0.04 && dtS <= 0.62) {
            y += evalSingleComplex(dtS, { pAmp: 0.15, pr: 0.15, rAmp: 1.12, sAmp: -0.20, stDur: 0.09, tAmp: 0.28 });
          }
          const dtV = t - (pairs[i] + 0.56); // ESV prematura
          if (dtV >= -0.04 && dtV <= 0.68) {
            y += evalSingleComplex(dtV, {
              noP: true, pr: 0.0, qAmp: 0.18, rAmp: -1.18, sAmp: 0.22, qrsScale: 1.80, stElev: 0.16, stShape: 'concave', stDur: 0.08, tAmp: 0.44
            });
          }
        }
        pts.push([t, y]);
      }
      return pts;
    }

    if (kind === 'aivr') {
      // Ritmo Idioventricular Acelerado (RIVA): regular QRS ancho ~78 lpm (RR 0.77 s) con disociación AV benigna
      const rr = 0.77;
      const beats = [];
      for (let tb = 0.16; tb < durationSec + 0.3; tb += rr) beats.push(tb);
      const pTimes = [];
      for (let tp = 0.28; tp < durationSec + 0.3; tp += 0.84) pTimes.push(tp);
      for (let t = 0; t <= durationSec; t += step) {
        let y = 0;
        for (let i = 0; i < pTimes.length; i++) {
          const dt = t - pTimes[i];
          if (dt >= -0.02 && dt <= 0.14) y += 0.12 * gauss(dt, 0.045, 0.020);
        }
        for (let i = 0; i < beats.length; i++) {
          const dt = t - beats[i];
          if (dt >= -0.04 && dt <= 0.72) {
            y += evalSingleComplex(dt, {
              noP: true, pr: 0.0, qAmp: -0.10, rAmp: 1.15, sAmp: -0.45, qrsScale: 1.78, stElev: -0.10, stDur: 0.09, tAmp: -0.34
            });
          }
        }
        pts.push([t, y]);
      }
      return pts;
    }

    // Default: Ritmo regular (sinusal, TSV, WPW, QT largo, HiperK, HypoK, HypoCa, STEMI, Pericarditis, Brugada, ADT, Wellens, De Winter, BCRI, BCRD, HVI, HiperCa, Hipotermia, Repol. Precoz)
    const rr = leadSpec.rr || 0.80;
    const startOffset = leadSpec.startOffset !== undefined ? leadSpec.startOffset : 0.10;
    const noiseAmp = leadSpec.noiseAmp || 0;
    const beats = [];
    for (let tb = startOffset; tb < durationSec + 0.4; tb += rr) {
      beats.push(tb);
    }
    for (let t = 0; t <= durationSec; t += step) {
      let y = noiseAmp ? noiseAmp * (Math.sin(2 * Math.PI * 19.5 * t) + 0.6 * Math.cos(2 * Math.PI * 31.0 * t)) : 0;
      for (let i = 0; i < beats.length; i++) {
        const dt = t - beats[i];
        if (dt >= -0.08 && dt <= Math.max(0.85, rr + 0.15)) {
          y += evalSingleComplex(dt, leadSpec);
        }
      }
      pts.push([t, y]);
    }
    return pts;
  }

  /**
   * Renderiza el trazado ECG completo en SVG (1 o 2 derivaciones sincronizadas, papel rosa o monitor UCI).
   */
  function renderEcgSvg(caseObj, opts) {
    const showOverlay = !!opts.showOverlay;
    const theme = opts.ecgTheme || 'paper';
    const showRuler = !!opts.showRuler;

    const leads = caseObj.ecg.leads || [caseObj.ecg];
    const isMulti = leads.length > 1;
    const W = 740;
    const stripH = isMulti ? 150 : 210;
    const H = stripH * leads.length + (showRuler ? 38 : 0);
    const pxPerMm = 5; // 1 mm = 5 px; 5 mm (0.20 s / 0.5 mV) = 25 px
    const pxPerSec = 25 * pxPerMm; // 125 px/s
    const pxPerMv = 10 * pxPerMm;  // 50 px/mV
    const calX = 12;
    const traceStartX = 48;
    const traceW = W - traceStartX - 8;
    const durationSec = traceW / pxPerSec; // ~5.47 s

    const palette = theme === 'monitor'
      ? { bg: '#061510', minor: '#0d2b20', major: '#164d38', trace: '#22ff88', label: '#86efac', cal: '#22ff88', accent: '#fbbf24' }
      : { bg: '#fff6f6', minor: '#f8d0d6', major: '#e595a3', trace: '#0f172a', label: '#9f1239', cal: '#0f172a', accent: '#dc2626' };

    const gridId = `ecgGrid_${caseObj.id}_${theme}`;
    const stripTotalH = stripH * leads.length;
    let svg = `<svg class="visual-svg ecg-svg ${showRuler ? 'caliper-active' : ''}" viewBox="0 0 ${W} ${H}" data-ecg-caliper="${showRuler ? '1' : '0'}" data-strip-h="${stripTotalH}" data-ecg-theme="${theme}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Trazado electrocardiográfico">
      <defs>
        <pattern id="${gridId}_sm" width="${pxPerMm}" height="${pxPerMm}" patternUnits="userSpaceOnUse">
          <path d="M ${pxPerMm} 0 L 0 0 0 ${pxPerMm}" fill="none" stroke="${palette.minor}" stroke-width="0.65" />
        </pattern>
        <pattern id="${gridId}" width="${pxPerMm * 5}" height="${pxPerMm * 5}" patternUnits="userSpaceOnUse">
          <rect width="${pxPerMm * 5}" height="${pxPerMm * 5}" fill="url(#${gridId}_sm)" />
          <path d="M ${pxPerMm * 5} 0 L 0 0 0 ${pxPerMm * 5}" fill="none" stroke="${palette.major}" stroke-width="1.05" />
        </pattern>
      </defs>
      <rect width="${W}" height="${H}" fill="${palette.bg}" />
      <rect width="${W}" height="${H}" fill="url(#${gridId})" />
    `;

    // Separadores y trazados por derivación
    leads.forEach((lead, idx) => {
      const yTop = idx * stripH;
      const baseY = yTop + Math.round(stripH * (lead.baseRatio || 0.62));
      if (idx > 0) {
        svg += `<line x1="0" y1="${yTop}" x2="${W}" y2="${yTop}" stroke="${palette.major}" stroke-width="1.6" stroke-dasharray="6 4" />`;
      }

      // Pulso de calibración 1 mV × 0.20 s (25 px ancho × 50 px alto)
      const calPath = `M ${calX} ${baseY} L ${calX + 6} ${baseY} L ${calX + 6} ${baseY - pxPerMv} L ${calX + 26} ${baseY - pxPerMv} L ${calX + 26} ${baseY} L ${traceStartX} ${baseY}`;
      svg += `<path d="${calPath}" fill="none" stroke="${palette.cal}" stroke-width="1.7" stroke-linejoin="miter" />`;

      // Etiqueta de derivación
      svg += `<rect x="52" y="${yTop + 8}" width="${Math.max(32, (lead.lead || 'II').length * 9 + 14)}" height="20" rx="5" fill="${theme === 'monitor' ? 'rgba(6,21,16,0.85)' : 'rgba(255,255,255,0.88)'}" stroke="${palette.major}" stroke-width="1" />`;
      svg += `<text x="59" y="${yTop + 22}" font-family="ui-monospace,Consolas,monospace" font-size="12" font-weight="800" fill="${palette.label}">${esc(lead.lead || 'DII')}</text>`;

      // Trazado real
      const pts = sampleLeadWaveform(lead, durationSec);
      let d = '';
      for (let i = 0; i < pts.length; i++) {
        const x = (traceStartX + pts[i][0] * pxPerSec).toFixed(1);
        const y = (baseY - pts[i][1] * pxPerMv).toFixed(1);
        d += (i === 0 ? `M ${x} ${y}` : ` L ${x} ${y}`);
      }
      if (theme === 'monitor') {
        svg += `<path d="${d}" fill="none" stroke="#22ff88" stroke-width="3.6" opacity="0.22" stroke-linecap="round" stroke-linejoin="round" />`;
      }
      svg += `<path d="${d}" fill="none" stroke="${palette.trace}" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" />`;
    });

    // Metadatos calibración estándar abajo derecha
    svg += `<text x="${W - 10}" y="${stripH * leads.length - 6}" text-anchor="end" font-family="ui-monospace,Consolas,monospace" font-size="10.5" font-weight="700" fill="${palette.label}" opacity="0.85">25 mm/s · 10 mm/mV</text>`;

    // Regla rápida de tiempo (0.20 s = 1 cuadro grande) en 2 filas limpias sin solapamiento
    if (showRuler) {
      const rY = stripH * leads.length;
      svg += `<rect x="0" y="${rY}" width="${W}" height="38" fill="${theme === 'monitor' ? '#04100b' : '#1e293b'}" />`;
      for (let s = 0; s <= 5; s++) {
        const x = traceStartX + s * pxPerSec;
        if (x < W - 20) {
          svg += `<line x1="${x}" y1="${rY}" x2="${x}" y2="${rY + 7}" stroke="#38bdf8" stroke-width="1.6" />`;
          svg += `<text x="${x + 4}" y="${rY + 14}" font-family="ui-monospace,Consolas,monospace" font-size="10" font-weight="700" fill="#e2e8f0">${s}.0s</text>`;
        }
      }
      svg += `<text x="${W / 2}" y="${rY + 31}" text-anchor="middle" font-family="ui-monospace,Consolas,monospace" font-size="10.5" font-weight="700" fill="#fbbf24">1 cuadrito = 0,04 s · 1 cuadro grande = 0,20 s · FC regular: 300 – 150 – 100 – 75 – 60 – 50 lpm</text>`;
    }

    // Overlays interactivos (ocultos en modo ciego hasta revelar)
    if (showOverlay && caseObj.ecg.overlays) {
      caseObj.ecg.overlays.forEach(ov => {
        const lIdx = ov.leadIdx || 0;
        const yOff = lIdx * stripH;
        const col = ov.color || (theme === 'monitor' ? '#fbbf24' : '#dc2626');
        const fillBg = theme === 'monitor' ? 'rgba(15,23,42,0.90)' : 'rgba(255,255,255,0.94)';
        if (ov.type === 'box') {
          const x = traceStartX + ov.t * pxPerSec;
          const w = ov.dt * pxPerSec;
          const y = yOff + (ov.y || 24);
          const h = ov.h || (stripH - 42);
          svg += `<rect x="${x.toFixed(1)}" y="${y}" width="${w.toFixed(1)}" height="${h}" rx="6" fill="${col}" fill-opacity="0.14" stroke="${col}" stroke-width="1.8" stroke-dasharray="5 3" />`;
          if (ov.label) {
            const lx = Math.min(W - 140, Math.max(54, x));
            const ly = Math.max(yOff + 18, y - 5);
            svg += `<rect x="${lx - 4}" y="${ly - 13}" width="${ov.label.length * 6.5 + 12}" height="17" rx="4" fill="${fillBg}" stroke="${col}" stroke-width="1.1" />`;
            svg += `<text x="${lx + 2}" y="${ly - 1}" font-family="system-ui,sans-serif" font-size="10.5" font-weight="800" fill="${col}">${esc(ov.label)}</text>`;
          }
        } else if (ov.type === 'arrow') {
          const x = traceStartX + ov.t * pxPerSec;
          const y = yOff + ov.y;
          const dy = ov.fromBottom ? 24 : -24;
          svg += `<line x1="${x.toFixed(1)}" y1="${y + dy}" x2="${x.toFixed(1)}" y2="${y}" stroke="${col}" stroke-width="2.2" />`;
          svg += `<circle cx="${x.toFixed(1)}" cy="${y}" r="3.5" fill="${col}" />`;
          if (ov.label) {
            const tw = ov.label.length * 6.3 + 12;
            const bx = Math.min(W - tw - 6, Math.max(50, x - tw / 2));
            const by = ov.fromBottom ? y + dy + 2 : y + dy - 18;
            svg += `<rect x="${bx.toFixed(1)}" y="${by}" width="${tw.toFixed(1)}" height="17" rx="4" fill="${fillBg}" stroke="${col}" stroke-width="1.1" />`;
            svg += `<text x="${(bx + 6).toFixed(1)}" y="${by + 12}" font-family="system-ui,sans-serif" font-size="10.5" font-weight="800" fill="${col}">${esc(ov.label)}</text>`;
          }
        } else if (ov.type === 'bracket') {
          const x1 = traceStartX + ov.t1 * pxPerSec;
          const x2 = traceStartX + ov.t2 * pxPerSec;
          const y = yOff + (ov.y || stripH - 22);
          svg += `<path d="M ${x1.toFixed(1)} ${y - 6} L ${x1.toFixed(1)} ${y} L ${x2.toFixed(1)} ${y} L ${x2.toFixed(1)} ${y - 6}" fill="none" stroke="${col}" stroke-width="2" />`;
          if (ov.label) {
            const tw = ov.label.length * 6.3 + 12;
            const mx = Math.min(W - tw - 6, Math.max(50, (x1 + x2) / 2 - tw / 2));
            svg += `<rect x="${mx.toFixed(1)}" y="${y - 22}" width="${tw.toFixed(1)}" height="16" rx="4" fill="${fillBg}" stroke="${col}" stroke-width="1" />`;
            svg += `<text x="${(mx + 6).toFixed(1)}" y="${y - 10}" font-family="system-ui,sans-serif" font-size="10" font-weight="800" fill="${col}">${esc(ov.label)}</text>`;
          }
        }
      });
    }

    // Capa interactiva del Caliper ECG (líneas A/B + etiqueta flotante mm/ms/lpm)
    if (showRuler) {
      const cal = opts.caliper || ensureCaliperCase(caseObj.id);
      svg += `<g id="ecgCaliperLayer" class="ecg-caliper-layer">${renderCaliperSvgMarkup(cal, stripTotalH, W, theme)}</g>`;
    }

    svg += `</svg>`;
    return svg;
  }

  function renderCaliperSvgMarkup(cal, stripTotalH, W, theme) {
    if (!cal) return '';
    const fillBg = theme === 'monitor' ? 'rgba(6,21,16,0.92)' : 'rgba(15,23,42,0.92)';
    const x1 = cal.x1;
    const x2 = cal.x2;
    let out = '';

    if (x1 == null && x2 == null) {
      const hint = '👆 Toca 2 puntos en el trazado para medir (mm · ms · lpm)';
      const hw = 326;
      const hx = Math.round((W - hw) / 2);
      out += `<rect x="${hx}" y="8" width="${hw}" height="21" rx="6" fill="${fillBg}" stroke="#38bdf8" stroke-width="1.2" />`;
      out += `<text x="${W / 2}" y="22" text-anchor="middle" font-family="system-ui,sans-serif" font-size="10.5" font-weight="700" fill="#e0f2fe">${hint}</text>`;
      return out;
    }

    if (x1 != null && x2 != null) {
      const minX = Math.min(x1, x2);
      const maxX = Math.max(x1, x2);
      const spanW = Math.max(1, maxX - minX);
      const m = caliperMeasure(x1, x2);
      out += `<rect x="${minX}" y="0" width="${spanW}" height="${stripTotalH}" fill="#38bdf8" fill-opacity="0.16" />`;
      out += `<line x1="${minX}" y1="30" x2="${maxX}" y2="30" stroke="#fbbf24" stroke-width="2" />`;
      out += `<circle cx="${minX}" cy="30" r="3" fill="#38bdf8" /><circle cx="${maxX}" cy="30" r="3" fill="#f97316" />`;
      const lbl = `${m.mm.toFixed(1)} mm · ${m.ms} ms${m.hr ? ' · ' + m.hr + ' lpm' : ''}`;
      const lw = Math.max(130, lbl.length * 6.7 + 16);
      const lx = Math.max(52, Math.min(W - lw - 6, Math.round((minX + maxX) / 2 - lw / 2)));
      out += `<rect x="${lx}" y="6" width="${lw}" height="20" rx="5" fill="${fillBg}" stroke="#fbbf24" stroke-width="1.3" />`;
      out += `<text x="${lx + lw / 2}" y="20" text-anchor="middle" font-family="ui-monospace,Consolas,monospace" font-size="11" font-weight="800" fill="#fef08a">${esc(lbl)}</text>`;
    }

    if (x1 != null) {
      out += `<line x1="${x1}" y1="0" x2="${x1}" y2="${stripTotalH}" stroke="#0ea5e9" stroke-width="2.1" stroke-dasharray="4 2" />`;
      out += `<circle cx="${x1}" cy="${stripTotalH - 12}" r="9" fill="#0ea5e9" stroke="#ffffff" stroke-width="1.4" />`;
      out += `<text x="${x1}" y="${stripTotalH - 8.5}" text-anchor="middle" font-family="ui-monospace,Consolas,monospace" font-size="10" font-weight="800" fill="#ffffff">A</text>`;
    }
    if (x2 != null) {
      out += `<line x1="${x2}" y1="0" x2="${x2}" y2="${stripTotalH}" stroke="#f97316" stroke-width="2.1" stroke-dasharray="4 2" />`;
      out += `<circle cx="${x2}" cy="${stripTotalH - 12}" r="9" fill="#f97316" stroke="#ffffff" stroke-width="1.4" />`;
      out += `<text x="${x2}" y="${stripTotalH - 8.5}" text-anchor="middle" font-family="ui-monospace,Consolas,monospace" font-size="10" font-weight="800" fill="#ffffff">B</text>`;
    }
    return out;
  }

  function renderCaliperPanel(cal) {
    const hasPair = cal && cal.x1 != null && cal.x2 != null;
    const m = hasPair ? caliperMeasure(cal.x1, cal.x2) : null;
    const qtcRes = (cal && cal.savedRR && cal.savedQT) ? caliperCalcQTc(cal.savedQT, cal.savedRR) : null;
    const interpTone = m ? m.interp.tone : 'muted';
    const badgeCls = interpTone === 'err' ? 'badge-err' : (interpTone === 'warn' ? 'badge-warn' : (interpTone === 'ok' ? 'badge-ok' : (interpTone === 'pri' ? 'badge-pri' : 'badge-muted')));

    return `
      <div id="caliperPanelRoot" class="caliper-bar stack-sm">
        <div class="row-between">
          <div class="txt-xs fw-bold txt-pri">📏 Caliper Interactivo ECG <span class="txt-muted" style="font-weight:500;">(toca o arrastra A y B)</span></div>
          <button type="button" class="btn-sm" data-cal-act="clear">↺ Limpiar</button>
        </div>

        <div class="caliper-metrics">
          <div class="caliper-tile">
            <span>Distancia (Δx)</span>
            <strong class="mono">${m ? m.mm.toFixed(1) + ' mm' : '—'}</strong>
          </div>
          <div class="caliper-tile">
            <span>Tiempo (Δt)</span>
            <strong class="mono">${m ? m.ms + ' ms' : '—'}</strong>
          </div>
          <div class="caliper-tile">
            <span>FC (si RR)</span>
            <strong class="mono">${m && m.hr ? m.hr + ' lpm' : '—'}</strong>
          </div>
        </div>

        <div class="caliper-interp">
          <span class="badge ${badgeCls}" style="white-space:normal;text-align:left;line-height:1.3;">${m ? esc(m.interp.text) : (cal && cal.x1 != null ? 'Punto A marcado · toca un 2° punto (B) para medir intervalo' : 'Toca 2 puntos sobre el papel ECG (ej. inicio Q → fin S, o R → R)')}</span>
        </div>

        ${(cal && (cal.x1 != null || cal.x2 != null)) ? `
          <div class="caliper-nudge-row">
            <div class="caliper-nudge-grp">
              <span class="txt-xs fw-bold" style="color:#0ea5e9;">Pin A</span>
              <button type="button" class="btn-sm" data-cal-nudge="a:-1" title="-8 ms (-0,2 mm)">◀</button>
              <button type="button" class="btn-sm" data-cal-nudge="a:1" title="+8 ms (+0,2 mm)">▶</button>
            </div>
            ${cal.x2 != null ? `
              <div class="caliper-nudge-grp">
                <span class="txt-xs fw-bold" style="color:#f97316;">Pin B</span>
                <button type="button" class="btn-sm" data-cal-nudge="b:-1" title="-8 ms (-0,2 mm)">◀</button>
                <button type="button" class="btn-sm" data-cal-nudge="b:1" title="+8 ms (+0,2 mm)">▶</button>
              </div>
            ` : ''}
          </div>
        ` : ''}

        <div class="caliper-qtc-row">
          <button type="button" class="btn-sm ${cal && cal.savedRR ? 'btn-success' : ''}" data-cal-act="saveRR" ${hasPair ? '' : 'disabled'}>
            📌 ${cal && cal.savedRR ? 'RR: ' + cal.savedRR + ' ms' : 'Guardar RR'}
          </button>
          <button type="button" class="btn-sm ${cal && cal.savedQT ? 'btn-success' : ''}" data-cal-act="saveQT" ${hasPair ? '' : 'disabled'}>
            📌 ${cal && cal.savedQT ? 'QT: ' + cal.savedQT + ' ms' : 'Guardar QT'}
          </button>
          <button type="button" class="btn-sm btn-primary" data-cal-act="qtcHint">⚡ Medir QTc Bazett</button>
        </div>

        ${qtcRes ? `
          <div class="box-tint ${qtcRes.tone === 'err' ? 'tint-err' : (qtcRes.tone === 'warn' ? 'tint-warn' : 'tint-ok')} txt-xs">
            <div class="row-between">
              <strong>QTc Bazett = <span class="mono" style="font-size:13.5px;">${qtcRes.qtc} ms</span></strong>
              <span class="mono">QT ${qtcRes.qt} / √(${(qtcRes.rr / 1000).toFixed(2)}s)</span>
            </div>
            <div style="margin-top:2px;">${esc(qtcRes.label)}</div>
          </div>
        ` : (cal && cal.showQtcGuide ? `
          <div class="box-tint tint-pri txt-xs">
            <strong>Cómo medir QTc Bazett:</strong> 1) Mide un intervalo <strong>R–R</strong> y pulsa <em>Guardar RR</em> (${cal.savedRR ? '✓ ' + cal.savedRR + ' ms' : 'pendiente'}). 2) Mide inicio <strong>Q → fin T</strong> y pulsa <em>Guardar QT</em> (${cal.savedQT ? '✓ ' + cal.savedQT + ' ms' : 'pendiente'}). El QTc se calcula automáticamente al instante.
          </div>
        ` : '')}
      </div>
    `;
  }

  // =========================================================================
  // 3. MOTOR RADIOLÓGICO VECTORIAL DE RX DE TÓRAX / ABDOMEN / VÍA AÉREA (NEGATOSCOPIO)
  // =========================================================================
  function renderRxSvg(caseObj, opts) {
    const showOverlay = !!opts.showOverlay;
    const invert = !!opts.rxInvert;
    const rx = caseObj.rx;
    const ext = getExt();
    if (ext && ext.canRenderRx && ext.canRenderRx(rx)) {
      return ext.renderRxSvg(caseObj, opts);
    }
    const W = 440;
    const H = 350;
    const uid = caseObj.id;

    // Caso especial cervical/vía aérea superior (Crup / Pila botón cervical-alta)
    if (rx.view === 'neck') {
      return renderNeckRxSvg(caseObj, showOverlay, invert);
    }

    const vol = rx.volume || 'normal'; // normal | hyper | hypo
    const shift = rx.mediastinumShift || 0; // + derecha del visor (izq paciente), - izq visor (der paciente)
    const hScale = rx.heartScale || 1.0;
    const diaphY = vol === 'hyper' ? 292 : (vol === 'hypo' ? 248 : 272);
    const lungTint = vol === 'hyper' ? '#0b1019' : (vol === 'hypo' ? '#3a4659' : '#161f2e');

    let svg = `<svg class="visual-svg rx-svg ${invert ? 'rx-inverted' : ''}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Radiografía de tórax">
      <defs>
        <filter id="rxBlur_${uid}" x="-25%" y="-25%" width="150%" height="150%">
          <feGaussianBlur stdDeviation="7" />
        </filter>
        <filter id="rxSoft_${uid}" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="3.2" />
        </filter>
        <radialGradient id="rxBg_${uid}" cx="50%" cy="46%" r="62%">
          <stop offset="0%" stop-color="#1c2432" />
          <stop offset="68%" stop-color="#0b1018" />
          <stop offset="100%" stop-color="#04060a" />
        </radialGradient>
        <linearGradient id="rxSpine_${uid}" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#64748b" stop-opacity="0.25" />
          <stop offset="50%" stop-color="#cbd5e1" stop-opacity="0.65" />
          <stop offset="100%" stop-color="#64748b" stop-opacity="0.25" />
        </linearGradient>
        <radialGradient id="rxHeart_${uid}" cx="45%" cy="55%" r="58%">
          <stop offset="0%" stop-color="#e2e8f0" stop-opacity="0.93" />
          <stop offset="75%" stop-color="#cbd5e1" stop-opacity="0.86" />
          <stop offset="100%" stop-color="#94a3b8" stop-opacity="0.55" />
        </radialGradient>
        <clipPath id="clipRightLung_${uid}">
          <path d="M 196 58 C 142 54, 88 92, 68 158 C 56 205, 56 254, 64 ${diaphY + 12} C 102 ${diaphY - 12}, 152 ${diaphY - 14}, 198 ${diaphY + 2} Z" />
        </clipPath>
        <clipPath id="clipLeftLung_${uid}">
          <path d="M 244 58 C 298 54, 352 92, 372 158 C 384 205, 384 254, 376 ${diaphY + 16} C 338 ${diaphY - 6}, 288 ${diaphY - 6}, 242 ${diaphY + 8} Z" />
        </clipPath>
      </defs>

      <!-- Fondo Negatoscopio -->
      <rect width="${W}" height="${H}" fill="url(#rxBg_${uid})" />

      <!-- Contorno de partes blandas (hombros y caja torácica) -->
      <path d="M 18 350 L 22 142 C 26 90, 82 54, 152 44 L 166 12 L 274 12 L 288 44 C 358 54, 414 90, 418 142 L 422 350 Z"
            fill="#475569" fill-opacity="0.26" stroke="#64748b" stroke-opacity="0.25" stroke-width="1.5" />

      <!-- Columna vertebral torácica -->
      <rect x="200" y="16" width="40" height="310" rx="8" fill="url(#rxSpine_${uid})" />
      ${Array.from({ length: 11 }, (_, i) => `<rect x="204" y="${26 + i * 26}" width="32" height="19" rx="3" fill="#e2e8f0" fill-opacity="0.24" stroke="#94a3b8" stroke-opacity="0.22" stroke-width="0.8" />`).join('')}

      <!-- Campos Pulmonares base (Der paciente = izq imagen; Izq paciente = der imagen) -->
      <path d="M 198 58 C 142 54, 88 92, 68 158 C 56 205, 56 254, 64 ${diaphY + 12} C 102 ${diaphY - 12}, 152 ${diaphY - 14}, 200 ${diaphY + 2} Z"
            fill="${rx.rightLungBg || lungTint}" />
      <path d="M 242 58 C 298 54, 352 92, 372 158 C 384 205, 384 254, 376 ${diaphY + 16} C 338 ${diaphY - 6}, 288 ${diaphY - 6}, 240 ${diaphY + 8} Z"
            fill="${rx.leftLungBg || lungTint}" />

      <!-- Trama vascular pulmonar normal (modular según patología) -->
      ${renderLungVessels(rx.vessels || 'normal', uid)}

      <!-- Parrilla costal (arcos posteriores + clavículas) -->
      ${renderRibCage(vol)}

      <!-- Abdomen / Hígado + Cámara gástrica bajo hemidiafragma izq -->
      <path d="M 56 ${diaphY + 14} C 102 ${diaphY - 14}, 162 ${diaphY - 16}, 220 ${diaphY + 4} C 278 ${diaphY - 8}, 338 ${diaphY - 6}, 384 ${diaphY + 18} L 392 350 L 48 350 Z"
            fill="#94a3b8" fill-opacity="0.48" />
      ${rx.hideGastricBubble ? '' : `<ellipse cx="308" cy="${diaphY + 34}" rx="34" ry="16" fill="#0f172a" fill-opacity="0.72" filter="url(#rxSoft_${uid})" />`}

      <!-- Patología intrapulmonar / pleural ANTES o SOBRE silueta -->
      ${renderRxPathologyLayer(rx.kind, uid, diaphY, shift)}

      <!-- Silueta Cardíaca y Mediastino -->
      ${renderHeartAndMediastinum(rx, uid, diaphY, shift, hScale)}

      <!-- Columna aérea traqueal y bronquios principales -->
      <g opacity="0.88">
        <path d="M ${220 + shift * 0.45} 14 L ${220 + shift * 0.7} 118" stroke="#020617" stroke-width="12" stroke-linecap="round" />
        <path d="M ${220 + shift * 0.7} 116 L ${192 + shift * 0.6} 142 M ${220 + shift * 0.7} 116 L ${250 + shift * 0.6} 146"
              stroke="#020617" stroke-width="7.5" stroke-linecap="round" />
        <path d="M ${220 + shift * 0.45} 14 L ${220 + shift * 0.7} 118" stroke="#334155" stroke-width="14" stroke-opacity="0.32" fill="none" />
      </g>

      <!-- Patologías de plano anterior / superpuestas (Masa mediastínica, Pila botón, Timo) -->
      ${renderRxForegroundLayer(rx.kind, uid, diaphY, shift)}

      <!-- Marcadores radiológicos estándar -->
      <rect x="12" y="10" width="24" height="24" rx="5" fill="rgba(15,23,42,0.8)" stroke="#94a3b8" stroke-width="1" />
      <text x="24" y="27" text-anchor="middle" font-family="ui-monospace,Consolas,monospace" font-size="14" font-weight="800" fill="#f8fafc">D</text>
      <text x="${W - 12}" y="24" text-anchor="end" font-family="ui-monospace,Consolas,monospace" font-size="10.5" font-weight="700" fill="#94a3b8">${esc(rx.proj || 'RX TÓRAX AP/PA')}</text>

      <!-- Overlays de Hallazgos (solo cuando se revelan) -->
      ${showOverlay ? renderRxOverlays(rx.kind, diaphY, shift) : ''}
    </svg>`;
    return svg;
  }

  function renderRibCage(vol) {
    const step = vol === 'hyper' ? 24 : (vol === 'hypo' ? 20 : 22);
    const count = vol === 'hyper' ? 10 : (vol === 'hypo' ? 7 : 9);
    const droop = vol === 'hyper' ? 6 : 16;
    let out = '<g fill="none" stroke="#cbd5e1" stroke-linecap="round">';
    for (let i = 0; i < count; i++) {
      const y = 66 + i * step;
      const spread = 122 + Math.sin((i / Math.max(1, count - 1)) * Math.PI) * 34;
      // Costillas posteriores
      out += `<path d="M 206 ${y} Q ${206 - spread * 0.55} ${y - 7}, ${206 - spread} ${y + droop}" stroke-width="4.2" stroke-opacity="0.20" />`;
      out += `<path d="M 234 ${y} Q ${234 + spread * 0.55} ${y - 7}, ${234 + spread} ${y + droop}" stroke-width="4.2" stroke-opacity="0.20" />`;
    }
    // Clavículas simétricas
    out += `<path d="M 200 62 Q 145 50, 82 64" stroke-width="6" stroke-opacity="0.45" />`;
    out += `<path d="M 240 62 Q 295 50, 358 64" stroke-width="6" stroke-opacity="0.45" />`;
    out += '</g>';
    return out;
  }

  function renderLungVessels(mode, uid) {
    if (mode === 'oligoemic') {
      return `<g stroke="#94a3b8" stroke-opacity="0.14" stroke-width="1.4" fill="none">
        <path d="M 190 155 Q 160 150, 138 140 M 190 165 Q 162 175, 144 192" />
        <path d="M 250 155 Q 280 150, 302 140 M 250 165 Q 278 175, 296 192" />
      </g>`;
    }
    const op = mode === 'congested' ? 0.55 : (mode === 'noRight' ? 0.28 : 0.25);
    const rightOp = mode === 'noRight' ? 0.0 : op;
    const leftOp = mode === 'noLeft' ? 0.0 : op;
    return `
      <g stroke="#cbd5e1" fill="none" stroke-linecap="round">
        <g stroke-opacity="${rightOp}" stroke-width="${mode === 'congested' ? 2.8 : 1.7}">
          <path d="M 192 152 Q 152 132, 118 112 M 192 158 Q 145 158, 102 162 M 192 168 Q 155 196, 120 228 M 184 176 Q 168 214, 152 248" />
          ${mode === 'congested' ? '<path d="M 192 142 Q 165 104, 142 78 M 176 146 Q 134 114, 96 96" stroke-width="2.4" />' : ''}
        </g>
        <g stroke-opacity="${leftOp}" stroke-width="${mode === 'congested' ? 2.8 : 1.7}">
          <path d="M 248 152 Q 288 132, 322 112 M 248 158 Q 295 158, 338 162 M 248 168 Q 285 196, 320 228 M 256 176 Q 272 214, 288 248" />
          ${mode === 'congested' ? '<path d="M 248 142 Q 275 104, 298 78 M 264 146 Q 306 114, 344 96" stroke-width="2.4" />' : ''}
        </g>
      </g>
    `;
  }

  function renderHeartAndMediastinum(rx, uid, diaphY, shift, hScale) {
    if (rx.kind === 'fallot') {
      // Corazón en bota / zueco (punta elevada + arco pulmonar cóncavo "hachazo")
      return `<g transform="translate(${shift},0)">
        <path d="M 200 108 L 238 108 L 242 152 C 254 166, 266 168, 286 178 C 314 192, 320 218, 304 236 C 288 254, 248 264, 210 262 C 186 260, 174 236, 178 202 C 182 172, 194 140, 200 108 Z"
              fill="url(#rxHeart_${uid})" filter="url(#rxSoft_${uid})" />
      </g>`;
    }
    const cx = 226 + shift;
    const cy = diaphY - 42;
    const rxW = 54 * hScale;
    const ryH = 62 * hScale;
    return `<g transform="translate(${shift},0)">
      <!-- Mediastino superior -->
      <path d="M 196 58 L 244 58 L 248 146 L 192 146 Z" fill="#cbd5e1" fill-opacity="0.56" filter="url(#rxSoft_${uid})" />
      <!-- Silueta cardíaca (2/3 hacia la izquierda del paciente = derecha de imagen) -->
      <path d="M 194 144 C 178 168, 174 218, 186 ${diaphY - 6} C 216 ${diaphY + 8}, ${266 + (hScale - 1) * 58} ${diaphY + 4}, ${296 + (hScale - 1) * 72} ${diaphY - 12} C ${306 + (hScale - 1) * 68} ${diaphY - 46}, ${290 + (hScale - 1) * 44} ${cy - ryH * 0.55}, 248 142 Z"
            fill="url(#rxHeart_${uid})" filter="url(#rxSoft_${uid})" />
    </g>`;
  }

  function renderRxPathologyLayer(kind, uid, diaphY, shift) {
    if (kind === 'pneumonia_rul') {
      // Neumonía lobar LSD: opacidad densa homogénea delimitada por cisura menor + broncograma aéreo
      return `<g clip-path="url(#clipRightLung_${uid})">
        <path d="M 70 60 L 202 60 L 202 164 L 62 164 Z" fill="#e2e8f0" fill-opacity="0.78" filter="url(#rxBlur_${uid})" />
        <line x1="66" y1="164" x2="200" y2="164" stroke="#f8fafc" stroke-width="2.2" stroke-opacity="0.82" />
        <!-- Broncograma aéreo oscuro ramificado dentro de la condensación -->
        <g stroke="#0f172a" stroke-opacity="0.78" stroke-linecap="round" fill="none">
          <path d="M 190 132 L 154 118 L 128 98 M 154 118 L 122 128 M 168 124 L 146 146 M 136 104 L 114 94" stroke-width="3.2" />
          <path d="M 128 98 L 106 86 M 122 128 L 98 136" stroke-width="1.9" />
        </g>
      </g>`;
    }

    if (kind === 'effusion') {
      // Derrame pleural derecho con signo del menisco (curva de Damoiseau) obliterando seno costofrénico
      return `<g clip-path="url(#clipRightLung_${uid})">
        <path d="M 54 148 C 68 202, 114 234, 204 230 L 204 295 L 54 295 Z"
              fill="#e2e8f0" fill-opacity="0.86" filter="url(#rxSoft_${uid})" />
        <path d="M 56 154 C 72 204, 116 232, 202 228" fill="none" stroke="#f8fafc" stroke-width="2.2" stroke-opacity="0.72" />
      </g>`;
    }

    if (kind === 'pneumothorax') {
      // Neumotórax a tensión derecho: hiperclaridad total periférica sin trama + línea pleural visceral + muñón colapsado
      return `<g clip-path="url(#clipRightLung_${uid})">
        <rect x="46" y="46" width="162" height="260" fill="#030508" fill-opacity="0.86" />
        <!-- Pulmón derecho colapsado hacia el hilio -->
        <path d="M 198 118 C 166 122, 146 152, 148 192 C 150 226, 170 246, 198 248 Z"
              fill="#64748b" fill-opacity="0.58" filter="url(#rxSoft_${uid})" />
        <!-- Línea pleural visceral nítida -->
        <path d="M 192 116 C 160 124, 144 156, 146 196 C 148 228, 168 248, 196 250"
              fill="none" stroke="#f1f5f9" stroke-width="2.1" stroke-opacity="0.92" />
      </g>`;
    }

    if (kind === 'bronchiolitis') {
      // Bronquiolitis: engrosamiento peribronquial perihiliar + atelectasia subsegmentaria en banda LSD
      return `<g>
        <g clip-path="url(#clipRightLung_${uid})">
          <ellipse cx="176" cy="166" rx="34" ry="44" fill="#cbd5e1" fill-opacity="0.34" filter="url(#rxBlur_${uid})" />
          <path d="M 196 122 L 106 106 L 104 118 L 194 134 Z" fill="#e2e8f0" fill-opacity="0.68" filter="url(#rxSoft_${uid})" />
        </g>
        <g clip-path="url(#clipLeftLung_${uid})">
          <ellipse cx="264" cy="170" rx="36" ry="46" fill="#cbd5e1" fill-opacity="0.32" filter="url(#rxBlur_${uid})" />
        </g>
      </g>`;
    }

    if (kind === 'foreign_body') {
      // Aspiración de cuerpo extraño (mecanismo valvular bronquio fuente der -> hiperinsuflación unilateral derecha)
      return `<g>
        <g clip-path="url(#clipRightLung_${uid})">
          <rect x="48" y="48" width="156" height="260" fill="#03060c" fill-opacity="0.65" />
        </g>
        <g clip-path="url(#clipLeftLung_${uid})">
          <rect x="240" y="48" width="156" height="260" fill="#94a3b8" fill-opacity="0.22" />
        </g>
      </g>`;
    }

    if (kind === 'edema') {
      // Edema pulmonar: alas de mariposa perihiliares bilaterales + líneas B de Kerley basales
      return `<g>
        <g clip-path="url(#clipRightLung_${uid})">
          <path d="M 200 112 C 148 110, 108 136, 104 176 C 102 214, 136 240, 200 242 Z"
                fill="#e2e8f0" fill-opacity="0.64" filter="url(#rxBlur_${uid})" />
          <!-- Líneas B de Kerley (horizontales cortas en periferia basal) -->
          <g stroke="#f8fafc" stroke-width="1.6" stroke-opacity="0.82">
            <line x1="66" y1="224" x2="88" y2="224" /><line x1="64" y1="236" x2="86" y2="236" /><line x1="66" y1="248" x2="90" y2="248" />
          </g>
        </g>
        <g clip-path="url(#clipLeftLung_${uid})">
          <path d="M 240 112 C 292 110, 332 136, 336 176 C 338 214, 304 240, 240 242 Z"
                fill="#e2e8f0" fill-opacity="0.64" filter="url(#rxBlur_${uid})" />
          <g stroke="#f8fafc" stroke-width="1.6" stroke-opacity="0.82">
            <line x1="352" y1="228" x2="374" y2="228" /><line x1="354" y1="240" x2="376" y2="240" /><line x1="350" y1="252" x2="372" y2="252" />
          </g>
        </g>
      </g>`;
    }

    if (kind === 'emh') {
      // Enfermedad de Membrana Hialina: vidrio esmerilado difuso bilateral + broncogramas aéreos periféricos
      let dots = '';
      for (let y = 74; y < diaphY - 4; y += 11) {
        for (let x = 74; x < 368; x += 12) {
          if (x > 195 && x < 245) continue;
          const op = 0.20 + (((x * 13 + y * 7) % 10) * 0.032);
          dots += `<circle cx="${x + (y % 5)}" cy="${y}" r="3.4" fill="#e2e8f0" fill-opacity="${op.toFixed(2)}" />`;
        }
      }
      return `<g>
        <g clip-path="url(#clipRightLung_${uid})">
          <rect x="52" y="54" width="154" height="220" fill="#cbd5e1" fill-opacity="0.54" />
          ${dots}
          <path d="M 194 146 L 146 130 L 114 114 M 194 156 L 138 164 L 106 172 M 190 166 L 144 202" stroke="#0f172a" stroke-width="2.6" stroke-opacity="0.72" fill="none" stroke-linecap="round" />
        </g>
        <g clip-path="url(#clipLeftLung_${uid})">
          <rect x="236" y="54" width="154" height="220" fill="#cbd5e1" fill-opacity="0.54" />
          ${dots}
          <path d="M 246 146 L 294 130 L 326 114 M 246 156 L 302 164 L 334 172 M 250 166 L 296 202" stroke="#0f172a" stroke-width="2.6" stroke-opacity="0.72" fill="none" stroke-linecap="round" />
        </g>
      </g>`;
    }

    if (kind === 'ttrn') {
      // TTRN: trama perihiliar radiada prominente + cisuritis derecha marcada + leve congestión
      return `<g>
        <g clip-path="url(#clipRightLung_${uid})">
          <g stroke="#e2e8f0" stroke-opacity="0.62" stroke-width="2.8" fill="none" stroke-linecap="round" filter="url(#rxSoft_${uid})">
            <path d="M 198 148 L 130 116 M 198 158 L 112 152 M 196 170 L 122 204 M 192 180 L 146 238" />
          </g>
          <!-- Cisura menor engrosada con líquido (Cisuritis) -->
          <path d="M 198 168 L 76 172" stroke="#f8fafc" stroke-width="3.4" stroke-opacity="0.92" stroke-linecap="round" />
        </g>
        <g clip-path="url(#clipLeftLung_${uid})">
          <g stroke="#e2e8f0" stroke-opacity="0.58" stroke-width="2.8" fill="none" stroke-linecap="round" filter="url(#rxSoft_${uid})">
            <path d="M 242 148 L 310 116 M 242 158 L 328 152 M 244 170 L 318 204 M 248 180 L 294 238" />
          </g>
        </g>
      </g>`;
    }

    if (kind === 'cdh') {
      // Hernia Diafragmática Congénita Izquierda (Bochdalek): múltiples asas quísticas aéreas en hemitórax izquierdo
      return `<g clip-path="url(#clipLeftLung_${uid})">
        <rect x="236" y="70" width="154" height="225" fill="#cbd5e1" fill-opacity="0.34" />
        <!-- Asas intestinales llenas de aire (imágenes quísticas con paredes radiopacas) -->
        <g fill="#05080f" fill-opacity="0.86" stroke="#e2e8f0" stroke-width="3.2" stroke-opacity="0.82">
          <ellipse cx="304" cy="242" rx="34" ry="22" />
          <ellipse cx="342" cy="206" rx="26" ry="20" />
          <ellipse cx="288" cy="196" rx="24" ry="18" />
          <ellipse cx="324" cy="158" rx="25" ry="19" />
          <ellipse cx="286" cy="144" rx="20" ry="16" />
          <ellipse cx="322" cy="118" rx="18" ry="14" />
        </g>
      </g>`;
    }

    return '';
  }

  function renderRxForegroundLayer(kind, uid, diaphY, shift) {
    if (kind === 'thymus') {
      // Timo normal: "Signo de la vela de barco" en mediastino superior derecho + borde ondulado costal
      return `<path d="M 198 76 L 124 148 C 148 154, 174 154, 198 150 Z"
                    fill="#e2e8f0" fill-opacity="0.82" filter="url(#rxSoft_${uid})" />
              <path d="M 196 80 Q 178 96, 174 104 Q 160 114, 152 124 Q 138 134, 126 146 L 196 148"
                    fill="#cbd5e1" fill-opacity="0.45" />`;
    }

    if (kind === 'mediastinal_mass') {
      // Masa mediastínica anterior voluminosa lobulada (Linfoma T) desviando y comprimiendo tráquea
      return `<g>
        <path d="M 140 72 C 118 96, 114 148, 134 176 C 154 202, 200 198, 224 196 C 260 196, 304 186, 310 150 C 316 112, 290 74, 252 68 C 218 62, 164 56, 140 72 Z"
              fill="#e2e8f0" fill-opacity="0.84" filter="url(#rxBlur_${uid})" />
        <path d="M 148 78 C 128 100, 126 146, 146 170 C 176 192, 266 190, 298 152 C 306 116, 282 80, 246 74 Z"
              fill="#f1f5f9" fill-opacity="0.58" filter="url(#rxSoft_${uid})" />
      </g>`;
    }

    if (kind === 'button_battery') {
      // Pila de botón en esófago superior: cuerpo metálico redondo muy denso con signo del DOBLE HALO concéntrico
      return `<g>
        <circle cx="220" cy="86" r="21" fill="#f8fafc" fill-opacity="0.96" />
        <circle cx="220" cy="86" r="16.5" fill="none" stroke="#64748b" stroke-width="2.2" stroke-opacity="0.88" />
        <circle cx="220" cy="86" r="14.2" fill="#e2e8f0" fill-opacity="0.96" />
      </g>`;
    }

    return '';
  }

  function renderNeckRxSvg(caseObj, showOverlay, invert) {
    const W = 440;
    const H = 350;
    const uid = caseObj.id;
    return `<svg class="visual-svg rx-svg ${invert ? 'rx-inverted' : ''}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Radiografía cervical AP de vía aérea superior">
      <defs>
        <radialGradient id="neckBg_${uid}" cx="50%" cy="45%" r="60%">
          <stop offset="0%" stop-color="#222d3e" />
          <stop offset="100%" stop-color="#05070c" />
        </radialGradient>
        <filter id="neckSoft_${uid}" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2.5" />
        </filter>
      </defs>
      <rect width="${W}" height="${H}" fill="url(#neckBg_${uid})" />
      <!-- Partes blandas cuello y hombros -->
      <path d="M 136 16 L 146 190 C 96 206, 46 238, 30 350 L 410 350 C 394 238, 344 206, 294 190 L 304 16 Z"
            fill="#64748b" fill-opacity="0.34" />
      <!-- Columna cervical -->
      <rect x="184" y="18" width="72" height="316" rx="10" fill="#cbd5e1" fill-opacity="0.36" />
      ${Array.from({ length: 9 }, (_, i) => `<rect x="190" y="${26 + i * 32}" width="60" height="23" rx="4" fill="#e2e8f0" fill-opacity="0.28" />`).join('')}
      <!-- Ápices pulmonares -->
      <path d="M 78 350 C 86 276, 134 248, 190 250 L 190 350 Z" fill="#0f172a" fill-opacity="0.72" />
      <path d="M 362 350 C 354 276, 306 248, 250 250 L 250 350 Z" fill="#0f172a" fill-opacity="0.72" />
      <!-- Clavículas -->
      <path d="M 194 252 Q 134 240, 74 258" fill="none" stroke="#e2e8f0" stroke-width="7" stroke-opacity="0.48" stroke-linecap="round" />
      <path d="M 246 252 Q 306 240, 366 258" fill="none" stroke="#e2e8f0" stroke-width="7" stroke-opacity="0.48" stroke-linecap="round" />

      <!-- Columna aérea supraglótica + ESTRECHAMIENTO SUBGLÓTICO EN CAMPANARIO / TORRE DE IGLESIA -->
      <path d="M 198 30 L 242 30 L 240 88 C 234 102, 224 114, 222 132 L 222 152 C 228 178, 234 196, 234 224 L 234 334 L 206 334 L 206 224 C 206 196, 212 178, 218 152 L 218 132 C 216 114, 206 102, 200 88 Z"
            fill="#020617" fill-opacity="0.92" filter="url(#neckSoft_${uid})" />
      <!-- Paredes subglóticas edematosas (pérdida de hombros cuadrados normales) -->
      <path d="M 194 118 Q 214 146, 204 188" fill="none" stroke="#f1f5f9" stroke-width="3" stroke-opacity="0.55" />
      <path d="M 246 118 Q 226 146, 236 188" fill="none" stroke="#f1f5f9" stroke-width="3" stroke-opacity="0.55" />

      <rect x="12" y="10" width="24" height="24" rx="5" fill="rgba(15,23,42,0.8)" stroke="#94a3b8" stroke-width="1" />
      <text x="24" y="27" text-anchor="middle" font-family="ui-monospace,Consolas,monospace" font-size="14" font-weight="800" fill="#f8fafc">D</text>
      <text x="${W - 12}" y="24" text-anchor="end" font-family="ui-monospace,Consolas,monospace" font-size="10.5" font-weight="700" fill="#94a3b8">RX CERVICAL AP</text>

      ${showOverlay ? `
        <g>
          <path d="M 205 198 L 220 122 L 235 198" fill="none" stroke="#fbbf24" stroke-width="2.5" stroke-dasharray="5 3" />
          <line x1="296" y1="146" x2="230" y2="146" stroke="#fbbf24" stroke-width="2.2" />
          <circle cx="228" cy="146" r="4" fill="#fbbf24" />
          <rect x="296" y="128" width="136" height="36" rx="6" fill="rgba(15,23,42,0.92)" stroke="#fbbf24" stroke-width="1.3" />
          <text x="304" y="143" font-family="system-ui,sans-serif" font-size="11" font-weight="800" fill="#fbbf24">Signo del Campanario</text>
          <text x="304" y="157" font-family="system-ui,sans-serif" font-size="9.5" fill="#e2e8f0">Estrechamiento subglótico</text>
        </g>` : ''}
    </svg>`;
  }

  function rxCallout(x1, y1, x2, y2, title, sub, color) {
    const c = color || '#38bdf8';
    const boxW = Math.max(title.length * 6.5, (sub || '').length * 5.6) + 18;
    const bx = Math.min(432 - boxW, Math.max(8, x1 > x2 ? x1 : x1 - boxW));
    const by = Math.min(308, Math.max(36, y1 - 18));
    return `<g>
      <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="2.2" />
      <circle cx="${x2}" cy="${y2}" r="4.2" fill="${c}" />
      <rect x="${bx}" y="${by}" width="${boxW.toFixed(0)}" height="${sub ? 34 : 21}" rx="6" fill="rgba(15,23,42,0.93)" stroke="${c}" stroke-width="1.3" />
      <text x="${bx + 8}" y="${by + 14}" font-family="system-ui,sans-serif" font-size="10.5" font-weight="800" fill="${c}">${esc(title)}</text>
      ${sub ? `<text x="${bx + 8}" y="${by + 27}" font-family="system-ui,sans-serif" font-size="9.2" fill="#e2e8f0">${esc(sub)}</text>` : ''}
    </g>`;
  }

  function renderRxOverlays(kind, diaphY, shift) {
    if (kind === 'thymus') {
      return `
        <path d="M 198 76 L 122 148 L 198 152 Z" fill="none" stroke="#22c55e" stroke-width="2.3" stroke-dasharray="5 3" />
        ${rxCallout(108, 92, 152, 126, 'Vela tímica normal', 'Sin efecto de masa ni desviación', '#22c55e')}
        ${rxCallout(266, 86, 224, 86, 'Tráquea central', 'Descarta masa compresiva', '#38bdf8')}
      `;
    }
    if (kind === 'pneumonia_rul') {
      return `
        <line x1="66" y1="164" x2="200" y2="164" stroke="#fbbf24" stroke-width="2.4" stroke-dasharray="6 3" />
        ${rxCallout(260, 96, 150, 118, 'Broncograma aéreo', 'Vía aérea permeable en LSD', '#38bdf8')}
        ${rxCallout(254, 176, 146, 164, 'Cisura menor nítida', 'Condensación lobar', '#fbbf24')}
      `;
    }
    if (kind === 'effusion') {
      return `
        <path d="M 56 154 C 72 204, 116 232, 202 228" fill="none" stroke="#fbbf24" stroke-width="2.8" stroke-dasharray="6 3" />
        ${rxCallout(242, 190, 116, 214, 'Signo del Menisco', 'Curva cóncava ascendente lateral', '#fbbf24')}
        ${rxCallout(238, 274, 78, 274, 'Seno borrado', 'Obliteración costofrénica', '#f87171')}
      `;
    }
    if (kind === 'pneumothorax') {
      return `
        <path d="M 192 116 C 160 124, 144 156, 146 196 C 148 228, 168 248, 196 250" fill="none" stroke="#f87171" stroke-width="2.8" stroke-dasharray="5 3" />
        ${rxCallout(16, 112, 102, 144, 'Sin trama vascular', 'Aire pleural libre', '#f87171')}
        ${rxCallout(256, 146, 150, 172, 'Línea pleural visceral', 'Borde del pulmón colapsado', '#fbbf24')}
        ${rxCallout(266, 76, 232, 76, 'Desviación contralateral', 'Tensión -> punción 2º EIC/5º', '#f87171')}
      `;
    }
    if (kind === 'bronchiolitis') {
      return `
        <line x1="60" y1="${diaphY + 4}" x2="380" y2="${diaphY + 4}" stroke="#38bdf8" stroke-width="2" stroke-dasharray="6 3" />
        ${rxCallout(246, 104, 146, 114, 'Atelectasia en banda', 'LSD frecuente (NO es NAC)', '#fbbf24')}
        ${rxCallout(190, 314, 110, diaphY + 4, 'Diafragmas planos', 'Hiperinsuflación ≥9–10 cost.', '#38bdf8')}
      `;
    }
    if (kind === 'foreign_body') {
      return `
        <rect x="64" y="76" width="130" height="190" rx="12" fill="none" stroke="#fbbf24" stroke-width="2.2" stroke-dasharray="6 4" />
        ${rxCallout(248, 118, 134, 152, 'Hiperclaridad unilateral', 'Atrapamiento aéreo valvular', '#fbbf24')}
        ${rxCallout(266, 78, 229, 78, 'Mediastino desplazado', 'Hacia lado sano (izq.)', '#f87171')}
      `;
    }
    if (kind === 'edema') {
      return `
        <!-- Línea ICT -->
        <line x1="176" y1="${diaphY - 22}" x2="328" y2="${diaphY - 22}" stroke="#f87171" stroke-width="2.4" />
        <line x1="64" y1="${diaphY + 12}" x2="376" y2="${diaphY + 12}" stroke="#38bdf8" stroke-width="1.8" stroke-dasharray="5 3" />
        ${rxCallout(252, 100, 148, 154, 'Alas de mariposa', 'Infiltrado alveolar perihiliar', '#fbbf24')}
        ${rxCallout(242, 236, 304, diaphY - 22, 'Cardiomegalia (ICT >0,55)', 'Líneas B de Kerley en bases', '#f87171')}
      `;
    }
    if (kind === 'fallot') {
      return `
        <path d="M 244 152 Q 258 172, 286 178" fill="none" stroke="#fbbf24" stroke-width="3" />
        <circle cx="304" cy="222" r="18" fill="none" stroke="#f87171" stroke-width="2.4" stroke-dasharray="4 3" />
        ${rxCallout(274, 108, 256, 166, 'Hachazo pulmonar', 'Arco pulmonar cóncavo', '#fbbf24')}
        ${rxCallout(16, 132, 116, 160, 'Oligohemia pulmonar', 'Hipoaflujo (estenosis AP)', '#38bdf8')}
        ${rxCallout(262, 274, 304, 238, 'Punta elevada (HVD)', 'Corazón en bota / zueco', '#f87171')}
      `;
    }
    if (kind === 'emh') {
      return `
        ${rxCallout(240, 92, 136, 128, 'Vidrio esmerilado', 'Opacidad reticular fina difusa', '#fbbf24')}
        ${rxCallout(246, 178, 136, 164, 'Broncograma aéreo', 'Alcanza periferia pulmonar', '#38bdf8')}
        ${rxCallout(180, 294, 118, diaphY, 'Hipovolumen (<7 cost.)', 'Déficit de surfactante', '#f87171')}
      `;
    }
    if (kind === 'ttrn') {
      return `
        <line x1="76" y1="172" x2="198" y2="168" stroke="#fbbf24" stroke-width="3" stroke-dasharray="5 3" />
        ${rxCallout(248, 130, 148, 169, 'Cisuritis derecha', 'Líquido en cisura menor', '#fbbf24')}
        ${rxCallout(254, 224, 304, 186, 'Trama perihiliar', 'Reabsorción linfática lenta', '#38bdf8')}
      `;
    }
    if (kind === 'cdh') {
      return `
        <rect x="256" y="96" width="114" height="176" rx="12" fill="none" stroke="#f87171" stroke-width="2.4" stroke-dasharray="6 3" />
        ${rxCallout(16, 116, 266, 164, 'Asas en hemitórax izq.', 'Imágenes quísticas aéreas', '#f87171')}
        ${rxCallout(14, 210, 188, 196, 'Mediastino a derecha', 'Hipoplasia pulmonar + HTP', '#fbbf24')}
        ${rxCallout(210, 304, 308, 304, 'Abdomen excavado', 'Sin aire abdominal -> TET+SNG', '#38bdf8')}
      `;
    }
    if (kind === 'mediastinal_mass') {
      return `
        <ellipse cx="218" cy="130" rx="92" ry="64" fill="none" stroke="#f87171" stroke-width="2.5" stroke-dasharray="6 3" />
        ${rxCallout(266, 56, 232, 92, 'Tráquea comprimida', 'NO SEDAR · NO supino forzado', '#f87171')}
        ${rxCallout(14, 234, 152, 164, 'Masa mediastínica ant.', 'Descartar Linfoma T / LLA', '#fbbf24')}
      `;
    }
    if (kind === 'button_battery') {
      return `
        <circle cx="220" cy="86" r="26" fill="none" stroke="#f87171" stroke-width="2.4" stroke-dasharray="4 3" />
        ${rxCallout(268, 72, 238, 86, 'Signo del Doble Halo', 'Borde concéntrico ≠ moneda', '#f87171')}
        ${rxCallout(16, 152, 204, 96, 'EMERGENCIA <2 h', 'Miel si ≥1a y ≤12h + EDA ya', '#fbbf24')}
      `;
    }
    return '';
  }

  // =========================================================================
  // 4. BANCO COMPLETO DE 32 CASOS VISUALES (18 ECG + 14 RX DE TÓRAX)
  // =========================================================================
  const VISUAL_CASES = [
    // --------------------- ECG (18 CASOS) ---------------------
    {
      id: 'ECG-01',
      modality: 'ecg',
      category: 'trampa',
      title: 'Ritmo Sinusal Pediátrico Normal ("Patrón Juvenil" de Onda T)',
      ageTag: 'Escolar 6 años · Control sano',
      vignette: 'Escolar de 6 años asintomático. Se solicita ECG pre-deportivo por soplo inocente de Still grado II/VI. FC 98 lpm, PA normal, examen CV sin hallazgos patológicos.',
      question: 'Al revisar las derivaciones II y V1, ¿cuál es la interpretación correcta?',
      options: [
        'Variante pediátrica normal: ritmo sinusal con inversión juvenil fisiológica de onda T en V1–V3',
        'Isquemia subepicárdica anteroseptal — derivar a urgencias para troponinas',
        'Hipertrofia ventricular derecha severa con sobrecarga sistólica',
        'Miocarditis aguda — contraindicar actividad física y hospitalizar'
      ],
      correct: 0,
      systematic: [
        'Ritmo: Sinusal (onda P positiva en II precediendo cada QRS con PR constante).',
        'Frecuencia: ~98 lpm (rango normal escolar 6–10 años: 70–120 lpm).',
        'PR: 0,14 s (normal pediátrico 0,09–0,16 s).',
        'QRS: Estrecho (~0,07 s), morfología rS normal en V1.',
        'ST-T: Onda T invertida en V1 (y hasta V3) — HALLAZGO NORMAL hasta los 8–12 años ("patrón juvenil").'
      ],
      pearl: 'Trampa pediátrica #1: después de la 1ª semana de vida y hasta la adolescencia temprana, la onda T en precordiales derechas (V1–V3) es normalmente NEGATIVA. Una T positiva en V1 en un niño entre 1 semana y 8 años sí sugiere hipertrofia ventricular derecha (HVD).',
      ucVsEunacom: 'UC & EUNACOM coinciden: el soplo de Still típico NO requiere ECG ni ecocardiograma de rutina; si ya se tomó un ECG, jamás interpretar una T negativa en V1–V3 de un niño sano como isquemia.',
      fichaCode: 'HOSP-65',
      ecg: {
        leads: [
          { lead: 'DII', rhythm: 'sinus', rr: 0.61, pr: 0.14, rAmp: 1.05, tAmp: 0.28 },
          { lead: 'V1', rhythm: 'sinus', rr: 0.61, pr: 0.14, qAmp: 0, rAmp: 0.35, sAmp: -0.95, tAmp: -0.32, baseRatio: 0.50 }
        ],
        overlays: [
          { leadIdx: 0, type: 'arrow', t: 0.74, y: 80, label: 'P sinusal (+) en DII', color: '#16a34a' },
          { leadIdx: 1, type: 'box', t: 0.90, dt: 0.20, y: 66, h: 64, label: 'T (-) en V1: Normal en niños', color: '#2563eb' }
        ]
      }
    },
    {
      id: 'ECG-02',
      modality: 'ecg',
      category: 'pediatria',
      title: 'Taquicardia Supraventricular Paroxística (TSV · 230 lpm)',
      ageTag: 'Lactante 5 meses · Urgencias',
      vignette: 'Lactante de 5 meses consulta por irritabilidad, rechazo alimentario y palidez de 4 h. Sin fiebre. Monitor: FC 230 lpm fija (sin variación al llanto), PA 78/48 mmHg, llene capilar 2 s, alerta.',
      question: '¿Cuál es el diagnóstico y la primera medida terapéutica en este paciente hemodinámicamente estable?',
      options: [
        'Taquicardia sinusal reactiva → bolo de SF 20 mL/kg y paracetamol',
        'TSV paroxística → maniobras vagales (hielo facial 15–30 s) y, si persiste, Adenosina 0,1 mg/kg EV bolo rápido',
        'TSV paroxística → Cardioversión eléctrica sincronizada inmediata 2 J/kg sin sedación',
        'Flutter auricular → Amiodarona 5 mg/kg EV en 60 minutos'
      ],
      correct: 1,
      systematic: [
        'Ritmo: Regular estricto sin variabilidad RR (fijo a diferencia de taquicardia sinusal).',
        'Frecuencia: ~230 lpm (en lactantes TSV suele ser >220 lpm; en niños >180 lpm).',
        'Ondas P: Ausentes o indistinguibles (ocultas en QRS/T).',
        'QRS: Estrecho (<0,09 s en pediatría).',
        'Contexto: Paciente estable (sin shock ni compromiso conciencia) → vagales → Adenosina.'
      ],
      pearl: 'TSV es la arritmia sintomática más frecuente en pediatría. Diferencial clave vs taquicardia sinusal: en TSV la FC es >220 lpm (lactante), fija sin variabilidad y sin ondas P claras. Adenosina se pasa en bolo ultrarrápido con llave de 3 pasos + lavado inmediato con SF 5–10 mL.',
      ucVsEunacom: 'PALS 2025 / UC: Estable → maniobra vagal (bolsa de hielo en frente/puente nasal sin obstruir vía aérea; NUNCA presión ocular) → Adenosina 0,1 mg/kg (máx 6 mg) → 2ª dosis 0,2 mg/kg (máx 12 mg). Inestable (shock/hipotensión) → Cardioversión sincronizada 0,5–1 → 2 J/kg.',
      fichaCode: 'HOSP-65',
      ecg: {
        leads: [
          { lead: 'DII', rhythm: 'sinus', rr: 0.26, noP: true, pr: 0.0, qAmp: -0.05, rAmp: 1.18, sAmp: -0.20, stDur: 0.03, tAmp: 0.22, tSigma: 0.025 }
        ],
        overlays: [
          { leadIdx: 0, type: 'bracket', t1: 0.65, t2: 0.91, y: 186, label: 'RR fijo 0,26s (~230 lpm)', color: '#dc2626' },
          { leadIdx: 0, type: 'box', t: 1.90, dt: 0.24, y: 40, h: 120, label: 'QRS estrecho sin onda P', color: '#2563eb' }
        ]
      }
    },
    {
      id: 'ECG-03',
      modality: 'ecg',
      category: 'pediatria',
      title: 'Síndrome de Wolff-Parkinson-White (WPW — Onda Delta)',
      ageTag: 'Adolescente 14 años · Palpitaciones',
      vignette: 'Adolescente de 14 años con episodios breves de palpitaciones rápidas de inicio y término súbito. Actualmente asintomático en policlínico con FC 76 lpm.',
      question: '¿Qué hallazgo define este trazado y qué fármaco está CONTRAINDICADO si presentara fibrilación auricular preexcitada?',
      options: [
        'PR corto + onda Delta + QRS ancho (WPW) — contraindicados bloqueadores del nodo AV (adenosina, verapamilo, digoxina)',
        'Bloqueo completo de rama izquierda — contraindicados betabloqueadores',
        'Hipertrofia ventricular izquierda — contraindicado ejercicio aeróbico leve',
        'Bloqueo AV 1er grado — contraindicada la atropina'
      ],
      correct: 0,
      systematic: [
        'Ritmo: Sinusal regular (~76 lpm).',
        'Intervalo PR: CORTO (<0,12 s / <3 cuadritos).',
        'QRS: Empastamiento inicial ascendente (ONDA DELTA) que ensancha el QRS (>0,12 s).',
        'ST-T: Alteraciones secundarias de repolarización discordantes al QRS.',
        'Riesgo: Vía accesoria (haz de Kent) con conducción anterógrada rápida hacia ventrículo.'
      ],
      pearl: 'Triada clásica de preexcitación WPW: (1) PR corto <120 ms, (2) Onda Delta al inicio del QRS, (3) QRS ancho >120 ms. En FA preexcitada (QRS ancho irregularmente irregular), bloquear el nodo AV (verapamilo, diltiazem, adenosina, digoxina, amiodarona) desvía todos los impulsos por la vía accesoria → Fibrilación Ventricular.',
      ucVsEunacom: 'UC / Cardiología Pediátrica: todo paciente con patrón WPW requiere derivación a electrofisiología para estratificación de riesgo y eventual ablación por radiofrecuencia. En urgencias, FA preexcitada = Cardioversión eléctrica o Procainamida.',
      fichaCode: 'HOSP-65',
      ecg: {
        leads: [
          { lead: 'DII', rhythm: 'sinus', rr: 0.79, pr: 0.095, delta: 0.55, qAmp: 0, rAmp: 1.25, sAmp: -0.18, qrsScale: 1.35, tAmp: -0.22 }
        ],
        overlays: [
          { leadIdx: 0, type: 'box', t: 0.90, dt: 0.22, y: 42, h: 120, label: 'PR corto + Onda Delta', color: '#dc2626' },
          { leadIdx: 0, type: 'arrow', t: 1.77, y: 112, label: 'Empastamiento inicial (Delta)', color: '#d97706', fromBottom: true }
        ]
      }
    },
    {
      id: 'ECG-04',
      modality: 'ecg',
      category: 'pediatria',
      title: 'Síndrome de QT Largo (LQTS — QTc > 500 ms)',
      ageTag: 'Escolar 10 años · Síncope en piscina',
      vignette: 'Niña de 10 años sufre síncope brusco mientras nadaba en piscina, con recuperación rápida. Antecedente de tío fallecido súbitamente a los 22 años. Examen físico normal.',
      question: '¿Cuál es el diagnóstico electrocardiográfico y su complicación letal más temida?',
      options: [
        'Síndrome de QT largo (QTc >500 ms) — riesgo de Torsades de Pointes y muerte súbita',
        'Síndrome de Brugada — riesgo de bloqueo AV completo',
        'Repolarización precoz benigna — alta sin controles',
        'Pericarditis constrictiva — riesgo de taponamiento'
      ],
      correct: 0,
      systematic: [
        'Ritmo y FC: Sinusal a ~68 lpm (RR ≈ 0,88 s).',
        'PR y QRS: Normales (PR 0,15 s, QRS estrecho).',
        'Intervalo QT: Muy prolongado (~0,51 s; supera claramente la mitad del intervalo RR).',
        'QTc (Bazett = QT / √RR): ≈ 540 ms (patológico si ≥460 ms en niños/mujeres; riesgo extremo >500 ms).',
        'Pista clínica: Síncope en natación/ejercicio (LQT1) o susto/alarma auditiva (LQT2) = bandera roja absoluta.'
      ],
      pearl: 'Regla visual ultrarrápida en urgencias: si el final de la onda T pasa la MITAD del intervalo R-R, el QT está prolongado hasta demostrar lo contrario. Descartar siempre causas adquiridas reversibles: hipoK⁺, hipoMg²⁺, hipoCa²⁺ y fármacos (macrólidos, ondansetrón en dosis altas, antipsicóticos, antidepresivos).',
      ucVsEunacom: 'UC Síncope Pediátrico (HOSP-50): síncope de esfuerzo/natación + historia familiar de muerte súbita <40 a exige ECG obligatorio, suspender deporte competitivo, evitar fármacos QT-prolongadores (CredibleMeds) y derivar a Cardiología (betabloqueador Nadolol/Propranolol).',
      fichaCode: 'HOSP-50',
      ecg: {
        leads: [
          { lead: 'DII', rhythm: 'sinus', rr: 0.88, pr: 0.15, rAmp: 1.15, stDur: 0.25, tAmp: 0.34, tSigma: 0.056 }
        ],
        overlays: [
          { leadIdx: 0, type: 'bracket', t1: 1.13, t2: 1.65, y: 186, label: 'QT 0,52s (QTc ~550 ms > 1/2 RR)', color: '#dc2626' },
          { leadIdx: 0, type: 'arrow', t: 1.56, y: 112, label: 'Onda T tardía y ancha', color: '#2563eb' }
        ]
      }
    },
    {
      id: 'ECG-05',
      modality: 'ecg',
      category: 'disionias',
      title: 'Hiperkalemia Severa (Ondas T Picudas + QRS Ancho)',
      ageTag: 'Lactante 2 semanas / ERC · Urgencias',
      vignette: 'Recién nacido de 16 días con vómitos, deshidratación grave, hiponatremia 121 mEq/L y K⁺ sérico 7,4 mEq/L (sospecha crisis perdedora de sal por HSC). Monitor muestra el siguiente trazado.',
      question: '¿Cuál es la PRIMERA medida farmacológica EV inmediata para proteger el miocardio?',
      options: [
        'Gluconato de calcio 10% EV lento (0,5–1 mL/kg) para estabilizar la membrana miocárdica en 1–3 min',
        'Furosemida EV dosis única como única medida de emergencia',
        'Resina de intercambio (Kayexalate) VO y repetir K⁺ en 6 horas',
        'Amiodarona 5 mg/kg EV en bolo para estrechar el QRS'
      ],
      correct: 0,
      systematic: [
        'Ondas T: Altas, simétricas, picudas "en tienda de campaña" de base estrecha (sobre todo en V2–V4).',
        'Onda P: Aplanada / disminuida de amplitud con PR prolongado.',
        'QRS: Progresivamente ensanchado (>0,12 s) → alerta máxima de progresión a onda sinusoidal y FV/asistolia.',
        'Secuencia clásica HiperK: T picudas → PR largo / P plana → QRS ancho → patrón sinusoidal → PCR.'
      ],
      pearl: 'Con CUALQUIER cambio ECG por hiperkalemia (especialmente QRS ancho o P aplanada), el Gluconato de Calcio 10% EV es el paso #1 absoluto: actúa en 1–3 min estabilizando el umbral miocárdico (dura 30–60 min), pero NO baja el potasio sérico → asociar de inmediato medidas de redistribución (Insulina+Glucosa, Salbutamol NBZ, HCO₃⁻ si acidosis) y eliminación.',
      ucVsEunacom: 'UC / MINSAL (HOSP-12 + AMB-88): recordar que en RN de 1–3 semanas con ↓Na⁺ + ↑K⁺ + acidosis + shock hay que sospechar Hiperplasia Suprarrenal Congénita (déficit 21-OH) y agregar Hidrocortisona EV sin esperar laboratorio.',
      fichaCode: 'HOSP-12',
      ecg: {
        leads: [
          { lead: 'DII', rhythm: 'sinus', rr: 0.78, pAmp: 0.05, pr: 0.22, rAmp: 1.0, sAmp: -0.35, qrsScale: 1.65, stDur: 0.06, tAmp: 0.78, tSigma: 0.026 },
          { lead: 'V3', rhythm: 'sinus', rr: 0.78, pAmp: 0.04, pr: 0.22, qAmp: 0, rAmp: 0.85, sAmp: -0.45, qrsScale: 1.65, stDur: 0.05, tAmp: 1.15, tSigma: 0.024, baseRatio: 0.70 }
        ],
        overlays: [
          { leadIdx: 0, type: 'box', t: 0.90, dt: 0.34, y: 36, h: 98, label: 'P plana + PR largo + QRS ancho', color: '#d97706' },
          { leadIdx: 1, type: 'arrow', t: 1.37, y: 46, label: 'T picuda simétrica (tienda campaña)', color: '#dc2626' }
        ]
      }
    },
    {
      id: 'ECG-06',
      modality: 'ecg',
      category: 'disionias',
      title: 'Hipokalemia Severa (↓ST + T Aplanada + Onda U Prominente)',
      ageTag: 'Escolar 9 años · CAD en infusión insulina',
      vignette: 'Escolar de 9 años hospitalizada por cetoacidosis diabética en fase de corrección con insulina EV. Presenta debilidad muscular y calambres. K⁺ actual: 2,3 mEq/L.',
      question: '¿Qué alteraciones características muestra este trazado y qué otro electrolito debe verificarse siempre si la hipokalemia es refractaria?',
      options: [
        'Infradesnivel ST, onda T aplanada y onda U prominente — verificar siempre Magnesio (Mg²⁺)',
        'Ondas T picudas y acortamiento del QT — verificar siempre Calcio',
        'Supradesnivel ST cóncavo difuso — verificar siempre Fósforo',
        'Onda Delta y PR corto — verificar siempre Sodio'
      ],
      correct: 0,
      systematic: [
        'Ritmo y FC: Sinusal (~75 lpm).',
        'Segmento ST: Infradesnivelado (descenso plano/cóncavo).',
        'Onda T: Aplanada o invertida.',
        'Onda U: Prominente detrás de la T (a veces fusionada dando falsa apariencia de "QT largo", en realidad intervalo QU).',
        'Riesgo: Extrasístoles ventriculares y Torsades de Pointes.'
      ],
      pearl: 'Regla mnemotécnica visual: "Sin potasio no hay T, pero aparece la U" (T cae y sube la U). En CAD, si K⁺ <3,3–3,5 mEq/L, NO iniciar (o pausar) la insulina hasta reponer potasio. Si el K⁺ no sube pese a aportes, sospechar hipomagnesemia concomitante.',
      ucVsEunacom: 'UC / ISPAD CAD (HOSP-12 / HOSP-47): reposición EV periférica segura máx 40 mEq/L (velocidad habitual ≤0,3–0,5 mEq/kg/h con monitor ECG continuo en UCI si supera 0,5 mEq/kg/h).',
      fichaCode: 'HOSP-12',
      ecg: {
        leads: [
          { lead: 'V3', rhythm: 'sinus', rr: 0.80, pr: 0.15, rAmp: 1.05, sAmp: -0.25, stElev: -0.16, stShape: 'flat', stDur: 0.10, tAmp: 0.09, tSigma: 0.036, uAmp: 0.34 }
        ],
        overlays: [
          { leadIdx: 0, type: 'arrow', t: 1.18, y: 140, label: '↓ST + T aplanada', color: '#2563eb', fromBottom: true },
          { leadIdx: 0, type: 'box', t: 1.24, dt: 0.19, y: 80, h: 80, label: 'Onda U prominente', color: '#dc2626' }
        ]
      }
    },
    {
      id: 'ECG-07',
      modality: 'ecg',
      category: 'disionias',
      title: 'Hipocalcemia Severa (Segmento ST Isoeléctrico Prolongado)',
      ageTag: 'Recién nacido / Síndrome DiGeorge',
      vignette: 'Recién nacido de término con temblores gruesos, hiperexcitabilidad y episodio de laringoespasmo. Calcio iónico 0,72 mmol/L. Monitor ECG en UCI neonatal:',
      question: '¿Cómo se diferencia visualmente la prolongación del QT por hipocalcemia frente a la hipokalemia?',
      options: [
        'Prolongación del segmento ST plano (isoeléctrico) con onda T de morfología normal, sin onda U prominente',
        'Onda T ancha y bífida con segmento ST ausente',
        'Acortamiento marcado del segmento ST con onda J de Osborn',
        'Ensanchamiento aislado del complejo QRS con QTc normal'
      ],
      correct: 0,
      systematic: [
        'Ritmo y FC: Sinusal (~92 lpm).',
        'PR y QRS: Normales.',
        'Segmento ST: Marcadamente ALARGADO y plano (isoeléctrico).',
        'Onda T: Morfología y amplitud preservadas, simplemente "empujada" hacia la derecha.',
        'QTc: Prolongado (>480 ms) a expensas puramente del ST.'
      ],
      pearl: 'Clave visual de examen: Hipocalcemia "estira el segmento ST" como un cable plano dejando la T intacta al final; Hipercalcemia hace exactamente lo opuesto (acorta el ST y el QTc). En RN con hipocalcemia + cardiopatía conotroncal + ausencia de timo → pensar en microdeleción 22q11.2 (DiGeorge).',
      ucVsEunacom: 'Tapia / UC Neonatología (NEO-20): hipocalcemia sintomática (convulsión/tetania/QT largo) → Gluconato de calcio 10% 1–2 mL/kg EV muy lento (10–15 min) con monitor de FC (detener si bradicardia <100 lpm) y evitar extravasación.',
      fichaCode: 'NEO-20',
      ecg: {
        leads: [
          { lead: 'DII', rhythm: 'sinus', rr: 0.65, pr: 0.13, rAmp: 1.05, stDur: 0.24, tAmp: 0.28, tSigma: 0.032 }
        ],
        overlays: [
          { leadIdx: 0, type: 'bracket', t1: 0.96, t2: 1.20, y: 170, label: 'Segmento ST plano prolongado', color: '#dc2626' },
          { leadIdx: 0, type: 'arrow', t: 1.25, y: 108, label: 'Onda T normal desplazada', color: '#2563eb' }
        ]
      }
    },
    {
      id: 'ECG-08',
      modality: 'ecg',
      category: 'urgencias',
      title: 'Fibrilación Auricular (FA) con Respuesta Ventricular Rápida',
      ageTag: 'Adulto 68 años · Urgencias (EUNACOM)',
      vignette: 'Paciente de 68 años hipertenso consulta por palpitaciones y disnea leve de 12 h. PA 138/84 mmHg, SatO₂ 97%, afebril, sin dolor torácico ni signos de shock.',
      question: '¿Qué características definen este ritmo y cuál es la conducta inicial apropiada?',
      options: [
        'Ritmo irregularmente irregular sin ondas P (FA) → control de FC (BB/BCC) + evaluar anticoagulación según CHA₂DS₂-VASc',
        'Ritmo irregularmente irregular sin ondas P (FA) → Cardioversión eléctrica inmediata sin anticoagular pese a estabilidad',
        'Flutter auricular típico → Adenosina 6 mg EV para revertir a sinusal',
        'Taquicardia auricular multifocal → Desfibrilación no sincronizada 200 J'
      ],
      correct: 0,
      systematic: [
        'Ritmo: IRREGULARMENTE IRREGULAR (distancias RR caóticamente distintas sin patrón repetitivo).',
        'Ondas P: COMPLETAMENTE AUSENTES; reemplazadas por oscilaciones basales finas irregulares (ondas f).',
        'Frecuencia ventricular: Variable (~110–130 lpm).',
        'QRS: Estrecho (<0,12 s).',
        'Evaluación hemodinámica: Estable → no requiere CVE de emergencia.'
      ],
      pearl: 'Dos pilares para diagnosticar FA en 3 segundos: (1) RR irregularmente irregular + (2) ausencia total de ondas P. Si el paciente está INESTABLE (hipotensión, angina, EPA, compromiso conciencia) → Cardioversión eléctrica sincronizada inmediata independiente de la duración.',
      ucVsEunacom: 'EUNACOM Medicina Interna / Urgencias: FA <48 h estable permite cardioversión (farmacológica/eléctrica) previa anticoagulación; si ≥48 h o tiempo incierto → control de FC + anticoagulación ≥3 semanas (o eco transesofágico sin trombo) antes de cardiovertir.',
      fichaCode: 'HOSP-65',
      ecg: {
        leads: [
          { lead: 'DII', rhythm: 'afib' }
        ],
        overlays: [
          { leadIdx: 0, type: 'bracket', t1: 0.56, t2: 1.24, y: 184, label: 'RR largo', color: '#2563eb' },
          { leadIdx: 0, type: 'bracket', t1: 1.24, t2: 1.60, y: 184, label: 'RR corto', color: '#dc2626' },
          { leadIdx: 0, type: 'box', t: 2.18, dt: 0.72, y: 105, h: 46, label: 'Ondas f sin ondas P', color: '#d97706' }
        ]
      }
    },
    {
      id: 'ECG-09',
      modality: 'ecg',
      category: 'urgencias',
      title: 'Flutter Auricular Típico ("Dientes de Sierra")',
      ageTag: 'Adulto 62 años / Cardiopatía · Urgencias',
      vignette: 'Paciente de 62 años con EPOC consulta por palpitaciones sostenidas. Monitor marca FC exacta de 150 lpm en reposo; tras maniobra vagal transitoria la conducción ventricular cae brevemente y revela el trazado:',
      question: '¿Cuál es el diagnóstico y la regla clásica de sospecha en urgencias?',
      options: [
        'Flutter auricular típico (ondas F en dientes de sierra a 300/min) — toda taquicardia regular a ~150 lpm es Flutter 2:1 hasta demostrar lo contrario',
        'Fibrilación auricular paroxística — no requiere evaluación tromboembólica',
        'Taquicardia sinusal — tratar solo el EPOC',
        'Bloqueo AV completo — instalar marcapasos transitorio'
      ],
      correct: 0,
      systematic: [
        'Actividad auricular: Ondas F regulares en "dientes de sierra" (negativas en II, III, aVF) a exactamente 300/min (1 cuadro grande = 0,20 s por diente).',
        'Conducción AV: 2:1 (FC ventricular = 150 lpm) con ventana transitoria 4:1 que desenmascara claramente los dientes de sierra.',
        'QRS: Estrecho.',
        'Riesgo tromboembólico: IGUAL que la Fibrilación Auricular (aplicar mismo CHA₂DS₂-VASc).'
      ],
      pearl: 'Trampa clásica EUNACOM: una taquicardia regular de QRS estrecho a **150 lpm exactos** siempre debe hacer sospechar **Flutter auricular 2:1** (300 ÷ 2 = 150). La adenosina NO revierte el flutter, pero al frenar el nodo AV abre la ventana y desenmascara los dientes de sierra.',
      ucVsEunacom: 'Urgencias UC / EUNACOM: el riesgo de ACV embólico del Flutter es equivalente al de la FA → mismas reglas de anticoagulación. Tratamiento definitivo altamente efectivo: ablación del istmo cavotricuspídeo.',
      fichaCode: 'HOSP-65',
      ecg: {
        leads: [
          { lead: 'DII', rhythm: 'flutter' }
        ],
        overlays: [
          { leadIdx: 0, type: 'box', t: 1.50, dt: 0.70, y: 108, h: 52, label: 'Ondas F "dientes de sierra" (300/min)', color: '#dc2626' },
          { leadIdx: 0, type: 'bracket', t1: 0.62, t2: 1.02, y: 186, label: '2:1 = 150 lpm', color: '#2563eb' }
        ]
      }
    },
    {
      id: 'ECG-10',
      modality: 'ecg',
      category: 'urgencias',
      title: 'Bloqueo AV de 2° Grado Mobitz I (Wenckebach)',
      ageTag: 'Adolescente deportista / Adulto IAM inferior',
      vignette: 'Paciente asintomático con pulso ligeramente irregular en control de rutina (FC 64 lpm, PA 116/72 mmHg). Se realiza tira de ritmo en derivación DII:',
      question: '¿Qué bloqueo AV muestra el trazado y cuál es su pronóstico habitual si es asintomático?',
      options: [
        'BAV 2° grado Mobitz I (Wenckebach): PR se alarga progresivamente hasta que una P no conduce — origen nodal, habitualmente benigno (observar)',
        'BAV 2° grado Mobitz II: PR fijo con caída súbita — indicación inmediata de marcapasos definitivo',
        'BAV 3er grado completo — atropina e isoproterenol de urgencia',
        'BAV 1er grado — todas las ondas P conducen'
      ],
      correct: 0,
      systematic: [
        'Ondas P: Regulares (~81/min).',
        'Intervalo PR: Se alarga latido a latido (0,17 s → 0,26 s → 0,36 s) hasta que la 4ª onda P se bloquea ("alarga, alarga, cae").',
        'QRS: Estrecho (bloqueo proximal a nivel del nodo AV), agrupados en ciclos 4:3.',
        'Contraste clave con Mobitz II: en Mobitz II el PR es estrictamente CONSTANTE antes de la P bloqueada y el bloqueo es infranodal (alto riesgo de progresar a BAV completo → marcapasos).'
      ],
      pearl: 'Regla de oro para distinguir Mobitz I vs II: compara el PR inmediatamente ANTES de la pausa con el PR inmediatamente DESPUÉS de la pausa. Si el PR post-pausa es más corto que el pre-pausa → es **Mobitz I (Wenckebach)**.',
      ucVsEunacom: 'EUNACOM / UC: Mobitz I asintomático (ej. deportista vagotónico o IAM inferior transitorio) solo requiere observación y revisar fármacos frenadores AV. Mobitz II (aun asintomático) tiene indicación de marcapasos definitivo.',
      fichaCode: 'HOSP-65',
      ecg: {
        leads: [
          { lead: 'DII', rhythm: 'wenckebach' }
        ],
        overlays: [
          { leadIdx: 0, type: 'bracket', t1: 0.12, t2: 0.28, y: 175, label: 'PR 0,17s', color: '#16a34a' },
          { leadIdx: 0, type: 'bracket', t1: 0.86, t2: 1.12, y: 175, label: 'PR 0,26s', color: '#d97706' },
          { leadIdx: 0, type: 'bracket', t1: 1.60, t2: 1.96, y: 175, label: 'PR 0,36s', color: '#dc2626' },
          { leadIdx: 0, type: 'arrow', t: 2.34, y: 118, label: 'P bloqueada (sin QRS)', color: '#dc2626' }
        ]
      }
    },
    {
      id: 'ECG-11',
      modality: 'ecg',
      category: 'pediatria',
      title: 'Bloqueo AV Completo (3er Grado — Disociación AV)',
      ageTag: 'Recién nacido hijo madre LES / Adulto síncope',
      vignette: 'Recién nacido de madre con lupus eritematoso sistémico (anti-Ro/SSA positivo) presenta bradicardia persistente de 40 lpm desde el período fetal. También clásico en adulto mayor con síncope (Stokes-Adams).',
      question: '¿Qué hallazgo confirma el Bloqueo AV Completo (3er grado)?',
      options: [
        'Disociación AV completa: ondas P regulares y complejos QRS más lentos y regulares completamente independientes entre sí',
        'Alargamiento progresivo del PR antes de una onda P bloqueada',
        'Ausencia total de ondas P con QRS estrecho irregular',
        'PR fijo de 0,28 s con conducción 1:1 de todas las ondas P'
      ],
      correct: 0,
      systematic: [
        'Ondas P: Marchan regularmente (~86/min), incluso cayendo sobre ondas T o dentro de QRS.',
        'Complejos QRS: Marchan regularmente a su propia frecuencia de escape lenta (~39/min), más anchos.',
        'Relación PR: Caóticamente variable sin relación alguna entre P y QRS (DISOCIACIÓN AV).',
        'Urgencia: Si sintomático o FC crítica → marcapasos transcutáneo/transvenoso (en RN: evaluar marcapasos definitivo si FC <50–55 lpm o insuficiencia cardíaca).'
      ],
      pearl: 'Prueba infalible de BAV completo: mide la distancia P-P (es constante) y mide la distancia R-R (también es constante y más lenta), pero las P "caminan" libremente a través de los QRS. En Neonatología, pensar SIEMPRE en **Lupus Neonatal (anticuerpos maternos anti-Ro/La)**.',
      ucVsEunacom: 'UC Neonatología / Reuma (HOSP-55 / HOSP-65): el bloqueo AV congénito por anti-Ro materno es irreversible (a diferencia del rash o citopenias del lupus neonatal); en adulto sintomático, BAV 3° = indicación Clase I de marcapasos.',
      fichaCode: 'HOSP-65',
      ecg: {
        leads: [
          { lead: 'DII', rhythm: 'chb' }
        ],
        overlays: [
          { leadIdx: 0, type: 'arrow', t: 0.84, y: 112, label: 'P', color: '#2563eb' },
          { leadIdx: 0, type: 'arrow', t: 1.54, y: 112, label: 'P (marcha sola)', color: '#2563eb' },
          { leadIdx: 0, type: 'arrow', t: 2.24, y: 112, label: 'P', color: '#2563eb' },
          { leadIdx: 0, type: 'bracket', t1: 0.42, t2: 1.96, y: 186, label: 'Escape ventricular ~39 lpm (disociado)', color: '#dc2626' }
        ]
      }
    },
    {
      id: 'ECG-12',
      modality: 'ecg',
      category: 'urgencias',
      title: 'Taquicardia Ventricular Monomorfa Sostenida (TV)',
      ageTag: 'Urgencias · Dolor torácico / Hipotensión',
      vignette: 'Paciente con cardiopatía estructural ingresa pálido, sudoroso, con pulso central palpable pero PA 74/42 mmHg y compromiso progresivo de conciencia. Monitor muestra FC 185 lpm:',
      question: '¿Cuál es el diagnóstico y la conducta inmediata prioritaria?',
      options: [
        'Taquicardia Ventricular monomorfa con pulso INESTABLE → Cardioversión eléctrica sincronizada inmediata',
        'Taquicardia Ventricular → Adenosina 6 mg EV en bolo rápido',
        'TSV con aberrancia → Verapamilo EV lento',
        'Taquicardia Ventricular → Desfibrilación NO sincronizada solo si pierde conciencia, mientras tanto observar'
      ],
      correct: 0,
      systematic: [
        'Ritmo: Regular rápido (~185 lpm).',
        'QRS: ANCHO (>0,12–0,16 s), monomorfo (todos los complejos tienen la misma forma).',
        'Regla de seguridad: Toda taquicardia regular de QRS ancho es TV hasta demostrar lo contrario.',
        'Árbol de decisión crítico: ¿Tiene pulso? SÍ → ¿Inestable? SÍ → Cardioversión eléctrica SINCRONIZADA (PALS: 0,5–1 → 2 J/kg; Adulto: 100 J). Si NO tuviera pulso → RCP + DESFIBRILACIÓN inmediata.'
      ],
      pearl: 'Jamás usar verapamilo en una taquicardia de QRS ancho (riesgo de colapso hemodinámico y FV). Recuerda diferenciar: TV **con pulso inestable** = Cardioversión **sincronizada**; TV **sin pulso** = **Desfibrilación** (no sincronizada) + RCP.',
      ucVsEunacom: 'PALS 2025 / ACLS (HOSP-17 / HOSP-65): si la TV monomorfa está con pulso y hemodinámicamente ESTABLE → Amiodarona EV (pediatría: 5 mg/kg en 20–60 min; adulto: 150 mg en 10 min) o Procainamida + consulta a cardiología.',
      fichaCode: 'HOSP-17',
      ecg: {
        leads: [
          { lead: 'DII', rhythm: 'vt', rr: 0.325 }
        ],
        overlays: [
          { leadIdx: 0, type: 'box', t: 0.84, dt: 0.32, y: 36, h: 138, label: 'QRS ancho monomorfo (~185 lpm)', color: '#dc2626' },
          { leadIdx: 0, type: 'bracket', t1: 1.82, t2: 2.15, y: 186, label: 'Regular QRS >160 ms = TV', color: '#d97706' }
        ]
      }
    },
    {
      id: 'ECG-13',
      modality: 'ecg',
      category: 'urgencias',
      title: 'Torsades de Pointes (TV Polimorfa en QT Largo)',
      ageTag: 'Urgencias / UCI · Hipokalemia + Macrólidos',
      vignette: 'Paciente con hipokalemia e hipomagnesemia recibiendo fármacos prolongadores del QT presenta episodio súbito de presíncope. Monitor registra dos latidos basales seguidos de una ráfaga rápida:',
      question: '¿Cuál es el fármaco de primera línea específico para estabilizar este ritmo (si tiene pulso) o coadyuvar en PCR?',
      options: [
        'Sulfato de Magnesio EV (25–50 mg/kg pediátrico / 2 g adulto), incluso con magnesemia normal',
        'Amiodarona EV en dosis máxima',
        'Adenosina 0,1 mg/kg EV bolo rápido',
        'Digoxina EV de impregnación'
      ],
      correct: 0,
      systematic: [
        'Latidos basales previos: QTc marcadamente prolongado con gatillo R-sobre-T.',
        'Ráfaga taquicárdica: Complejos QRS anchos POLIMORFOS cuya amplitud y eje oscilan helicoidalmente ("puntas retorcidas") alrededor de la línea isoeléctrica.',
        'Frecuencia: 200–250 lpm.',
        'Conducta: Sin pulso/inestable → Desfibrilación + RCP + Sulfato de Magnesio EV. Estable/recurrente → Sulfato de Magnesio EV + corregir K⁺ (>4,0 mEq/L) y suspender fármacos QT.'
      ],
      pearl: 'Trampa clásica: **NO usar Amiodarona** en Torsades de Pointes adquirida porque prolonga aún más el intervalo QT. El tratamiento específico de oro es **Sulfato de Magnesio EV** (actúa estabilizando la posdespolarización temprana aunque el Mg²⁺ sérico esté normal).',
      ucVsEunacom: 'PALS 2025 / UC (HOSP-65 / HOSP-17): dosis pediátrica Sulfato de Magnesio = 25–50 mg/kg EV/IO (máx 2 g) en bolo si sin pulso o en 10–20 min si con pulso.',
      fichaCode: 'HOSP-65',
      ecg: {
        leads: [
          { lead: 'DII', rhythm: 'torsades' }
        ],
        overlays: [
          { leadIdx: 0, type: 'bracket', t1: 0.22, t2: 0.72, y: 184, label: 'QT largo basal', color: '#2563eb' },
          { leadIdx: 0, type: 'box', t: 1.68, dt: 2.35, y: 28, h: 146, label: 'Eje QRS rota en espiral (Torsades)', color: '#dc2626' }
        ]
      }
    },
    {
      id: 'ECG-14',
      modality: 'ecg',
      category: 'urgencias',
      title: 'Fibrilación Ventricular (FV — Ritmo Desfibrilable de PCR)',
      ageTag: 'Paro Cardiorrespiratorio · Box Reanimación',
      vignette: 'Escolar de 8 años (25 kg) colapsa súbitamente sin respuesta ni respiración normal, sin pulso central palpable. Se inician compresiones torácicas y al conectar palas aparece este ritmo:',
      question: '¿Cuál es la secuencia inmediata correcta según PALS 2025?',
      options: [
        'Desfibrilación inmediata 2 J/kg (50 J) → reanudar RCP 2 min → si persiste, 4 J/kg (100 J) + Adrenalina 0,01 mg/kg EV/IO',
        'No desfibrilar; administrar Adrenalina EV inmediata y reevaluar ritmo en 2 minutos',
        'Cardioversión sincronizada a 0,5 J/kg previa sedación con midazolam',
        'Administrar Amiodarona 5 mg/kg antes de la primera descarga'
      ],
      correct: 0,
      systematic: [
        'Ritmo: Totalmente caótico e irregular.',
        'Ondas P, QRS y T: Completamente ausentes e irreconocibles.',
        'Clasificación PCR: Ritmo DESFIBRILABLE (junto con TV sin pulso).',
        'Tiempo crítico: Cada minuto sin desfibrilación reduce la sobrevida ~7–10%.'
      ],
      pearl: 'Fibrilación ventricular = caos eléctrico sin gasto cardíaco efectivo. Jamás intentar "sincronizar" el monitor (el modo Sync busca ondas R y NO descargará!). Secuencia PALS 2025: Descarga 1 (2 J/kg) → RCP 2 min → Descarga 2 (4 J/kg) → RCP 2 min + **Adrenalina** c/3–5 min → Descarga 3 (≥4 J/kg) → RCP 2 min + **Amiodarona 5 mg/kg** (o Lidocaína).',
      ucVsEunacom: 'PALS 2025 / UC (HOSP-17 / HOSP-76): recordar verificar que no sea artefacto por electrodo suelto chequeando pulso/paciente en ≤10 s. Nunca interrumpir compresiones >10 s.',
      fichaCode: 'HOSP-17',
      ecg: {
        leads: [
          { lead: 'PALAS / DII', rhythm: 'vf' }
        ],
        overlays: [
          { leadIdx: 0, type: 'box', t: 0.65, dt: 3.60, y: 40, h: 124, label: 'Actividad eléctrica caótica sin QRS -> DESFIBRILAR YA', color: '#dc2626' }
        ]
      }
    },
    {
      id: 'ECG-15',
      modality: 'ecg',
      category: 'urgencias',
      title: 'IAM con Supradesnivel ST Anterior (SDST · GES N° 5)',
      ageTag: 'Adulto 58 años · Dolor opresivo (EUNACOM)',
      vignette: 'Hombre de 58 años fumador y diabético consulta por dolor retroesternal opresivo 9/10 irradiado a mandíbula + diaforesis hace 45 min. ECG tomado a los 6 minutos del ingreso (V2–V3 y DII):',
      question: '¿Cuál es el diagnóstico y la meta de tiempo de reperfusión según guía MINSAL GES N° 5?',
      options: [
        'IAM con SDST anterior (DA) → ICP primaria ideal <90–120 min (o trombólisis <30 min si traslado >120 min) + Aspirina',
        'Pericarditis aguda → Ibuprofeno + Colchicina y alta con control ambulatorio',
        'IAM sin SDST → esperar curva de troponinas a las 3 y 6 horas antes de activar hemodinamia',
        'Repolarización precoz benigna → derivar a test de esfuerzo electivo'
      ],
      correct: 0,
      systematic: [
        'Derivaciones afectadas: V2 y V3 muestran elevación del segmento ST ≥2–3 mm de morfología CONVEXA ("en lápida" / tombstone) fusionada con onda T hiperaguda.',
        'Imagen especular: Descenso recíproco del ST en cara inferior (DII) — sello clásico que diferencia IAM SDST de pericarditis.',
        'Territorio anatómico: Cara anteroseptal (arteria descendente anterior, DA).',
        'Acción: NO esperar troponinas para reperfundir.'
      ],
      pearl: 'Sello diferenciador clave vs Pericarditis: en IAM SDST la elevación es **territorial** (contigua), **convexa hacia arriba** y suele tener **infradesnivel recíproco (imagen en espejo)** en derivaciones opuestas; además el PR es normal.',
      ucVsEunacom: 'GES N° 5 IAM Chile (SP-02): ECG garantizado en ≤30 min (estándar clínico <10 min). Si hay disponibilidad de angioplastia primaria dentro de 120 min → ICP primaria; si no (hospital rural/SAPU) → fibrinólisis (Tenecteplasa) en <30 min puerta-aguja + traslado.',
      fichaCode: 'SP-02',
      ecg: {
        leads: [
          { lead: 'V2', rhythm: 'sinus', rr: 0.72, pr: 0.15, qAmp: -0.15, rAmp: 0.85, sAmp: -0.10, stElev: 0.42, stShape: 'convex', stDur: 0.08, tAmp: 0.48, baseRatio: 0.70 },
          { lead: 'DII (Espejo)', rhythm: 'sinus', rr: 0.72, pr: 0.15, rAmp: 1.05, sAmp: -0.15, stElev: -0.18, stShape: 'flat', stDur: 0.09, tAmp: -0.12, baseRatio: 0.56 }
        ],
        overlays: [
          { leadIdx: 0, type: 'box', t: 0.94, dt: 0.30, y: 34, h: 86, label: '↑ST convexo "en lápida" (V2–V4)', color: '#dc2626' },
          { leadIdx: 1, type: 'arrow', t: 1.08, y: 102, label: '↓ST recíproco (imagen especular)', color: '#2563eb', fromBottom: true }
        ]
      }
    },
    {
      id: 'ECG-16',
      modality: 'ecg',
      category: 'pediatria',
      title: 'Pericarditis Aguda (↑ST Cóncavo Difuso + ↓PR)',
      ageTag: 'Adolescente 16 años · Dolor pleurítico',
      vignette: 'Adolescente de 16 años con cuadro viral hace 1 semana consulta por dolor torácico punzante que empeora al acostarse y mejora al inclinarse hacia adelante. Frote pericárdico audible. ECG (DII y aVR):',
      question: '¿Qué combinación electrocardiográfica apoya el diagnóstico de Pericarditis Aguda sobre un IAM?',
      options: [
        'Elevación ST cóncava difusa ("en silla de montar") + depresión del PR en DII/V5 + elevación del PR y ↓ST en aVR',
        'Elevación ST convexa localizada en V1–V3 + depresión recíproca en DII/DIII/aVF',
        'Ondas Q patológicas profundas + bloqueo completo de rama izquierda nuevo',
        'QTc >520 ms + alternancia de onda T'
      ],
      correct: 0,
      systematic: [
        'Ritmo: Taquicardia sinusal leve (~95 lpm).',
        'Segmento PR: DEPRIMIDO en derivaciones inferiores/laterales (DII) y ELEVADO en aVR (hallazgo más específico de estadio I!).',
        'Segmento ST: Elevación CÓNCAVA hacia arriba ("en silla de montar / cara feliz") difusa en múltiples territorios sin imagen especular (excepto aVR y V1).',
        'Tratamiento base: AINEs dosis altas (Ibuprofeno) + Colchicina (reduce recurrencias) + reposo deportivo.'
      ],
      pearl: 'Regla de oro Pericarditis vs IAM: busca el **segmento PR** (deprimido en II y elevado en aVR) y la concavidad difusa sin respeto de territorio coronario. Si además hay troponinas muy elevadas o falla ventricular → sospechar **Miopericarditis** (hospitalizar).',
      ucVsEunacom: 'UC Pediatría / Cardiología (HOSP-49 / HOSP-54): en niños considerar etiología viral, post-estreptocócica, LES o enfermedad de Kawasaki; siempre solicitar ecocardiograma para descartar derrame pericárdico / taponamiento.',
      fichaCode: 'HOSP-49',
      ecg: {
        leads: [
          { lead: 'DII', rhythm: 'sinus', rr: 0.65, pr: 0.16, prDep: -0.10, rAmp: 1.05, sAmp: -0.05, stElev: 0.24, stShape: 'concave', stDur: 0.09, tAmp: 0.34, baseRatio: 0.66 },
          { lead: 'aVR', rhythm: 'sinus', rr: 0.65, pAmp: -0.14, pr: 0.16, prDep: 0.10, qAmp: 0, rAmp: -0.95, sAmp: 0.10, stElev: -0.20, stShape: 'flat', stDur: 0.09, tAmp: -0.26, baseRatio: 0.42 }
        ],
        overlays: [
          { leadIdx: 0, type: 'arrow', t: 0.85, y: 112, label: '↓PR en DII', color: '#d97706', fromBottom: true },
          { leadIdx: 0, type: 'box', t: 1.62, dt: 0.22, y: 40, h: 72, label: '↑ST cóncavo difuso', color: '#2563eb' },
          { leadIdx: 1, type: 'arrow', t: 0.85, y: 58, label: '↑PR + ↓ST en aVR', color: '#dc2626' }
        ]
      }
    },
    {
      id: 'ECG-17',
      modality: 'ecg',
      category: 'pediatria',
      title: 'Síndrome de Brugada Tipo 1 (↑ST "Coved" en V1–V2)',
      ageTag: 'Escolar 11 años · Síncope durante fiebre',
      vignette: 'Niño de 11 años consulta por síncope nocturno durante un cuadro febril de 39,5 °C. Antecedente de hermano mayor fallecido súbitamente mientras dormía. ECG en urgencias (V1–V2):',
      question: '¿Qué hallazgo electrocardiográfico presenta y qué medida urgente es fundamental en todo paciente con este síndrome?',
      options: [
        'Patrón Brugada Tipo 1 (↑ST convexo "coved" ≥2 mm seguido de T negativa en V1–V2) — tratar agresivamente la FIEBRE y evitar bloqueadores de Na⁺',
        'Patrón juvenil pediátrico normal — dar de alta con paracetamol',
        'IAM anteroseptal agudo — iniciar trombólisis EV',
        'Bloqueo incompleto de rama derecha benigno — sin precauciones'
      ],
      correct: 0,
      systematic: [
        'Derivaciones clave: V1 y V2 (precordiales derechas).',
        'Morfología diagnóstica (Tipo 1): Elevación del punto J ≥2 mm con segmento ST descendente convexo ("coved" / aleta de tiburón) terminando en onda T NEGATIVA.',
        'Gatillante pediátrico #1: FIEBRE (inactiva canales de sodio SCN5A mutados y desenmascara el patrón + gatilla FV).',
        'Derivación: Electrofisiología / Cardiología inmediata.'
      ],
      pearl: 'Solo el **Tipo 1 (coved)** es diagnóstico de Síndrome de Brugada. En pediatría la fiebre es el mayor desencadenante de tormenta arrítmica: indicar antipiréticos agresivos en todo cuadro febril, evitar fármacos de lista `BrugadaDrugs.org` (antiarrítmicos clase I, algunos antidepresivos/anestésicos) y derivar a electrofisiología.',
      ucVsEunacom: 'UC Síncope Pediátrico (HOSP-50 / HOSP-65): todo síncope con bandera roja (nocturno/en reposo, en fiebre o con muerte súbita familiar) requiere ECG de 12 derivaciones buscando QT largo, WPW, MCH y Brugada.',
      fichaCode: 'HOSP-50',
      ecg: {
        leads: [
          { lead: 'V1', rhythm: 'sinus', rr: 0.76, pr: 0.16, qAmp: 0, rAmp: 0.65, sAmp: 0.15, r2Amp: 0.50, stElev: 0.36, stShape: 'coved', stDur: 0.08, tAmp: -0.34, tSigma: 0.038, baseRatio: 0.62 },
          { lead: 'V2', rhythm: 'sinus', rr: 0.76, pr: 0.16, qAmp: 0, rAmp: 0.72, sAmp: 0.10, r2Amp: 0.45, stElev: 0.32, stShape: 'coved', stDur: 0.08, tAmp: -0.30, tSigma: 0.038, baseRatio: 0.62 }
        ],
        overlays: [
          { leadIdx: 0, type: 'box', t: 1.00, dt: 0.28, y: 30, h: 96, label: '↑ST "coved" ≥2mm + T(-) en V1–V2', color: '#dc2626' },
          { leadIdx: 1, type: 'arrow', t: 1.88, y: 66, label: 'Aleta de tiburón (Brugada I)', color: '#d97706' }
        ]
      }
    },
    {
      id: 'ECG-18',
      modality: 'ecg',
      category: 'disionias',
      title: 'Intoxicación por Antidepresivos Tricíclicos (QRS >100 ms + R en aVR)',
      ageTag: 'Adolescente 15 años · Sobredosis amitriptilina',
      vignette: 'Adolescente de 15 años traída por compromiso de conciencia, midriasis, piel seca caliente, FC 134 lpm y PA 86/52 mmHg tras ingesta intencional de amitriptilina de un familiar. ECG (DII y aVR):',
      question: '¿Qué hallazgos ECG predicen convulsiones/arritmias ventriculares y cuál es el antídoto de elección?',
      options: [
        'Taquicardia sinusal + QRS >100 ms + onda R terminal >3 mm en aVR → Bicarbonato de Sodio EV (1–2 mEq/kg en bolo)',
        'Bradicardia sinusal + PR largo → Atropina EV dosis repetidas',
        'QRS estrecho + T picuda → Flumazenil EV',
        'PR corto + onda Delta → N-acetilcisteína EV'
      ],
      correct: 0,
      systematic: [
        'Frecuencia: Taquicardia sinusal (~134 lpm, efecto anticolinérgico).',
        'QRS: Ensanchado (>100 ms predice convulsiones; >160 ms alto riesgo de TV/FV por bloqueo de canales de Na⁺).',
        'Derivación aVR (CLAVE): Onda R terminal prominente >3 mm (y relación R/S >0,7) por desviación terminal del eje a derecha.',
        'Antídoto específico: Bicarbonato de Sodio EV (alcaliniza plasma pH 7,45–7,55 + aporta sobrecarga de Na⁺ que vence el bloqueo del canal).'
      ],
      pearl: 'Regla toxicológica de oro (CITUC): en cualquier sobredosis con sospecha de bloqueadores de canales de sodio (ADT como amitriptilina, carbamazepina, cocaína, difenhidramina), mirar **QRS** y **derivación aVR**. Si QRS >100 ms → **Bicarbonato de sodio 1–2 mEq/kg EV en bolo** hasta estrechar el QRS (NUNCA usar flumazenil: gatilla estatus convulsivo refractario).',
      ucVsEunacom: 'CITUC UC (`+56 2 2635 3800`) / HOSP-25: el carbón activado (1 g/kg) es útil en la 1ª hora SOLO si vía aérea protegida; si convulsiona usar Benzodiazepinas (NO fenitoína, pues también bloquea canales de Na⁺).',
      fichaCode: 'HOSP-25',
      ecg: {
        leads: [
          { lead: 'DII', rhythm: 'sinus', rr: 0.45, pr: 0.14, rAmp: 0.95, sAmp: -0.38, qrsScale: 1.75, stDur: 0.06, tAmp: 0.24, baseRatio: 0.62 },
          { lead: 'aVR', rhythm: 'sinus', rr: 0.45, pAmp: -0.14, pr: 0.14, qAmp: 0, rAmp: -0.45, sAmp: -0.15, r2Amp: 0.62, qrsScale: 1.75, stDur: 0.06, tAmp: -0.18, baseRatio: 0.56 }
        ],
        overlays: [
          { leadIdx: 0, type: 'bracket', t1: 0.68, t2: 0.84, y: 126, label: 'QRS ancho >120 ms', color: '#d97706' },
          { leadIdx: 1, type: 'arrow', t: 1.24, y: 52, label: 'R terminal >3 mm en aVR (R/S >0,7)', color: '#dc2626' }
        ]
      }
    },

    // --------------------- RX DE TÓRAX / VÍA AÉREA (14 CASOS) ---------------------
    {
      id: 'RX-01',
      modality: 'rx',
      category: 'trampa',
      title: 'Timo Normal ("Signo de la Vela de Barco" / Onda Tímica)',
      ageTag: 'Lactante 4 meses · Trampa Radiológica Clásica',
      vignette: 'Lactante de 4 meses con resfrío leve al que se le tomó una radiografía de tórax AP en un SAPU. Afebril, SatO₂ 99%, sin dificultad respiratoria ni sibilancias.',
      question: '¿Qué representa la radiopacidad triangular en el mediastino superior derecho y cuál es la conducta?',
      options: [
        'Timo normal ("signo de la vela de barco") — variante fisiológica en <2 años, tranquilizar a los padres y NO estudiar ni dar antibióticos',
        'Neumonía del lóbulo superior derecho — iniciar Amoxicilina 90 mg/kg/día por 7 días',
        'Linfoma linfoblástico de mediastino anterior — solicitar TAC de tórax con contraste urgente',
        'Atelectasia masiva del lóbulo superior derecho — derivar a broncoscopía'
      ],
      correct: 0,
      systematic: [
        'Técnica: Lactante AP bien centrada.',
        'Vía aérea: Tráquea estrictamente CENTRAL y de calibre normal (NO comprimida ni desviada).',
        'Mediastino superior derecho: Imagen triangular nítida de borde inferior recto ("vela de barco") y contorno lateral ligeramente ondulado por las costillas ("signo de la ola").',
        'Campos pulmonares: Claros, sin broncograma aéreo ni pérdida de volumen.',
        'Clínica: Lactante sano/asintomático.'
      ],
      pearl: 'Trampa clásica de internado y EUNACOM: el timo normal es grande hasta los 2–3 años y se proyecta clásicamente hacia la derecha como una **vela de barco**. Claves para diferenciarlo de masa o neumonía: (1) tejido blando blando que se indenta con las costillas ("wave sign"), (2) **nunca desplaza ni comprime la tráquea**, y (3) no tiene broncograma aéreo.',
      ucVsEunacom: 'Pediatría UC / MINSAL (AMB-33 / HOSP-03): si persiste duda clínica real en un lactante sin clínica tumoral, la herramienta sin radiación de elección es una **ecografía tímica** (ecoestructura homogénea en "cielo estrellado"), NO un TAC.',
      fichaCode: 'AMB-33',
      rx: { kind: 'thymus', volume: 'normal', proj: 'RX TÓRAX AP · LACTANTE' }
    },
    {
      id: 'RX-02',
      modality: 'rx',
      category: 'pediatria',
      title: 'Neumonía Lobar (LSD) con Broncograma Aéreo',
      ageTag: 'Preescolar 4 años · Fiebre 39,2 °C + Crépitos',
      vignette: 'Preescolar de 4 años (vacunas PNI al día) consulta por fiebre alta de 3 días, tos productiva, taquipnea 44 rpm y crépitos finos en ápice derecho. SatO₂ 96%, buena tolerancia oral.',
      question: '¿Qué patrón radiológico se observa y cuál es el tratamiento antibiótico de primera línea ambulatorio en Chile?',
      options: [
        'Condensación lobar LSD con broncograma aéreo (típica neumocócica) → Amoxicilina VO 80–90 mg/kg/día por 5–7 días',
        'Neumonía atípica intersticial → Azitromicina VO como primera elección en todo menor de 5 años',
        'Derrame pleural masivo → pleurocentesis diagnóstica inmediata',
        'Timo normal → solo manejo sintomático'
      ],
      correct: 0,
      systematic: [
        'Volumen pulmonar: Preservado (sin desplazamiento traqueal).',
        'Hallazgo principal: Opacidad homogénea densa en lóbulo superior derecho, delimitada inferiormente por la cisura menor.',
        'Signo patognomónico alveolar: Presencia de **broncograma aéreo** (bronquios oscuros llenos de aire recortados contra alvéolos ocupados por exudado).',
        'Pleura: Senos costofrénicos libres y agudos (sin derrame asociado).'
      ],
      pearl: 'El **broncograma aéreo** confirma ocupación del espacio alveolar (neumonía/condensación) con vía aérea permeable. Agente bacteriano #1 en >3 meses: *Streptococcus pneumoniae*. Recordar signo de la silueta: borra borde cardíaco derecho = lóbulo medio; borra hemidiafragma = lóbulo inferior.',
      ucVsEunacom: 'MINSAL GES N° 19 / UC (HOSP-03): en NAC ambulatoria sin criterios de gravedad ni alergia, **Amoxicilina VO 80–90 mg/kg/día** (c/8–12 h) es 1ª línea absoluta (en <5 años la mayoría son virales/neumococo; NO usar macrólidos de rutina salvo escolar >5 años con cuadro atípico).',
      fichaCode: 'HOSP-03',
      rx: { kind: 'pneumonia_rul', volume: 'normal', proj: 'RX TÓRAX AP' }
    },
    {
      id: 'RX-03',
      modality: 'rx',
      category: 'pediatria',
      title: 'Derrame Pleural Paraneumónico / Empiema (Signo del Menisco)',
      ageTag: 'Escolar 6 años · NAC que no responde a 48 h',
      vignette: 'Escolar de 6 años con diagnóstico de neumonía hace 4 días, en tratamiento con amoxicilina, reconsulta por fiebre persistente 39,5 °C, dolor pleurítico derecho y abolición del murmullo pulmonar en base derecha con matidez.',
      question: '¿Qué signo radiológico muestra la base derecha y cuál es el siguiente examen de elección en pediatría?',
      options: [
        'Derrame pleural (signo del menisco / borramiento costofrénico) → Ecografía pleural (cuantifica volumen y busca tabiques) + evaluar punción pleural',
        'Neumotórax espontáneo → tubo pleural inmediato sin imágenes adicionales',
        'Atelectasia basal pura → kinesioterapia respiratoria y observar en casa',
        'Hernia diafragmática adquirida → cirugía de urgencia'
      ],
      correct: 0,
      systematic: [
        'Base derecha: Radiopacidad homogénea densa que borra el hemidiafragma derecho y oblitera el ángulo costofrénico.',
        'Borde superior: Cóncavo ascendiendo hacia la pared torácica lateral (**Signo del Menisco / curva de Damoiseau**).',
        'Mediastino: Levemente rechazado hacia contralateral si el volumen es moderado-grande (a diferencia de atelectasia, que TRACCIONA hacia el mismo lado).',
        'Diagnóstico etiológico: Toracocentesis (criterios de Light + Gram/cultivo + pH <7,2 / glucosa <40 = empiema/complicado).'
      ],
      pearl: 'Regla radiológica de oro para diferenciar causa de "hemitórax opaco": el **derrame pleural EMPUJA** el mediastino hacia el lado sano; la **atelectasia TIRA** (tracciona) el mediastino y la tráquea hacia el lado opaco.',
      ucVsEunacom: 'UC / BTS / APSA (HOSP-03 / HOSP-71): ante sospecha de derrame paraneumónico, la **Ecografía torácica** es el estándar de oro pediátrico (sin radiación, mide espesor >10 mm y detecta tabiques/fibrina mejor que el TAC). Empiema/derrame complicado = drenaje pleural + fibrinolíticos (urokinasa/alteplasa) o VATS + ATB EV.',
      fichaCode: 'HOSP-71',
      rx: { kind: 'effusion', volume: 'normal', mediastinumShift: 6, proj: 'RX TÓRAX PA' }
    },
    {
      id: 'RX-04',
      modality: 'rx',
      category: 'urgencias',
      title: 'Neumotórax a Tensión (Línea Pleural + Desviación Mediastínica)',
      ageTag: 'Politrauma / Ventilación Mecánica · Emergencia',
      vignette: 'Adolescente politraumatizado ingresa con taquipnea extrema, hipotensión 76/44 mmHg, ingurgitación yugular, hipersonoridad y silencio auscultatorio en hemitórax derecho. (Radiografía solo ilustrativa: nunca retrasar manejo por tomarla).',
      question: '¿Qué hallazgos confirman el neumotórax a tensión y cuál es la conducta crítica en el box?',
      options: [
        'Hiperclaridad derecha sin trama + línea pleural visceral + desviación mediastínica izquierda → Descompresión inmediata con aguja (NO esperar Rx si inestable) y luego pleurostomía',
        'Esperar confirmación con TAC de tórax antes de invadir la pleura',
        'Indicar O₂ alto flujo y reevaluar en 4 horas con nueva radiografía',
        'Administrar bolo de 40 mL/kg de SF y noradrenalina sin drenar el tórax'
      ],
      correct: 0,
      systematic: [
        'Hemitórax derecho: Hiperlucidez extrema con AUSENCIA total de trama vascular pulmonar en la periferia.',
        'Línea pleural visceral: Línea fina blanca nítida que separa el muñón pulmonar colapsado del aire pleural libre.',
        'Efecto de masa (TENSIÓN): Desviación marcada de tráquea y silueta cardíaca hacia la izquierda + aplanamiento/depresión del hemidiafragma derecho.',
        'Trampa mortal EUNACOM: El diagnóstico de neumotórax a tensión es **CLÍNICO**; tomar esta radiografía en un paciente en shock obstructivo es un error grave.'
      ],
      pearl: 'Shock obstructivo por neumotórax a tensión = descompresión inmediata con bránula gruesa (ATLS 10ª Ed.: 4°–5° EIC línea axilar anterior/media en adultos; 2° EIC línea medioclavicular en niños pequeños — siempre por el **borde superior de la costilla inferior** para no lesionar el paquete vasculonervioso) seguida de tubo pleural conectado a trampa de agua.',
      ucVsEunacom: 'ATLS 10ª Ed. / PALS / UC (HOSP-23 / HOSP-22): si el paciente está inestable, el examen que confirma y trata simultáneamente es la toracostomía/descompresión inmediata (o POCUS al lado de la cama si toma <10 s sin retrasar punción).',
      fichaCode: 'HOSP-23',
      rx: { kind: 'pneumothorax', volume: 'hyper', vessels: 'noRight', mediastinumShift: 22, proj: 'RX TÓRAX AP (SOLO DOCENTE)' }
    },
    {
      id: 'RX-05',
      modality: 'rx',
      category: 'pediatria',
      title: 'Bronquiolitis / Crisis Obstructiva (Hiperinsuflación + Atelectasia en Banda)',
      ageTag: 'Lactante 7 meses · Campaña Invierno VRS',
      vignette: 'Lactante de 7 meses con coriza hace 3 días evoluciona con tos, retracción subcostal, sibilancias espiratorias difusas y SatO₂ 91% ambiental. Se solicitó Rx por fiebre persistente y asimetría auscultatoria:',
      question: '¿Cómo interpretar la imagen lineal en el lóbulo superior derecho en el contexto de bronquiolitis?',
      options: [
        'Hiperinsuflación bilateral (≥9–10 arcos costales posteriores, diafragmas planos) + atelectasia subsegmentaria en banda del LSD — manejo de soporte SIN antibióticos de rutina',
        'Neumonía bacteriana complicada — iniciar Ceftriaxona + Cloxacilina EV',
        'Cardiomegalia severa con edema pulmonar — indicar Furosemida EV',
        'Aspiración de cuerpo extraño — broncoscopía rígida inmediata'
      ],
      correct: 0,
      systematic: [
        'Volumen pulmonar: **HIPERINSUFLACIÓN** bilateral (hemidiafragmas aplanados descendidos a 9°–10° arco costal posterior, costillas horizontalizadas).',
        'Trama: Engrosamiento peribronquial perihiliar bilateral ("manguitos peribronquiales").',
        'Hallazgo focal clásico: Banda lineal densa en LSD = **atelectasia subsegmentaria por tapón mucoso** (extremadamente común en VRS, NO equivale a sobreinfección bacteriana).',
        'Corazón: Silueta estrecha y verticalizada ("corazón en gota").'
      ],
      pearl: 'Trampa frecuente en sala de Pediatría: la **bronquiolitis es un diagnóstico clínico** y NO requiere radiografía de rutina (AAP / MINSAL / UC) porque encontrar atelectasias en banda induce sobreprescripción innecesaria de antibióticos. Pedir Rx solo si evolución atípica, duda diagnóstica o deterioro grave.',
      ucVsEunacom: 'UC / MINSAL (HOSP-02 / HOSP-15): pilares de Bronquiolitis = O₂ (meta SatO₂ ≥92–94% en Chile / ≥90% AAP), aseo nasal, hidratación y monitorización. NO usar salbutamol, corticoides ni kinesioterapia de rutina en bronquiolitis típica (sí en SBO recurrente / crisis asmática).',
      fichaCode: 'HOSP-02',
      rx: { kind: 'bronchiolitis', volume: 'hyper', heartScale: 0.86, proj: 'RX TÓRAX AP · LACTANTE' }
    },
    {
      id: 'RX-06',
      modality: 'rx',
      category: 'pediatria',
      title: 'Aspiración de Cuerpo Extraño (Atrapamiento Aéreo Unilateral)',
      ageTag: 'Lactante mayor 2 años · Crisis de tos brusca',
      vignette: 'Niño de 2 años sano presenta episodio súbito de tos sofocante mientras comía maní. Ahora está sin cianosis pero persiste con sibilancia monofónica localizada en hemitórax derecho. Rx de tórax en espiración:',
      question: '¿Qué hallazgo radiológico explica la asimetría y cuál es el procedimiento diagnóstico-terapéutico definitivo?',
      options: [
        'Hiperinsuflación unilateral derecha (mecanismo valvular en bronquio fuente derecho) + desviación mediastínica izquierda → Broncoscopía RÍGIDA',
        'Radiografía normal descarta completamente aspiración de cuerpo extraño → alta a domicilio',
        'Neumonía izquierda por hipoventilación → iniciar Amoxicilina-Clavulánico y controlar en 1 semana',
        'Neumotórax derecho → instalar tubo pleural'
      ],
      correct: 0,
      systematic: [
        'Asimetría de densidad: Pulmón derecho marcadamente **hiperinsuflado e hiperclaro** en comparación al izquierdo.',
        'Mecanismo: Efecto de válvula unidireccional (el aire entra en inspiración alrededor del maní radiolúcido pero queda atrapado al estrecharse el bronquio en espiración).',
        'Mediastino: Desplazado hacia el lado contralateral (izquierdo) durante la espiración.',
        'Cuerpo extraño: ~80–90% son orgánicos (maní/semillas) y **RADIOLÚCIDOS** (¡NO se ven en la Rx!).'
      ],
      pearl: 'Dos trampas letales de examen: (1) Una Rx de tórax **NORMAL NO descarta** aspiración de cuerpo extraño (hasta 20–30% son normales inicialmente; la historia de síndrome de penetración manda!). (2) El examen diagnóstico y terapéutico de elección es la **Broncoscopía RÍGIDA** bajo anestesia general (NO flexible para extracción de rutina en niños).',
      ucVsEunacom: 'UC Pediatría / ORL (HOSP-52): en lactante que no coopera para Rx en espiración, solicitar Rx en **decúbito lateral derecho e izquierdo** (el pulmón dependiente debería colapsar; si permanece hiperinsuflado confirma atrapamiento aéreo).',
      fichaCode: 'HOSP-52',
      rx: { kind: 'foreign_body', volume: 'hyper', mediastinumShift: 12, proj: 'RX TÓRAX ESPIRATORIA' }
    },
    {
      id: 'RX-07',
      modality: 'rx',
      category: 'trampa',
      title: 'Laringitis Aguda / Crup ("Signo del Campanario" — Trampa: Dx Clínico)',
      ageTag: 'Lactante 18 meses · Tos perruna + Estridor',
      vignette: 'Lactante de 18 meses despierta de madrugada con tos metálica "perruna", disfonía y estridor inspiratorio leve al agitarse, febrícula 37,8 °C, buen estado general. Imagen cervical AP docente:',
      question: '¿Qué muestra la imagen y cuál es la conducta correcta respecto a solicitar esta radiografía en urgencias?',
      options: [
        'Estrechamiento subglótico ("signo del campanario / torre de iglesia") — el diagnóstico de Crup es CLÍNICO; NO solicitar Rx de rutina ni agitar al niño (tratar con Dexametasona)',
        'Edema supraglótico ("signo del pulgar") — solicitar Rx cervical obligatoria a todo niño con tos perruna',
        'Cuerpo extraño radiopaco laríngeo — derivar a pabellón inmediato',
        'Masa cervical compresiva — indicar TAC cuello con contraste'
      ],
      correct: 0,
      systematic: [
        'Proyección: Radiografía cervical AP de partes blandas.',
        'Hallazgo clásico: Pérdida de los "hombros" subglóticos cuadrados normales, reemplazados por un afilamiento simétrico cónico (**Signo del Campanario / Steeple sign**).',
        'Etiología #1: Virus Parainfluenza (edema subglótico).',
        'ALERTA SEGURIDAD: En un niño con estridor en reposo o sospecha de epiglotitis, **jamás** llevarlo a rayos ni forzar decúbito/llanto (riesgo de obstrucción total de vía aérea).'
      ],
      pearl: 'Regla de oro EUNACOM & UC: reconoce el **signo del campanario** si te muestran la foto en una prueba, PERO responde siempre que el diagnóstico de Laringitis/Crup es **100% CLÍNICO** y que la Rx solo se reserva si hay duda diagnóstica en un paciente estable (sospecha cuerpo extraño o absceso retrofaríngeo).',
      ucVsEunacom: 'MINSAL GES N° 19 / UC (HOSP-16 / AMB-05): **Dexametasona dosis única** (0,15–0,6 mg/kg VO/IM/EV) a TODOS los crups (incluso leves) + **Adrenalina NBZ** (0,5 mL/kg máx 5 mL) si estridor en reposo / Westley moderado-grave (observar 3–4 h post-NBZ por rebote).',
      fichaCode: 'HOSP-16',
      rx: { view: 'neck', kind: 'steeple', proj: 'RX CERVICAL AP' }
    },
    {
      id: 'RX-08',
      modality: 'rx',
      category: 'urgencias',
      title: 'Insuficiencia Cardíaca y Edema Pulmonar (Cardiomegalia + Alas de Mariposa)',
      ageTag: 'Lactante CIV / Adulto EPA · Urgencias',
      vignette: 'Paciente con taquipnea marcada, ortopnea, crépitos húmedos bilaterales en ambos campos pulmonares, ritmo de galope S3 y hepatomegalia blanda. SatO₂ 87%. Radiografía de tórax:',
      question: '¿Qué triada radiológica identifica en la placa y cuál es el pilar terapéutico inmediato?',
      options: [
        'Cardiomegalia (ICT >0,55) + infiltrado alveolar perihiliar en "alas de mariposa" + líneas B de Kerley → O₂/VMNI + Furosemida EV + vasodilatador (según PA)',
        'Hiperinsuflación con corazón pequeño → bolos rápidos de SF 20 mL/kg × 3',
        'Condensación lobar única → Amoxicilina VO y alta',
        'Oligohemia pulmonar con arco pulmonar excavado → Prostaglandina E1'
      ],
      correct: 0,
      systematic: [
        'Índice Cardiotorácico (ICT): Claramente aumentado (>0,50 en adulto; >0,55 en niño; >0,60 en RN/lactante).',
        'Campos pulmonares: Opacidades alveolares algodonosas simétricas perihiliares respetando la periferia extrema (**"alas de mariposa"**).',
        'Intersticio y vasos: Redistribución vascular hacia vértices (cefalización) + **líneas B de Kerley** (líneas horizontales cortas en bases periféricas por edema septal).',
        'Alerta manejo: EVITAR sobrecarga de volumen (bolos de 20 mL/kg empeoran el EPA!).'
      ],
      pearl: 'Memoriza el ABCDE del edema pulmonar cardiogénico en Rx: **A**lveolar infiltrates ("alas de mariposa"), **B** Kerley lines, **C**ardiomegalia, **D**ilatación/cefalización vascular superior, **E**ffusion (derrame pleural bilateral/cisural).',
      ucVsEunacom: 'UC Cardiología / Urgencias (HOSP-18 / HOSP-49): en lactante con soplo + sudoración al alimentarse + mal incremento ponderal + cardiomegalia/hiperaflujo en Rx → sospechar cardiopatía con shunt I→D (CIV/PCA/CAV — **GES N° 2**).',
      fichaCode: 'HOSP-18',
      rx: { kind: 'edema', volume: 'normal', vessels: 'congested', heartScale: 1.32, proj: 'RX TÓRAX AP' }
    },
    {
      id: 'RX-09',
      modality: 'rx',
      category: 'pediatria',
      title: 'Tetralogía de Fallot ("Corazón en Bota / Zueco" + Oligohemia)',
      ageTag: 'Lactante 4 meses · Crisis hipoxémica cianótica',
      vignette: 'Lactante de 4 meses con soplo sistólico eyectivo en foco pulmonar consulta tras episodio de llanto inconsolable con cianosis intensa progresiva y polipnea que alivia al flexionar rodillas sobre el pecho.',
      question: '¿Qué cardiopatía congénita sugiere la silueta en "bota / zueco" con pulmones hipoperfundidos y qué posición/manejo inicial exige la crisis hipoxémica?',
      options: [
        'Tetralogía de Fallot (GES N° 2) → posición genupectoral (cuclillas), O₂, Morfina, bolo SF cauteloso y Propranolol EV (aumentar RVS y relajar infundíbulo)',
        'Comunicación interventricular aislada → Furosemida en bolo masivo',
        'Transposición de grandes arterias → digoxina oral ambulatoria',
        'Coartación aórtica simple → enalapril VO'
      ],
      correct: 0,
      systematic: [
        'Silueta cardíaca: Punta elevada sobre el hemidiafragma izquierdo (por hipertrofia ventricular derecha, HVD) + concavidad marcada en el arco medio izquierdo ("hachazo pulmonar" por hipoplasia de arteria pulmonar) = **"Corazón en Bota / Zueco"**.',
        'Vascularización pulmonar: Disminuida (**oligohemia** / pulmones más oscuros por obstrucción al tracto de salida del VD).',
        'Cobertura Chile: Toda Cardiopatía Congénita Operable en <15 años es **GES N° 2**.'
      ],
      pearl: 'Siluetas radiológicas clásicas de Cardiopatías Congénitas EUNACOM: (1) **Corazón en Bota + oligohemia** = Tetralogía de Fallot; (2) **Huevo acostado + pedículo estrecho + hiperaflujo** = Transposición de Grandes Arterias (TGA); (3) **Muñeco de nieve ("8")** = Drenaje Venoso Pulmonar Anómalo Total supracardíaco.',
      ucVsEunacom: 'UC / Tapia (HOSP-48 / NEO-22): en crisis hipoxémica de Fallot (espasmo infundibular) nunca usar vasodilatadores ni diuréticos (bajan RVS y empeoran el shunt D→I); usar posición genupectoral + O₂ + Morfina + volumen + Betabloqueador (Propranolol/Esmolol) o Fenilefrina.',
      fichaCode: 'HOSP-48',
      rx: { kind: 'fallot', volume: 'normal', vessels: 'oligoemic', proj: 'RX TÓRAX AP · LACTANTE' }
    },
    {
      id: 'RX-10',
      modality: 'rx',
      category: 'pediatria',
      title: 'Enfermedad de Membrana Hialina (Vidrio Esmerilado + Broncograma)',
      ageTag: 'RNPT 30 semanas · Dificultad respiratoria <6 h',
      vignette: 'Recién nacido pretérmino de 30 semanas (madre sin corticoides antenatales) presenta quejido espiratorio, retracción intercostal, aleteo nasal y necesidad creciente de FiO₂ desde la primera hora de vida.',
      question: '¿Qué hallazgo radiológico confirma EMH y cuál es el manejo estándar temprano en Neonatología UC?',
      options: [
        'Hipovolumen pulmonar + patrón reticular fino en "vidrio esmerilado" + broncograma aéreo bilateral → CPAP precoz + Surfactante intratraqueal (LISA/INSURE)',
        'Hiperinsuflación + cisuritis derecha → solo observación (TTRN)',
        'Infiltrados gruesos algodonosos parcheados → aspiración endotraqueal rutinaria',
        'Asas intestinales en tórax izquierdo → ventilación con bolsa-mascarilla vigorosa'
      ],
      correct: 0,
      systematic: [
        'Volumen pulmonar: **DISMINUIDO** (hemidiafragmas altos, <7 espacios intercostales posteriores por colapso alveolar difuso).',
        'Parénquima: Opacidad homogénea finamente reticulogranular bilateral (**"vidrio esmerilado"**).',
        'Vía aérea: **Broncogramas aéreos** prominentes que se extienden hasta la periferia pulmonar.',
        'Silueta cardíaca: Bordes parcialmente borrados en grados severos (hasta "pulmón blanco" en grado IV).'
      ],
      pearl: 'Triada visual de la EMH (déficit de surfactante): **Hipovolumen + Vidrio Esmerilado + Broncograma Aéreo**. Prevención más efectiva: corticoides antenatales (Betametasona) entre 24 y 34 semanas.',
      ucVsEunacom: 'Tapia 4ª Ed. / Consenso Europeo SDR / UC Neo (NEO-11 — **GES N° 58 Displasia Broncopulmonar** / prematuro): preferir **CPAP nasal precoz** (5–6 cmH₂O) en sala de partos + surfactante temprano por técnica mínimamente invasiva (LISA) o INSURE si requiere FiO₂ >0,30.',
      fichaCode: 'NEO-11',
      rx: { kind: 'emh', volume: 'hypo', proj: 'RX TÓRAX AP · RNPT 30 SEM' }
    },
    {
      id: 'RX-11',
      modality: 'rx',
      category: 'pediatria',
      title: 'Taquipnea Transitoria del RN (Cisuritis + Trama Perihiliar)',
      ageTag: 'RNT 38 semanas · Cesárea electiva sin trabajo de parto',
      vignette: 'Recién nacido de término 38+2 semanas nacido por cesárea electiva sin trabajo de parto inicia taquipnea 74 rpm y quejido leve a la hora de vida. Requiere O₂ FiO₂ 0,28 para SatO₂ 95%, sin acidosis.',
      question: '¿Qué hallazgos radiológicos diferencian la TTRN ("pulmón húmedo") de la Enfermedad de Membrana Hialina?',
      options: [
        'Volumen pulmonar normal o aumentado (hiperinsuflación) + trama perihiliar radiada + líquido en cisura menor (cisuritis)',
        'Hipovolumen pulmonar severo + vidrio esmerilado difuso con pulmón blanco',
        'Aire libre pleural bilateral con colapso pulmonar',
        'Oligohemia pulmonar con corazón en bota'
      ],
      correct: 0,
      systematic: [
        'Volumen pulmonar: **NORMAL o HIPERINSUFLADO** (diafragmas aplanados ≥8–9 costillas — opuesto al hipovolumen de la EMH!).',
        'Parénquima: Stranding / trama vascular perihiliar lineal prominente (linfáticos ingurgitados reabsorbiendo líquido pulmonar fetal).',
        'Sello clásico: Engrosamiento nítido de la cisura menor derecha (**CISURITIS**).',
        'Evolución: Autolimitada, resuelve habitualmente en 24–72 horas con O₂ bajo flujo o CPAP suave.'
      ],
      pearl: 'Clave diferencial neonatal inmediata: **Cesárea sin trabajo de parto + RNT/pretérmino tardío + Hiperinsuflación + Cisuritis** = TTRN (retraso en activación de canales ENaC por falta de estrés adrenérgico del parto). Recordar: es diagnóstico de exclusión, si persiste >48–72 h o sube FiO₂ descartar sepsis/neumonía neonatal o cardiopatía.',
      ucVsEunacom: 'Tapia 4ª Ed. / UC Neo (NEO-10): manejo conservador con O₂/CPAP, régimen cero si FR >60–70 rpm (SOG/hidratación EV). **NO usar furosemida ni salbutamol** de rutina (sin beneficio demostrado en Cochrane).',
      fichaCode: 'NEO-10',
      rx: { kind: 'ttrn', volume: 'hyper', proj: 'RX TÓRAX AP · RNT CESÁREA' }
    },
    {
      id: 'RX-12',
      modality: 'rx',
      category: 'pediatria',
      title: 'Hernia Diafragmática Congénita Izquierda (Bochdalek)',
      ageTag: 'Recién nacido · Distrés severo + Abdomen excavado',
      vignette: 'Recién nacido de término presenta dificultad respiratoria severa y cianosis inmediata al nacer. Al examen físico destaca abdomen excavado ("en batea"), ruidos cardíacos desplazados a la derecha y murmullo abolido a izquierda.',
      question: '¿Qué hallazgo confirma la radiografía y qué maniobra está ESTRICTAMENTE CONTRAINDICADA en la reanimación inicial?',
      options: [
        'Asas intestinales quísticas en hemitórax izquierdo + desplazamiento mediastínico a derecha → CONTRAINDICADA ventilación con bolsa-mascarilla (intubar de inmediato + SNG descompresiva)',
        'Neumotórax izquierdo masivo → punción torácica con aguja en 2° EIC izquierdo',
        'Enfermedad de membrana hialina → CPAP nasal de alta presión por 6 horas',
        'Neumonía congénita → iniciar ventilación a presión positiva con mascarilla facial 15 min'
      ],
      correct: 0,
      systematic: [
        'Hemitórax izquierdo: Ocupado por múltiples imágenes quísticas radiolúcidas (asas intestinales llenas de aire), perdiendo el contorno del hemidiafragma izquierdo.',
        'Mediastino y corazón: Severamente desplazados hacia el hemitórax derecho.',
        'Abdomen: Escaso o nulo aire abdominal (abdomen excavado).',
        'Localización clásica: Posterolateral izquierda (**Bochdalek**, ~85%).'
      ],
      pearl: 'Trampa mortal de NRP / EUNACOM: en Hernia Diafragmática Congénita **NUNCA ventilar con bolsa y mascarilla** ni CPAP porque insufla aire al estómago/asas herniadas en el tórax, comprimiendo aún más el corazón y el pulmón hipoplásico. Conducta en minuto 0: **Intubación endotraqueal inmediata + Sonda Nasogástrica/Orogástrica abierta a aspiración suave** + estabilizar hipertensión pulmonar (cirugía diferida tras estabilización, NO de urgencia inmediata).',
      ucVsEunacom: 'Tapia / NRP 9ª Ed. 2025 / UC Neo (NEO-28 / NEO-03): la mortalidad depende del grado de hipoplasia pulmonar e hipertensión pulmonar persistente (NO de la rapidez en operar el defecto).',
      fichaCode: 'NEO-28',
      rx: { kind: 'cdh', volume: 'normal', vessels: 'noLeft', mediastinumShift: -24, hideGastricBubble: true, proj: 'RX TÓRAX-ABD AP · RN' }
    },
    {
      id: 'RX-13',
      modality: 'rx',
      category: 'urgencias',
      title: 'Masa Mediastínica Anterior (Linfoma T — Alerta Vía Aérea)',
      ageTag: 'Escolar 11 años · Ortopnea + Adenopatía supraclavicular',
      vignette: 'Escolar de 11 años consulta por tos seca de 3 semanas, ortopnea progresiva (duerme sentado), edema facial matutino y adenopatía supraclavicular izquierda dura de 3 cm. Radiografía de tórax:',
      question: '¿Qué peligro inmediato implica esta masa mediastínica anterior al planificar el diagnóstico?',
      options: [
        'Compresión traqueal/SVC (sospecha Linfoma T / LLA) → NO SEDAR, NO forzar decúbito supino y NO dar corticoides antes de biopsia/mielograma (riesgo de colapso vía aérea y lisis tumoral)',
        'Iniciar Prednisona EV inmediata antes de derivar para desinflamar la vía aérea y facilitar biopsia',
        'Anestesia general inmediata con relajante neuromuscular en decúbito supino para biopsia torácica',
        'Timo normal prominente — controlar en 6 meses'
      ],
      correct: 0,
      systematic: [
        'Mediastino anterior/superior: Ensanchamiento masivo de contornos lobulados que supera ampliamente los bordes vertebrales.',
        'Vía aérea (CLAVE): Desviación y estrechamiento crítico de la columna aérea traqueal.',
        'Síndrome acompañante: Síndrome de vena cava superior (edema facial/cuello, circulación colateral) + ortopnea.',
        'Diagnóstico seguro: Buscar sitio periférico menos invasivo con anestesia local sentado (ej. hemograma/blastos, líquido pleural, biopsia excisional ganglio supraclavicular).'
      ],
      pearl: 'Doble regla de oro de Hemato-Oncología UC: (1) **JAMÁS sedar ni acostar a la fuerza** a un niño con masa mediastínica anterior + síntomas respiratorios (al perder el tono muscular la masa aplasta la tráquea y el corazón → PCR irrecuperable); (2) **NO dar corticoides previos** (borran histología en >20% y gatillan Síndrome de Lisis Tumoral fulminante).',
      ucVsEunacom: 'GES N° 14 Cáncer en <15 años / UC (HOSP-59 / AMB-63): derivar urgente a centro oncológico pediátrico con paciente semisentado, hidratación sin potasio (prevención lisis tumoral) y sin corticoides.',
      fichaCode: 'HOSP-59',
      rx: { kind: 'mediastinal_mass', volume: 'normal', mediastinumShift: 12, proj: 'RX TÓRAX PA · SENTADO' }
    },
    {
      id: 'RX-14',
      modality: 'rx',
      category: 'urgencias',
      title: 'Pila de Botón Esofágica ("Signo del Doble Halo")',
      ageTag: 'Lactante 2 años · Sialorrea súbita tras jugar con control remoto',
      vignette: 'Niño de 2 años llega a urgencias con sialorrea profusa, rechazo alimentario y llanto hace 1 hora; padres notaron abierto el control remoto de la TV. Radiografía AP cervicotorácica:',
      question: '¿Qué signo radiológico distingue una pila de botón de una moneda y cuál es la conducta de emergencia?',
      options: [
        'Signo del doble halo / anillo concéntrico (y escalón en lateral) → Miel 10 mL c/10 min (≥1 año y ≤12 h) + Endoscopía digestiva EMERGENTE (<2 horas) SIN esperar ayuno',
        'Es una moneda lisa → observar en domicilio y repetir radiografía en 24 horas para ver si pasa al estómago',
        'Inducir vómito inmediato con jarabe de ipecacuana en el box',
        'Indicar carbón activado y control ambulatorio en 48 horas'
      ],
      correct: 0,
      systematic: [
        'Localización: Cuerpo extraño metálico circular en plano coronal en tercio superior del esófago (en tráquea se vería de canto/sagital por la pared posterior membranosa).',
        'Signo patognomónico (AP): **DOBLE HALO / DOBLE ANILLO** concéntrico (borde interno donde se unen ánodo y cátodo; la moneda es completamente uniforme).',
        'Signo lateral: "Signo del escalón" (step-off) — el lado más estrecho corresponde al polo negativo (donde ocurre la necrosis alcalina más rápida!).',
        'Ventana crítica: La hidrólisis alcalina perfora el esófago en **≤2 horas** (riesgo fístula aorto-esofágica fatal).'
      ],
      pearl: 'Emergencia pediátrica absoluta: toda pila de botón alojada en esófago debe extraerse por **endoscopía de emergencia en <2 horas** (sin esperar horas de ayuno). Mientras se traslada o prepara pabellón, en niños **≥1 año** con ingesta **≤12 h**: administrar **miel 10 mL VO c/10 min** (hasta 6 dosis) o sucralfato para neutralizar el pH alcalino (NUNCA miel en <1 año por riesgo de botulismo!).',
      ucVsEunacom: 'NASPGHAN / AAP / UC Urgencias (AMB-37 / HOSP-52): jamás inducir vómito; tras la extracción vigilar sangrado centinela incluso días-semanas después por riesgo de fístula aorto-esofágica.',
      fichaCode: 'HOSP-52',
      rx: { kind: 'button_battery', volume: 'normal', proj: 'RX CERVICOTORÁCICA AP' }
    }
  ];

  // Etiquetado cruzado suave en casos clásicos sin alterar su categoría primaria
  const EXTRA_CAT_MAP = {
    'RX-03': ['rx_torax_mi'],
    'RX-04': ['rx_torax_mi'],
    'RX-08': ['rx_torax_mi'],
    'RX-07': ['via_aerea_orl'],
    'RX-14': ['via_aerea_orl']
  };
  VISUAL_CASES.forEach(c => {
    if (EXTRA_CAT_MAP[c.id]) c.extraCats = EXTRA_CAT_MAP[c.id];
  });

  // Incorporar los +24 ECG avanzados y +14 Rx nuevas desde ojo_clinico_ext.js (Total 42 ECG + 28 Rx = 70)
  (function mergeExtCases() {
    const ext = getExt();
    if (ext && Array.isArray(ext.CASES)) {
      const seenIds = new Set(VISUAL_CASES.map(c => c.id));
      ext.CASES.forEach(c => {
        if (c && c.id && !seenIds.has(c.id)) {
          VISUAL_CASES.push(c);
          seenIds.add(c.id);
        }
      });
    }
  })();

  // =========================================================================
  // 5. FILTROS Y ESTADÍSTICAS
  // =========================================================================
  function caseMatchesCat(c, cat) {
    if (cat === 'all') return true;
    if (c.category === cat) return true;
    if (Array.isArray(c.extraCats) && c.extraCats.indexOf(cat) !== -1) return true;
    return false;
  }

  function getFilteredCases(prog) {
    return VISUAL_CASES.filter(c => {
      if (state.modFilter !== 'all' && c.modality !== state.modFilter) return false;
      if (!caseMatchesCat(c, state.catFilter)) return false;
      const st = prog.visual[c.id];
      if (state.poolFilter === 'unseen' && st) return false;
      if (state.poolFilter === 'wrong' && (!st || st.lastCorrect !== false)) return false;
      if (state.poolFilter === 'ok' && (!st || st.lastCorrect !== true)) return false;
      return true;
    });
  }

  function visualStats(prog) {
    const ecgAll = VISUAL_CASES.filter(x => x.modality === 'ecg');
    const rxAll = VISUAL_CASES.filter(x => x.modality === 'rx');
    let seen = 0, ok = 0, wrong = 0;
    VISUAL_CASES.forEach(c => {
      const s = prog.visual[c.id];
      if (!s) return;
      seen++;
      if (s.lastCorrect === true) ok++;
      else if (s.lastCorrect === false) wrong++;
    });
    return { total: VISUAL_CASES.length, ecgCount: ecgAll.length, rxCount: rxAll.length, seen, ok, wrong };
  }

  function rxModalityLabel(item) {
    if (item.modality === 'ecg') return '📈 ECG';
    if (item.category === 'rx_abdomen') return '🩹 Rx Abdomen';
    if (item.category === 'via_aerea_orl') return '🗣️ Vía Aérea / ORL';
    if (item.category === 'rx_torax_mi') return '🫁 Rx Tórax MI';
    return '🩻 Rx Tórax';
  }

  // =========================================================================
  // 6. RENDERIZADORES DE SUBVISTAS
  // =========================================================================
  function renderTrainSetup(prog, st) {
    const filtered = getFilteredCases(prog);
    return `
      <div class="grid-4">
        <div class="stat-tile">
          <div class="txt-xs txt-muted">📈 ECG</div>
          <div class="stat-val txt-pri">${st.ecgCount} casos</div>
          <div class="txt-xs txt-muted">OMI · Bloq · Arritm · Caliper</div>
        </div>
        <div class="stat-tile">
          <div class="txt-xs txt-muted">🩻 Rx / Imágenes</div>
          <div class="stat-val txt-pri">${st.rxCount} casos</div>
          <div class="txt-xs txt-muted">Tórax · Abd · Vía Aérea</div>
        </div>
        <div class="stat-tile">
          <div class="txt-xs txt-muted">✅ Dominados</div>
          <div class="stat-val txt-ok">${st.ok} / ${st.total}</div>
          <div class="txt-xs txt-muted">${Math.round((st.ok / Math.max(1, st.total)) * 100)}% ojo clínico</div>
        </div>
        <div class="stat-tile">
          <div class="txt-xs txt-muted">❌ Pend. Corregir</div>
          <div class="stat-val ${st.wrong ? 'txt-err' : 'txt-ok'}">${st.wrong}</div>
          <div class="txt-xs txt-muted">${st.total - st.seen} sin ver</div>
        </div>
      </div>

      <div class="card stack-sm">
        <div>
          <div class="sec-title" style="margin:0;">🎯 Entrenador Ciego de Ojo Clínico 2.0</div>
          <div class="txt-xs txt-muted" style="margin-top:3px;">Observa el trazado o radiografía sin spoilers, usa el <strong>Caliper interactivo ECG</strong> (mm/ms/lpm/QTc Bazett) o el checklist sistemático y decide diagnóstico o conducta. Al responder se iluminan los <strong>overlays anatómicos</strong>.</div>
        </div>

        <div class="grid-3">
          <div>
            <label class="field-lbl" for="vcMod">Modalidad</label>
            <select id="vcMod">
              <option value="all" ${state.modFilter === 'all' ? 'selected' : ''}>🔀 Mixto ECG + Rx (${st.total})</option>
              <option value="ecg" ${state.modFilter === 'ecg' ? 'selected' : ''}>📈 Solo ECG (${st.ecgCount})</option>
              <option value="rx" ${state.modFilter === 'rx' ? 'selected' : ''}>🩻 Solo Rx / Imágenes (${st.rxCount})</option>
            </select>
          </div>
          <div>
            <label class="field-lbl" for="vcCat">Enfoque Clínico</label>
            <select id="vcCat">
              <option value="all" ${state.catFilter === 'all' ? 'selected' : ''}>Todos los enfoques (${st.total})</option>
              <option value="cardio_avanzado" ${state.catFilter === 'cardio_avanzado' ? 'selected' : ''}>🫀 Cardiología / ECG Avanzado</option>
              <option value="rx_torax_mi" ${state.catFilter === 'rx_torax_mi' ? 'selected' : ''}>🫁 Rx Tórax Adulto / MI</option>
              <option value="rx_abdomen" ${state.catFilter === 'rx_abdomen' ? 'selected' : ''}>🩹 Rx Abdomen</option>
              <option value="via_aerea_orl" ${state.catFilter === 'via_aerea_orl' ? 'selected' : ''}>🗣️ Vía Aérea / ORL</option>
              <option value="pediatria" ${state.catFilter === 'pediatria' ? 'selected' : ''}>🧒 Pediatría &amp; Neo</option>
              <option value="urgencias" ${state.catFilter === 'urgencias' ? 'selected' : ''}>🚨 Urgencias &amp; PCR</option>
              <option value="disionias" ${state.catFilter === 'disionias' ? 'selected' : ''}>⚡ Disionías &amp; Tóxico</option>
              <option value="trampa" ${state.catFilter === 'trampa' ? 'selected' : ''}>🎭 Variantes Normales / Trampas</option>
            </select>
          </div>
          <div>
            <label class="field-lbl" for="vcPool">Estado</label>
            <select id="vcPool">
              <option value="all" ${state.poolFilter === 'all' ? 'selected' : ''}>Todos</option>
              <option value="unseen" ${state.poolFilter === 'unseen' ? 'selected' : ''}>🆕 Solo no vistos (${st.total - st.seen})</option>
              <option value="wrong" ${state.poolFilter === 'wrong' ? 'selected' : ''}>❌ Solo fallados (${st.wrong})</option>
              <option value="ok" ${state.poolFilter === 'ok' ? 'selected' : ''}>✅ Ya acertados (${st.ok})</option>
            </select>
          </div>
        </div>

        <div class="row-between">
          <span class="txt-xs txt-muted"><strong>${filtered.length}</strong> ${filtered.length === 1 ? 'imagen disponible' : 'imágenes disponibles'}</span>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" id="btnStartVisual5" class="btn-sm" ${filtered.length === 0 ? 'disabled' : ''}>⚡ Bloque 5</button>
            <button type="button" id="btnStartVisualAll" class="btn-primary" ${filtered.length === 0 ? 'disabled' : ''}>▶ Entrenar (${Math.min(10, filtered.length)})</button>
          </div>
        </div>
      </div>

      <div class="grid-2">
        <button type="button" class="card" id="quickVisAdvEcg" style="text-align:left;border-color:var(--tint-warning-bd);background:var(--tint-warning-bg);">
          <div class="fw-bold txt-warn">🫀 Curso ECG Avanzado UC (12 trazados)</div>
          <div class="txt-xs txt-muted" style="margin-top:2px;">Wellens A/B, De Winter, Sgarbossa Smith, aVR, BCRI/BCRD, MCP, FA-WPW, S1Q3T3</div>
        </button>
        <button type="button" class="card" id="quickVisAbdOrl" style="text-align:left;border-color:var(--tint-success-bd);background:var(--tint-success-bg);">
          <div class="fw-bold txt-ok">🩹 Rx Abdomen, Tórax MI &amp; ORL (12 placas)</div>
          <div class="txt-xs txt-muted" style="margin-top:2px;">Obstrucción, Neumoperitoneo, Vólvulo, Doble Burbuja, ECN, TB, S Golden, Pulgar</div>
        </button>
        <button type="button" class="card" id="quickVisPed" style="text-align:left;border-color:var(--tint-primary-bd);background:var(--tint-primary-bg);">
          <div class="fw-bold txt-pri">🏥 Calentamiento Pediatría Hospitalario (10)</div>
          <div class="txt-xs txt-muted" style="margin-top:2px;">Mix ECG pediátrico + Rx Neo/Hosp + trampas (Timo, Crup, Pila botón)</div>
        </button>
        <button type="button" class="card" id="quickVisUrg" style="text-align:left;">
          <div class="fw-bold txt-err">🚨 Turno Urgencias: Ritmos &amp; Tórax Crítico (10)</div>
          <div class="txt-xs txt-muted" style="margin-top:2px;">FV, TV, Torsades, HiperK, ADT, Neumotórax, Disección Aórtica, Boerhaave</div>
        </button>
        <button type="button" class="card" id="quickVisEcg" style="text-align:left;">
          <div class="fw-bold txt-warn">📈 Maratón ECG Completo (${st.ecgCount} trazados)</div>
          <div class="txt-xs txt-muted" style="margin-top:2px;">Todos los trazados: OMI, arritmias, bloqueos AV/ramas, MCP, disionías y trampas</div>
        </button>
        <button type="button" class="card" id="quickVisRx" style="text-align:left;">
          <div class="fw-bold txt-ok">🩻 Maratón Rx / Imágenes (${st.rxCount} placas)</div>
          <div class="txt-xs txt-muted" style="margin-top:2px;">Tórax Pediátrico/Neo + Tórax Adulto/MI + Abdomen + Vía Aérea/ORL</div>
        </button>
      </div>
    `;
  }

  function startVisualSession(pool, maxCount, label) {
    if (!pool.length) return;
    const items = shuffle(pool).slice(0, Math.min(maxCount, pool.length)).map(item => {
      const indexed = item.options.map((text, origIdx) => ({ text, isCorrect: origIdx === item.correct }));
      const mixed = shuffle(indexed);
      return Object.assign({}, item, {
        options: mixed.map(x => x.text),
        correct: mixed.findIndex(x => x.isCorrect)
      });
    });
    state.session = {
      label: label || 'Entrenamiento Ojo Clínico',
      items,
      idx: 0,
      answers: {},
      showOverlay: false,
      showChecklist: false,
      ecgTheme: 'paper',
      rxInvert: false,
      showRuler: false,
      finished: false
    };
    render();
  }

  function renderViewerToolbar(item, isRevealed, cfg) {
    const isEcg = item.modality === 'ecg';
    return `
      <div class="visual-toolbar">
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          <span class="badge ${isEcg ? 'badge-warn' : 'badge-pri'}">${rxModalityLabel(item)}</span>
          <span class="txt-xs txt-muted fw-bold">${esc(item.ageTag)}</span>
        </div>
        <div style="display:flex;gap:5px;flex-wrap:wrap;">
          ${isEcg ? `
            <button type="button" class="btn-sm" data-vtool="ecgTheme">${cfg.ecgTheme === 'paper' ? '🖥️ Monitor UCI' : '📄 Papel ECG'}</button>
            <button type="button" class="btn-sm ${cfg.showRuler ? 'btn-primary' : ''}" data-vtool="ruler">📏 Caliper</button>
          ` : `
            <button type="button" class="btn-sm ${cfg.rxInvert ? 'btn-primary' : ''}" data-vtool="rxInvert">🌗 Invertir</button>
          `}
          <button type="button" class="btn-sm ${cfg.showOverlay ? 'btn-primary' : ''}" data-vtool="overlay" ${isRevealed ? '' : 'disabled title="Responde primero para desbloquear los hallazgos"'}>
            ${isRevealed ? (cfg.showOverlay ? '👁️ Ocultar Overlays' : '🎯 Ver Overlays') : '🔒 Overlays'}
          </button>
        </div>
      </div>
    `;
  }

  function renderSystematicChecklist(item, isRevealed) {
    let steps;
    if (item.modality === 'ecg') {
      steps = ['1. Ritmo (¿P antes de cada QRS? ¿RR regular o irregular?)', '2. Frecuencia cardíaca (usa 📏 Caliper o 300 / cuadros gr.)', '3. Intervalo PR y eje (¿corto/largo/disociado? ¿DI+ / DII−?)', '4. Complejo QRS (¿<120 ms vs ancho? ¿BCRI/BCRD? ¿Delta? ¿espiga?)', '5. ST, Onda T y QTc (¿equivalentes OMI: Wellens/De Winter/posterior/aVR? ¿QTc Bazett?)'];
    } else if (item.category === 'rx_abdomen') {
      steps = ['1. Proyección (¿bipedestación vs supino? ¿aire libre subdiafragmático?)', '2. Patrón gaseoso (¿central pila de monedas >3 cm vs periférico >6 cm?)', '3. Niveles hidroaéreos y signos clásicos (grano de café, doble burbuja)', '4. Pared intestinal y vasos (¿neumatosis intramural? ¿gas venoso portal?)', '5. Gas distal y extras (¿ampolla rectal vacía? ¿sondas/cuerpos extraños?)'];
    } else if (item.category === 'via_aerea_orl') {
      steps = ['1. Proyección (¿cervical AP vs Lateral de partes blandas?)', '2. Supraglotis y epiglotis (¿signo del pulgar? ¿repliegues engrosados?)', '3. Subglotis y tráquea (¿signo del campanario? ¿desviación?)', '4. Cuerpos extraños metálicos (¿plano coronal=esófago vs sagital=tráquea? ¿doble halo?)', '5. Seguridad clínica (¿requiere pabellón/endoscopía <2 h sin retrasar vía aérea?)'];
    } else {
      steps = ['1. Técnica y volumen (¿hiperinsuflación vs hipovolumen? ¿RIPE?)', '2. Vía aérea / Tráquea (¿central, traccionada ipsilateral o empujada contralateral?)', '3. Mediastino y Silueta cardíaca (¿ICT? ¿>8 cm? ¿Timo? ¿Bota?)', '4. Campos pulmonares (¿broncograma? ¿caverna? ¿S de Golden? ¿bula vs neumotórax?)', '5. Pleura, Diafragma y Extra (¿menisco? ¿diafragma continuo? ¿línea pleural?)'];
    }

    if (isRevealed) {
      return `
        <div class="subcard stack-sm">
          <div class="fw-bold txt-xs txt-pri">📋 Lectura Sistemática del Caso</div>
          <ul class="visual-list">
            ${item.systematic.map(s => `<li>${fmtRich(s)}</li>`).join('')}
          </ul>
        </div>
      `;
    }
    return `
      <div class="subcard stack-sm">
        <div class="fw-bold txt-xs txt-muted">📋 Checklist de Lectura Ordenada (antes de mirar opciones)</div>
        <div class="stack-sm">
          ${steps.map(s => `<label class="check-item" style="padding:5px 8px;font-size:12px;"><input type="checkbox" /> <span>${esc(s)}</span></label>`).join('')}
        </div>
      </div>
    `;
  }

  function renderTrainRunner() {
    const ses = state.session;
    if (ses.finished) return renderTrainSummary();

    const item = ses.items[ses.idx];
    const total = ses.items.length;
    const chosen = ses.answers[item.id];
    const revealed = chosen !== undefined;
    const pct = Math.round(((ses.idx + 1) / total) * 100);
    const cal = item.modality === 'ecg' ? ensureCaliperCase(item.id) : null;

    const visualHtml = item.modality === 'ecg'
      ? renderEcgSvg(item, { showOverlay: revealed && ses.showOverlay, ecgTheme: ses.ecgTheme, showRuler: ses.showRuler, caliper: cal })
      : renderRxSvg(item, { showOverlay: revealed && ses.showOverlay, rxInvert: ses.rxInvert });

    const optsHtml = item.options.map((o, oi) => {
      let cls = 'quiz-opt';
      if (revealed) {
        if (oi === item.correct) cls += ' opt-correct';
        else if (oi === chosen) cls += ' opt-wrong';
        else cls += ' opt-dim';
      }
      return `<button type="button" class="${cls}" data-vopt="${oi}"><strong class="mono">${String.fromCharCode(65 + oi)})</strong> ${esc(o)}</button>`;
    }).join('');

    const feedbackHtml = revealed ? `
      <div class="box-tint ${chosen === item.correct ? 'tint-ok' : 'tint-err'} stack-sm">
        <div class="row-between">
          <strong>${chosen === item.correct ? '✓ ¡Ojo clínico fino!' : '✗ Revisar hallazgo'} · ${esc(item.title)}</strong>
          <span class="code-tag">${esc(item.id)}</span>
        </div>
        <div class="txt-sm">${fmtRich(item.pearl)}</div>
        <div class="box-tint tint-pri txt-xs">
          <strong>⚖️ UC vs EUNACOM / MINSAL:</strong> ${fmtRich(item.ucVsEunacom)}
        </div>
        ${renderSystematicChecklist(item, true)}
        <div class="row-between">
          ${fichaLinkBtn(item.fichaCode, 'Abrir Ficha ' + item.fichaCode)}
          <button type="button" class="btn-sm" data-vtool="overlay">${ses.showOverlay ? '👁️ Ocultar Overlays' : '🎯 Mostrar Overlays'}</button>
        </div>
      </div>
    ` : '';

    return `
      <div class="card stack-sm">
        <div class="row-between">
          <span class="fw-bold">${esc(ses.label)} · ${ses.idx + 1} / ${total}</span>
          <div style="display:flex;gap:6px;">
            <button type="button" id="btnToggleCheck" class="btn-sm ${ses.showChecklist ? 'btn-primary' : ''}">📋 Checklist</button>
            <button type="button" id="btnQuitVis" class="btn-sm">✕ Salir</button>
          </div>
        </div>
        <div class="pbar"><div class="pbar-fill pbar-fill-pri" style="width:${pct}%"></div></div>
      </div>

      <div class="card stack-sm">
        ${renderViewerToolbar(item, revealed, ses)}
        <div class="visual-frame ${item.modality === 'rx' ? 'visual-frame-rx' : ''}">
          ${visualHtml}
        </div>
        ${item.modality === 'ecg' && ses.showRuler ? renderCaliperPanel(cal) : ''}
        ${!revealed && ses.showChecklist ? renderSystematicChecklist(item, false) : ''}
        <div class="subcard txt-sm" style="line-height:1.48;">
          <strong>Viñeta:</strong> ${esc(item.vignette)}
        </div>
        <div class="fw-bold txt-sm">${esc(item.question)}</div>
        <div class="stack-sm">${optsHtml}</div>
        ${feedbackHtml}
      </div>

      <div class="row-between">
        <button type="button" id="btnVisPrev" ${ses.idx === 0 ? 'disabled' : ''}>← Anterior</button>
        ${ses.idx < total - 1
          ? `<button type="button" id="btnVisNext" class="btn-primary">Siguiente imagen →</button>`
          : `<button type="button" id="btnVisFinish" class="btn-primary">🏁 Ver resumen</button>`}
      </div>
    `;
  }

  function renderTrainSummary() {
    const ses = state.session;
    let right = 0;
    const wrongs = [];
    ses.items.forEach(c => {
      if (ses.answers[c.id] === c.correct) right++;
      else wrongs.push(c);
    });
    const pct = Math.round((right / Math.max(1, ses.items.length)) * 100);
    const tone = pct >= 80 ? 'tint-ok' : (pct >= 60 ? 'tint-warn' : 'tint-err');

    return `
      <div class="box-tint ${tone} stack-sm">
        <div class="row-between">
          <div>
            <div class="sec-title" style="margin:0;">🏁 Resultado — ${esc(ses.label)}</div>
            <div class="txt-xs txt-muted">Precisión diagnóstica visual</div>
          </div>
          <div class="mono fw-bold" style="font-size:1.6rem;">${pct}% <span class="txt-sm">(${right}/${ses.items.length})</span></div>
        </div>
        <div class="pbar"><div class="pbar-fill" style="width:${pct}%"></div></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">
          <button type="button" id="btnVisNew" class="btn-primary">🔄 Nuevo Bloque</button>
          ${wrongs.length ? `<button type="button" id="btnVisRetryWrong" class="btn-error">🔁 Repetir fallados (${wrongs.length})</button>` : ''}
        </div>
      </div>

      ${wrongs.length ? `
        <div class="sec-title">🔍 Imágenes para reforzar (${wrongs.length})</div>
        <div class="sheet-list">${wrongs.map(c => `
          <div class="card stack-sm">
            <div class="row-between">
              <div><span class="code-tag">${esc(c.id)}</span> <strong>${esc(c.title)}</strong></div>
              <button type="button" class="btn-sm" data-open-atlas="${esc(c.id)}">👁️ Ver en Atlas</button>
            </div>
            <div class="txt-xs txt-muted">${fmtRich(c.pearl)}</div>
          </div>
        `).join('')}</div>
      ` : `<div class="card txt-ok fw-bold">🎉 ¡100% de acierto visual en este bloque!</div>`}
    `;
  }

  function renderAtlas(prog) {
    const filtered = getFilteredCases(prog);
    const stAll = visualStats(prog);
    const selected = state.atlasSelectedId
      ? VISUAL_CASES.find(c => c.id === state.atlasSelectedId)
      : null;

    if (selected) {
      const cal = selected.modality === 'ecg' ? ensureCaliperCase(selected.id) : null;
      const visualHtml = selected.modality === 'ecg'
        ? renderEcgSvg(selected, { showOverlay: state.atlasOverlay, ecgTheme: state.atlasEcgTheme, showRuler: state.atlasRuler, caliper: cal })
        : renderRxSvg(selected, { showOverlay: state.atlasOverlay, rxInvert: state.atlasRxInvert });
      const idx = filtered.findIndex(x => x.id === selected.id);
      const prevItem = idx > 0 ? filtered[idx - 1] : null;
      const nextItem = idx >= 0 && idx < filtered.length - 1 ? filtered[idx + 1] : null;

      return `
        <div class="row-between">
          <button type="button" id="btnAtlasBack" class="btn-sm">← Volver al Atlas (${filtered.length})</button>
          <div style="display:flex;gap:6px;">
            <button type="button" id="btnAtlasPrev" class="btn-sm" ${prevItem ? '' : 'disabled'}>‹ Ant</button>
            <button type="button" id="btnAtlasNext" class="btn-sm" ${nextItem ? '' : 'disabled'}>Sig ›</button>
          </div>
        </div>

        <div class="card stack-sm">
          <div class="row-between">
            <div>
              <span class="code-tag">${esc(selected.id)}</span>
              <span class="fw-bold" style="margin-left:6px;font-size:1.02rem;">${esc(selected.title)}</span>
            </div>
          </div>

          ${renderViewerToolbar(selected, true, {
            showOverlay: state.atlasOverlay,
            ecgTheme: state.atlasEcgTheme,
            rxInvert: state.atlasRxInvert,
            showRuler: state.atlasRuler
          })}

          <div class="visual-frame ${selected.modality === 'rx' ? 'visual-frame-rx' : ''}">
            ${visualHtml}
          </div>
          ${selected.modality === 'ecg' && state.atlasRuler ? renderCaliperPanel(cal) : ''}

          <div class="subcard txt-xs"><strong>Escenario clínico típico:</strong> ${esc(selected.vignette)}</div>
          ${renderSystematicChecklist(selected, true)}
          <div class="box-tint tint-ok txt-sm"><strong>💎 Perla clínica:</strong> ${fmtRich(selected.pearl)}</div>
          <div class="box-tint tint-pri txt-xs"><strong>⚖️ UC vs EUNACOM / MINSAL:</strong> ${fmtRich(selected.ucVsEunacom)}</div>
          <div class="row-between">
            ${fichaLinkBtn(selected.fichaCode, 'Abrir Ficha ' + selected.fichaCode)}
            <button type="button" class="btn-primary btn-sm" id="btnPracticeOne">🎯 Practicar este caso en modo ciego</button>
          </div>
        </div>
      `;
    }

    return `
      <div class="chip-strip" style="margin-bottom:2px;">
        <button type="button" class="chip ${state.modFilter === 'all' && state.catFilter === 'all' ? 'active' : ''}" data-amod="all">📚 Todo (${stAll.total})</button>
        <button type="button" class="chip ${state.modFilter === 'ecg' ? 'active' : ''}" data-amod="ecg">📈 ECG (${stAll.ecgCount})</button>
        <button type="button" class="chip ${state.modFilter === 'rx' ? 'active' : ''}" data-amod="rx">🩻 Rx (${stAll.rxCount})</button>
        <button type="button" class="chip ${state.catFilter === 'cardio_avanzado' ? 'active' : ''}" data-acat="cardio_avanzado">🫀 ECG Avanzado</button>
        <button type="button" class="chip ${state.catFilter === 'rx_torax_mi' ? 'active' : ''}" data-acat="rx_torax_mi">🫁 Rx Tórax MI</button>
        <button type="button" class="chip ${state.catFilter === 'rx_abdomen' ? 'active' : ''}" data-acat="rx_abdomen">🩹 Rx Abdomen</button>
        <button type="button" class="chip ${state.catFilter === 'via_aerea_orl' ? 'active' : ''}" data-acat="via_aerea_orl">🗣️ Vía Aérea/ORL</button>
        <button type="button" class="chip ${state.catFilter === 'trampa' ? 'active' : ''}" data-acat="trampa">🎭 Trampas</button>
        <button type="button" class="chip ${state.catFilter === 'pediatria' ? 'active' : ''}" data-acat="pediatria">🧒 Pediatría/Neo</button>
        <button type="button" class="chip ${state.catFilter === 'urgencias' ? 'active' : ''}" data-acat="urgencias">🚨 Urgencias</button>
        <button type="button" class="chip ${state.catFilter === 'disionias' ? 'active' : ''}" data-acat="disionias">⚡ Disionías</button>
      </div>

      <div class="grid-2">
        ${filtered.map(c => {
          const st = prog.visual[c.id];
          const badge = !st ? '<span class="badge badge-muted">Sin ver</span>'
            : (st.lastCorrect ? '<span class="badge badge-ok">✓ Acertado</span>' : '<span class="badge badge-err">✗ Reforzar</span>');
          return `
            <button type="button" class="folder-card" data-open-atlas="${esc(c.id)}" style="padding:11px 12px;">
              <div class="row-between" style="width:100%;">
                <div style="display:flex;gap:5px;align-items:center;">
                  <span class="code-tag">${esc(c.id)}</span>
                  <span class="badge ${c.modality === 'ecg' ? 'badge-warn' : 'badge-pri'}">${rxModalityLabel(c)}</span>
                </div>
                ${badge}
              </div>
              <div class="fw-bold txt-sm" style="color:var(--fg);margin-top:2px;">${esc(c.title)}</div>
              <div class="txt-xs txt-muted">${esc(c.ageTag)}</div>
            </button>
          `;
        }).join('')}
      </div>
    `;
  }

  function renderGuiaSistematica() {
    return `
      <div class="seg" role="group">
        <button type="button" data-gtab="ecg" class="${state.guiaTab === 'ecg' ? 'active' : ''}">📈 Lectura ECG + OMI + Caliper</button>
        <button type="button" data-gtab="rx" class="${state.guiaTab === 'rx' ? 'active' : ''}">🩻 Rx Tórax, Abdomen &amp; ORL</button>
      </div>

      ${state.guiaTab === 'ecg' ? `
        <div class="card stack-sm">
          <div class="sec-title" style="margin:0;">📈 Método Rápido en 6 Pasos + Caliper Interactivo</div>
          <div class="stack-sm txt-xs">
            <div class="subcard"><strong>1. Calibración &amp; Ritmo:</strong> 25 mm/s, 10 mm/mV (1 cuadrito = 0,04 s / 40 ms; 1 grande = 0,20 s / 200 ms). Sinusal = P (+) en II y (−) en aVR antes de cada QRS.</div>
            <div class="subcard"><strong>2. Frecuencia:</strong> Regular = <code>300 / cuadros grandes</code> (<strong>300 · 150 · 100 · 75 · 60 · 50</strong>) o usa el <strong>📏 Caliper</strong> tocando 2 ondas R (<code>60.000 / ms</code>).</div>
            <div class="subcard"><strong>3. PR y Conducción AV:</strong> Adulto 120–200 ms (niño 90–160 ms). Corto + Delta = WPW; PR &gt;200 ms fijo = BAV 1°; Alarga progresivo = Mobitz I; PR fijo + P bloqueada = <strong>Mobitz II (MCP GES 22)</strong>; Disociado = BAV 3°.</div>
            <div class="subcard"><strong>4. QRS y Ramas:</strong> Estrecho &lt;120 ms (niño &lt;90 ms). <strong>BCRI (WiLLiaM)</strong> = W en V1, M en V6; <strong>BCRD (MaRRoW)</strong> = rSR' en V1, S empastada V6. Taquicardia QRS ancho = <strong>TV hasta demostrar lo contrario</strong> (si FBI irregular + ancho = FA preexcitada WPW: ¡NO frenar nodo AV!).</div>
            <div class="subcard"><strong>5. Equivalentes STEMI / OMI (Alta Prioridad UC):</strong> <strong>IAM Posterior</strong> (↓ST V1–V3 + R alta → V7–V9), <strong>Wellens A</strong> (T bifásica V2–V3 sin dolor) y <strong>Wellens B</strong> (T invertida profunda simétrica → ¡NO test de esfuerzo!), <strong>De Winter</strong> (↓J ascendente + T gigante simétrica = DA proximal), <strong>Sgarbossa-Smith en BCRI</strong> (↑ST concordante ≥1 mm o ST/S ≤ −0,25), <strong>↑ST aVR + ↓ST difuso</strong> (Tronco/3V).</div>
            <div class="subcard"><strong>6. QTc (Bazett):</strong> <code>QT / √(RR en seg)</code>. En el Caliper guarda primero <strong>RR</strong> y luego <strong>QT</strong>: normal 350–450 ms · corto &lt;350 ms (HiperCa) · crítico ≥500 ms (riesgo Torsades).</div>
          </div>
        </div>

        <div class="card stack-sm">
          <div class="sec-title" style="margin:0;">🧒 Valores Normales del ECG Pediátrico por Edad</div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Edad</th><th>FC (lpm)</th><th>Eje QRS</th><th>PR (s)</th><th>QRS máx</th><th>Onda T en V1</th></tr></thead>
              <tbody>
                <tr><td><strong>RN (0–7 d)</strong></td><td>100–160</td><td>+60° a +180° (Der)</td><td>0,08–0,12</td><td>0,07 s</td><td>(+) 1os 3–5 d → luego (−)</td></tr>
                <tr><td><strong>Lactante (1–12 m)</strong></td><td>100–150</td><td>+10° a +120°</td><td>0,08–0,14</td><td>0,08 s</td><td><strong>Negativa (normal)</strong></td></tr>
                <tr><td><strong>Preescolar (1–5 a)</strong></td><td>80–130</td><td>+10° a +110°</td><td>0,09–0,15</td><td>0,08 s</td><td><strong>Negativa V1–V3 (normal)</strong></td></tr>
                <tr><td><strong>Escolar (6–12 a)</strong></td><td>70–115</td><td>0° a +100°</td><td>0,10–0,16</td><td>0,09 s</td><td>Negativa o transicional</td></tr>
                <tr><td><strong>Adolescente</strong></td><td>60–100</td><td>−10° a +90°</td><td>0,12–0,20</td><td>0,10 s</td><td>Positiva o plana</td></tr>
              </tbody>
            </table>
          </div>
          <div class="box-tint tint-warn txt-xs">
            <strong>⚠️ Perla Pediátrica:</strong> Una onda T <strong>POSITIVA en V1</strong> entre el día 7 de vida y los 8 años es un signo muy específico de <strong>Hipertrofia Ventricular Derecha (HVD)</strong>.
          </div>
        </div>
      ` : `
        <div class="card stack-sm">
          <div class="sec-title" style="margin:0;">🩻 Lectura Sistemática Rx Tórax (RIPE + ABCDE)</div>
          <div class="stack-sm txt-xs">
            <div class="subcard"><strong>0. Técnica (RIPE):</strong> <strong>R</strong>otación (clavículas equidistantes), <strong>I</strong>nspiración (8–9 costillas posteriores; &gt;10 = hiperinsuflación/EPOC), <strong>P</strong>royección (AP magnifica corazón), <strong>E</strong>xposición.</div>
            <div class="subcard"><strong>A — Airway:</strong> Tráquea central. <strong>Empujada contralateral</strong> = derrame masivo/neumotórax tensión; <strong>traccionada ipsilateral</strong> = atelectasia (ej. S de Golden); <strong>comprimida</strong> = masa mediastínica anterior.</div>
            <div class="subcard"><strong>B — Breathing &amp; Pleura:</strong> Broncograma aéreo (NAC/EMH/SDRA), caverna apical (TB → aislamiento aéreo + Xpert), bula gigante (pared curva fina ≠ neumotórax!), signo del menisco / hemitórax blanco (drenaje máx 1–1,5 L).</div>
            <div class="subcard"><strong>C — Cardiac &amp; Mediastino:</strong> ICT (&lt;0,50 adulto · &lt;0,55 niño). Mediastino &gt;8 cm + casquete apical = <strong>Disección aórtica</strong> (BB primero + AngioTAC). Aire bordeando corazón + <strong>diafragma continuo</strong> = Neumomediastino (descartar Boerhaave).</div>
            <div class="subcard"><strong>D — Abdomen (Regla 3-6-9 &amp; Signos Clásicos):</strong> Delgado &gt;3 cm central en <strong>pila de monedas</strong> + niveles escalonados (bridas); aire libre subdiafragmático = <strong>Neumoperitoneo</strong>; asa gigante en U a CSD = <strong>Grano de café</strong> (vólvulo sigmoides); RN sin gas distal = <strong>Doble burbuja</strong> (atresia duodenal); RNPT con aire intramural + portal = <strong>ECN Bell II</strong>.</div>
            <div class="subcard"><strong>E — Vía Aérea / ORL:</strong> Rx AP = <strong>Campanario</strong> (Crup, dx clínico); Rx Lateral = <strong>Signo del Pulgar</strong> (Epiglotitis: ¡NO acostar ni bajalenguas!); Cuerpo extraño AP: <strong>de frente (coronal) = Esófago</strong> (buscar <strong>doble halo</strong> = pila botón &lt;2 h!) vs <strong>de canto (sagital) = Tráquea</strong>.</div>
          </div>
        </div>

        <div class="card stack-sm">
          <div class="sec-title" style="margin:0;">🎭 Top 8 Trampas Radiológicas de Internado y EUNACOM</div>
          <div class="stack-sm txt-xs">
            <div class="box-tint tint-err"><strong>1. Neumotórax a tensión inestable:</strong> Diagnóstico CLÍNICO — jamás retrasar descompresión por tomar Rx.</div>
            <div class="box-tint tint-err"><strong>2. Masa mediastínica anterior / Epiglotitis:</strong> NO sedar, NO acostar, NO bajalenguas ni corticoides previos a biopsia tumoral.</div>
            <div class="box-tint tint-err"><strong>3. Pila de botón ("doble halo"):</strong> Endoscopía emergente &lt;2 h sin esperar ayuno + miel si ≥1 a y ≤12 h.</div>
            <div class="box-tint tint-err"><strong>4. Bula gigante EPOC vs Neumotórax:</strong> Confirmar con TAC si estable — nunca puncionar una bula!</div>
            <div class="box-tint tint-warn"><strong>5. Timo normal ("vela de barco"):</strong> Variante fisiológica &lt;2–3 a — no tratar como NAC ni pedir TAC.</div>
            <div class="box-tint tint-warn"><strong>6. Laringitis/Crup &amp; Bronquiolitis:</strong> Diagnósticos CLÍNICOS — no pedir Rx de rutina.</div>
            <div class="box-tint tint-pri"><strong>7. Derrame masivo:</strong> Drenaje máximo 1,0–1,5 L por sesión para prevenir Edema Pulmonar Ex-Vacuo.</div>
            <div class="box-tint tint-pri"><strong>8. Cuerpo extraño aspirado:</strong> 80–90% radiolúcidos (maní) — una Rx normal NO lo descarta si hubo crisis sofocante.</div>
          </div>
        </div>
      `}
    `;
  }

  // =========================================================================
  // 7. CALIPER INTERACTIVO EN VIVO (MOUSE + TOUCH SAFARI iOS)
  // =========================================================================
  function setSvgGroupContent(gEl, markup) {
    if (!gEl) return;
    try {
      const doc = new DOMParser().parseFromString('<svg xmlns="http://www.w3.org/2000/svg">' + markup + '</svg>', 'image/svg+xml');
      const root = doc.documentElement;
      while (gEl.firstChild) gEl.removeChild(gEl.firstChild);
      while (root && root.firstChild) {
        gEl.appendChild(document.importNode(root.firstChild, true));
      }
    } catch (e) {
      gEl.innerHTML = markup;
    }
  }

  function refreshCaliperLive(svgEl) {
    if (!svgEl) return;
    const cal = state.caliper;
    const stripH = parseInt(svgEl.dataset.stripH, 10) || 210;
    const theme = svgEl.dataset.ecgTheme || 'paper';
    const layer = svgEl.querySelector('#ecgCaliperLayer');
    if (layer) {
      setSvgGroupContent(layer, renderCaliperSvgMarkup(cal, stripH, 740, theme));
    }
    const panelEl = document.getElementById('caliperPanelRoot');
    if (panelEl) {
      const wrap = document.createElement('div');
      wrap.innerHTML = renderCaliperPanel(cal);
      const nextPanel = wrap.firstElementChild;
      if (nextPanel && panelEl.parentNode) {
        panelEl.parentNode.replaceChild(nextPanel, panelEl);
        bindCaliperPanelButtons(svgEl);
      }
    }
  }

  function clientXToSvgX(svgEl, clientX) {
    const rect = svgEl.getBoundingClientRect();
    if (!rect || rect.width <= 0) return 48;
    const raw = ((clientX - rect.left) / rect.width) * 740;
    return Math.max(48, Math.min(732, Math.round(raw)));
  }

  function bindCaliperPanelButtons(svgEl) {
    const panel = document.getElementById('caliperPanelRoot');
    if (!panel) return;
    const cal = state.caliper;

    panel.querySelectorAll('[data-cal-act]').forEach(btn => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.calAct;
        if (act === 'clear') {
          cal.x1 = null;
          cal.x2 = null;
          cal.savedRR = null;
          cal.savedQT = null;
          cal.showQtcGuide = false;
        } else if (act === 'saveRR' && cal.x1 != null && cal.x2 != null) {
          cal.savedRR = caliperMeasure(cal.x1, cal.x2).ms;
          cal.showQtcGuide = true;
        } else if (act === 'saveQT' && cal.x1 != null && cal.x2 != null) {
          cal.savedQT = caliperMeasure(cal.x1, cal.x2).ms;
          cal.showQtcGuide = true;
        } else if (act === 'qtcHint') {
          cal.showQtcGuide = !cal.showQtcGuide;
        }
        refreshCaliperLive(svgEl);
      });
    });

    panel.querySelectorAll('[data-cal-nudge]').forEach(btn => {
      btn.addEventListener('click', () => {
        const parts = btn.dataset.calNudge.split(':');
        const which = parts[0];
        const delta = parseInt(parts[1], 10) || 0;
        if (which === 'a' && cal.x1 != null) {
          cal.x1 = Math.max(48, Math.min(732, cal.x1 + delta));
        } else if (which === 'b' && cal.x2 != null) {
          cal.x2 = Math.max(48, Math.min(732, cal.x2 + delta));
        }
        refreshCaliperLive(svgEl);
      });
    });
  }

  function bindCaliperEvents() {
    if (!mountContainer) return;
    const svgEl = mountContainer.querySelector('svg[data-ecg-caliper="1"]');
    if (!svgEl) return;
    const cal = state.caliper;
    let dragPin = null; // 'a' | 'b' | null

    function handlePress(clientX, isTouch) {
      const x = clientXToSvgX(svgEl, clientX);
      const tol = isTouch ? 18 : 11;
      if (cal.x1 != null && Math.abs(x - cal.x1) <= tol) {
        dragPin = 'a';
        cal.x1 = x;
      } else if (cal.x2 != null && Math.abs(x - cal.x2) <= tol) {
        dragPin = 'b';
        cal.x2 = x;
      } else if (cal.x1 == null || cal.x2 != null) {
        cal.x1 = x;
        cal.x2 = null;
        dragPin = 'a';
      } else {
        cal.x2 = x;
        dragPin = 'b';
      }
      refreshCaliperLive(svgEl);
    }

    function handleMove(clientX) {
      if (!dragPin) return;
      const x = clientXToSvgX(svgEl, clientX);
      if (dragPin === 'a') cal.x1 = x;
      else if (dragPin === 'b') cal.x2 = x;
      refreshCaliperLive(svgEl);
    }

    function handleRelease() {
      dragPin = null;
    }

    if (window.PointerEvent) {
      svgEl.addEventListener('pointerdown', e => {
        if (e.button && e.button !== 0) return;
        handlePress(e.clientX, e.pointerType === 'touch');
        try { svgEl.setPointerCapture(e.pointerId); } catch (err) {}
      });
      svgEl.addEventListener('pointermove', e => {
        if (!dragPin) return;
        handleMove(e.clientX);
      });
      svgEl.addEventListener('pointerup', handleRelease);
      svgEl.addEventListener('pointercancel', handleRelease);
    } else {
      svgEl.addEventListener('click', e => handlePress(e.clientX, false));
      svgEl.addEventListener('touchstart', e => {
        if (e.touches && e.touches.length) handlePress(e.touches[0].clientX, true);
      }, { passive: true });
      svgEl.addEventListener('touchmove', e => {
        if (dragPin && e.touches && e.touches.length) handleMove(e.touches[0].clientX);
      }, { passive: true });
      svgEl.addEventListener('touchend', handleRelease);
    }

    bindCaliperPanelButtons(svgEl);
  }

  // =========================================================================
  // 8. MONTAJE PRINCIPAL Y EVENTOS
  // =========================================================================
  function render() {
    if (!mountContainer) return;
    const prog = loadProg();
    const st = visualStats(prog);

    let body = '';
    if (state.mode === 'train') {
      body = state.session ? renderTrainRunner() : renderTrainSetup(prog, st);
    } else if (state.mode === 'atlas') {
      body = renderAtlas(prog);
    } else {
      body = renderGuiaSistematica();
    }

    mountContainer.innerHTML = `
      <div class="row-between">
        <div class="seg" role="group" aria-label="Modo Ojo Clínico">
          <button type="button" data-vmode="train" class="${state.mode === 'train' ? 'active' : ''}">🎯 Entrenar</button>
          <button type="button" data-vmode="atlas" class="${state.mode === 'atlas' ? 'active' : ''}">📖 Atlas (${st.total})</button>
          <button type="button" data-vmode="guia" class="${state.mode === 'guia' ? 'active' : ''}">📐 Guía</button>
        </div>
        <span class="badge badge-pri">${st.ok}/${st.total} dominados</span>
      </div>
      ${body}
    `;

    bindEvents(prog);
  }

  function bindEvents(prog) {
    mountContainer.querySelectorAll('[data-vmode]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.mode = btn.dataset.vmode;
        if (state.mode !== 'atlas') state.atlasSelectedId = null;
        render();
      });
    });

    // Setup Entrenamiento
    const vcMod = document.getElementById('vcMod');
    if (vcMod) {
      const stAll = visualStats(prog);
      vcMod.addEventListener('change', () => { state.modFilter = vcMod.value; render(); });
      document.getElementById('vcCat').addEventListener('change', e => { state.catFilter = e.target.value; render(); });
      document.getElementById('vcPool').addEventListener('change', e => { state.poolFilter = e.target.value; render(); });
      document.getElementById('btnStartVisual5').addEventListener('click', () => startVisualSession(getFilteredCases(prog), 5, 'Bloque Rápido (5)'));
      document.getElementById('btnStartVisualAll').addEventListener('click', () => startVisualSession(getFilteredCases(prog), 10, 'Entrenamiento Ojo Clínico'));

      const bAdv = document.getElementById('quickVisAdvEcg');
      if (bAdv) bAdv.addEventListener('click', () => {
        const pool = VISUAL_CASES.filter(c => caseMatchesCat(c, 'cardio_avanzado'));
        startVisualSession(pool, 12, 'Curso ECG Avanzado UC (12)');
      });
      const bAbd = document.getElementById('quickVisAbdOrl');
      if (bAbd) bAbd.addEventListener('click', () => {
        const pool = VISUAL_CASES.filter(c => caseMatchesCat(c, 'rx_abdomen') || caseMatchesCat(c, 'rx_torax_mi') || caseMatchesCat(c, 'via_aerea_orl'));
        startVisualSession(pool, 12, 'Rx Abdomen, Tórax MI & ORL (12)');
      });
      document.getElementById('quickVisPed').addEventListener('click', () => {
        const pool = VISUAL_CASES.filter(c => c.category === 'pediatria' || c.category === 'trampa' || c.id === 'RX-14');
        startVisualSession(pool, 10, 'Calentamiento Pediatría Hosp');
      });
      document.getElementById('quickVisUrg').addEventListener('click', () => {
        const pool = VISUAL_CASES.filter(c => caseMatchesCat(c, 'urgencias') || c.category === 'disionias');
        startVisualSession(pool, 10, 'Turno Urgencias Crítico');
      });
      document.getElementById('quickVisEcg').addEventListener('click', () => {
        startVisualSession(VISUAL_CASES.filter(c => c.modality === 'ecg'), stAll.ecgCount, `Maratón ECG (${stAll.ecgCount})`);
      });
      document.getElementById('quickVisRx').addEventListener('click', () => {
        startVisualSession(VISUAL_CASES.filter(c => c.modality === 'rx'), stAll.rxCount, `Maratón Rx / Imágenes (${stAll.rxCount})`);
      });
    }

    // Runner Entrenamiento
    if (state.mode === 'train' && state.session) {
      const ses = state.session;
      const item = ses.items[ses.idx];

      mountContainer.querySelectorAll('[data-vopt]').forEach(btn => {
        btn.addEventListener('click', () => {
          if (ses.answers[item.id] !== undefined) return;
          const oi = parseInt(btn.dataset.vopt, 10);
          ses.answers[item.id] = oi;
          ses.showOverlay = true; // Enciende overlays automáticamente al responder!
          recordVisualResult(item, oi === item.correct);
          render();
        });
      });

      const tc = document.getElementById('btnToggleCheck');
      if (tc) tc.addEventListener('click', () => { ses.showChecklist = !ses.showChecklist; render(); });
      const qv = document.getElementById('btnQuitVis');
      if (qv) qv.addEventListener('click', () => { state.session = null; render(); });
      const pv = document.getElementById('btnVisPrev');
      if (pv) pv.addEventListener('click', () => {
        if (ses.idx > 0) {
          ses.idx--;
          ses.showOverlay = ses.answers[ses.items[ses.idx].id] !== undefined;
          render();
        }
      });
      const nv = document.getElementById('btnVisNext');
      if (nv) nv.addEventListener('click', () => {
        ses.idx++;
        ses.showOverlay = ses.answers[ses.items[ses.idx].id] !== undefined;
        ses.showChecklist = false;
        render();
      });
      const fv = document.getElementById('btnVisFinish');
      if (fv) fv.addEventListener('click', () => { ses.finished = true; render(); });
      const bNew = document.getElementById('btnVisNew');
      if (bNew) bNew.addEventListener('click', () => { state.session = null; render(); });
      const bRw = document.getElementById('btnVisRetryWrong');
      if (bRw) bRw.addEventListener('click', () => {
        const wrongs = ses.items.filter(c => ses.answers[c.id] !== c.correct);
        startVisualSession(wrongs, wrongs.length, 'Repaso de Fallados');
      });

      mountContainer.querySelectorAll('[data-vtool]').forEach(btn => {
        btn.addEventListener('click', () => {
          const tool = btn.dataset.vtool;
          if (tool === 'overlay') ses.showOverlay = !ses.showOverlay;
          else if (tool === 'ecgTheme') ses.ecgTheme = ses.ecgTheme === 'paper' ? 'monitor' : 'paper';
          else if (tool === 'rxInvert') ses.rxInvert = !ses.rxInvert;
          else if (tool === 'ruler') ses.showRuler = !ses.showRuler;
          render();
        });
      });

      bindCaliperEvents();
    }

    // Atlas
    mountContainer.querySelectorAll('[data-amod]').forEach(btn => {
      btn.addEventListener('click', () => { state.modFilter = btn.dataset.amod; state.catFilter = 'all'; state.poolFilter = 'all'; render(); });
    });
    mountContainer.querySelectorAll('[data-acat]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.catFilter = state.catFilter === btn.dataset.acat ? 'all' : btn.dataset.acat;
        state.modFilter = 'all'; state.poolFilter = 'all';
        render();
      });
    });
    mountContainer.querySelectorAll('[data-open-atlas]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.mode = 'atlas';
        state.atlasSelectedId = btn.dataset.openAtlas;
        state.atlasOverlay = true;
        render();
      });
    });

    if (state.mode === 'atlas' && state.atlasSelectedId) {
      const filtered = getFilteredCases(prog);
      const idx = filtered.findIndex(x => x.id === state.atlasSelectedId);
      const bBack = document.getElementById('btnAtlasBack');
      if (bBack) bBack.addEventListener('click', () => { state.atlasSelectedId = null; render(); });
      const bPrev = document.getElementById('btnAtlasPrev');
      if (bPrev && idx > 0) bPrev.addEventListener('click', () => { state.atlasSelectedId = filtered[idx - 1].id; render(); });
      const bNext = document.getElementById('btnAtlasNext');
      if (bNext && idx >= 0 && idx < filtered.length - 1) bNext.addEventListener('click', () => { state.atlasSelectedId = filtered[idx + 1].id; render(); });
      const bOne = document.getElementById('btnPracticeOne');
      if (bOne) bOne.addEventListener('click', () => {
        const target = VISUAL_CASES.find(c => c.id === state.atlasSelectedId);
        if (target) { state.mode = 'train'; startVisualSession([target], 1, 'Práctica Focalizada'); }
      });
      mountContainer.querySelectorAll('[data-vtool]').forEach(btn => {
        btn.addEventListener('click', () => {
          const tool = btn.dataset.vtool;
          if (tool === 'overlay') state.atlasOverlay = !state.atlasOverlay;
          else if (tool === 'ecgTheme') state.atlasEcgTheme = state.atlasEcgTheme === 'paper' ? 'monitor' : 'paper';
          else if (tool === 'rxInvert') state.atlasRxInvert = !state.atlasRxInvert;
          else if (tool === 'ruler') state.atlasRuler = !state.atlasRuler;
          render();
        });
      });

      bindCaliperEvents();
    }

    // Guía
    mountContainer.querySelectorAll('[data-gtab]').forEach(btn => {
      btn.addEventListener('click', () => { state.guiaTab = btn.dataset.gtab; render(); });
    });
  }

  window.EunacomOjoClinico = {
    mount: function (container, sheets) {
      mountContainer = container;
      sheetLookup = new Map();
      (sheets || []).forEach(s => { if (s.code && s.url) sheetLookup.set(s.code, s.url); });
      render();
    },
    getTotalCount: function () {
      return VISUAL_CASES.length;
    },
    getCases: function () {
      return VISUAL_CASES.slice();
    },
    renderCaseSvg: function (id, opts) {
      const item = VISUAL_CASES.find(c => c.id === id);
      if (!item) return '';
      return item.modality === 'ecg'
        ? renderEcgSvg(item, opts || {})
        : renderRxSvg(item, opts || {});
    },
    caliper: {
      measure: caliperMeasure,
      calcQTcBazett: caliperCalcQTc
    }
  };
})();
