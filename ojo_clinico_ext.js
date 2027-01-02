/* Extensión Modular "Ojo Clínico 2.0" (PWA 2.8)
 * +24 Trazados ECG Avanzados (ECG-19..ECG-42 -> Total 42 ECG)
 * +14 Radiografías / Imágenes SVG (RX-15..RX-28 -> Total 28 Rx: Abdomen, Tórax Adulto/MI, Vía Aérea/ORL)
 * + Motor de Caliper Interactivo (px -> mm -> ms -> FC lpm + QTc Bazett + interpretación clínica)
 * 100% Offline · Vanilla JS · Cero dependencias externas · Contraste UC vs EUNACOM / MINSAL / GES
 */
(function () {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // =========================================================================
  // 1. MOTOR DE CÁLCULO DEL CALIPER INTERACTIVO ECG (25 mm/s · 5 px/mm)
  // =========================================================================
  const CALIPER_PX_PER_MM = 5;    // 1 mm = 5 px
  const CALIPER_MS_PER_MM = 40;   // 25 mm/s => 1 mm = 40 ms
  const CALIPER_PX_PER_SEC = 125; // 25 mm/s * 5 px/mm

  function pxToMm(dxPx) {
    return Math.abs(Number(dxPx) || 0) / CALIPER_PX_PER_MM;
  }

  function pxToMs(dxPx) {
    return Math.round(pxToMm(dxPx) * CALIPER_MS_PER_MM);
  }

  function msToHr(dtMs) {
    const ms = Number(dtMs) || 0;
    if (ms < 120 || ms > 3000) return null;
    return Math.round(60000 / ms);
  }

  function calcQTcBazett(qtMs, rrMs) {
    const qt = Number(qtMs) || 0;
    const rr = Number(rrMs) || 0;
    if (qt <= 0 || rr <= 0) return null;
    const qtc = Math.round(qt / Math.sqrt(rr / 1000));
    let label = 'QTc normal (350–450 ms)';
    let tone = 'ok';
    if (qtc < 350) {
      label = 'QTc CORTO (<350 ms · ¿Hipercalcemia / SQTC?)';
      tone = 'warn';
    } else if (qtc > 450 && qtc < 500) {
      label = 'QTc limítrofe / prolongado (451–499 ms · revisar fármacos/ELP)';
      tone = 'warn';
    } else if (qtc >= 500) {
      label = '🚨 QTc CRÍTICO (≥500 ms · Alto riesgo Torsades de Pointes)';
      tone = 'err';
    }
    return { qtc, qt: Math.round(qt), rr: Math.round(rr), hr: msToHr(rr), label, tone };
  }

  function interpretInterval(dtMs) {
    const ms = Math.round(Number(dtMs) || 0);
    if (ms <= 0) {
      return { text: 'Toca 2 puntos del trazado para medir intervalo', tone: 'muted' };
    }
    if (ms < 120) {
      return { text: 'QRS estrecho (<120 ms) · si es PR: CORTO (<120 ms → ¿WPW?)', tone: 'ok' };
    }
    if (ms <= 200) {
      return { text: 'PR normal (120–200 ms) · si es QRS: ANCHO (≥120 ms → BCRI/BCRD/TV/HiperK)', tone: 'pri' };
    }
    if (ms <= 340) {
      return { text: 'PR prolongado (>200 ms → BAV 1°) · si es RR: Taquicardia rápida (>176 lpm)', tone: 'warn' };
    }
    if (ms <= 460) {
      return { text: 'QT en rango habitual (340–460 ms) · si es RR: Taquicardia (130–176 lpm)', tone: 'pri' };
    }
    if (ms <= 600) {
      return { text: '⚠️ QT >460 ms (calcular QTc con RR) · si es RR: Taquicardia (100–130 lpm)', tone: 'warn' };
    }
    if (ms <= 1000) {
      return { text: 'RR en rango normal adulto (60–100 lpm) · usar "Guardar RR" para QTc', tone: 'ok' };
    }
    return { text: 'RR >1000 ms: Bradicardia (<60 lpm) o pausa (ej. BAV / escape)', tone: 'warn' };
  }

  function measureCaliper(x1, x2) {
    const dxPx = Math.abs((Number(x2) || 0) - (Number(x1) || 0));
    const mm = Number(pxToMm(dxPx).toFixed(1));
    const ms = pxToMs(dxPx);
    const hr = msToHr(ms);
    const interp = interpretInterval(ms);
    return { dxPx, mm, ms, hr, interp };
  }

  // =========================================================================
  // 2. MOTOR RADIOLÓGICO EXTENDIDO SVG (ABDOMEN, TÓRAX ADULTO/MI, VÍA AÉREA)
  // =========================================================================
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

  function renderAbdomenSvg(caseObj, showOverlay, invert) {
    const rx = caseObj.rx;
    const uid = caseObj.id;
    const W = 440;
    const H = 350;
    const kind = rx.kind;

    let inner = '';
    let overlays = '';

    if (kind === 'pneumoperitoneum') {
      // Rx Tórax/Abdomen superior en bipedestación: aire libre subdiafragmático bilateral en medialuna
      inner = `
        <!-- Campos pulmonares inferiores oscuros -->
        <path d="M 60 12 L 200 12 L 200 170 C 154 148, 102 150, 60 182 Z" fill="#101826" />
        <path d="M 240 12 L 380 12 L 380 192 C 338 164, 286 164, 240 182 Z" fill="#101826" />
        <!-- Silueta cardíaca central inferior -->
        <path d="M 192 22 L 252 22 C 282 72, 304 128, 294 176 L 182 176 C 176 124, 184 72, 192 22 Z" fill="#cbd5e1" fill-opacity="0.72" filter="url(#extSoft_${uid})" />
        <!-- Parrilla costal inferior -->
        <g stroke="#cbd5e1" stroke-opacity="0.22" stroke-width="4" fill="none">
          <path d="M 204 44 Q 130 42, 62 66" /><path d="M 236 44 Q 310 42, 378 66" />
          <path d="M 204 82 Q 130 80, 60 106" /><path d="M 236 82 Q 310 80, 380 106" />
          <path d="M 204 120 Q 130 118, 58 144" /><path d="M 236 120 Q 310 118, 382 144" />
        </g>
        <!-- Abdomen superior: hígado a derecha (izq visor) y bazo/estómago a izquierda (der visor) -->
        <path d="M 52 186 C 102 154, 158 152, 220 176 C 282 164, 338 168, 388 196 L 394 344 L 46 344 Z" fill="#94a3b8" fill-opacity="0.52" />
        <!-- AIRE LIBRE SUBDIAFRAGMÁTICO DERECHO (SEMILUNA NEGRA NÍTIDA SOBRE EL HÍGADO) -->
        <path d="M 74 176 C 108 151, 160 151, 194 170 C 160 163, 114 166, 74 176 Z" fill="#020617" />
        <!-- Línea fina del hemidiafragma derecho recortada entre pulmón y aire libre -->
        <path d="M 64 180 C 104 148, 160 148, 200 170" fill="none" stroke="#f8fafc" stroke-width="2.6" stroke-opacity="0.92" />
        <!-- AIRE LIBRE SUBDIAFRAGMÁTICO IZQUIERDO + cámara gástrica debajo -->
        <path d="M 252 178 C 290 163, 338 165, 368 186 C 336 176, 290 174, 252 178 Z" fill="#020617" />
        <path d="M 242 180 C 286 160, 338 162, 378 190" fill="none" stroke="#f8fafc" stroke-width="2.4" stroke-opacity="0.88" />
        <!-- Cámara gástrica con nivel hidroaéreo más abajo -->
        <path d="M 284 220 C 284 198, 344 198, 344 220 Z" fill="#0b1120" fill-opacity="0.80" />
        <line x1="284" y1="220" x2="344" y2="220" stroke="#e2e8f0" stroke-width="1.5" stroke-opacity="0.7" />
      `;
      overlays = `
        <path d="M 72 176 C 108 148, 160 148, 196 170" fill="none" stroke="#f87171" stroke-width="2.8" stroke-dasharray="5 3" />
        <path d="M 252 178 C 290 160, 338 162, 370 186" fill="none" stroke="#fbbf24" stroke-width="2.6" stroke-dasharray="5 3" />
        ${rxCallout(16, 98, 134, 158, 'Aire libre subdiafragmático', 'Semiluna negra sobre hígado', '#f87171')}
        ${rxCallout(254, 108, 314, 170, 'Doble pared diafragmática', 'Neumoperitoneo bilateral', '#fbbf24')}
        ${rxCallout(252, 268, 314, 212, 'Cámara gástrica', 'Separada bajo aire libre', '#38bdf8')}
      `;
    } else if (kind === 'sbo') {
      // Obstrucción intestino delgado (bipedestación): asas centrales dilatadas + válvulas conniventes en "pila de monedas" + niveles hidroaéreos escalonados
      const loops = [
        { x: 112, y: 84, w: 120, h: 48, lvl: 110 },
        { x: 204, y: 116, w: 128, h: 52, lvl: 145 },
        { x: 96, y: 148, w: 132, h: 52, lvl: 178 },
        { x: 184, y: 184, w: 140, h: 54, lvl: 215 },
        { x: 118, y: 220, w: 126, h: 48, lvl: 248 }
      ];
      const loopsSvg = loops.map(lp => {
        let ribs = '';
        for (let vx = lp.x + 14; vx < lp.x + lp.w - 10; vx += 12) {
          ribs += `<line x1="${vx}" y1="${lp.y + 3}" x2="${vx}" y2="${lp.lvl}" stroke="#cbd5e1" stroke-width="1.5" stroke-opacity="0.65" />`;
        }
        return `
          <g>
            <!-- Mitad superior aérea del asa dilatada -->
            <path d="M ${lp.x} ${lp.lvl} L ${lp.x} ${lp.y + 18} Q ${lp.x + lp.w / 2} ${lp.y - 6}, ${lp.x + lp.w} ${lp.y + 18} L ${lp.x + lp.w} ${lp.lvl} Z"
                  fill="#060b14" fill-opacity="0.90" stroke="#e2e8f0" stroke-width="2.4" stroke-opacity="0.72" />
            <!-- Válvulas conniventes cruzando todo el lumen ("pila de monedas") -->
            ${ribs}
            <!-- Nivel hidroaéreo nítido horizontal -->
            <line x1="${lp.x}" y1="${lp.lvl}" x2="${lp.x + lp.w}" y2="${lp.lvl}" stroke="#f8fafc" stroke-width="2.2" stroke-opacity="0.88" />
          </g>
        `;
      }).join('');
      inner = loopsSvg;
      overlays = `
        <rect x="92" y="76" width="236" height="196" rx="14" fill="none" stroke="#38bdf8" stroke-width="2" stroke-dasharray="6 4" />
        ${rxCallout(16, 62, 168, 96, 'Válvulas conniventes', 'Pliegues completos "pila de monedas"', '#fbbf24')}
        ${rxCallout(256, 74, 266, 145, 'Niveles hidroaéreos', 'Escalonados en bipedestación', '#f87171')}
        ${rxCallout(248, 292, 220, 314, 'Ampolla rectal vacía', 'Sin gas distal (obstrucción completa)', '#38bdf8')}
      `;
    } else if (kind === 'sigmoid_volvulus') {
      // Vólvulo de sigmoides: "Signo del grano de café" gigante apuntando desde FII a CSD
      inner = `
        <!-- Enorme asa sigmoidea en omega / grano de café inclinada hacia CSD (izq superior imagen) -->
        <g transform="rotate(-24 220 185)">
          <ellipse cx="215" cy="176" rx="84" ry="128" fill="#040812" fill-opacity="0.92" stroke="#f1f5f9" stroke-width="4" stroke-opacity="0.85" />
          <!-- Pared medial adosada central (hendidura del grano de café) -->
          <line x1="215" y1="54" x2="215" y2="296" stroke="#f8fafc" stroke-width="4.5" stroke-opacity="0.92" />
          <!-- Pliegues suaves en las paredes laterales sin haustras marcadas -->
          <path d="M 142 150 Q 170 154, 212 150 M 218 205 Q 254 202, 286 206" fill="none" stroke="#94a3b8" stroke-width="1.6" stroke-opacity="0.4" />
        </g>
      `;
      overlays = `
        <line x1="154" y1="68" x2="274" y2="296" stroke="#fbbf24" stroke-width="2.6" stroke-dasharray="6 3" />
        ${rxCallout(248, 66, 186, 108, 'Signo del Grano de Café', 'Asa en U invertida apunta a CSD', '#fbbf24')}
        ${rxCallout(16, 152, 204, 178, 'Pared medial adosada', 'Doble pared colapsada en centro', '#f87171')}
        ${rxCallout(254, 266, 266, 284, 'Convergencia en pelvis', 'Punto de torsión sigmoidea (FII)', '#38bdf8')}
      `;
    } else if (kind === 'duodenal_atresia') {
      // Atresia duodenal neonatal: "Signo de la Doble Burbuja" + abdomen distal sin aire
      inner = `
        <!-- Tórax inferior neonatal pequeño -->
        <path d="M 110 18 L 198 18 L 198 92 C 166 80, 134 80, 110 96 Z" fill="#101826" />
        <path d="M 242 18 L 330 18 L 330 96 C 306 80, 274 80, 242 92 Z" fill="#101826" />
        <path d="M 192 22 L 248 22 L 258 92 L 184 92 Z" fill="#cbd5e1" fill-opacity="0.65" />
        <!-- Abdomen neonatal totalmente opaco (AUSENCIA DE GAS DISTAL) -->
        <path d="M 96 102 C 148 84, 292 84, 344 102 L 352 316 C 294 338, 146 338, 88 316 Z" fill="#64748b" fill-opacity="0.45" />
        <!-- BURBUJA 1 (Estómago dilatado a la izquierda del paciente = derecha imagen) -->
        <ellipse cx="272" cy="154" rx="50" ry="38" fill="#030712" fill-opacity="0.93" stroke="#f1f5f9" stroke-width="2.5" stroke-opacity="0.82" />
        <!-- BURBUJA 2 (Bulbo duodenal dilatado a la derecha del paciente = izquierda imagen) -->
        <ellipse cx="174" cy="168" rx="34" ry="27" fill="#030712" fill-opacity="0.93" stroke="#f1f5f9" stroke-width="2.5" stroke-opacity="0.82" />
        <!-- Estrechamiento pilórico entre ambas burbujas -->
        <path d="M 206 164 Q 218 158, 224 162" fill="none" stroke="#030712" stroke-width="9" />
        <!-- Sonda orogástrica entrando al estómago -->
        <path d="M 222 14 L 222 92 Q 224 134, 258 148" fill="none" stroke="#f8fafc" stroke-width="2" stroke-dasharray="4 2" stroke-opacity="0.8" />
      `;
      overlays = `
        <ellipse cx="272" cy="154" rx="54" ry="42" fill="none" stroke="#fbbf24" stroke-width="2.4" stroke-dasharray="5 3" />
        <ellipse cx="174" cy="168" rx="38" ry="31" fill="none" stroke="#38bdf8" stroke-width="2.4" stroke-dasharray="5 3" />
        ${rxCallout(254, 70, 276, 122, '1ª Burbuja: Estómago', 'Dilatado (lado izquierdo RN)', '#fbbf24')}
        ${rxCallout(16, 108, 166, 146, '2ª Burbuja: Duodeno', 'Bulbo proximal dilatado', '#38bdf8')}
        ${rxCallout(18, 258, 220, 256, 'Sin gas distal absoluto', 'Confirma atresia completa (30% S. Down)', '#f87171')}
      `;
    } else if (kind === 'nec') {
      // Enterocolitis necrotizante Bell II: asas dilatadas + neumatosis intestinal intramural + gas venoso portal
      inner = `
        <!-- Sombra hepática en cuadrante superior derecho (izq visor) -->
        <path d="M 88 76 C 120 62, 188 64, 214 96 L 194 148 L 86 142 Z" fill="#94a3b8" fill-opacity="0.52" />
        <!-- GAS VENOSO PORTAL: ramas radiolúcidas finas llegando a la periferia del hígado -->
        <g stroke="#020617" stroke-width="2.4" stroke-linecap="round" fill="none">
          <path d="M 184 128 L 154 110 L 128 96 M 154 110 L 122 114 M 162 118 L 138 134 M 128 96 L 106 88 M 128 96 L 114 106" />
          <path d="M 122 114 L 98 118 M 138 134 L 112 138" stroke-width="1.7" />
        </g>
        <!-- Asas intestinales dilatadas con NEUMATOSIS INTRAMURAL (burbujas y rieles en la pared!) -->
        <g>
          <ellipse cx="152" cy="212" rx="46" ry="26" fill="#090f1d" fill-opacity="0.88" stroke="#cbd5e1" stroke-width="3" />
          <ellipse cx="268" cy="186" rx="54" ry="28" fill="#090f1d" fill-opacity="0.88" stroke="#cbd5e1" stroke-width="3" />
          <ellipse cx="252" cy="252" rx="52" ry="26" fill="#090f1d" fill-opacity="0.88" stroke="#cbd5e1" stroke-width="3" />
          <ellipse cx="150" cy="272" rx="42" ry="22" fill="#090f1d" fill-opacity="0.88" stroke="#cbd5e1" stroke-width="3" />
          <!-- Neumatosis en "burbujas" y doble riel dentro de la pared intestinal -->
          <path d="M 110 198 Q 152 178, 194 198" fill="none" stroke="#020617" stroke-width="4.5" stroke-dasharray="5 3" />
          <path d="M 218 166 Q 268 150, 318 168" fill="none" stroke="#020617" stroke-width="4.5" stroke-dasharray="4 3" />
          <path d="M 206 274 Q 252 288, 300 272" fill="none" stroke="#020617" stroke-width="4.5" stroke-dasharray="5 3" />
          <g fill="#020617" stroke="#f8fafc" stroke-width="0.9">
            <circle cx="122" cy="192" r="3.4" /><circle cx="136" cy="186" r="3.2" /><circle cx="152" cy="184" r="3.6" /><circle cx="168" cy="186" r="3.2" />
            <circle cx="242" cy="158" r="3.4" /><circle cx="258" cy="156" r="3.5" /><circle cx="276" cy="157" r="3.3" /><circle cx="292" cy="161" r="3.1" />
          </g>
        </g>
      `;
      overlays = `
        <ellipse cx="144" cy="112" rx="50" ry="30" fill="none" stroke="#f87171" stroke-width="2.4" stroke-dasharray="5 3" />
        <rect x="210" y="148" width="114" height="32" rx="10" fill="none" stroke="#fbbf24" stroke-width="2.3" stroke-dasharray="5 3" />
        ${rxCallout(226, 62, 168, 102, 'Gas venoso portal (Bell IIb)', 'Aire ramificado a periferia hepática', '#f87171')}
        ${rxCallout(16, 152, 142, 186, 'Neumatosis intestinal', 'Burbujas/rieles de aire en pared', '#fbbf24')}
        ${rxCallout(244, 294, 266, 274, 'Asas dilatadas fijas', 'Régimen 0 + SNG + ATB + Rx c/6–8h', '#38bdf8')}
      `;
    }

    return `<svg class="visual-svg rx-svg ${invert ? 'rx-inverted' : ''}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Radiografía abdominal">
      <defs>
        <radialGradient id="extAbdBg_${uid}" cx="50%" cy="48%" r="64%">
          <stop offset="0%" stop-color="#202a3a" />
          <stop offset="70%" stop-color="#0b1018" />
          <stop offset="100%" stop-color="#04060a" />
        </radialGradient>
        <filter id="extSoft_${uid}" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2.8" />
        </filter>
      </defs>
      <rect width="${W}" height="${H}" fill="url(#extAbdBg_${uid})" />
      <!-- Silueta corporal tronco/abdomen -->
      <path d="M 48 12 L 392 12 L 402 346 L 38 346 Z" fill="#475569" fill-opacity="0.22" />
      <!-- Columna lumbar -->
      <rect x="200" y="16" width="40" height="316" rx="8" fill="#cbd5e1" fill-opacity="0.24" />
      ${Array.from({ length: 10 }, (_, i) => `<rect x="205" y="${26 + i * 29}" width="30" height="21" rx="3" fill="#e2e8f0" fill-opacity="0.20" />`).join('')}
      ${kind !== 'pneumoperitoneum' && kind !== 'duodenal_atresia' ? `
        <!-- Alas ilíacas / pelvis inferior -->
        <path d="M 76 286 C 98 256, 152 260, 190 296 L 176 340 L 82 340 Z" fill="#cbd5e1" fill-opacity="0.22" />
        <path d="M 364 286 C 342 256, 288 260, 250 296 L 264 340 L 358 340 Z" fill="#cbd5e1" fill-opacity="0.22" />
      ` : ''}
      ${inner}
      <rect x="12" y="10" width="24" height="24" rx="5" fill="rgba(15,23,42,0.8)" stroke="#94a3b8" stroke-width="1" />
      <text x="24" y="27" text-anchor="middle" font-family="ui-monospace,Consolas,monospace" font-size="14" font-weight="800" fill="#f8fafc">D</text>
      <text x="${W - 12}" y="24" text-anchor="end" font-family="ui-monospace,Consolas,monospace" font-size="10.5" font-weight="700" fill="#94a3b8">${esc(rx.proj || 'RX ABDOMEN')}</text>
      ${showOverlay ? overlays : ''}
    </svg>`;
  }

  function renderAdultThoraxSvg(caseObj, showOverlay, invert) {
    const rx = caseObj.rx;
    const uid = caseObj.id;
    const W = 440;
    const H = 350;
    const kind = rx.kind;
    const shift = rx.mediastinumShift || 0;
    const vol = rx.volume || 'normal';
    const diaphY = vol === 'hyper' ? 296 : 272;
    const lungTint = vol === 'hyper' ? '#090e17' : '#151e2d';
    const heartScale = rx.heartScale || 1.0;

    let patho = '';
    let fore = '';
    let overlays = '';

    if (kind === 'tb_cavity') {
      patho = `
        <g clip-path="url(#extClipR_${uid})">
          <!-- Infiltrado fibronodular apical LSD -->
          <path d="M 80 56 C 122 52, 178 58, 198 84 L 194 146 C 156 144, 108 136, 76 122 Z"
                fill="#cbd5e1" fill-opacity="0.58" filter="url(#extBlur_${uid})" />
          <!-- Caverna de paredes gruesas con centro radiolúcido y mínimo nivel -->
          <circle cx="138" cy="100" r="24" fill="#070c14" stroke="#f1f5f9" stroke-width="6.5" stroke-opacity="0.88" />
          <path d="M 118 112 L 158 112 C 154 122, 122 122, 118 112 Z" fill="#94a3b8" fill-opacity="0.72" />
          <!-- Micronódulos satélites -->
          <g fill="#e2e8f0" fill-opacity="0.65">
            <circle cx="102" cy="104" r="3.2" /><circle cx="170" cy="118" r="3.6" /><circle cx="112" cy="128" r="3" />
          </g>
        </g>
      `;
      overlays = `
        <circle cx="138" cy="100" r="29" fill="none" stroke="#f87171" stroke-width="2.5" stroke-dasharray="5 3" />
        ${rxCallout(254, 72, 164, 96, 'Caverna apical LSD', 'Pared gruesa -> alta carga bacilar', '#f87171')}
        ${rxCallout(250, 146, 172, 122, 'Infiltrado fibronodular', 'Aislamiento aéreo + Xpert/Baciloscopía', '#fbbf24')}
      `;
    } else if (kind === 'golden_s') {
      // Atelectasia LSD con masa hiliar derecha -> Signo de la S de Golden (S invertida) + tracción traqueal IPSILATERAL (shift negativo!)
      patho = `
        <g clip-path="url(#extClipR_${uid})">
          <!-- Opacidad densa triangular del LSD colapsado delimitada por curva en S invertida -->
          <path d="M 68 56 L 200 56 L 200 174 C 174 176, 152 162, 142 142 C 128 122, 102 114, 68 120 Z"
                fill="#e2e8f0" fill-opacity="0.86" filter="url(#extSoft_${uid})" />
          <!-- Borde nítido de la S de Golden (lateral cóncavo elevado + medial convexo por masa hiliar) -->
          <path d="M 74 120 C 106 112, 128 120, 144 144 C 156 164, 178 176, 198 170"
                fill="none" stroke="#f8fafc" stroke-width="2.6" />
          <!-- Masa hiliar central densa -->
          <circle cx="176" cy="144" r="24" fill="#f1f5f9" fill-opacity="0.78" filter="url(#extSoft_${uid})" />
        </g>
      `;
      overlays = `
        <path d="M 74 120 C 106 112, 128 120, 144 144 C 156 164, 178 176, 198 170" fill="none" stroke="#fbbf24" stroke-width="3.2" />
        ${rxCallout(254, 148, 176, 156, 'Signo S de Golden', 'Masa hiliar (convexa) + cisura elevada', '#fbbf24')}
        ${rxCallout(256, 74, 212, 74, 'Tráquea traccionada', 'Desviación IPSILATERAL (atelectasia)', '#f87171')}
        ${rxCallout(14, 172, 114, 116, 'Colapso LSD', 'Descartar CA broncogénico -> TAC + BFC', '#38bdf8')}
      `;
    } else if (kind === 'aortic_dissection') {
      // Ensanchamiento mediastínico >8 cm + botón aórtico prominente + casquete apical izquierdo
      patho = `
        <g clip-path="url(#extClipL_${uid})">
          <!-- Casquete apical izquierdo (sangre extrapleural sobre ápice izq) -->
          <path d="M 244 56 C 288 54, 332 72, 354 102 C 322 88, 286 84, 244 92 Z"
                fill="#e2e8f0" fill-opacity="0.78" filter="url(#extSoft_${uid})" />
        </g>
      `;
      fore = `
        <!-- Mediastino superior severamente ensanchado (>8 cm) con arco aórtico dilatado -->
        <path d="M 164 56 C 166 96, 166 138, 176 162 L 296 168 C 312 134, 310 92, 284 68 C 254 52, 192 48, 164 56 Z"
              fill="#e2e8f0" fill-opacity="0.80" filter="url(#extBlur_${uid})" />
        <!-- Calcificación intimal desplazada hacia adentro (signo del calcio) -->
        <path d="M 274 86 C 288 94, 290 116, 276 128" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-dasharray="4 2" />
      `;
      overlays = `
        <line x1="164" y1="112" x2="304" y2="112" stroke="#f87171" stroke-width="2.8" />
        <line x1="164" y1="104" x2="164" y2="120" stroke="#f87171" stroke-width="2.2" />
        <line x1="304" y1="104" x2="304" y2="120" stroke="#f87171" stroke-width="2.2" />
        ${rxCallout(14, 108, 164, 112, 'Mediastino >8 cm', 'Botón aórtico borrado/ensanchado', '#f87171')}
        ${rxCallout(264, 52, 306, 76, 'Casquete apical izq.', 'Hemomediastino -> AngioTAC ya', '#fbbf24')}
        ${rxCallout(14, 194, 208, 92, 'Tráquea desplazada', 'Empujada hacia la derecha', '#38bdf8')}
      `;
    } else if (kind === 'pneumomediastinum') {
      // Neumomediastino + Signo del diafragma continuo + enfisema subcutáneo cervical
      fore = `
        <!-- Bandas radiolúcidas nítidas bordeando silueta cardíaca y arco aórtico -->
        <path d="M 192 64 L 184 148 C 174 184, 174 232, 184 266" fill="none" stroke="#020617" stroke-width="5.5" stroke-linecap="round" />
        <path d="M 248 64 L 256 140 C 282 162, 300 202, 298 262" fill="none" stroke="#020617" stroke-width="5.5" stroke-linecap="round" />
        <!-- Pleura mediastínica elevada (línea blanca fina paralela al borde cardíaco izq) -->
        <path d="M 254 64 L 262 138 C 288 162, 306 202, 304 262" fill="none" stroke="#f8fafc" stroke-width="1.6" stroke-opacity="0.92" />
        <!-- SIGNO DEL DIAFRAGMA CONTINUO (banda aérea negra ininterrumpida bajo el corazón!) -->
        <path d="M 156 268 Q 220 264, 298 270" fill="none" stroke="#020617" stroke-width="6.5" stroke-linecap="round" />
        <path d="M 156 272 Q 220 268, 298 274" fill="none" stroke="#f8fafc" stroke-width="2" stroke-opacity="0.88" />
        <!-- Enfisema subcutáneo cervical (estrías negras verticales en tejidos blandos del cuello) -->
        <g stroke="#020617" stroke-width="2.4" stroke-linecap="round" opacity="0.88">
          <line x1="158" y1="22" x2="152" y2="54" /><line x1="168" y1="18" x2="164" y2="52" />
          <line x1="272" y1="18" x2="276" y2="52" /><line x1="282" y1="22" x2="288" y2="54" />
        </g>
      `;
      overlays = `
        <path d="M 156 268 Q 220 264, 298 270" fill="none" stroke="#fbbf24" stroke-width="2.6" stroke-dasharray="5 3" />
        ${rxCallout(264, 42, 278, 36, 'Enfisema subcutáneo', 'Estrías aéreas en cuello', '#38bdf8')}
        ${rxCallout(260, 152, 286, 178, 'Aire paramediastínico', 'Despega pleura mediastínica', '#f87171')}
        ${rxCallout(16, 296, 224, 268, 'Diafragma continuo', 'Aire bajo el corazón -> descartar Boerhaave', '#fbbf24')}
      `;
    } else if (kind === 'massive_effusion') {
      // Hemitórax izquierdo completamente blanco + desplazamiento contralateral del mediastino hacia la derecha!
      patho = `
        <g clip-path="url(#extClipL_${uid})">
          <rect x="234" y="46" width="166" height="270" fill="#e2e8f0" fill-opacity="0.90" filter="url(#extSoft_${uid})" />
        </g>
      `;
      overlays = `
        <rect x="248" y="66" width="128" height="214" rx="14" fill="none" stroke="#fbbf24" stroke-width="2.4" stroke-dasharray="6 3" />
        ${rxCallout(248, 128, 314, 156, 'Hemitórax izquierdo blanco', 'Opacidad total homogénea', '#fbbf24')}
        ${rxCallout(16, 76, 200, 76, 'Desviación contralateral', 'EMPUJA tráquea/corazón a derecha', '#f87171')}
        ${rxCallout(16, 246, 276, 246, 'Evacuación segura', 'Máx 1–1,5 L (evitar EPA ex-vacuo)', '#38bdf8')}
      `;
    } else if (kind === 'copd_bulla') {
      // EPOC enfisematoso + Bula gigante apical derecha (trampa vs neumotórax!)
      patho = `
        <g clip-path="url(#extClipR_${uid})">
          <!-- Gran bula apical derecha: zona muy negra con pared curva fina convexa hacia abajo-medialmente -->
          <path d="M 64 56 L 198 56 L 198 150 C 166 172, 108 176, 62 152 Z" fill="#02050a" fill-opacity="0.88" />
          <path d="M 196 146 C 162 172, 106 176, 64 150" fill="none" stroke="#e2e8f0" stroke-width="1.9" stroke-opacity="0.85" />
          <!-- Parénquima inferior comprimido con trama visible -->
          <path d="M 192 186 Q 144 196, 98 214 M 188 210 Q 142 232, 104 256" stroke="#cbd5e1" stroke-opacity="0.40" stroke-width="2" fill="none" />
        </g>
      `;
      overlays = `
        <path d="M 196 146 C 162 172, 106 176, 64 150" fill="none" stroke="#fbbf24" stroke-width="2.6" stroke-dasharray="5 3" />
        ${rxCallout(254, 86, 134, 112, 'Bula apical gigante', 'Pared curva fina (NO es neumotórax!)', '#fbbf24')}
        ${rxCallout(244, 294, 126, diaphY + 6, 'Diafragmas aplanados', 'EPOC (>10 costillas + corazón en gota)', '#38bdf8')}
        ${rxCallout(16, 212, 134, 224, 'Pedir TAC antes', 'Evitar punción accidental de bula', '#f87171')}
      `;
    } else if (kind === 'ards') {
      // SDRA / Edema pulmonar no cardiogénico: infiltrados algodonosos bilaterales hasta periferia + corazón normal + TET
      patho = `
        <g>
          <g clip-path="url(#extClipR_${uid})">
            <rect x="52" y="64" width="152" height="224" fill="#cbd5e1" fill-opacity="0.52" filter="url(#extBlur_${uid})" />
            <ellipse cx="118" cy="142" rx="44" ry="34" fill="#f1f5f9" fill-opacity="0.48" filter="url(#extBlur_${uid})" />
            <ellipse cx="136" cy="216" rx="48" ry="38" fill="#f1f5f9" fill-opacity="0.55" filter="url(#extBlur_${uid})" />
            <path d="M 190 156 L 138 144 M 184 180 L 122 194" stroke="#0f172a" stroke-width="2.4" stroke-opacity="0.65" fill="none" />
          </g>
          <g clip-path="url(#extClipL_${uid})">
            <rect x="236" y="64" width="152" height="224" fill="#cbd5e1" fill-opacity="0.52" filter="url(#extBlur_${uid})" />
            <ellipse cx="322" cy="138" rx="44" ry="34" fill="#f1f5f9" fill-opacity="0.48" filter="url(#extBlur_${uid})" />
            <ellipse cx="308" cy="218" rx="48" ry="38" fill="#f1f5f9" fill-opacity="0.55" filter="url(#extBlur_${uid})" />
            <path d="M 250 156 L 302 144 M 256 180 L 318 194" stroke="#0f172a" stroke-width="2.4" stroke-opacity="0.65" fill="none" />
          </g>
        </g>
      `;
      fore = `
        <!-- Tubo endotraqueal bien posicionado 3–4 cm sobre carina -->
        <line x1="220" y1="12" x2="220" y2="88" stroke="#f8fafc" stroke-width="2.4" stroke-dasharray="5 2" />
      `;
      overlays = `
        <line x1="184" y1="242" x2="288" y2="242" stroke="#22c55e" stroke-width="2.4" />
        ${rxCallout(16, 108, 114, 146, 'Infiltrados difusos', 'Alcanzan periferia + broncograma', '#fbbf24')}
        ${rxCallout(254, 248, 256, 242, 'Corazón normal (ICT <0,5)', 'Sin Kerley B ≠ EPA cardiogénico', '#22c55e')}
        ${rxCallout(256, 62, 222, 82, 'TET en posición', 'VM protectora 6 mL/kg + PEEP', '#38bdf8')}
      `;
    }

    const ribCount = vol === 'hyper' ? 10 : 9;
    const ribStep = vol === 'hyper' ? 24 : 22;
    const ribDroop = vol === 'hyper' ? 5 : 16;
    let ribs = '<g fill="none" stroke="#cbd5e1" stroke-linecap="round">';
    for (let i = 0; i < ribCount; i++) {
      const y = 66 + i * ribStep;
      const spread = 122 + Math.sin((i / Math.max(1, ribCount - 1)) * Math.PI) * 34;
      ribs += `<path d="M 206 ${y} Q ${206 - spread * 0.55} ${y - 7}, ${206 - spread} ${y + ribDroop}" stroke-width="4.2" stroke-opacity="0.20" />`;
      ribs += `<path d="M 234 ${y} Q ${234 + spread * 0.55} ${y - 7}, ${234 + spread} ${y + ribDroop}" stroke-width="4.2" stroke-opacity="0.20" />`;
    }
    ribs += `<path d="M 200 62 Q 145 50, 82 64" stroke-width="6" stroke-opacity="0.45" />`;
    ribs += `<path d="M 240 62 Q 295 50, 358 64" stroke-width="6" stroke-opacity="0.45" /></g>`;

    const heartCy = diaphY - 42;
    const heartRy = 62 * heartScale;

    return `<svg class="visual-svg rx-svg ${invert ? 'rx-inverted' : ''}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Radiografía de tórax adulto">
      <defs>
        <filter id="extBlur_${uid}" x="-25%" y="-25%" width="150%" height="150%"><feGaussianBlur stdDeviation="6.5" /></filter>
        <filter id="extSoft_${uid}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3" /></filter>
        <radialGradient id="extTxBg_${uid}" cx="50%" cy="46%" r="62%">
          <stop offset="0%" stop-color="#1c2432" /><stop offset="68%" stop-color="#0b1018" /><stop offset="100%" stop-color="#04060a" />
        </radialGradient>
        <radialGradient id="extHeart_${uid}" cx="45%" cy="55%" r="58%">
          <stop offset="0%" stop-color="#e2e8f0" stop-opacity="0.93" />
          <stop offset="75%" stop-color="#cbd5e1" stop-opacity="0.86" />
          <stop offset="100%" stop-color="#94a3b8" stop-opacity="0.55" />
        </radialGradient>
        <clipPath id="extClipR_${uid}">
          <path d="M 196 58 C 142 54, 88 92, 68 158 C 56 205, 56 254, 64 ${diaphY + 12} C 102 ${diaphY - 12}, 152 ${diaphY - 14}, 198 ${diaphY + 2} Z" />
        </clipPath>
        <clipPath id="extClipL_${uid}">
          <path d="M 244 58 C 298 54, 352 92, 372 158 C 384 205, 384 254, 376 ${diaphY + 16} C 338 ${diaphY - 6}, 288 ${diaphY - 6}, 242 ${diaphY + 8} Z" />
        </clipPath>
      </defs>
      <rect width="${W}" height="${H}" fill="url(#extTxBg_${uid})" />
      <path d="M 18 350 L 22 142 C 26 90, 82 54, 152 44 L 166 12 L 274 12 L 288 44 C 358 54, 414 90, 418 142 L 422 350 Z"
            fill="#475569" fill-opacity="0.26" stroke="#64748b" stroke-opacity="0.25" stroke-width="1.5" />
      <rect x="200" y="16" width="40" height="310" rx="8" fill="#cbd5e1" fill-opacity="0.26" />
      <!-- Campos pulmonares -->
      <path d="M 198 58 C 142 54, 88 92, 68 158 C 56 205, 56 254, 64 ${diaphY + 12} C 102 ${diaphY - 12}, 152 ${diaphY - 14}, 200 ${diaphY + 2} Z" fill="${lungTint}" />
      <path d="M 242 58 C 298 54, 352 92, 372 158 C 384 205, 384 254, 376 ${diaphY + 16} C 338 ${diaphY - 6}, 288 ${diaphY - 6}, 240 ${diaphY + 8} Z" fill="${lungTint}" />
      <!-- Trama vascular basal -->
      <g stroke="#cbd5e1" stroke-opacity="0.24" stroke-width="1.7" fill="none" stroke-linecap="round">
        <path d="M 192 152 Q 152 132, 118 112 M 192 158 Q 145 158, 102 162 M 192 168 Q 155 196, 120 228" />
        <path d="M 248 152 Q 288 132, 322 112 M 248 158 Q 295 158, 338 162 M 248 168 Q 285 196, 320 228" />
      </g>
      ${ribs}
      <!-- Abdomen / Diafragmas -->
      <path d="M 56 ${diaphY + 14} C 102 ${diaphY - 14}, 162 ${diaphY - 16}, 220 ${diaphY + 4} C 278 ${diaphY - 8}, 338 ${diaphY - 6}, 384 ${diaphY + 18} L 392 350 L 48 350 Z" fill="#94a3b8" fill-opacity="0.48" />
      <ellipse cx="308" cy="${diaphY + 34}" rx="32" ry="15" fill="#0f172a" fill-opacity="0.72" filter="url(#extSoft_${uid})" />
      ${patho}
      <!-- Corazón y mediastino -->
      <g transform="translate(${shift},0)">
        <path d="M 196 58 L 244 58 L 248 146 L 192 146 Z" fill="#cbd5e1" fill-opacity="0.54" filter="url(#extSoft_${uid})" />
        <path d="M 194 144 C 178 168, 174 218, 186 ${diaphY - 6} C 216 ${diaphY + 8}, ${266 + (heartScale - 1) * 58} ${diaphY + 4}, ${292 + (heartScale - 1) * 68} ${diaphY - 12} C ${302 + (heartScale - 1) * 60} ${diaphY - 46}, ${286 + (heartScale - 1) * 40} ${heartCy - heartRy * 0.55}, 248 142 Z"
              fill="url(#extHeart_${uid})" filter="url(#extSoft_${uid})" />
      </g>
      <!-- Tráquea -->
      <g opacity="0.88">
        <path d="M ${220 + shift * 0.55} 14 L ${220 + shift * 0.85} 118" stroke="#020617" stroke-width="11.5" stroke-linecap="round" />
        <path d="M ${220 + shift * 0.85} 116 L ${192 + shift * 0.65} 142 M ${220 + shift * 0.85} 116 L ${250 + shift * 0.65} 146" stroke="#020617" stroke-width="7" stroke-linecap="round" />
      </g>
      ${fore}
      <rect x="12" y="10" width="24" height="24" rx="5" fill="rgba(15,23,42,0.8)" stroke="#94a3b8" stroke-width="1" />
      <text x="24" y="27" text-anchor="middle" font-family="ui-monospace,Consolas,monospace" font-size="14" font-weight="800" fill="#f8fafc">D</text>
      <text x="${W - 12}" y="24" text-anchor="end" font-family="ui-monospace,Consolas,monospace" font-size="10.5" font-weight="700" fill="#94a3b8">${esc(rx.proj || 'RX TÓRAX PA')}</text>
      ${showOverlay ? overlays : ''}
    </svg>`;
  }

  function renderNeckLateralSvg(caseObj, showOverlay, invert) {
    const uid = caseObj.id;
    const W = 440;
    const H = 350;
    return `<svg class="visual-svg rx-svg ${invert ? 'rx-inverted' : ''}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Radiografía lateral de cuello - Signo del Pulgar">
      <defs>
        <radialGradient id="extLatBg_${uid}" cx="50%" cy="48%" r="62%">
          <stop offset="0%" stop-color="#232f42" /><stop offset="100%" stop-color="#05070c" />
        </radialGradient>
        <filter id="extLatSoft_${uid}" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2.5" />
        </filter>
      </defs>
      <rect width="${W}" height="${H}" fill="url(#extLatBg_${uid})" />
      <!-- Perfil blando lateral del cuello (cara mirando hacia la izquierda) -->
      <path d="M 88 18 L 84 96 C 84 128, 128 144, 152 152 L 160 338 L 352 338 L 342 18 Z"
            fill="#64748b" fill-opacity="0.34" />
      <!-- Mandíbula y base de lengua (izquierda) -->
      <path d="M 86 24 L 190 24 C 194 74, 184 114, 158 134 C 122 132, 92 114, 86 92 Z"
            fill="#cbd5e1" fill-opacity="0.46" filter="url(#extLatSoft_${uid})" />
      <!-- Columna cervical C1-C7 (derecha) -->
      ${Array.from({ length: 7 }, (_, i) => `
        <rect x="258" y="${38 + i * 40}" width="44" height="30" rx="5" fill="#e2e8f0" fill-opacity="0.40" stroke="#cbd5e1" stroke-opacity="0.35" stroke-width="1" />
        <path d="M 304 ${46 + i * 40} L 336 ${52 + i * 40} L 332 ${64 + i * 40} L 304 ${62 + i * 40} Z" fill="#cbd5e1" fill-opacity="0.28" />
      `).join('')}
      <!-- Hueso hioides -->
      <path d="M 164 148 Q 186 154, 206 144" fill="none" stroke="#f1f5f9" stroke-width="4" stroke-linecap="round" stroke-opacity="0.72" />
      <!-- Columna aérea faringolaríngea y traqueal -->
      <path d="M 206 24 L 244 24 L 242 142 C 242 162, 232 178, 232 206 L 232 334 L 200 334 L 200 206 C 200 184, 208 164, 204 134 L 206 24 Z"
            fill="#020617" fill-opacity="0.92" filter="url(#extLatSoft_${uid})" />
      <!-- EPIGLOTIS EDEMATOSA EN "SIGNO DEL PULGAR" + repliegues aritenoepiglóticos engrosados -->
      <path d="M 186 144 C 194 118, 224 116, 226 142 C 228 162, 222 184, 212 198 L 194 198 C 192 176, 184 162, 186 144 Z"
            fill="#e2e8f0" fill-opacity="0.88" filter="url(#extLatSoft_${uid})" />
      <!-- Repliegues aritenoepiglóticos gruesos -->
      <path d="M 218 158 Q 228 176, 234 198" fill="none" stroke="#cbd5e1" stroke-width="7.5" stroke-opacity="0.76" stroke-linecap="round" />

      <text x="14" y="24" font-family="ui-monospace,Consolas,monospace" font-size="11" font-weight="800" fill="#94a3b8">ANT ←</text>
      <text x="${W - 12}" y="24" text-anchor="end" font-family="ui-monospace,Consolas,monospace" font-size="10.5" font-weight="700" fill="#94a3b8">RX LATERAL CUELLO</text>

      ${showOverlay ? `
        <path d="M 186 144 C 194 118, 224 116, 226 142 C 228 162, 222 184, 212 198" fill="none" stroke="#f87171" stroke-width="2.8" stroke-dasharray="5 3" />
        ${rxCallout(16, 98, 206, 132, 'Signo del Pulgar', 'Epiglotis globosa edematosa', '#f87171')}
        ${rxCallout(266, 174, 228, 176, 'Repliegues engrosados', 'Estenosis crítica supraglótica', '#fbbf24')}
        ${rxCallout(16, 266, 208, 266, 'NO acostar / NO bajalenguas', 'Asegurar vía aérea en pabellón', '#38bdf8')}
      ` : ''}
    </svg>`;
  }

  function renderForeignBodyCompareSvg(caseObj, showOverlay, invert) {
    const uid = caseObj.id;
    const W = 440;
    const H = 350;
    return `<svg class="visual-svg rx-svg ${invert ? 'rx-inverted' : ''}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Comparativa cuerpo extraño radiopaco esófago vs tráquea">
      <defs>
        <radialGradient id="extCeBg_${uid}" cx="50%" cy="46%" r="65%">
          <stop offset="0%" stop-color="#202b3d" /><stop offset="100%" stop-color="#05070c" />
        </radialGradient>
      </defs>
      <rect width="${W}" height="${H}" fill="url(#extCeBg_${uid})" />
      <!-- Divisor central -->
      <line x1="220" y1="36" x2="220" y2="338" stroke="#475569" stroke-width="1.6" stroke-dasharray="5 4" />

      <!-- PANEL IZQUIERDO: ESÓFAGO AP (PLANO CORONAL / DE FRENTE) -->
      <text x="110" y="26" text-anchor="middle" font-family="ui-monospace,Consolas,monospace" font-size="11" font-weight="800" fill="#cbd5e1">A · AP (PLANO CORONAL)</text>
      <rect x="86" y="42" width="48" height="278" rx="8" fill="#cbd5e1" fill-opacity="0.22" />
      <path d="M 98 44 L 122 44 L 122 316 L 98 316 Z" fill="#020617" fill-opacity="0.82" />
      <path d="M 88 214 Q 52 204, 24 220 M 132 214 Q 168 204, 196 220" stroke="#e2e8f0" stroke-width="5.5" stroke-opacity="0.45" fill="none" />
      <!-- Disco metálico de frente (plano coronal = ESÓFAGO) con detalle doble halo en la parte superior -->
      <circle cx="110" cy="144" r="24" fill="#f8fafc" fill-opacity="0.96" />
      <circle cx="110" cy="144" r="19" fill="none" stroke="#64748b" stroke-width="2.2" />
      <circle cx="110" cy="144" r="16.5" fill="#e2e8f0" fill-opacity="0.96" />

      <!-- PANEL DERECHO: TRÁQUEA AP (PLANO SAGITAL / DE CANTO) -->
      <text x="330" y="26" text-anchor="middle" font-family="ui-monospace,Consolas,monospace" font-size="11" font-weight="800" fill="#cbd5e1">B · AP (PLANO SAGITAL)</text>
      <rect x="306" y="42" width="48" height="278" rx="8" fill="#cbd5e1" fill-opacity="0.22" />
      <path d="M 318 44 L 342 44 L 342 316 L 318 316 Z" fill="#020617" fill-opacity="0.82" />
      <path d="M 308 214 Q 272 204, 244 220 M 352 214 Q 388 204, 416 220" stroke="#e2e8f0" stroke-width="5.5" stroke-opacity="0.45" fill="none" />
      <!-- Moneda DE CANTO (orientación sagital = TRÁQUEA por las cuerdas vocales!) -->
      <rect x="325" y="120" width="10" height="48" rx="3.5" fill="#f8fafc" fill-opacity="0.96" />

      ${showOverlay ? `
        <circle cx="110" cy="144" r="30" fill="none" stroke="#f87171" stroke-width="2.4" stroke-dasharray="4 3" />
        <rect x="319" y="114" width="22" height="60" rx="6" fill="none" stroke="#fbbf24" stroke-width="2.4" stroke-dasharray="4 3" />
        ${rxCallout(12, 248, 102, 174, 'A: ESÓFAGO (de frente)', 'Doble halo = Pila botón (<2h!)', '#f87171')}
        ${rxCallout(234, 248, 326, 174, 'B: TRÁQUEA (de canto)', 'Alineada con glotis -> BFC rígida', '#fbbf24')}
      ` : ''}
    </svg>`;
  }

  function canRenderRx(rx) {
    if (!rx) return false;
    return rx.view === 'abdomen' || rx.view === 'thorax_ext' || rx.view === 'neck_lat' || rx.view === 'ce_compare';
  }

  function renderRxSvg(caseObj, opts) {
    const showOverlay = !!(opts && opts.showOverlay);
    const invert = !!(opts && opts.rxInvert);
    const view = caseObj.rx && caseObj.rx.view;
    if (view === 'abdomen') return renderAbdomenSvg(caseObj, showOverlay, invert);
    if (view === 'thorax_ext') return renderAdultThoraxSvg(caseObj, showOverlay, invert);
    if (view === 'neck_lat') return renderNeckLateralSvg(caseObj, showOverlay, invert);
    if (view === 'ce_compare') return renderForeignBodyCompareSvg(caseObj, showOverlay, invert);
    return '';
  }

  // =========================================================================
  // 3. BANCO EXTENDIDO: +24 ECG AVANZADOS (ECG-19..42) + 14 RX (RX-15..28)
  // =========================================================================
  const EXTRA_CASES = [
    // --------------------- +24 ECG AVANZADOS (ECG-19..ECG-42) ---------------------
    {
      id: 'ECG-19',
      modality: 'ecg',
      category: 'cardio_avanzado',
      extraCats: ['urgencias'],
      title: 'IAM Inferior (II, III, aVF) + Compromiso de Ventrículo Derecho (V4R)',
      ageTag: 'Adulto 64 años · Dolor opresivo + Hipotensión',
      vignette: 'Hombre de 64 años consulta por dolor retroesternal opresivo + diaforesis de 50 min. PA 84/52 mmHg, FC 56 lpm, ingurgitación yugular marcada con campos pulmonares completamente limpios. ECG en DIII, aVL y derivación derecha V4R:',
      question: '¿Qué territorio está comprometido y qué fármaco está CONTRAINDICADO de inmediato?',
      options: [
        'IAM inferior (ACD) con infarto de VD (↑ST V4R) → CONTRAINDICADA nitroglicerina/morfina (precarga-dependiente); dar bolo SF cauteloso + reperfusión GES 5',
        'IAM inferior aislado sin riesgo hemodinámico → Nitroglicerina SL cada 5 min hasta ceder dolor',
        'Pericarditis aguda con derrame → Furosemida EV 40 mg para aliviar congestión yugular',
        'IAM lateral puro → Betabloqueador EV inmediato en bolo'
      ],
      correct: 0,
      systematic: [
        'Cara inferior (DIII): Supradesnivel ST convexo marcado (DIII > DII orienta a oclusión de Arteria Coronaria Derecha proximal).',
        'Imagen especular (aVL): Infradesnivel ST recíproco profundo — marcador ultra-precoz de IAM inferior.',
        'Derivación derecha (V4R): Supradesnivel ST ≥1 mm → confirma **Infarto de Ventrículo Derecho** (triada clínica: hipotensión + ingurgitación yugular + pulmones limpios).',
        'Conducta crítica: El VD infartado depende de la precarga → evitar nitratos, opioides y diuréticos; volumen SF 250–500 mL cauteloso + ICP primaria.'
      ],
      pearl: 'Regla de oro en todo IAM inferior: **pedir SIEMPRE derivación V4R** (y V7–V9) antes de indicar nitroglicerina. Si ↑ST en DIII > DII + ↓ST en DI/aVL → sospechar ACD proximal + infarto de VD.',
      ucVsEunacom: 'GES N° 5 IAM Chile / Medicina Interna UC: activación inmediata de hemodinamia (<90–120 min) o fibrinólisis (<30 min si traslado >120 min), evitando venodilatadores si compromiso de VD.',
      fichaCode: 'SP-02',
      ecg: {
        leads: [
          { lead: 'DIII', rhythm: 'sinus', rr: 1.04, pr: 0.17, qAmp: -0.22, rAmp: 0.95, sAmp: -0.10, stElev: 0.44, stShape: 'convex', stDur: 0.08, tAmp: 0.42, baseRatio: 0.68 },
          { lead: 'aVL (Espejo)', rhythm: 'sinus', rr: 1.04, pr: 0.17, rAmp: 0.65, sAmp: -0.18, stElev: -0.24, stShape: 'flat', stDur: 0.09, tAmp: -0.22, baseRatio: 0.46 },
          { lead: 'V4R', rhythm: 'sinus', rr: 1.04, pr: 0.17, qAmp: -0.06, rAmp: 0.48, sAmp: -0.20, stElev: 0.22, stShape: 'convex', stDur: 0.08, tAmp: 0.26, baseRatio: 0.62 }
        ],
        overlays: [
          { leadIdx: 0, type: 'box', t: 1.25, dt: 0.34, y: 24, h: 92, label: '↑ST convexo DIII > DII (ACD)', color: '#dc2626' },
          { leadIdx: 1, type: 'arrow', t: 1.44, y: 82, label: '↓ST especular en aVL', color: '#2563eb', fromBottom: true },
          { leadIdx: 2, type: 'box', t: 1.25, dt: 0.30, y: 38, h: 74, label: '↑ST ≥1 mm en V4R = IAM VD', color: '#d97706' }
        ]
      }
    },
    {
      id: 'ECG-20',
      modality: 'ecg',
      category: 'cardio_avanzado',
      extraCats: ['urgencias'],
      title: 'IAM Posterior Aislado (Equivalente STEMI: ↓ST V1–V3 + R Alta)',
      ageTag: 'Adulto 59 años · Dolor torácico opresivo',
      vignette: 'Mujer de 59 años con dolor torácico opresivo refractario de 40 min. El ECG estándar de 12 derivaciones NO muestra supradesnivel del ST, pero destaca lo siguiente en V2 (se agregan derivaciones posteriores V8):',
      question: '¿Cómo debe interpretarse este patrón y cuál es la conducta prioritaria?',
      options: [
        'IAM transmural posterior aislado (equivalente STEMI por circunfleja/ACD) → confirmar con V7–V9 (↑ST ≥0,5 mm) y activar reperfusión inmediata',
        'SCASEST de bajo riesgo → manejo conservador y troponina de control a las 6 horas',
        'Hipertrofia ventricular derecha crónica → derivación ambulatoria a ecocardiograma',
        'Bloqueo incompleto de rama derecha sin relevancia isquémica'
      ],
      correct: 0,
      systematic: [
        'Derivaciones V1–V3 (V2): **Infradesnivel ST horizontal ≥2 mm** + **onda R alta y ancha (R/S >1)** + onda T positiva alta — es la imagen en espejo exacta de un IAM SDST con Q en pared posterior!',
        'Derivaciones posteriores (V7–V9, ej. V8): Confirman supradesnivel del ST ≥0,5 mm (por mayor distancia a la pared torácica posterior).',
        'Prueba rápida al lado de la cama: Dar vuelta el papel del ECG mirando V1–V3 a contraluz → se ve un clásico IAM SDST con onda Q patológica.'
      ],
      pearl: 'Equivalente OMI/STEMI clásico que se escapa a diario en urgencias: infradesnivel ST máximo en **V1–V4** con R prominente en dolor torácico agudo NO es "isquemia subendocárdica inespecífica", es un **IAM posterior oclusivo** que requiere reperfusión urgente.',
      ucVsEunacom: 'Guías ESC 2023 / ACC / GES N° 5 Chile: el IAM posterior aislado con ↑ST ≥0,5 mm en V7–V9 tiene la MISMA indicación de angioplastia primaria emergente que el IAM SDST clásico.',
      fichaCode: 'SP-02',
      ecg: {
        leads: [
          { lead: 'V2', rhythm: 'sinus', rr: 0.78, pr: 0.15, qAmp: 0, rAmp: 1.25, sAmp: -0.18, stElev: -0.28, stShape: 'flat', stDur: 0.10, tAmp: 0.40, baseRatio: 0.56 },
          { lead: 'V8 (Posterior)', rhythm: 'sinus', rr: 0.78, pr: 0.15, qAmp: -0.22, rAmp: 0.42, sAmp: -0.05, stElev: 0.20, stShape: 'convex', stDur: 0.09, tAmp: 0.24, baseRatio: 0.64 }
        ],
        overlays: [
          { leadIdx: 0, type: 'box', t: 1.00, dt: 0.32, y: 24, h: 102, label: 'R alta + ↓ST horizontal V2 (espejo)', color: '#dc2626' },
          { leadIdx: 1, type: 'box', t: 1.00, dt: 0.32, y: 40, h: 74, label: '↑ST ≥0,5 mm en V7–V9 confirma IAM post.', color: '#d97706' }
        ]
      }
    },
    {
      id: 'ECG-21',
      modality: 'ecg',
      category: 'cardio_avanzado',
      extraCats: ['urgencias'],
      title: 'Síndrome de Wellens Tipo A (Onda T Bifásica +/− en V2–V3)',
      ageTag: 'Adulto 55 años · Post-angina (actualmente SIN dolor)',
      vignette: 'Hombre de 55 años consultó por episodio de angina opresiva intensa en reposo hace 2 horas; al llegar al box está completamente SIN dolor y con troponina inicial normal/limítrofe. ECG en V2 y V3:',
      question: '¿Qué representa este hallazgo y qué examen está ESTRICTAMENTE CONTRAINDICADO?',
      options: [
        'Síndrome de Wellens Tipo A (estenosis crítica de DA proximal) → hospitalizar para coronariografía precoz; CONTRAINDICADO test de esfuerzo',
        'Variante normal de repolarización → alta con test de esfuerzo ambulatorio en 48 horas',
        'Hipokalemia leve → suplementar potasio oral y alta',
        'Pericarditis estadio III → colchicina ambulatoria'
      ],
      correct: 0,
      systematic: [
        'Contexto clave: ECG tomado **libre de dolor** tras episodio reciente de angina.',
        'Morfología diagnóstica (Tipo A — ~25% de Wellens): Onda T **bifásica** (inicialmente positiva, terminalmente negativa) en V2–V3.',
        'Criterios complementarios: Ausencia de ondas Q patológicas, progresión normal de R precordial y ST isoeléctrico o mínimamente elevado (<1 mm).',
        'Fisiopatología: Reperfusión espontánea temporal de una **estenosis crítica proximal de la Descendente Anterior (DA)** → riesgo ~75% de IAM anterior masivo en días si no se revasculariza!'
      ],
      pearl: 'Trampa mortal en urgencias: el paciente está tranquilo y sin dolor, pero la T bifásica (+/−) en V2–V3 es una "bomba de tiempo" (DA proximal). **NUNCA enviarlo a test de esfuerzo** ni dar de alta (puede gatillar IAM anterior extenso y muerte súbita).',
      ucVsEunacom: 'Cardiología UC / Curso ECG UC: Wellens Tipo A (bifásica) evoluciona habitualmente a Tipo B (T invertida profunda simétrica). Si el dolor recurre, las T pueden "pseudonormalizarse" (elevándose) indicando reoclusión aguda!',
      fichaCode: 'SP-02',
      ecg: {
        leads: [
          { lead: 'V2', rhythm: 'sinus', rr: 0.84, pr: 0.16, qAmp: 0, rAmp: 0.55, sAmp: -0.78, stElev: 0.06, stShape: 'flat', stDur: 0.06, tAmp: 0, tBiphasic: { pos: 0.28, neg: -0.36 }, baseRatio: 0.52 },
          { lead: 'V3', rhythm: 'sinus', rr: 0.84, pr: 0.16, qAmp: 0, rAmp: 0.82, sAmp: -0.45, stElev: 0.06, stShape: 'flat', stDur: 0.06, tAmp: 0, tBiphasic: { pos: 0.30, neg: -0.42 }, baseRatio: 0.54 }
        ],
        overlays: [
          { leadIdx: 0, type: 'box', t: 1.16, dt: 0.26, y: 42, h: 86, label: 'T bifásica (+/-) en V2 (Wellens A)', color: '#dc2626' },
          { leadIdx: 1, type: 'arrow', t: 2.18, y: 98, label: 'DA proximal crítica -> NO test esfuerzo', color: '#d97706', fromBottom: true }
        ]
      }
    },
    {
      id: 'ECG-22',
      modality: 'ecg',
      category: 'cardio_avanzado',
      extraCats: ['urgencias'],
      title: 'Síndrome de Wellens Tipo B (Ondas T Invertidas Profundas Simétricas V2–V3)',
      ageTag: 'Adulto 61 años · Angina inestable resuelta',
      vignette: 'Paciente de 61 años hipertenso y dislipidémico acude tras dos episodios de opresión precordial nocturna de 15 min. Actualmente asintomático. Troponina I mínimamente elevada. ECG en V2 y V3:',
      question: '¿Cuál es el significado fisiopatológico de estas ondas T profundas y simétricas?',
      options: [
        'Síndrome de Wellens Tipo B: reperfusión espontánea sobre estenosis severa de DA proximal → ingreso a UCC y coronariografía invasiva precoz',
        'Hipertrofia ventricular izquierda benigna → ajustar antihipertensivos ambulatoriamente',
        'Secuela antigua inactiva de infarto → control en policlínico en 3 meses',
        'TEP crónico → anticoagulación oral sin hospitalizar'
      ],
      correct: 0,
      systematic: [
        'Morfología diagnóstica (Tipo B — ~75% de Wellens): Ondas T **profundamente invertidas (≥3–5 mm) y estrictamente simétricas** en V2–V3 (pudiendo extenderse a V1–V4).',
        'Preservación miocárdica: SIN ondas Q patológicas ni pérdida de R (miocardio aún viable en enorme riesgo!).',
        'Diferencial clave vs HVI strain: En HVI las T invertidas son **asimétricas** (rama descendente lenta, ascendente rápida) y predominan en V5–V6 con altos voltajes; en Wellens son **simétricas** en V2–V3.'
      ],
      pearl: 'Diferencia visual de oro: **T invertida profunda y simétrica en V2–V3 sin Q + historia de dolor reciente** = Wellens Tipo B (DA proximal). También recordar diagnósticos diferenciales de T invertida profunda: hemorragia subaracnoidea (T cerebrales con QT muy largo), miocardiopatía hipertrófica apical (Yamaguchi) y Takotsubo.',
      ucVsEunacom: 'Medicina Interna / Cardiología UC: iniciar doble antiagregación + anticoagulación (heparina) + estatina alta intensidad y derivar a coronariografía precoz (<24 h) sin prueba de estrés previa.',
      fichaCode: 'SP-02',
      ecg: {
        leads: [
          { lead: 'V2', rhythm: 'sinus', rr: 0.86, pr: 0.16, qAmp: 0, rAmp: 0.58, sAmp: -0.70, stDur: 0.08, tAmp: -0.62, tSigma: 0.044, tSym: true, baseRatio: 0.44 },
          { lead: 'V3', rhythm: 'sinus', rr: 0.86, pr: 0.16, qAmp: 0, rAmp: 0.88, sAmp: -0.42, stDur: 0.08, tAmp: -0.74, tSigma: 0.046, tSym: true, baseRatio: 0.44 }
        ],
        overlays: [
          { leadIdx: 0, type: 'box', t: 1.18, dt: 0.28, y: 54, h: 78, label: 'T (-) profunda y simétrica (V2)', color: '#dc2626' },
          { leadIdx: 1, type: 'arrow', t: 2.18, y: 102, label: 'Wellens Tipo B -> Coronariografía', color: '#2563eb', fromBottom: true }
        ]
      }
    },
    {
      id: 'ECG-23',
      modality: 'ecg',
      category: 'cardio_avanzado',
      extraCats: ['urgencias'],
      title: 'Patrón de De Winter (Equivalente STEMI de DA Proximal)',
      ageTag: 'Adulto 51 años · Dolor torácico hiperagudo',
      vignette: 'Hombre de 51 años tabáquico consulta a los 30 minutos de iniciado dolor torácico opresivo 10/10 con náuseas y sudoración fría. ECG en V3 y aVR:',
      question: 'Aunque no hay elevación clásica del ST en precordiales, ¿qué patrón muestra V3 y cuál es la acción inmediata?',
      options: [
        'Patrón de De Winter (↓punto J ascendente + T picuda simétrica alta en V2–V4 + leve ↑ST aVR) = equivalente STEMI de DA proximal → Angioplastia primaria INMEDIATA',
        'Hiperkalemia moderada → Gluconato de calcio y esperar electrolitos antes de hemodinamia',
        'Angina estable sin oclusión → alta con nitratos orales',
        'Isquemia subendocárdica estable → esperar curva de troponinas a las 3 h'
      ],
      correct: 0,
      systematic: [
        'Derivaciones precordiales (V2–V4, ej. V3): **Infradesnivel del punto J de 1–3 mm** con segmento ST **marcadamente ascendente** que continúa sin solución de continuidad hacia una **onda T hiperaguda alta, simétrica y picuda**.',
        'Derivación aVR: Elevación discreta del ST (0,5–2 mm) acompañante.',
        'Significado: Presente en ~2% de las **oclusiones agudas proximales de la arteria Descendente Anterior (DA)**; suele ser persistente (no evoluciona siempre a ↑ST clásico!).',
        'Conducta: Activar código IAM / laboratorio de hemodinamia **de inmediato**.'
      ],
      pearl: 'Reconoce el patrón de **De Winter** en 2 segundos: el punto J "cae hacia abajo" y sube en rampa directa hacia una onda T gigante simétrica en V2–V4. Es uno de los **equivalentes STEMI/OMI** más preguntados en cursos avanzados de ECG UC y Urgencias.',
      ucVsEunacom: 'ESC 2023 / Curso ECG UC: el patrón de De Winter tiene valor predictivo positivo >95% para oclusión aguda de DA proximal → tratar con exactamente los mismos tiempos puerta-balón que un IAM SDST.',
      fichaCode: 'SP-02',
      ecg: {
        leads: [
          { lead: 'V3', rhythm: 'sinus', rr: 0.74, pr: 0.15, qAmp: 0, rAmp: 0.62, sAmp: -0.45, stElev: -0.26, stShape: 'dewinter', stDur: 0.06, tAmp: 0.96, tSigma: 0.036, tSym: true, baseRatio: 0.68 },
          { lead: 'aVR', rhythm: 'sinus', rr: 0.74, pAmp: -0.13, pr: 0.15, qAmp: 0, rAmp: -0.82, sAmp: 0.08, stElev: 0.15, stShape: 'flat', stDur: 0.08, tAmp: 0.14, baseRatio: 0.44 }
        ],
        overlays: [
          { leadIdx: 0, type: 'box', t: 0.98, dt: 0.28, y: 24, h: 108, label: '↓J ascendente + T gigante (De Winter)', color: '#dc2626' },
          { leadIdx: 1, type: 'arrow', t: 1.10, y: 54, label: 'Leve ↑ST en aVR', color: '#d97706' }
        ]
      }
    },
    {
      id: 'ECG-24',
      modality: 'ecg',
      category: 'cardio_avanzado',
      extraCats: ['urgencias'],
      title: 'Lesión de Tronco Común / Multivaso (↑ST aVR + ↓ST Difuso)',
      ageTag: 'Adulto 70 años · Angina refractaria + Diaforesis',
      vignette: 'Paciente de 70 años diabético e hipertenso ingresa por angina prolongada de reposo con disnea y PA 98/60 mmHg. El ECG muestra infradesnivel ST ≥2 mm en 8 derivaciones (I, II, aVF, V2–V6) junto con elevación en aVR:',
      question: '¿Qué anatomía coronaria de altísimo riesgo sugiere este patrón y qué precaución antiplaquetaria clave aplica?',
      options: [
        'Isquemia subendocárdica difusa por lesión de Tronco Común Izquierdo o 3 vasos → coronariografía urgente; diferir carga de inhibidor P2Y12 (clopidogrel/ticagrelor) hasta definir si requiere cirugía (CABG)',
        'IAM inferior simple → fibrinólisis inmediata en el box',
        'Pericarditis aguda estadio I → AINEs en dosis altas',
        'Intoxicación digitálica benigna → solo observar'
      ],
      correct: 0,
      systematic: [
        'Derivación aVR: **Supradesnivel ST ≥1–2 mm** (típicamente mayor en aVR que en V1).',
        'Derivaciones múltiples (ej. V5, II, V3–V6): **Infradesnivel ST difuso ≥2 mm** horizontal/descendente en ≥6–8 derivaciones.',
        'Fisiopatología: Isquemia subendocárdica global severa (lesión severa de **Tronco Común Izquierdo**, DA muy proximal o enfermedad coronaria de 3 vasos; descartar también shock, anemia severa o disección aórtica).',
        'Precaución terapéutica: Dar Aspirina + Heparina, pero **esperar anatomía coronaria antes de cargar P2Y12** porque alta proporción requiere cirugía de puentes aortocoronarios (CABG) urgente.'
      ],
      pearl: 'Regla nemotécnica: **↑ST en aVR + ↓ST difuso en ≥6 derivaciones** = "ECG de tronco o 3 vasos" (o isquemia global por desbalance oferta/demanda). Si hay inestabilidad hemodinámica o angina refractaria → coronariografía emergente (<2 h).',
      ucVsEunacom: 'Cardiología UC / Guías ESC 2023: evitar la fibrinólisis en este patrón (a diferencia del SDST oclusivo clásico, aquí suele ser estenosis suboclusiva severa donde la trombólisis aumenta sangrado sin beneficio y retrasa CABG).',
      fichaCode: 'SP-02',
      ecg: {
        leads: [
          { lead: 'aVR', rhythm: 'sinus', rr: 0.64, pAmp: -0.14, pr: 0.16, qAmp: 0, rAmp: -0.88, sAmp: 0.08, stElev: 0.28, stShape: 'convex', stDur: 0.09, tAmp: 0.20, baseRatio: 0.46 },
          { lead: 'V5 (Difuso)', rhythm: 'sinus', rr: 0.64, pr: 0.16, qAmp: -0.06, rAmp: 1.15, sAmp: -0.10, stElev: -0.32, stShape: 'flat', stDur: 0.10, tAmp: -0.26, baseRatio: 0.56 }
        ],
        overlays: [
          { leadIdx: 0, type: 'box', t: 0.86, dt: 0.28, y: 34, h: 72, label: '↑ST ≥1,5 mm en aVR (Tronco/3V)', color: '#dc2626' },
          { leadIdx: 1, type: 'box', t: 0.86, dt: 0.30, y: 74, h: 60, label: '↓ST difuso ≥2 mm (≥6 derivaciones)', color: '#2563eb' }
        ]
      }
    },
    {
      id: 'ECG-25',
      modality: 'ecg',
      category: 'cardio_avanzado',
      extraCats: ['urgencias'],
      title: 'Criterios de Sgarbossa Modificados por Smith (IAM en BCRI)',
      ageTag: 'Adulto 68 años · BCRI conocido + Dolor opresivo',
      vignette: 'Mujer de 68 años con Bloqueo Completo de Rama Izquierda (BCRI) crónico ingresa con dolor torácico opresivo intenso y sudoración hace 35 min. ECG muestra QRS ancho 150 ms en V5 y V2:',
      question: '¿Qué hallazgo confirma un IAM oclusivo sobre este BCRI según Sgarbossa modificado por Smith?',
      options: [
        'Supradesnivel ST concordante ≥1 mm en V5 (QRS positivo) y supradesnivel ST discordante excesivo en V2 (ratio ST/S ≤ −0,25) → activar reperfusión inmediata',
        'En BCRI el ECG jamás permite sospechar IAM → esperar troponinas seriadas 6 horas',
        'La sola presencia de BCRI antiguo descarta IAM oclusivo',
        'Supradesnivel ST discordante leve (<10% de S) en V2 confirma siempre IAM'
      ],
      correct: 0,
      systematic: [
        'Base: BCRI (QRS ≥120 ms, R ancha mellada en V5–V6, rS/QS profundo en V1–V2).',
        'Criterio 1 (Concordancia positiva — 5 pts): **↑ST ≥1 mm concordante** con complejo QRS predominantemente positivo (V5) — especificidad >95%!',
        'Criterio 2 (Concordancia negativa — 3 pts): ↓ST ≥1 mm en V1–V3.',
        'Criterio 3 (Modificación de Smith): **↑ST discordante excesivo** con relación **ST/S ≤ −0,25** (en V2: S = 18 mm, ↑ST = 6 mm → ratio −0,33 ≤ −0,25 = POSITIVO!).'
      ],
      pearl: 'Memoriza los **3 criterios de Smith-Sgarbossa** (aplicables a BCRI y ritmo de marcapasos ventricular!): (1) ↑ST concordante ≥1 mm en cualquier derivación, (2) ↓ST concordante ≥1 mm en V1–V3, (3) ↑ST discordante ≥25% de la onda S (ratio ST/S ≤ −0,25). Basta UNO positivo para activar hemodinamia!',
      ucVsEunacom: 'Urgencias UC / Guías ESC: la presencia de BCRI nuevo aislado sin clínica ni criterios de Smith ya NO activa fibrinólisis automática a ciegas, pero un BCRI con clínica isquémica + Smith-Sgarbossa positivo ES equivalente STEMI.',
      fichaCode: 'SP-02',
      ecg: {
        leads: [
          { lead: 'V5 (BCRI)', rhythm: 'sinus', rr: 0.76, pr: 0.16, qAmp: 0, rAmp: 0.85, sAmp: 0, qrsScale: 1.65, lbbbBroadR: true, stElev: 0.24, stShape: 'convex', stDur: 0.08, tAmp: 0.32, baseRatio: 0.68 },
          { lead: 'V2 (BCRI)', rhythm: 'sinus', rr: 0.76, pr: 0.16, qAmp: 0, rAmp: 0.12, sAmp: -1.45, qrsScale: 1.65, stElev: 0.48, stShape: 'convex', stDur: 0.09, tAmp: 0.44, baseRatio: 0.46 }
        ],
        overlays: [
          { leadIdx: 0, type: 'box', t: 0.96, dt: 0.34, y: 26, h: 86, label: '↑ST concordante ≥1 mm en V5 (5 pts!)', color: '#dc2626' },
          { leadIdx: 1, type: 'box', t: 0.96, dt: 0.34, y: 20, h: 112, label: 'ST/S >25% en V2 (Smith +)', color: '#d97706' }
        ]
      }
    },
    {
      id: 'ECG-26',
      modality: 'ecg',
      category: 'cardio_avanzado',
      extraCats: ['urgencias'],
      title: 'IAM Lateral Alto (↑ST aVL/DI + Recíproco Profundo DIII — "Bandera de Sudáfrica")',
      ageTag: 'Adulto 57 años · Dolor epigástrico y precordial',
      vignette: 'Hombre de 57 años con dolor precordial irradiado a brazo izquierdo de 1 hora. Un médico inicial notó infradesnivel ST en cara inferior y pensó en SCASEST, pero al revisar aVL y DIII se observa:',
      question: '¿Qué arteria coronaria suele ocluirse en este patrón y cuál es la trampa diagnóstica clásica?',
      options: [
        'IAM lateral alto (1ª diagonal de DA o circunfleja proximal) — trampa: el ↓ST recíproco en DIII es más llamativo que el ↑ST sutil en aVL/DI',
        'IAM inferior sin SDST — diferir cateterismo a 72 horas',
        'Hemibloqueo posterior izquierdo aislado',
        'Sobrecarga ventricular derecha aguda'
      ],
      correct: 0,
      systematic: [
        'Derivaciones laterales altas (DI y aVL): **Supradesnivel ST convexo ≥1 mm** (puede ser sutil en amplitud porque el voltaje de aVL suele ser bajo!).',
        'Derivación DIII (espejo): **Infradesnivel ST recíproco profundo** que suele ser lo primero que llama la atención visualmente.',
        'Signo de la "Bandera de Sudáfrica": ↑ST en DI, aVL y V2 + ↓ST en DIII → patognomónico de oclusión aguda de la **1ª rama diagonal (D1)**.'
      ],
      pearl: 'Regla de seguridad en urgencias: **siempre que veas ↓ST en DIII, mira inmediatamente aVL y DI** buscando un IAM lateral alto escondido (son derivaciones exactamente opuestas a 150°!).',
      ucVsEunacom: 'Curso ECG UC / GES N° 5: el IAM lateral alto oclusivo tiene indicación inmediata de reperfusión; no dejarse engañar por el infradesnivel recíproco llamativo en cara inferior.',
      fichaCode: 'SP-02',
      ecg: {
        leads: [
          { lead: 'aVL', rhythm: 'sinus', rr: 0.78, pr: 0.16, qAmp: -0.08, rAmp: 0.68, sAmp: -0.05, stElev: 0.28, stShape: 'convex', stDur: 0.08, tAmp: 0.34, baseRatio: 0.66 },
          { lead: 'DIII (Espejo)', rhythm: 'sinus', rr: 0.78, pr: 0.16, rAmp: 0.75, sAmp: -0.25, stElev: -0.26, stShape: 'flat', stDur: 0.09, tAmp: -0.28, baseRatio: 0.48 }
        ],
        overlays: [
          { leadIdx: 0, type: 'box', t: 1.00, dt: 0.30, y: 34, h: 78, label: '↑ST convexo en aVL (Lateral alto)', color: '#dc2626' },
          { leadIdx: 1, type: 'arrow', t: 1.16, y: 92, label: '↓ST recíproco llamativo en DIII', color: '#2563eb', fromBottom: true }
        ]
      }
    },
    {
      id: 'ECG-27',
      modality: 'ecg',
      category: 'cardio_avanzado',
      title: 'Bloqueo AV de 1er Grado (PR Prolongado Constante >200 ms)',
      ageTag: 'Adulto 66 años · Control crónico HTA en betabloqueo',
      vignette: 'Paciente de 66 años asintomático en control cardiovascular tomando atenolol 50 mg/día. FC 68 lpm regular, PA 128/76 mmHg. Usa el Caliper para medir el intervalo PR en DII:',
      question: '¿Qué trastorno de conducción muestra el trazado y cuál es la conducta habitual?',
      options: [
        'Bloqueo AV de 1er grado (PR fijo 280 ms >200 ms, conducción 1:1) → habitualmente benigno, revisar fármacos frenadores AV y observar (NO requiere marcapasos)',
        'Bloqueo AV 2° grado Mobitz II → instalar marcapasos definitivo inmediato',
        'Bloqueo AV completo → atropina 1 mg EV urgente',
        'Síndrome de preexcitación WPW → derivar a ablación'
      ],
      correct: 0,
      systematic: [
        'Ritmo: Sinusal regular (~68 lpm); TODA onda P va seguida de un complejo QRS (conducción 1:1).',
        'Intervalo PR (medible con Caliper!): Prolongado y estrictamente **CONSTANTE en ~280 ms** (>200 ms = >1 cuadro grande).',
        'QRS: Estrecho (<120 ms), lo que localiza el retraso en el nodo AV.',
        'Causas frecuentes: Hipertono vagal, fármacos (betabloqueadores, verapamilo/diltiazem, digoxina, amiodarona), enfermedad degenerativa o IAM inferior.'
      ],
      pearl: 'Usa el **Caliper interactivo** de esta pantalla para medir del inicio de la onda P al inicio del QRS: si es **>5 mm (>200 ms)** y constante con conducción 1:1 = **BAV 1er grado**. Solo amerita evaluación de marcapasos si es extremo (>300 ms) con síntomas de "síndrome pseudomarcapasos".',
      ucVsEunacom: 'Cardiología UC / GES N° 22: BAV 1er grado asintomático NO tiene indicación de marcapasos; evitar asociar múltiples frenadores nodales (ej. BB + verapamilo).',
      fichaCode: 'HOSP-65',
      ecg: {
        leads: [
          { lead: 'DII', rhythm: 'sinus', rr: 0.88, pAmp: 0.16, pr: 0.28, rAmp: 1.12, sAmp: -0.22, stDur: 0.10, tAmp: 0.30 }
        ],
        overlays: [
          { leadIdx: 0, type: 'bracket', t1: 0.99, t2: 1.27, y: 178, label: 'PR fijo = 280 ms (>200 ms)', color: '#d97706' },
          { leadIdx: 0, type: 'arrow', t: 1.91, y: 112, label: 'Toda P conduce 1:1', color: '#16a34a' }
        ]
      }
    },
    {
      id: 'ECG-28',
      modality: 'ecg',
      category: 'cardio_avanzado',
      extraCats: ['urgencias'],
      title: 'Bloqueo AV de 2° Grado Mobitz II (PR Fijo + P Bloqueada Súbita)',
      ageTag: 'Adulto 74 años · Presíncopes a repetición',
      vignette: 'Hombre de 74 años consulta por episodios súbitos de mareos y presíncope sin pródromos. Monitor en urgencias muestra ondas P regulares con caída intermitente de complejos QRS:',
      question: '¿Cómo se diferencia de Mobitz I y cuál es la conducta definitiva obligatoria?',
      options: [
        'BAV 2° grado Mobitz II (PR constante antes y después de la P bloqueada + QRS ancho infranodal) → Indicación Clase I de Marcapasos definitivo (GES N° 22)',
        'BAV 2° grado Mobitz I (Wenckebach) → tranquilizar y dar de alta sin estudio',
        'Pausa sinusal benigna → indicar solo hidratación',
        'Bloqueo AV 1er grado → administrar atropina oral'
      ],
      correct: 0,
      systematic: [
        'Ondas P: Regulares (~77/min).',
        'Intervalo PR: Estrictamente **CONSTANTE (~160 ms)** en todos los latidos conducidos (tanto antes como después de la pausa — ¡verifícalo con el Caliper!).',
        'Caída súbita: La 4ª onda P se bloquea sin previo aviso (sin QRS).',
        'Localización: Bloqueo **infranodal (sistema His-Purkinje)** → QRS suele ser ancho y tiene alto riesgo de progresión súbita a BAV completo / asistolia.'
      ],
      pearl: 'Regla terapéutica crítica en urgencias: en **Mobitz II inestable**, la **Atropina suele ser ineficaz** (actúa en el nodo AV, NO en His-Purkinje, y al acelerar el nodo sinusal puede empeorar paradójicamente la razón de bloqueo!) → preparar **marcapasos transcutáneo/transvenoso** de inmediato.',
      ucVsEunacom: 'GES N° 22 Chile (Marcapasos ≥15 años) / ACC-AHA: BAV 2° grado Mobitz II es indicación **Clase I de marcapasos permanente incluso si es asintomático**.',
      fichaCode: 'HOSP-65',
      ecg: {
        leads: [
          { lead: 'DII', rhythm: 'mobitz2' }
        ],
        overlays: [
          { leadIdx: 0, type: 'bracket', t1: 0.10, t2: 0.26, y: 176, label: 'PR 160 ms', color: '#2563eb' },
          { leadIdx: 0, type: 'bracket', t1: 1.66, t2: 1.82, y: 176, label: 'PR 160 ms (fijo!)', color: '#2563eb' },
          { leadIdx: 0, type: 'arrow', t: 2.48, y: 112, label: 'P bloqueada súbita (Mobitz II)', color: '#dc2626' }
        ]
      }
    },
    {
      id: 'ECG-29',
      modality: 'ecg',
      category: 'cardio_avanzado',
      title: 'Bloqueo Completo de Rama Izquierda (BCRI — QRS ≥120 ms)',
      ageTag: 'Adulto 69 años · Insuficiencia cardíaca',
      vignette: 'Paciente de 69 años con disnea de esfuerzos e hipertensión de larga data. Asintomático en reposo, sin dolor torácico. ECG en V1 y V6:',
      question: '¿Qué criterios morfológicos confirman un BCRI y cuál es la conducta diagnóstica fundamental si es de hallazgo nuevo?',
      options: [
        'QRS ≥120 ms + complejo QS/rS profundo en V1 + R ancha mellada ("en meseta/M") sin Q en V6 + ST-T discordante → solicitar ecocardiograma para buscar cardiopatía estructural',
        'Bloqueo completo de rama derecha (rSR\' en V1) → hallazgo siempre inocuo',
        'Síndrome de WPW → contraindicados todos los betabloqueadores',
        'Hiperkalemia severa → gluconato de calcio inmediato'
      ],
      correct: 0,
      systematic: [
        'Duración QRS (verificar con Caliper): **≥120 ms** (~145–155 ms).',
        'V1: Onda r mínima o ausente con onda **S profunda y ancha** (morfología QS o rS "en W").',
        'V6 (y DI/aVL): Onda **R ancha, empastada y mellada en meseta ("en M")**, con **ausencia de ondas Q septales**.',
        'Repolarización apropiada (discordancia normal): En V6 (QRS +) el ST desciende suavemente y la T es negativa; en V1 (QRS −) el ST se eleva ligeramente con T positiva.'
      ],
      pearl: 'Mnemo clásica **WiLLiaM**: **W** en V1 y **M** en V6 = **L**BBB (BCRI). A diferencia del BCRD, el BCRI casi siempre refleja **cardiopatía estructural subyacente** (cardiopatía isquémica, hipertensiva, miocardiopatía dilatada o estenosis aórtica) → siempre estudiar con ecocardiograma (y evaluar terapia de resincronización si FEVI ≤35% + QRS ≥150 ms!).',
      ucVsEunacom: 'Medicina Interna UC / EUNACOM: en presencia de BCRI, los criterios clásicos de HVI y de isquemia basal pierden precisión; ante dolor torácico agudo usar **Sgarbossa modificado por Smith** (`ECG-25`).',
      fichaCode: 'HOSP-65',
      ecg: {
        leads: [
          { lead: 'V1', rhythm: 'sinus', rr: 0.84, pr: 0.16, qAmp: 0, rAmp: 0.12, sAmp: -1.30, qrsScale: 1.65, stElev: 0.14, stShape: 'concave', stDur: 0.08, tAmp: 0.28, baseRatio: 0.44 },
          { lead: 'V6', rhythm: 'sinus', rr: 0.84, pr: 0.16, qAmp: 0, rAmp: 0.96, sAmp: 0, qrsScale: 1.65, lbbbBroadR: true, stElev: -0.10, stShape: 'strain', stDur: 0.08, tAmp: -0.32, baseRatio: 0.64 }
        ],
        overlays: [
          { leadIdx: 0, type: 'box', t: 1.04, dt: 0.24, y: 54, h: 86, label: 'QS/rS ancho en V1 ("W")', color: '#2563eb' },
          { leadIdx: 1, type: 'box', t: 1.04, dt: 0.28, y: 28, h: 92, label: 'R ancha mellada sin Q ("M") + T (-) disc.', color: '#dc2626' }
        ]
      }
    },
    {
      id: 'ECG-30',
      modality: 'ecg',
      category: 'cardio_avanzado',
      title: 'Bloqueo Completo de Rama Derecha (BCRD — rSR\' "Orejas de Conejo")',
      ageTag: 'Adulto 58 años · Evaluación preoperatoria / Disnea',
      vignette: 'Paciente de 58 años en estudio por disnea de esfuerzos ocasional. ECG de 12 derivaciones muestra complejos de 140 ms con la siguiente morfología en V1 y V6:',
      question: '¿Qué hallazgos definen el BCRD y qué escenario agudo convierte un BCRD NUEVO en alerta máxima?',
      options: [
        'QRS ≥120 ms + rSR\' ("orejas de conejo") en V1 + S empastada ancha en V6/DI — si es NUEVO con dolor torácico/disnea aguda alerta de IAM DA proximal o TEP masivo',
        'QRS estrecho <90 ms + PR corto — siempre requiere ablación inmediata',
        'Bloqueo completo de rama izquierda — aplicar Sgarbossa',
        'Síndrome de Brugada Tipo 1 — fiebre contraindicada'
      ],
      correct: 0,
      systematic: [
        'Duración QRS: **≥120 ms** (~140 ms; si <120 ms con rSR\' = bloqueo incompleto de rama derecha).',
        'V1: Complejo trifásico **rSR\' ("orejas de conejo" / M)** con onda R\' terminal alta y ancha + inversión secundaria de onda T en V1–V2.',
        'V6 (y DI): Onda **S ancha y empastada** (>40 ms) por despolarización tardía del ventrículo derecho.',
        'Ventaja diagnóstica: A diferencia del BCRI, el BCRD **NO oculta el supradesnivel ST** de un IAM!'
      ],
      pearl: 'Mnemo **MaRRoW**: **M** (rSR\') en V1 y **W** (S empastada) en V6 = **R**BBB (BCRD). Alerta clínica moderna (ESC): un **BCRD de nueva aparición** en un paciente con dolor torácico agudo suele reflejar oclusión muy proximal de la DA (rama septal irriga la rama derecha) → pronóstico grave, considerar reperfusión urgente!',
      ucVsEunacom: 'Curso ECG UC / Medicina Interna: BCRD crónico aislado en paciente joven asintomático puede ser benigno, pero en paciente con disnea aguda + taquicardia buscar siempre **TEP agudo** (sobrecarga brusca de VD).',
      fichaCode: 'HOSP-65',
      ecg: {
        leads: [
          { lead: 'V1', rhythm: 'sinus', rr: 0.80, pr: 0.16, qAmp: 0, rAmp: 0.42, sAmp: -0.35, r2Amp: 0.96, qrsScale: 1.48, stDur: 0.06, tAmp: -0.34, baseRatio: 0.62 },
          { lead: 'V6', rhythm: 'sinus', rr: 0.80, pr: 0.16, qAmp: -0.08, rAmp: 1.02, sAmp: -0.15, qrsScale: 1.25, slurredS: -0.44, stDur: 0.09, tAmp: 0.28, baseRatio: 0.58 }
        ],
        overlays: [
          { leadIdx: 0, type: 'box', t: 1.00, dt: 0.24, y: 24, h: 102, label: 'rSR\' "orejas de conejo" V1', color: '#dc2626' },
          { leadIdx: 1, type: 'arrow', t: 1.15, y: 112, label: 'S ancha empastada V6', color: '#2563eb', fromBottom: true }
        ]
      }
    },
    {
      id: 'ECG-31',
      modality: 'ecg',
      category: 'cardio_avanzado',
      title: 'Hemibloqueo Anterior Izquierdo (HBAI — Desviación Extrema Eje Izquierdo)',
      ageTag: 'Adulto 67 años · HTA crónica / Síncope en estudio',
      vignette: 'Paciente de 67 años hipertenso con ECG basal donde llama la atención un eje eléctrico marcadamente desviado a la izquierda (−60°), con QRS estrecho de 96 ms en DI y DII:',
      question: '¿Qué combinación de morfologías confirma un Hemibloqueo Anterior Izquierdo (HBAI)?',
      options: [
        'Eje izquierdo extremo (−45° a −90°) + patrón qR en DI/aVL + patrón rS con S profunda en DII, DIII y aVF (QRS <120 ms)',
        'Eje derecho (+120°) + patrón rS en DI y qR en DIII',
        'QRS ancho >140 ms + R mellada en V6',
        'Ondas Q patológicas profundas >40 ms en DII, DIII y aVF'
      ],
      correct: 0,
      systematic: [
        'Cálculo rápido del eje: **DI positivo** (qR alto) y **DII / aVF predominantemente negativos** (S mucho más profunda que R) → eje entre **−30° y −90°** (desviación izquierda patológica si ≤ −45°!).',
        'Derivaciones laterales altas (DI, aVL): Pequeña onda q + gran onda R (**qR**).',
        'Derivaciones inferiores (DII, DIII, aVF): Pequeña onda r + profunda onda S (**rS**, clásicamente SIII > SII).',
        'Duración QRS: Estrecho (<120 ms), porque el fascículo posterior izquierdo activa rápido el VI.'
      ],
      pearl: 'Regla visual de 2 segundos para eje izquierdo patológico: **DI apunta arriba (+), DII apunta abajo (−)** ("los pulgares se separan" / left axis leaving each other). Si coexistiera con BCRD = **bloqueo bifascicular** (buscar causas de síncope y evaluar necesidad de Holter/estudio electrofisiológico).',
      ucVsEunacom: 'Curso ECG UC / Medicina Interna: siempre descartar infarto inferior antiguo (que tiene ondas Q profundas en II/III/aVF, NO rS con pequeña r inicial como el HBAI).',
      fichaCode: 'HOSP-65',
      ecg: {
        leads: [
          { lead: 'DI', rhythm: 'sinus', rr: 0.84, pr: 0.16, qAmp: -0.14, rAmp: 1.15, sAmp: -0.05, stDur: 0.10, tAmp: 0.26, baseRatio: 0.66 },
          { lead: 'DII', rhythm: 'sinus', rr: 0.84, pr: 0.16, qAmp: 0, rAmp: 0.22, sAmp: -1.18, stDur: 0.10, tAmp: 0.24, baseRatio: 0.40 }
        ],
        overlays: [
          { leadIdx: 0, type: 'box', t: 1.04, dt: 0.18, y: 30, h: 86, label: 'qR positivo en DI', color: '#16a34a' },
          { leadIdx: 1, type: 'box', t: 1.04, dt: 0.18, y: 40, h: 92, label: 'rS profunda en DII (eje ≤ -45°)', color: '#dc2626' }
        ]
      }
    },
    {
      id: 'ECG-32',
      modality: 'ecg',
      category: 'cardio_avanzado',
      title: 'Ritmo de Marcapasos Ventricular Normofuncionante (Espiga + Captura)',
      ageTag: 'Adulto 76 años · Portador marcapasos VVI/DDD',
      vignette: 'Paciente de 76 años portador de marcapasos definitivo por BAV completo acude a control habitual asintomático. FC regular 70 lpm, PA 130/78 mmHg. ECG en V1 y DII:',
      question: '¿Qué características confirman una captura ventricular normal desde el ápex del ventrículo derecho?',
      options: [
        'Cada espiga vertical fina de estimulación es seguida inmediatamente por un QRS ancho con morfología tipo BCRI (negativo en V1) y repolarización discordante apropiada',
        'Espigas seguidas de QRS estrecho de 70 ms en todas las derivaciones',
        'Espigas aisladas sin complejos QRS posteriores — hallazgo normal de reposo',
        'Supradesnivel ST concordante en V5 — hallazgo fisiológico de marcapasos'
      ],
      correct: 0,
      systematic: [
        'Frecuencia: Regular a **70 lpm** (RR constante ~850 ms — ¡verifícalo con el Caliper!).',
        'Espiga de estimulación: Deflexión vertical ultracorta (1–2 ms) justo antes de cada QRS.',
        'Captura 100%: Cada espiga genera un complejo **QRS ancho (>140 ms)** con morfología tipo **BCRI** (predominantemente negativo en V1 y DII porque el impulso nace en el ápex del VD y sube hacia el VI).',
        'Repolarización: Onda T y ST **discordantes** al QRS (normal); si hay dolor torácico agudo también aplican los **Criterios de Sgarbossa modificados por Smith**!'
      ],
      pearl: 'Clave práctica de sala: los marcapasos bipolares modernos pueden tener **espigas muy pequeñas** (a veces difíciles de ver!). Si ves un ritmo muy regular a 60–70 lpm con QRS ancho negativo en V1 y cara inferior, busca cuidadosamente las microespigas.',
      ucVsEunacom: 'GES N° 22 Chile / Cardiología UC: recordar que en un paciente con marcapasos ventricular y sospecha de IAM, los criterios de **Smith-Sgarbossa** mantienen excelente especificidad para diagnosticar IAM oclusivo.',
      fichaCode: 'HOSP-65',
      ecg: {
        leads: [
          { lead: 'V1', rhythm: 'paced', rr: 0.85, qAmp: 0, rAmp: 0.08, sAmp: -1.25, qrsScale: 1.65, stElev: 0.16, stShape: 'concave', stDur: 0.08, tAmp: 0.34, baseRatio: 0.44 },
          { lead: 'DII', rhythm: 'paced', rr: 0.85, qAmp: 0, rAmp: 0.16, sAmp: -1.05, qrsScale: 1.65, stElev: 0.12, stShape: 'concave', stDur: 0.08, tAmp: 0.28, baseRatio: 0.46 }
        ],
        overlays: [
          { leadIdx: 0, type: 'arrow', t: 0.99, y: 34, label: 'Espiga MCP + captura 1:1', color: '#2563eb' },
          { leadIdx: 0, type: 'box', t: 1.84, dt: 0.26, y: 50, h: 86, label: 'QRS ancho tipo BCRI (ápex VD)', color: '#16a34a' }
        ]
      }
    },
    {
      id: 'ECG-33',
      modality: 'ecg',
      category: 'urgencias',
      extraCats: ['cardio_avanzado'],
      title: 'Falla de Captura de Marcapasos (Espigas Huérfanas + Bradicardia Extrema)',
      ageTag: 'Adulto 79 años · Síncope + Hiperkalemia / Desplazamiento',
      vignette: 'Mujer de 79 años portadora de marcapasos consulta por síncopes repetidos y mareo intenso. PA 78/46 mmHg, FC palpable 34 lpm. Monitor en box de reanimación (DII):',
      question: '¿Qué disfunción muestra el trazado y cuáles son las causas reversibles y medidas urgentes clave?',
      options: [
        'Falla de captura (espigas regulares sin QRS subsecuente + escape lento) → instalar MCP transcutáneo urgente, buscar Hiperkalemia severa / isquemia / desplazamiento de electrodo',
        'Falla de salida (ausencia de espigas) → esperar control ambulatorio',
        'Marcapasos normofuncionante en modo ahorro de batería → observar',
        'Taquicardia mediada por marcapasos → aplicar adenosina'
      ],
      correct: 0,
      systematic: [
        'Espigas presentes: El generador dispara regularmente a ~70/min (descarta falla de salida/batería muerta total).',
        'Hallazgo crítico: Tras la 1ª captura inicial, las siguientes espigas caen sobre la línea isoeléctrica **SIN despolarizar al ventrículo ("espigas huérfanas")**.',
        'Ritmo subyacente: Escape ventricular intrínseco muy lento (~35 lpm) responsable de la hipotensión.',
        'Causas (mnemo "DIE"): **D**esplazamiento/fractura de cable, **I**squemia/IAM en punta de electrodo, **E**lectrolitos (**Hiperkalemia severa**, hipoxia, acidosis) o agotamiento del generador.'
      ],
      pearl: 'Diferencia rápida en disfunción de marcapasos: **Falla de captura** = HAY espiga pero NO hay QRS detrás; **Falla de salida (output)** = NO aparece ni siquiera la espiga (batería agotada, cable roto o sobresensado). En urgencia: **MCP transcutáneo + Gluconato de calcio si sospecha HiperK⁺** + Rx tórax (ver posición del cable!).',
      ucVsEunacom: 'Urgencias UC / ACLS: verificar siempre potasio sérico en gases venosos en toda falla de captura aguda (la hiperkalemia eleva bruscamente el umbral de estimulación miocárdica y es reversible con calcio/insulina!).',
      fichaCode: 'HOSP-65',
      ecg: {
        leads: [
          { lead: 'DII', rhythm: 'paced_fail' }
        ],
        overlays: [
          { leadIdx: 0, type: 'arrow', t: 0.25, y: 52, label: '1ª espiga SÍ captura', color: '#16a34a' },
          { leadIdx: 0, type: 'box', t: 1.04, dt: 1.85, y: 42, h: 120, label: 'Espigas SIN QRS = Falla de captura!', color: '#dc2626' },
          { leadIdx: 0, type: 'arrow', t: 2.38, y: 158, label: 'Escape lento propio', color: '#d97706', fromBottom: true }
        ]
      }
    },
    {
      id: 'ECG-34',
      modality: 'ecg',
      category: 'cardio_avanzado',
      extraCats: ['urgencias'],
      title: 'FA Preexcitada en WPW ("FBI": Fast, Broad, Irregular — ¡NO Frenar Nodo AV!)',
      ageTag: 'Adulto joven 28 años · Palpitaciones + Presíncope',
      vignette: 'Hombre de 28 años con antecedente de WPW ingresa sudoroso con palpitaciones rápidas >200 lpm y PA 92/58 mmHg. El trazado muestra una taquicardia irregular de QRS ancho cambiante:',
      question: '¿Qué fármacos están ESTRICTAMENTE PROHIBIDOS y cuál es el manejo de elección?',
      options: [
        'FA preexcitada (WPW) → PROHIBIDOS adenosina, verapamilo, diltiazem, digoxina, BB y amiodarona; realizar Cardioversión eléctrica sincronizada (o Procainamida EV si muy estable)',
        'FA con bloqueo de rama → administrar Verapamilo EV o Amiodarona en bolo rápido',
        'TSV paroxística → administrar Adenosina 6 mg → 12 mg en bolo rápido',
        'Flutter auricular → Digoxina EV de impregnación'
      ],
      correct: 0,
      systematic: [
        'Mnemo **FBI**: **F**ast (frecuencia ventricular extrema 180–260 lpm, RR mínimos <250 ms!), **B**road (QRS ancho por preexcitación), **I**rregular (RR irregularmente irregular por Fibrilación Auricular).',
        'Sello visual único: **Variabilidad de ancho y morfología latido a latido** (latidos de fusión según cuánto despolariza la vía accesoria vs el nodo AV).',
        'Peligro letal: Bloquear el nodo AV (adenosina, verapamilo, diltiazem, digoxina, BB, amiodarona) elimina la competencia nodal y desvía impulsos auriculares a >300/min directo por el haz de Kent → **Fibrilación Ventricular inmediata**!'
      ],
      pearl: 'Mide el intervalo RR más corto con el **Caliper**: en FA preexcitada un **RR mínimo <250 ms** indica período refractario ultracorto de la vía accesoria y riesgo inminente de muerte súbita → **Cardioversión eléctrica sincronizada** es la opción más segura en urgencias!',
      ucVsEunacom: 'ACLS / PALS / Cardiología UC: si el paciente está inestable (o ante cualquier duda en urgencia) → Cardioversión eléctrica sincronizada inmediata; si estrictamente estable → **Procainamida EV** (o Ibutilide). Tras revertir, ablación definitiva del haz accesorio.',
      fichaCode: 'HOSP-65',
      ecg: {
        leads: [
          { lead: 'DII', rhythm: 'wpw_afib' }
        ],
        overlays: [
          { leadIdx: 0, type: 'bracket', t1: 0.72, t2: 0.96, y: 186, label: 'RR <250 ms (riesgo FV!)', color: '#dc2626' },
          { leadIdx: 0, type: 'box', t: 1.56, dt: 1.32, y: 30, h: 138, label: 'Irregular + QRS ancho cambiante = FBI (WPW+FA)', color: '#d97706' }
        ]
      }
    },
    {
      id: 'ECG-35',
      modality: 'ecg',
      category: 'cardio_avanzado',
      title: 'Taquicardia Auricular Multifocal (TAM — ≥3 Ondas P Distintas en EPOC)',
      ageTag: 'Adulto 71 años · EPOC exacerbado + Hipoxemia',
      vignette: 'Paciente de 71 años con EPOC severo consulta por exacerbación con SatO₂ 85%, polipnea y taquicardia irregular a ~118 lpm. Se solicita ECG (DII) antes de indicar antiarrítmicos:',
      question: '¿Cómo se distingue de la Fibrilación Auricular y cuál es el pilar terapéutico correcto?',
      options: [
        'Taquicardia Auricular Multifocal (FC >100 lpm + ≥3 morfologías distintas de onda P + línea isoeléctrica) → tratar la hipoxemia/EPOC y reponer Mg²⁺/K⁺ (cardioversión eléctrica es INEFICAZ)',
        'Fibrilación Auricular clásica → cardioversión eléctrica sincronizada inmediata',
        'Flutter auricular atípico → amiodarona EV en infusión',
        'Taquicardia sinusal simple → propranolol no selectivo en dosis altas'
      ],
      correct: 0,
      systematic: [
        'Frecuencia y ritmo: Taquicardia **irregularmente irregular** (>100 lpm, aquí ~115–120 lpm).',
        'Actividad auricular (CLAVE vs FA): Se identifican **ondas P nítidas con ≥3 morfologías distintas** (picuda, plana/ancha, negativa/pequeña) e intervalos PR variables, separadas por **línea basal isoeléctrica** (sin ondas f caóticas).',
        'Asociación clínica clásica: **EPOC descompensado** (60% de casos), hipoxemia, hipertensión pulmonar, insuficiencia cardíaca o toxicidad por teofilina.'
      ],
      pearl: 'Trampa clásica EUNACOM de Medicina Interna: la TAM es causada por **automatismo aumentado multifocal** (no reentrada) → la **cardioversión eléctrica NO funciona**. El tratamiento es corregir la causa (O₂ controlado, broncodilatadores, **Sulfato de Magnesio + K⁺**); evitar betabloqueadores no selectivos en EPOC grave (preferir verapamilo o metoprolol si necesario).',
      ucVsEunacom: 'Medicina Interna UC / GES N° 38 EPOC: si la frecuencia es <100 lpm con ≥3 morfologías de P, se denomina **marcapasos auricular errante** (wandering atrial pacemaker).',
      fichaCode: 'HOSP-65',
      ecg: {
        leads: [
          { lead: 'DII', rhythm: 'mat' }
        ],
        overlays: [
          { leadIdx: 0, type: 'arrow', t: 0.20, y: 102, label: 'P1 (alta picuda)', color: '#dc2626' },
          { leadIdx: 0, type: 'arrow', t: 0.72, y: 122, label: 'P2 (plana/larga)', color: '#2563eb' },
          { leadIdx: 0, type: 'arrow', t: 1.32, y: 144, label: 'P3 (negativa)', color: '#d97706', fromBottom: true }
        ]
      }
    },
    {
      id: 'ECG-36',
      modality: 'ecg',
      category: 'cardio_avanzado',
      title: 'Bigeminismo Ventricular (Extrasístoles Ventriculares 1:1 + Pausa Compensatoria)',
      ageTag: 'Adulto 54 años · Palpitaciones "vuelco cardíaco"',
      vignette: 'Paciente de 54 años consulta por sensación recurrente de "latidos fuertes seguidos de pausa". Al tomar el pulso radial se percibe un pulso aparentemente lento/bigeminado. Tira de ritmo DII:',
      question: '¿Qué fenómeno electrocardiográfico muestra y por qué puede causar "pseudobradicardia" en el pulso periférico?',
      options: [
        'Bigeminismo ventricular (1 sinusal : 1 ESV prematura de QRS ancho sin P previa + pausa compensatoria completa) — la ESV muy precoz genera poco volumen eyectivo y no se palpa en el pulso radial',
        'Bloqueo AV 2:1 fijo — indicar marcapasos definitivo',
        'Fibrilación auricular lenta — iniciar digoxina',
        'Taquicardia ventricular monomorfa sostenida — desfibrilar'
      ],
      correct: 0,
      systematic: [
        'Patrón repetitivo: Cada latido sinusal normal es seguido inmediatamente por una **extrasístole ventricular (ESV)** prematura (patrón 1:1 = **bigeminismo**).',
        'Morfología ESV: Complejo **QRS ancho (>120 ms) y bizarro**, sin onda P precedente, con segmento ST-T **discordante** al QRS.',
        'Pausa post-extrasistólica: **Pausa compensatoria completa** (la distancia R-R que engloba la ESV equivale exactamente a 2 intervalos R-R sinusales; ¡compruébalo con el Caliper!).',
        'Semiología: Como la ESV contrae un ventrículo poco lleno, puede no producir onda de pulso radial → "déficit de pulso / pseudobradicardia".'
      ],
      pearl: 'Ante ESV frecuentes/bigeminismo en sala, revisar 4 gatillantes rápidos: (1) **K⁺ y Mg²⁺** (hipoK/hipoMg), (2) **Isquemia aguda**, (3) **Toxicidad digitálica / simpaticomiméticos**, (4) **Cardiopatía estructural** (ecocardiograma + Holter para cuantificar carga; >10–20% en 24 h puede inducir taquimiocardiopatía).',
      ucVsEunacom: 'Cardiología UC / Medicina Interna: NO usar antiarrítmicos clase IC (flecainida/propafenona) en pacientes con cardiopatía estructural o post-IAM (estudio CAST: aumentan mortalidad!).',
      fichaCode: 'HOSP-65',
      ecg: {
        leads: [
          { lead: 'DII', rhythm: 'bigeminy' }
        ],
        overlays: [
          { leadIdx: 0, type: 'box', t: 0.60, dt: 0.30, y: 26, h: 148, label: 'ESV prematura (QRS ancho sin P)', color: '#dc2626' },
          { leadIdx: 0, type: 'bracket', t1: 0.72, t2: 1.72, y: 186, label: 'Pausa compensatoria completa', color: '#2563eb' }
        ]
      }
    },
    {
      id: 'ECG-37',
      modality: 'ecg',
      category: 'trampa',
      extraCats: ['cardio_avanzado', 'urgencias'],
      title: 'Ritmo Idioventricular Acelerado (RIVA — Marcador de Reperfusión Post-IAM)',
      ageTag: 'Adulto 60 años · 15 min post-trombólisis por IAM SDST',
      vignette: 'Hombre de 60 años recibió tenecteplasa hace 15 minutos por un IAM anterior. Su dolor torácico desapareció por completo y está hemodinámicamente estable (PA 124/76 mmHg), pero en el monitor aparece este ritmo regular de QRS ancho a ~78 lpm:',
      question: '¿Cuál es el diagnóstico y la conducta correcta en este escenario?',
      options: [
        'Ritmo Idioventricular Acelerado (RIVA, 60–100 lpm) = marcador benigno de reperfusión coronaria exitosa → OBSERVAR sin antiarrítmicos ni cardioversión',
        'Taquicardia Ventricular sostenida → Lidocaína o Amiodarona en bolo inmediato',
        'Taquicardia Ventricular → Cardioversión eléctrica sincronizada 100 J urgente',
        'Fibrilación Ventricular fina → Desfibrilar 200 J'
      ],
      correct: 0,
      systematic: [
        'Ritmo: Regular de **QRS ancho (>140 ms)** con morfología ventricular y disociación AV.',
        'Frecuencia (CLAVE con el Caliper!): **~78 lpm** (rango definitorio de RIVA: **50–110 lpm**, más rápido que un escape ventricular <40 lpm, pero más lento que una TV >120 lpm!).',
        'Contexto: Paciente asintomático y estable tras reperfusión coronaria (trombólisis o ICP primaria); también puede verse en intoxicación digitálica o atletas.'
      ],
      pearl: 'Trampa clásica de UCC / Urgencias: el RIVA se ve "feo" en el monitor por el QRS ancho, pero es **autolimitado y benigno** (señal de que la arteria se abrió!). **NO administrar lidocaína ni amiodarona**: si el nodo sinusal está inhibido, suprimir el RIVA puede provocar **asistolia**.',
      ucVsEunacom: 'Urgencias UC / Guías IAM: la resolución del dolor + caída del ↑ST >50% + aparición de RIVA conforman los criterios clínicos clásicos de reperfusión exitosa post-fibrinólisis.',
      fichaCode: 'SP-02',
      ecg: {
        leads: [
          { lead: 'DII', rhythm: 'aivr' }
        ],
        overlays: [
          { leadIdx: 0, type: 'bracket', t1: 0.94, t2: 1.71, y: 186, label: 'RR 770 ms = 78 lpm (<110 lpm = RIVA)', color: '#16a34a' },
          { leadIdx: 0, type: 'box', t: 2.38, dt: 0.30, y: 36, h: 132, label: 'QRS ancho benigno (NO dar lidocaína)', color: '#2563eb' }
        ]
      }
    },
    {
      id: 'ECG-38',
      modality: 'ecg',
      category: 'cardio_avanzado',
      extraCats: ['urgencias'],
      title: 'TEP Agudo (Taquicardia Sinusal + Patrón S1Q3T3 + Inversión T V1–V3)',
      ageTag: 'Adulto 52 años · Postoperatorio traumatología + Disnea súbita',
      vignette: 'Mujer de 52 años al 5° día post-prótesis de rodilla inicia disnea brusca, dolor pleurítico y SatO₂ 88%, FC 122 lpm, PA 102/64 mmHg. ECG en DI, DIII y V2:',
      question: '¿Qué combinación electrocardiográfica sugiere sobrecarga aguda de ventrículo derecho por TEP?',
      options: [
        'Taquicardia sinusal + patrón S1Q3T3 (S profunda DI + Q y T negativa DIII) + inversión de T en V1–V3 → activar score Wells/Ginebra + AngioTAC de tórax y anticoagulación',
        'Bradicardia sinusal con ↑ST difuso → descartar TEP completamente',
        'Bloqueo AV completo aislado → marcapasos sin imágenes pulmonares',
        'Un ECG normal descarta tromboembolismo pulmonar agudo'
      ],
      correct: 0,
      systematic: [
        'Hallazgo MÁS frecuente en TEP: **Taquicardia sinusal** (~122 lpm).',
        'Patrón **S1Q3T3 (McGinn-White)**: Onda **S** profunda en DI + onda **Q** y onda **T invertida** en DIII (específico de sobrecarga aguda de VD, aunque baja sensibilidad ~15–20%).',
        'Sobrecarga VD precordial (V1–V3, ej. V2): **Inversión simétrica simultánea de ondas T** en precordiales derechas y cara inferior → marcador de hipertensión pulmonar aguda y peor pronóstico!',
        'Alerta: Un ECG completamente normal **NO descarta TEP**.'
      ],
      pearl: 'Perla de alto rendimiento en Urgencias/MI: la inversión simultánea de ondas T en **DIII + V1–V3** tiene altísima especificidad para **TEP agudo** (superando al clásico S1Q3T3 aislado) y ayuda a diferenciarlo del Síndrome de Wellens (donde DIII no se invierte así).',
      ucVsEunacom: 'Medicina Interna UC / ESC TEP: ante alta probabilidad clínica sin contraindicación, iniciar **anticoagulación parenteral inmediata** (HBPM/HNF) incluso mientras se espera el AngioTAC; si shock obstructivo → trombólisis sistémica (Alteplasa/Tenecteplasa).',
      fichaCode: 'HOSP-65',
      ecg: {
        leads: [
          { lead: 'DI (S1)', rhythm: 'sinus', rr: 0.49, pr: 0.14, qAmp: 0, rAmp: 0.72, sAmp: -0.68, stDur: 0.07, tAmp: 0.22, baseRatio: 0.52 },
          { lead: 'DIII (Q3T3)', rhythm: 'sinus', rr: 0.49, pr: 0.14, qAmp: -0.34, rAmp: 0.68, sAmp: -0.10, stDur: 0.07, tAmp: -0.36, baseRatio: 0.50 },
          { lead: 'V2 (Strain VD)', rhythm: 'sinus', rr: 0.49, pr: 0.14, qAmp: 0, rAmp: 0.44, sAmp: -0.65, stDur: 0.07, tAmp: -0.44, tSym: true, baseRatio: 0.48 }
        ],
        overlays: [
          { leadIdx: 0, type: 'arrow', t: 0.79, y: 112, label: 'S profunda en DI (S1)', color: '#2563eb', fromBottom: true },
          { leadIdx: 1, type: 'box', t: 0.70, dt: 0.26, y: 40, h: 86, label: 'Q3 + T3 negativa', color: '#dc2626' },
          { leadIdx: 2, type: 'arrow', t: 0.90, y: 102, label: 'T (-) V1–V3 = sobrecarga VD', color: '#d97706', fromBottom: true }
        ]
      }
    },
    {
      id: 'ECG-39',
      modality: 'ecg',
      category: 'cardio_avanzado',
      title: 'Hipertrofia Ventricular Izquierda (HVI — Sokolow-Lyon ≥35 mm + Strain)',
      ageTag: 'Adulto 65 años · HTA de larga data / Estenosis aórtica',
      vignette: 'Paciente de 65 años con hipertensión arterial mal controlada y soplo sistólico aórtico eyectivo. Asintomático en reposo. ECG en V1 y V5 (calibración estándar 10 mm/mV):',
      question: '¿Qué criterios de voltaje y repolarización identificas en este trazado?',
      options: [
        'HVI por Sokolow-Lyon (S V1 + R V5 ≥35 mm) + patrón de sobrecarga sistólica ("strain": ↓ST descendente + T invertida asimétrica en V5–V6)',
        'Síndrome de Wellens Tipo B — coronariografía emergente obligatoria sin comparar previos',
        'Hipertrofia ventricular derecha pura — R dominante en V1',
        'Bajo voltaje por taponamiento pericárdico'
      ],
      correct: 0,
      systematic: [
        'Criterio de **Sokolow-Lyon**: Amplitud de **S en V1 (~18 mm) + R en V5 (~22 mm) = 40 mm ≥ 35 mm** (positivo para HVI!).',
        'Otro criterio muy usado (**Cornell**): R en aVL + S en V3 >28 mm (hombre) o >20 mm (mujer).',
        'Patrón de **sobrecarga sistólica ("LV strain")** en V5–V6: Infradesnivel ST ligeramente descendente/convexo que continúa con una **onda T invertida ASIMÉTRICA** (descenso lento, retorno rápido).',
        'Conducta: Evaluar daño de órgano blanco hipertensivo y solicitar **ecocardiograma** (descartar estenosis aórtica o miocardiopatía hipertrófica!).'
      ],
      pearl: 'Contraste visual clave para no confundir **HVI con strain** vs **Isquemia aguda/Wellens**: en HVI strain hay voltajes enormes, las T invertidas son **asimétricas** y estables respecto a ECG previos, afectando V5–V6/I/aVL. Si el paciente tiene dolor torácico nuevo, igual requiere troponinas y ECG seriado!',
      ucVsEunacom: 'GES N° 21 HTA Primaria Chile / Medicina Interna UC: la HVI en ECG es marcador de daño de órgano blanco que clasifica automáticamente riesgo cardiovascular alto y orienta a IECA/ARA-II.',
      fichaCode: 'HOSP-65',
      ecg: {
        leads: [
          { lead: 'V1', rhythm: 'sinus', rr: 0.86, pr: 0.16, qAmp: 0, rAmp: 0.25, sAmp: -1.80, stElev: 0.08, stDur: 0.09, tAmp: 0.22, baseRatio: 0.34 },
          { lead: 'V5', rhythm: 'sinus', rr: 0.86, pr: 0.16, qAmp: -0.08, rAmp: 2.15, sAmp: -0.10, stElev: -0.16, stShape: 'strain', stDur: 0.09, tAmp: -0.44, baseRatio: 0.78 }
        ],
        overlays: [
          { leadIdx: 0, type: 'arrow', t: 1.18, y: 132, label: 'S V1 ≈ 18 mm', color: '#2563eb', fromBottom: true },
          { leadIdx: 1, type: 'arrow', t: 1.15, y: 26, label: 'R V5 ≈ 22 mm (S+R = 40 ≥35 mm)', color: '#dc2626' },
          { leadIdx: 1, type: 'box', t: 2.08, dt: 0.28, y: 92, h: 52, label: '↓ST + T (-) asimétrica ("strain")', color: '#d97706' }
        ]
      }
    },
    {
      id: 'ECG-40',
      modality: 'ecg',
      category: 'disionias',
      extraCats: ['cardio_avanzado'],
      title: 'Hipercalcemia Severa (QTc Corto <340 ms / Desaparición del Segmento ST)',
      ageTag: 'Adulto 67 años · Mieloma múltiple + Confusión + Poliuria',
      vignette: 'Paciente de 67 años con dolor óseo, constipación, poliuria y somnolencia. Calcio sérico total 14,6 mg/dL (calcio corregido elevado). Usa el Caliper para medir QT y RR en DII:',
      question: '¿Qué hallazgo electrocardiográfico produce la hipercalcemia y cuál es la primera medida terapéutica?',
      options: [
        'Acortamiento marcado del segmento ST y del QTc (<340 ms, onda T naciendo casi del QRS) → Hidratación agresiva con SF 0,9% EV (+ calcitonina / bisfosfonatos EV)',
        'Prolongación marcada del segmento ST isoeléctrico → Gluconato de calcio EV',
        'Onda U prominente con T plana → Cloruro de potasio EV',
        'Furosemida en bolo masivo SIN hidratar previamente'
      ],
      correct: 0,
      systematic: [
        'Segmento ST: Prácticamente **ausente / ultracorto** (la onda T despega casi inmediatamente desde el punto J).',
        'Intervalo QT / QTc (mídelo con el Caliper + botón QTc Bazett!): QT ≈ **280 ms** con RR ≈ **800 ms** → **QTc ≈ 313 ms (<340–350 ms)**.',
        'Contraste directo vs Hipocalcemia (`ECG-07`): HipoCa ESTIRA el ST; HiperCa BORRA/ACORTA el ST (en casos extremos puede aparecer incluso una pseudo-onda J / Osborn).',
        'Etiologías #1: Ambulatorio = Hiperparatiroidismo primario; Hospitalizado = Malignidad (PTHrP / metástasis osteolíticas / mieloma).'
      ],
      pearl: 'Trampa clásica EUNACOM de manejo de hipercalcemia severa: la medida #1 SIEMPRE es **expansión agresiva de volumen con SF 0,9%** (estos pacientes están muy deshidratados por diabetes insípida nefrogénica!). **NO dar furosemida** de rutina salvo sobrecarga de volumen demostrada.',
      ucVsEunacom: 'Medicina Interna UC / Endocrinología: hidratación SF 0,9% (200–300 mL/h según volemia) + **Calcitonina** (efecto rápido en 4–6 h, taquifilaxia a 48 h) + **Ácido Zoledrónico EV** (efecto sostenido a 2–4 días).',
      fichaCode: 'HOSP-12',
      ecg: {
        leads: [
          { lead: 'DII', rhythm: 'sinus', rr: 0.80, pr: 0.16, rAmp: 1.12, sAmp: -0.18, stDur: 0.008, tAmp: 0.34, tSigma: 0.032 }
        ],
        overlays: [
          { leadIdx: 0, type: 'bracket', t1: 1.06, t2: 1.33, y: 176, label: 'QT 270 ms (QTc ~302 ms = CORTO)', color: '#dc2626' },
          { leadIdx: 0, type: 'arrow', t: 1.18, y: 112, label: 'Sin segmento ST: T nace del QRS', color: '#2563eb' }
        ]
      }
    },
    {
      id: 'ECG-41',
      modality: 'ecg',
      category: 'disionias',
      extraCats: ['urgencias'],
      title: 'Hipotermia Severa (Onda J de Osborn + Bradicardia + Artefacto Temblor)',
      ageTag: 'Adulto 56 años · Exposición ambiental (T° central 29,5 °C)',
      vignette: 'Paciente encontrado en situación de calle en invierno con compromiso de conciencia, piel fría y temperatura esofágica de 29,5 °C. Monitor registra bradicardia ~44 lpm y trazado en V4:',
      question: '¿Qué onda característica se observa al final del QRS y qué precaución vital exige su reanimación?',
      options: [
        'Onda J de Osborn (deflexión positiva en "joroba" en punto J) + bradicardia + QT largo → recalentamiento activo y manipulación gentil (alta irritabilidad miocárdica / FV refractaria si <30 °C)',
        'IAM anterolateral SDST → activar trombólisis EV inmediata',
        'Síndrome de WPW → adenosina EV en bolo',
        'Bloqueo de rama derecha benigno → alta con abrigo'
      ],
      correct: 0,
      systematic: [
        'Frecuencia: **Bradicardia sinusal severa** (~44 lpm, RR ≈ 1,36 s).',
        'Hallazgo patognomónico: **Onda J de Osborn** (deflexión positiva en "joroba de camello" inmediatamente al final del QRS en el punto J, más prominente en precordiales laterales V3–V6 e inferiores).',
        'Otros hallazgos clásicos: Prolongación de PR, QRS y QTc + fino artefacto basal por escalofríos/temblor (si aún tiembla, suele desaparecer <30 °C).',
        'Correlación: La amplitud de la onda Osborn aumenta proporcionalmente al descenso de temperatura central (<32 °C) y desaparece al recalentar.'
      ],
      pearl: 'Regla de oro de Urgencias en hipotermia grave (<30 °C): **"Nadie está muerto hasta estar tibio y muerto"**. Manipular al paciente con extrema suavidad (movimientos bruscos gatillan FV!) y recordar que bajo 30 °C los fármacos vasoactivos/desfibrilaciones tienen baja eficacia hasta superar 30 °C.',
      ucVsEunacom: 'Urgencias UC / ACLS Hipotermia: si cae en FV con T° <30 °C, realizar 1 descarga (hasta 3 máx) y luego priorizar RCP continua + **recalentamiento activo interno** (fluidos tibios 40–42 °C, aire húmedo tibio, ECMO si disponible) antes de repetir fármacos.',
      fichaCode: 'HOSP-17',
      ecg: {
        leads: [
          { lead: 'V4', rhythm: 'sinus', rr: 1.36, pr: 0.21, rAmp: 1.18, sAmp: -0.10, qrsScale: 1.15, jWave: 0.56, stDur: 0.16, tAmp: 0.24, tSigma: 0.050, noiseAmp: 0.025 }
        ],
        overlays: [
          { leadIdx: 0, type: 'box', t: 1.72, dt: 0.14, y: 52, h: 98, label: 'Onda J de Osborn (joroba en J)', color: '#dc2626' },
          { leadIdx: 0, type: 'bracket', t1: 0.34, t2: 1.70, y: 186, label: 'Bradicardia ~44 lpm + QT largo', color: '#2563eb' }
        ]
      }
    },
    {
      id: 'ECG-42',
      modality: 'ecg',
      category: 'trampa',
      extraCats: ['cardio_avanzado'],
      title: 'Repolarización Precoz Benigna (Muesca Punto J — Trampa vs Pericarditis/IAM)',
      ageTag: 'Adulto joven 23 años · Deportista asintomático',
      vignette: 'Universitario de 23 años corredor de maratón se realiza ECG pre-competitivo (o consulta por dolor costal puntual reproducible a la palpación). Sin fiebre, sin frote, troponina normal. ECG en V4 y aVR:',
      question: '¿Qué características permiten reconocer la Repolarización Precoz Benigna y diferenciarla de Pericarditis Aguda o IAM?',
      options: [
        'Elevación cóncava del punto J con muesca/"anzuelo" en V2–V5 + T alta asimétrica + relación ST/T en V6 <0,25 + PR normal (sin ↓PR ni cambios en aVR)',
        'Supradesnivel convexo "en lápida" con infradesnivel recíproco → activar hemodinamia',
        'Depresión difusa del PR + elevación del PR en aVR → Pericarditis estadio I',
        'Patrón Brugada Tipo 1 → prohibir todo deporte inmediatamente'
      ],
      correct: 0,
      systematic: [
        'Frecuencia: Bradicardia sinusal fisiológica de deportista (~56 lpm).',
        'Punto J (V4): Elevación cóncava suave (1–2 mm) con **muesca característica ("J-point notching / anzuelo de pescar")** al descender la onda R.',
        'Onda T: Alta, concordante y asimétrica → **relación altura ST / altura T en V6 <0,25** (en pericarditis aguda suele ser **>0,25**!).',
        'Clave decisiva vs Pericarditis (`ECG-16`): Segmento **PR completamente isoeléctrico** (sin depresión PR en DII/V4 ni elevación PR en aVR) y sin evolución dinámica en ECG seriados.'
      ],
      pearl: 'Regla matemática práctica para diferenciar **Repolarización Precoz** vs **Pericarditis Aguda**: mide la elevación del ST y la altura de la T en **V6** → si **ST/T < 0,25** apoya Repolarización Precoz; si **ST/T > 0,25** (más depresión PR) apoya Pericarditis Aguda.',
      ucVsEunacom: 'Cardiología UC / Medicina Deportiva: la repolarización precoz anterolateral (V2–V5) en jóvenes sanos es una variante benigna muy frecuente; evitar falsas activaciones de código IAM usando clínica + ECG seriados + ausencia de imagen especular.',
      fichaCode: 'HOSP-65',
      ecg: {
        leads: [
          { lead: 'V4', rhythm: 'sinus', rr: 1.06, pr: 0.16, rAmp: 1.38, sAmp: -0.05, jWave: 0.24, stElev: 0.16, stShape: 'concave', stDur: 0.08, tAmp: 0.78, baseRatio: 0.72 },
          { lead: 'aVR', rhythm: 'sinus', rr: 1.06, pAmp: -0.14, pr: 0.16, qAmp: 0, rAmp: -0.88, sAmp: 0.08, stElev: 0, stDur: 0.09, tAmp: -0.24, baseRatio: 0.42 }
        ],
        overlays: [
          { leadIdx: 0, type: 'arrow', t: 1.37, y: 84, label: 'Muesca punto J + ↑ST cóncavo (ST/T <0,25)', color: '#16a34a' },
          { leadIdx: 1, type: 'box', t: 1.15, dt: 0.36, y: 38, h: 66, label: 'PR y ST normales en aVR (≠ Pericarditis)', color: '#2563eb' }
        ]
      }
    },

    // --------------------- +14 RX NUEVAS (RX-15..RX-28) ---------------------
    {
      id: 'RX-15',
      modality: 'rx',
      category: 'rx_abdomen',
      extraCats: ['urgencias'],
      title: 'Obstrucción Intestinal de Intestino Delgado (Pila de Monedas + Niveles)',
      ageTag: 'Adulto 58 años · Cirugía abdominal previa + Vómitos',
      vignette: 'Mujer de 58 años con antecedente de apendicectomía hace 10 años consulta por dolor abdominal cólico, vómitos biliosos repetidos, distensión abdominal y ausencia de eliminación de gases hace 24 horas. Rx de abdomen en bipedestación:',
      question: '¿Qué hallazgos confirman obstrucción de intestino delgado y cuál es la causa #1 en adultos operados?',
      options: [
        'Asas centrales dilatadas (>3 cm) con válvulas conniventes completas ("pila de monedas") + niveles hidroaéreos escalonados — causa #1: bridas/adherencias postoperatorias',
        'Haustras periféricas incompletas (>6 cm) — causa #1: cáncer de colon derecho',
        'Aire libre subdiafragmático — perforación gástrica',
        'Íleo biliar — único hallazgo siempre es neumobilia sin niveles'
      ],
      correct: 0,
      systematic: [
        'Localización y calibre: Asas **CENTRALES** dilatadas **>3 cm** (regla 3–6–9: delgado >3 cm, colon >6 cm, ciego >9 cm).',
        'Pliegues mucosos: **Válvulas conniventes** finas que cruzan **TODO el diámetro** del lumen ("pila de monedas" / resorte), a diferencia de las haustras colónicas (periféricas e incompletas).',
        'Bipedestación: Múltiples **niveles hidroaéreos escalonados** a distintas alturas dentro de una misma asa.',
        'Gas distal: Escaso o ausente en colon y ampolla rectal.'
      ],
      pearl: 'Causas #1 de obstrucción de intestino delgado en Chile/EUNACOM: **1° Bridas/adherencias** (si tiene cicatriz quirúrgica previa), **2° Hernias atascadas** (siempre examinar región inguinal y crural!), **3° Neoplasias**. Manejo inicial: Régimen cero + SNG descompresiva + hidratación/ELP + TAC con contraste para descartar estrangulación/asa cerrada.',
      ucVsEunacom: 'Cirugía UC / EUNACOM: si hay fiebre, taquicardia, leucocitosis, acidosis láctica o irritación peritoneal → **sospecha de estrangulación/isquemia** = cirugía de urgencia inmediata (no intentar manejo médico conservador!).',
      fichaCode: '',
      rx: { view: 'abdomen', kind: 'sbo', proj: 'RX ABDOMEN DE PIE' }
    },
    {
      id: 'RX-16',
      modality: 'rx',
      category: 'rx_abdomen',
      extraCats: ['urgencias'],
      title: 'Neumoperitoneo por Víscera Hueca Perforada (Aire Libre Subdiafragmático)',
      ageTag: 'Adulto 54 años · Uso crónico AINEs + Abdomen en tabla',
      vignette: 'Hombre de 54 años usuario crónico de ketoprofeno por lumbago consulta por dolor epigástrico súbito "en puñalada" hace 3 horas. Al examen: rigidez difusa ("abdomen en tabla") y pérdida de la matidez hepática. Rx de tórax en bipedestación:',
      question: '¿Qué hallazgo diagnóstico muestra la placa y cuál es la conducta definitiva inmediata?',
      options: [
        'Aire libre subdiafragmático bilateral en medialuna (neumoperitoneo, clásico por úlcera péptica perforada) → reanimación EV + IBP/ATB EV + cirugía de urgencia',
        'Cámara gástrica normal bilateral → alta con omeprazol oral',
        'Síndrome de Chilaiditi (interposición colónica con haustras) → conducta expectante en este paciente en tabla',
        'Esperar 24 horas para repetir radiografía antes de avisar a cirujano'
      ],
      correct: 0,
      systematic: [
        'Proyección ideal: **Rx de tórax PA en bipedestación** (tras 5–10 min de pie o sentado) — detecta hasta 1–2 mL de aire libre; si no puede pararse → decúbito lateral izquierdo con rayo horizontal!',
        'Hallazgo patognomónico: **Semiluna radiolúcida negra** inmediatamente debajo del hemidiafragma derecho (separándolo del borde superior del hígado) y también bajo el izquierdo.',
        'Trampa diferencial: En el **Signo de Chilaiditi** (colon interpuesto bajo diafragma derecho) se ven **haustras** dentro del gas y el paciente NO tiene peritonitis; aquí el aire es completamente liso y el abdomen está en tabla!'
      ],
      pearl: 'Signo semiológico clásico de correlación: **Signo de Jobert** (timpanismo sobre el área hepática por aire libre interpuesto) + **abdomen en tabla** + aire libre subdiafragmático = **perforación de víscera hueca** (causa #1: úlcera péptica perforada; también diverticulitis perforada, apendicitis, trauma).',
      ucVsEunacom: 'Cirugía UC / Urgencias: recordar que una Rx de tórax normal **NO descarta neumoperitoneo** (sensibilidad ~70–80%); si la sospecha clínica persiste en paciente estable → **TAC de abdomen y pelvis** (estándar de oro). En el paciente con aire libre evidente + peritonitis → pabellón directo!',
      fichaCode: '',
      rx: { view: 'abdomen', kind: 'pneumoperitoneum', proj: 'RX TÓRAX/ABD DE PIE' }
    },
    {
      id: 'RX-17',
      modality: 'rx',
      category: 'rx_abdomen',
      extraCats: ['urgencias'],
      title: 'Vólvulo de Sigmoides ("Signo del Grano de Café" / Asa en Omega)',
      ageTag: 'Adulto mayor 78 años · Constipación crónica + Gran distensión',
      vignette: 'Paciente de 78 años residente de hogar con constipación crónica consulta por distensión abdominal masiva asimétrica y ausencia de deposiciones ni gases hace 48 h. Afebril, hemodinámicamente estable, sin signos de peritonitis. Rx de abdomen simple:',
      question: '¿Qué signo radiológico identifica y cuál es el tratamiento inicial de elección en ausencia de isquemia o perforación?',
      options: [
        'Signo del "grano de café" (asa sigmoidea masivamente dilatada en U invertida apuntando a CSD) → descompresión endoscópica (sigmoidoscopía/colonoscopía flexible + sonda rectal) seguida de sigmoidectomía electiva',
        'Vólvulo de sigmoides sin peritonitis → laparotomía inmediata con colostomía de Hartmann como 1ª línea obligatoria',
        'Obstrucción de intestino delgado → solo laxantes osmóticos orales',
        'Fecaloma simple → enema evacuante de alta presión sin imágenes'
      ],
      correct: 0,
      systematic: [
        'Morfología clásica: Enorme asa colónica distendida en forma de **U invertida / "grano de café" / asa en omega**, carente de haustras.',
        'Eje anatómico: Nace desde la pelvis / fosa ilíaca izquierda y asciende apuntando hacia el **cuadrante superior derecho (CSD)** (sobrepasando incluso el colon transverso — "signo de la exposición norte").',
        'Pared central: Línea radiopaca densa vertical en el centro correspondiente a las dos paredes mediales del asa adosadas.',
        'Contraste clave: En **vólvulo de ciego**, el asa apunta hacia el cuadrante superior IZQUIERDO y suele requerir cirugía directa.'
      ],
      pearl: 'Algoritmo quirúrgico EUNACOM de oro para Vólvulo de Sigmoides: (1) **¿Signos de alarma (fiebre, leucocitosis, peritonitis, neumoperitoneo, shock o mucosa necrótica en endoscopía)?** → **Cirugía de urgencia** (resección + Hartmann). (2) **¿Estable y SIN signos de isquemia/peritonitis?** → **Descompresión endoscópica urgente** (éxito >80%) + programar **sigmoidectomía semielectiva** en la misma hospitalización (recurrencia >50–60% si no se opera!).',
      ucVsEunacom: 'Cirugía Digestiva UC / EUNACOM: en Chile (norte/altiplano y adultos mayores) considerar también megacolon chagásico o dolicocolon como terreno predisponente del vólvulo de sigmoides.',
      fichaCode: '',
      rx: { view: 'abdomen', kind: 'sigmoid_volvulus', proj: 'RX ABDOMEN SUPINO' }
    },
    {
      id: 'RX-18',
      modality: 'rx',
      category: 'rx_abdomen',
      extraCats: ['pediatria'],
      title: 'Atresia Duodenal Neonatal ("Signo de la Doble Burbuja")',
      ageTag: 'Recién nacido 18 horas · Polihidroamnios + Vómitos biliosos',
      vignette: 'Recién nacido de término con antecedente antenatal de polihidroamnios y fenotipo de Trisomía 21 presenta vómitos biliosos desde las primeras horas de vida, sin distensión abdominal generalizada. Rx toracoabdominal:',
      question: '¿Qué hallazgo radiológico es diagnóstico y qué asociación genética y estudio preoperatorio son obligatorios?',
      options: [
        'Signo de la "Doble Burbuja" (estómago + bulbo duodenal dilatados) SIN gas distal → Atresia duodenal (30% Síndrome de Down); régimen 0, SNG, hidratación, ecocardiograma y cirugía de Kimura',
        'Estenosis hipertrófica del píloro → vómitos biliosos en el día 1 de vida',
        'Malrotación con vólvulo de intestino medio descartada por completo sin necesidad de evaluar clínica',
        'Íleo meconial → enema con contraste como única medida'
      ],
      correct: 0,
      systematic: [
        'Hallazgo patognomónico: **Dos grandes burbujas aéreas** en abdomen superior: izquierda = estómago dilatado, derecha = primera porción/bulbo duodenal dilatado (**"Signo de la Doble Burbuja"**).',
        'Abdomen distal: **AUSENCIA ABSOLUTA DE GAS DISTAL** (confirma obstrucción duodenal completa = atresia duodenal; si hubiera algo de gas distal, obligaría a descartar de inmediato **malrotación con vólvulo de intestino medio** o estenosis/páncreas anular!).',
        'Clínica: Vómitos habitualmente **biliosos** (~80% post-ampulares) en las primeras 24 h de vida, con abdomen excavado/plano.',
        'Asociación clave: **~30% tienen Síndrome de Down (Trisomía 21)** → buscar siempre cardiopatía congénita antes de pabellón.'
      ],
      pearl: 'Diferencia clave en pediatría: **Atresia duodenal** = día 1 de vida, vómitos **biliosos**, doble burbuja SIN gas distal; **Estenosis hipertrófica del píloro** = 3–6 semanas de vida, vómitos **NO biliosos** en proyectil + alcalosis metabólica hipoclorémica hipokalémica + burbuja única gástrica (dx con ecografía pilórica).',
      ucVsEunacom: 'Tapia 4ª Ed. / Cirugía Pediátrica UC: la atresia duodenal NO es una emergencia quirúrgica de minuto cero (a diferencia del vólvulo intestinal!): primero estabilizar volumen/ELP, descomprimir con SNG y hacer ecocardiograma; luego **duodenoduodenostomía en diamante (Kimura)**.',
      fichaCode: 'NEO-28',
      rx: { view: 'abdomen', kind: 'duodenal_atresia', proj: 'RX TORACOABDOMINAL AP · RN' }
    },
    {
      id: 'RX-19',
      modality: 'rx',
      category: 'rx_abdomen',
      extraCats: ['pediatria', 'urgencias'],
      title: 'Enterocolitis Necrotizante (ECN Bell II — Neumatosis + Gas Portal)',
      ageTag: 'RNPT 29 semanas · 12 días de vida + Distensión + Hematoquezia',
      vignette: 'Recién nacido pretérmino de 29 semanas alimentado con fórmula presenta al día 12 intolerancia alimentaria, residuos biliosos, distensión abdominal eritematosa, hematoquezia y apneas. Rx de abdomen AP:',
      question: '¿Qué hallazgos confirman ECN definida (Bell IIb) y qué signo radiológico obligaría a cirugía de urgencia absoluta?',
      options: [
        'Neumatosis intestinal intramural + gas venoso portal (Bell IIb) → régimen 0, SNG, ATB EV amplio espectro y Rx seriadas c/6–8 h; indicación quirúrgica absoluta = Neumoperitoneo (Bell IIIb)',
        'Distensión gaseosa inespecífica benigna → continuar lactancia y observar',
        'Atresia duodenal → cirugía diferida sin antibióticos',
        'Solo la presencia de gas venoso portal descarta manejo médico y obliga a operar siempre en minutos'
      ],
      correct: 0,
      systematic: [
        'Hallazgo patognomónico (Bell IIa): **Neumatosis intestinal** — burbujas o líneas radiolúcidas en "doble riel" dentro de la pared de las asas intestinales (gas submucoso/subseroso producido por bacterias).',
        'Hallazgo de gravedad (Bell IIb): **Gas venoso portal** — finas líneas radiolúcidas ramificadas proyectadas hacia la **periferia de la sombra hepática** (diferenciar de neumobilia, que es central!).',
        'Asa fija: Asas dilatadas que no cambian de posición en placas seriadas (alerta necrosis transmural).',
        'Indicación quirúrgica absoluta (Bell IIIb): **Neumoperitoneo** (perforación intestinal — buscar también con Rx en decúbito lateral izquierdo o rayo horizontal!).'
      ],
      pearl: 'Regla neonatal de oro (Tapia / Bell): el mayor factor protector contra ECN en prematuros es la **leche materna exclusiva** (y evitar fórmulas hiperosmolares). Ante sospecha de ECN: suspender alimentación de inmediato (**régimen 0**), SNG descompresiva, soporte hemodinámico/plaquetas, **ATB EV** (Ampicilina + Gentamicina + Metronidazol en Bell IIb/III) y **Rx seriadas c/6–8 horas**.',
      ucVsEunacom: 'Tapia 4ª Ed. / UC Neonatología: recordar la diferencia radiológica entre **gas venoso portal** (flujo centrífugo → llega hasta la **periferia** del hígado, <2 cm de la cápsula) vs **neumobilia** (flujo biliar centrípeto → se concentra en el hilio hepático central).',
      fichaCode: 'NEO-28',
      rx: { view: 'abdomen', kind: 'nec', proj: 'RX ABDOMEN AP · RNPT' }
    },
    {
      id: 'RX-20',
      modality: 'rx',
      category: 'rx_torax_mi',
      title: 'Tuberculosis Pulmonar Cavitada (Lóbulo Superior Derecho)',
      ageTag: 'Adulto 42 años · Tos >2 semanas + Hemoptisis + Baja de peso',
      vignette: 'Paciente de 42 años consulta por tos productiva de 4 semanas, sudoración nocturna, baja de 6 kg y estrías de sangre en el esputo. Rx de tórax PA:',
      question: '¿Cuál es el hallazgo clásico de TB post-primaria y la primera conducta diagnóstica y de bioseguridad según PROCET MINSAL?',
      options: [
        'Infiltrado fibronodular apical con caverna de paredes gruesas en LSD → Aislamiento respiratorio AÉREO (N95) + GeneXpert MTB/RIF y baciloscopía/cultivo de esputo + tratamiento gratuito universal PROCET',
        'Aislamiento solo por gotitas + Amoxicilina-Clavulánico empírica por 7 días',
        'Esperar resultado del cultivo de Koch (4–8 semanas) antes de aislar al paciente',
        'Tratar solo con Isoniazida monoterapia por 6 meses'
      ],
      correct: 0,
      systematic: [
        'Localización clásica (TB de reactivación / post-primaria): Segmentos **apicales y posteriores de lóbulos superiores** (alta tensión de O₂ favorece multiplicación de *M. tuberculosis*) y segmento superior de lóbulos inferiores.',
        'Hallazgo clave: **Caverna de paredes gruesas** rodeada de infiltrado fibronodular y nódulos satélites → implica altísima carga bacilar y máxima contagiosidad!',
        'Bioseguridad inmediata: **Precaución AÉREA** (habitación individual/presión negativa + respirador N95 para el personal + mascarilla quirúrgica al paciente).',
        'Estudio en Chile (PROCET): **Biología molecular rápida (GeneXpert MTB/RIF)** (detecta TB y resistencia a Rifampicina en ~2 horas!) + baciloscopía + cultivo + **test de VIH obligatorio**.'
      ],
      pearl: 'Norma PROCET MINSAL Chile: toda persona con **tos y expectoración ≥2 semanas (sintomático respiratorio)** debe estudiarse para TB. El diagnóstico y tratamiento (**HRZE 2 meses + HR 4 meses**, supervisado directamente) es **100% gratuito** independiente de previsión (FONASA/ISAPRE/migrantes) y es **ENO de notificación diaria**.',
      ucVsEunacom: 'MINSAL PROCET / Medicina Interna UC: la TB cavitada es mucho más contagiosa que la TB primaria ganglionar; recordar también solicitar estudio de contactos (PPD/IGRA + Rx tórax) y VIH a todo caso confirmado.',
      fichaCode: 'HOSP-03',
      rx: { view: 'thorax_ext', kind: 'tb_cavity', volume: 'normal', proj: 'RX TÓRAX PA · ADULTO' }
    },
    {
      id: 'RX-21',
      modality: 'rx',
      category: 'rx_torax_mi',
      title: 'Atelectasia Lobar Superior Derecha + Masa Hiliar ("Signo de la S de Golden")',
      ageTag: 'Adulto 64 años · Fumador 45 paq-año + Baja de peso',
      vignette: 'Hombre de 64 años tabáquico severo consulta por tos persistente, disnea progresiva y baja de peso de 8 kg en 3 meses. Rx de tórax PA:',
      question: '¿Qué representa la curva en "S invertida" del borde inferior de esta opacidad y cuál es el estudio obligado?',
      options: [
        'Signo de la "S de Golden": atelectasia del LSD (cisura menor elevada cóncava lateral) causada por masa hiliar central convexa (sospecha cáncer broncogénico) → TAC tórax c/c + fibrobroncoscopía con biopsia',
        'Neumonía lobar simple en resolución → dar Amoxicilina y repetir Rx en 6 meses',
        'Derrame pleural libre derecho → pleurocentesis evacuadora',
        'Timo hiperplásico benigno → observar'
      ],
      correct: 0,
      systematic: [
        'Pérdida de volumen (Atelectasia LSD): Opacidad densa apical derecha con **elevación marcada de la cisura menor** y **tracción IPSILATERAL de la tráquea** hacia la derecha!',
        'Signo de la **S de Golden (S invertida)**: El segmento lateral de la cisura elevada es **cóncavo hacia abajo** (colapso lobar), mientras el segmento medial es **convexo hacia abajo** porque lo abomba una **masa hiliar central**.',
        'Significado oncológico: Altísima sospecha de **carcinoma broncogénico central** obstruyendo el bronquio lobar superior derecho.',
        'Conducta: **TAC de tórax con contraste** (etapificación) + **fibrobroncoscopía** para biopsia histológica.'
      ],
      pearl: 'Contraste de oro para examen: en una **neumonía lobar** el volumen está conservado y la cisura menor es recta o abombada hacia abajo; en **atelectasia lobar** la cisura se **eleva** y la tráquea se **tracciona hacia el MISMO lado**. Si además hay abombamiento hiliar medial formando una **"S invertida"** = **Signo de la S de Golden** (cáncer pulmonar hasta demostrar lo contrario!).',
      ucVsEunacom: 'GES N° 85 Cáncer de Pulmón ≥15 años Chile / Medicina Interna UC: ante sospecha fundada de cáncer pulmonar activar notificación/sospecha GES para confirmación histológica y etapificación oportuna.',
      fichaCode: '',
      rx: { view: 'thorax_ext', kind: 'golden_s', volume: 'normal', mediastinumShift: -14, proj: 'RX TÓRAX PA · ADULTO' }
    },
    {
      id: 'RX-22',
      modality: 'rx',
      category: 'rx_torax_mi',
      extraCats: ['urgencias'],
      title: 'Ensanchamiento Mediastínico >8 cm + Casquete Apical (Disección / Ruptura Aórtica)',
      ageTag: 'Adulto 63 años · Dolor torácico desgarrante a dorso / Trauma alta energía',
      vignette: 'Hombre de 63 años hipertenso severo ingresa por dolor torácico brusco máximo desde el inicio, desgarrante, irradiado a región interescapular. PA brazo derecho 188/104 mmHg, brazo izquierdo 144/82 mmHg. Rx tórax:',
      question: '¿Qué hallazgos radiológicos elevan al máximo la sospecha de Síndrome Aórtico Agudo y cuál es el examen y terapia inicial inmediata?',
      options: [
        'Ensanchamiento mediastínico >8 cm + casquete apical izquierdo + desviación traqueal derecha → Labetalol/Esmolol EV (meta FC <60 lpm primero, luego PAS 100–120) + AngioTAC de aorta urgente',
        'Administrar Nitroprusiato de sodio EV solo SIN betabloqueador previo para bajar rápido la PA',
        'Iniciar trombólisis EV inmediata por sospecha de IAM',
        'Una Rx de tórax normal descarta por completo disección aórtica aguda'
      ],
      correct: 0,
      systematic: [
        'Mediastino superior: **Ensanchamiento >8 cm** en proyección PA (o >25% del ancho torácico) con borramiento/contorno anormal del botón aórtico.',
        'Signo del calcio: Desplazamiento interno (>5–10 mm) de la calcificación intimal respecto al borde externo aórtico.',
        'Casquete apical izquierdo (**apical cap**): Opacidad en cúpula sobre el ápice pulmonar izquierdo por sangre extrapleural/hemomediastino.',
        'Efecto de masa: Desviación de la tráquea y esófago/SNG hacia la derecha.'
      ],
      pearl: 'Regla farmacológica INQUEBRANTABLE en disección aórtica (EUNACOM/UC): controlar **PRIMERO la Frecuencia Cardíaca (<60 lpm)** con **Betabloqueador EV (Labetalol o Esmolol)** y **DESPUÉS la Presión Arterial (PAS 100–120 mmHg)** + analgesia (morfina/fentanilo). Jamás dar vasodilatadores puros primero (la taquicardia refleja aumenta el estrés de cizallamiento dP/dt y rompe la aorta!).',
      ucVsEunacom: 'Urgencias UC / ATLS 10ª Ed.: Stanford **Tipo A** (compromete aorta ascendente) = **emergencia quirúrgica absoluta**; Stanford **Tipo B** no complicada = manejo médico intensivo (o TEVAR si complicada). Una Rx normal NO descarta disección (~15–20% normales) → **AngioTAC** (o ETE si inestable)!',
      fichaCode: 'HOSP-23',
      rx: { view: 'thorax_ext', kind: 'aortic_dissection', volume: 'normal', mediastinumShift: -10, proj: 'RX TÓRAX AP · URGENCIA' }
    },
    {
      id: 'RX-23',
      modality: 'rx',
      category: 'rx_torax_mi',
      extraCats: ['urgencias'],
      title: 'Neumomediastino + Signo del Diafragma Continuo (Descartar Boerhaave)',
      ageTag: 'Adulto 48 años · Vómitos violentos + Dolor retroesternal + Enfisema cervical',
      vignette: 'Hombre de 48 años consulta tras varios episodios de vómitos incoercibles seguidos de dolor retroesternal súbito intenso, disnea y crepitación palpable en el cuello (signo de Hamman positivo a la auscultación). Rx de tórax:',
      question: '¿Qué signos radiológicos confirman el neumomediastino y qué emergencia vital se debe descartar en este contexto?',
      options: [
        'Bandas aéreas paramediastínicas + Signo del diafragma continuo + enfisema subcutáneo cervical → descartar Síndrome de Boerhaave (ruptura esofágica) con régimen 0, ATB EV y TAC con contraste hidrosoluble',
        'Neumoperitoneo simple → dar de alta tras observar 2 horas',
        'Pericarditis viral benigna → Ibuprofeno VO',
        'Neumotórax bilateral espontáneo primario → esperar sin antibióticos'
      ],
      correct: 0,
      systematic: [
        'Contornos cardíacos y mediastínicos: Finas **bandas radiolúcidas** bordeando la silueta cardíaca izquierda y el botón aórtico que despegan la pleura mediastínica.',
        '**Signo del Diafragma Continuo**: Banda aérea oscura bajo el corazón que permite ver la cúpula diafragmática **de lado a lado sin interrupción**.',
        'Cuello: **Enfisema subcutáneo cervical** (estrías radiolúcidas disecando planos musculares del cuello).',
        'Tríada de Mackler (Síndrome de Boerhaave): **Vómitos + Dolor torácico intenso + Enfisema subcutáneo** (frecuentemente acompañado de derrame pleural izquierdo!).'
      ],
      pearl: 'Diferencia clínica crucial: el **neumomediastino espontáneo benigno** (asma, maniobra de Valsalva en joven) es autolimitado y solo requiere observación/analgesia; PERO tras **vómitos violentos o instrumentación endoscópica** + fiebre/dolor severo/derrame pleural → **Síndrome de Boerhaave (perforación esofágica transmural)** con altísima mortalidad por mediastinitis!',
      ucVsEunacom: 'Cirugía / Urgencias UC: en sospecha de Boerhaave usar **contraste hidrosoluble (Gastrografin)** (NUNCA bario, produce mediastinitis química severa!) en esofagograma/TAC + régimen cero + ATB amplio espectro (cubrir anaerobios/flora oral) + cirugía/endoscopía precoz (<24 h).',
      fichaCode: 'HOSP-23',
      rx: { view: 'thorax_ext', kind: 'pneumomediastinum', volume: 'normal', proj: 'RX TÓRAX PA · URGENCIA' }
    },
    {
      id: 'RX-24',
      modality: 'rx',
      category: 'rx_torax_mi',
      extraCats: ['urgencias'],
      title: 'Derrame Pleural Masivo ("Hemitórax Blanco" que Empuja el Mediastino)',
      ageTag: 'Adulto 69 años · Disnea progresiva + Matidez izquierda total',
      vignette: 'Mujer de 69 años con antecedente de cáncer de mama consulta por disnea progresiva de reposo, abolición completa del murmullo pulmonar y matidez hídrica en todo el hemitórax izquierdo. Rx de tórax PA:',
      question: '¿Cómo se distingue este "hemitórax blanco" de una atelectasia pulmonar total y cuál es el límite seguro de drenaje en una sola toracocentesis?',
      options: [
        'Derrame pleural masivo (EMPUJA tráquea y mediastino hacia contralateral, derecha) → drenar lentamente con límite de 1,0–1,5 L (o suspender si tos/dolor torácico) para prevenir Edema Pulmonar por Reexpansión',
        'Atelectasia masiva izquierda (empuja el mediastino hacia el lado opuesto) → broncoscopía',
        'Derrame pleural masivo → evacuar los 3,5 litros de una sola vez a máxima succión para alivio rápido',
        'Neumonectomía previa → desplazamiento contralateral del mediastino'
      ],
      correct: 0,
      systematic: [
        'Hemitórax izquierdo: **Opacificación completa homogénea ("pulmón blanco")** desde base hasta vértice.',
        'Posición del mediastino y tráquea (CLAVE ABSOLUTA): **EMPUJADOS hacia el lado CONTRALATERAL (derecha)** → confirma proceso ocupante de espacio (**derrame pleural masivo** o gran masa).',
        'Contraste directo de "Hemitórax Blanco": (1) Empuja al lado sano = **Derrame masivo**; (2) Tira hacia el mismo lado = **Atelectasia total** o neumonectomía; (3) Mediastino central = Consolidación masiva / derrame + atelectasia / mesotelioma.'
      ],
      pearl: 'Regla de seguridad procedimental (EUNACOM / Medicina Interna UC): en una toracocentesis evacuadora de derrame crónico masivo, **NO extraer más de 1.000–1.500 mL** de una vez (y detener de inmediato si el paciente refiere opresión torácica o tos incoercible) por riesgo de **Edema Pulmonar Ex-Vacuo (por reexpansión)**, que puede ser fatal!',
      ucVsEunacom: 'Medicina Interna UC / BTS Pleural: estudiar siempre líquido con **Criterios de Light** (proteínas pl/s >0,5; LDH pl/s >0,6; LDH pl >2/3 LSN sérico = exudado) + citología neoplásica + ADA (alto valor en Chile para TB pleural, corte >40 U/L!).',
      fichaCode: 'HOSP-71',
      rx: { view: 'thorax_ext', kind: 'massive_effusion', volume: 'normal', mediastinumShift: -20, proj: 'RX TÓRAX PA · ADULTO' }
    },
    {
      id: 'RX-25',
      modality: 'rx',
      category: 'rx_torax_mi',
      extraCats: ['trampa'],
      title: 'EPOC Enfisematoso Severo + Bula Apical Gigante (Trampa vs Neumotórax)',
      ageTag: 'Adulto 66 años · Fumador 50 paq-año + Disnea crónica',
      vignette: 'Hombre de 66 años con EPOC GOLD D (50 paq-año) acude por aumento moderado de su disnea habitual, hemodinámicamente estable (SatO₂ 90% basal). En el ápice derecho destaca una gran zona hiperclara avascular:',
      question: '¿Cuál es la trampa diagnóstica más peligrosa en esta placa antes de decidir instalar un tubo pleural?',
      options: [
        'Bula enfisematosa gigante con pared curva fina en EPOC hiperinsuflado — NO puncionar a ciegas creyendo que es neumotórax (confirmar primero con TAC de tórax si el paciente está estable!)',
        'Neumotórax a tensión agudo — insertar inmediatamente tubo pleural grueso en el ápice derecho',
        'Derrame pleural encapsulado — realizar toracocentesis apical',
        'Edema pulmonar cardiogénico — iniciar furosemida en bolo'
      ],
      correct: 0,
      systematic: [
        'Signos de EPOC / Hiperinsuflación crónica: **>10 arcos costales posteriores**, hemidiafragmas muy descendidos y planos, silueta cardíaca estrecha y vertical (**"corazón en gota"**) e hiperlucidez pulmonar difusa.',
        'Ápice derecho (TRAMPA): Gran área negra sin trama delimitada inferiormente por una **pared curva fina cóncava hacia arriba** (propia de una **bula gigante**), a diferencia del borde visceral convexo paralelo a la pared torácica de un neumotórax!',
        'Riesgo iatrogénico mortal: Insertar un tubo pleural dentro de una bula crea una **fístula broncopleural masiva intratable** y neumotórax a tensión real.'
      ],
      pearl: 'Regla de oro de Urgencias en pacientes con EPOC severo estable: **si dudas entre bula gigante vs neumotórax localizado, pide un TAC de tórax antes de invadir la pleura** (y compara con radiografías previas del paciente!).',
      ucVsEunacom: 'GES N° 38 EPOC Chile / Medicina Interna UC: en exacerbación de EPOC titular O₂ a meta **SatO₂ 88–92%** (evitar hiperoxia que empeora hipercapnia por efecto Haldane y pérdida de vasoconstricción hipóxica) + broncodilatadores + corticoides sistémicos 5 días + VMNI si acidosis respiratoria pH <7,35.',
      fichaCode: 'HOSP-23',
      rx: { view: 'thorax_ext', kind: 'copd_bulla', volume: 'hyper', heartScale: 0.78, proj: 'RX TÓRAX PA · EPOC' }
    },
    {
      id: 'RX-26',
      modality: 'rx',
      category: 'rx_torax_mi',
      extraCats: ['urgencias'],
      title: 'SDRA / Edema Pulmonar No Cardiogénico (Corazón Normal — Contraste vs EPA)',
      ageTag: 'Adulto 46 años · Sepsis abdominal + PaO₂/FiO₂ 110 mmHg (UCI)',
      vignette: 'Paciente de 46 años intubado por shock séptico de foco abdominal desarrolla hipoxemia refractaria (PaO₂/FiO₂ = 110 con PEEP 10 cmH₂O) en <48 horas. Ecocardiograma muestra función ventricular normal sin sobrecarga de cavidades. Rx de tórax portátil:',
      question: '¿Qué hallazgos radiológicos ayudan a diferenciar el SDRA del Edema Pulmonar Cardiogénico (EPA) y cuál es la ventilación probada para reducir mortalidad?',
      options: [
        'Infiltrados alveolares bilaterales difusos que alcanzan la periferia con silueta cardíaca NORMAL (ICT <0,50) y ausencia de líneas B de Kerley → Ventilación protectora (Vt 6 mL/kg peso ideal, Pplat <30 cmH₂O, PEEP adecuado + prono si PaFi <150)',
        'Cardiomegalia severa con líneas B de Kerley → ventilar con volúmenes altos de 12 mL/kg para reclutar alvéolos',
        'Neumonía lobar focal derecha → extubar precozmente',
        'Derrame pleural bilateral masivo → solo diuréticos de asa en dosis altas'
      ],
      correct: 0,
      systematic: [
        'Distribución alveolar: Opacidades alveolares bilaterales difusas y parcheadas que **alcanzan la periferia pulmonar** con broncogramas aéreos (no limitadas a "alas de mariposa" perihiliares).',
        'Silueta cardíaca (CLAVE vs `RX-08` EPA cardiogénico): **Tamaño cardíaco NORMAL (ICT <0,50)**, pedículo vascular normal, sin cefalización vascular ni líneas B de Kerley.',
        'Dispositivos: Tubo endotraqueal (TET) bien posicionado 3–4 cm sobre la carina.',
        'Criterios de Berlín SDRA: Inicio ≤7 días + opacidades bilaterales + no explicado totalmente por falla cardíaca/sobrecarga + PaO₂/FiO₂ ≤300 con PEEP ≥5 (leve 200–300, moderado 100–200, severo <100).'
      ],
      pearl: 'Dos intervenciones con mayor evidencia de **reducción de mortalidad en SDRA** (ARDSNet / PROSEVA): (1) **Ventilación protectora** con **Vt 6 mL/kg de peso predicho** (calculado por talla, NO peso real!) + presión meseta **<30 cmH₂O** + driving pressure <15 cmH₂O; (2) **Decúbito prono precoz ≥16 h/día** si PaO₂/FiO₂ <150 mmHg.',
      ucVsEunacom: 'UCI / Medicina Interna UC: comparar mentalmente `RX-08` (EPA cardiogénico: cardiomegalia + alas de mariposa + Kerley B + derrames) con `RX-26` (SDRA: corazón normal + infiltrados difusos periféricos + broncograma).',
      fichaCode: 'HOSP-18',
      rx: { view: 'thorax_ext', kind: 'ards', volume: 'normal', heartScale: 0.92, proj: 'RX TÓRAX AP · UCI' }
    },
    {
      id: 'RX-27',
      modality: 'rx',
      category: 'via_aerea_orl',
      extraCats: ['urgencias', 'pediatria'],
      title: 'Epiglotitis Aguda en Rx Lateral de Cuello ("Signo del Pulgar")',
      ageTag: 'Preescolar 4 años no vacunado / Adulto · Posición en trípode + Sialorrea',
      vignette: 'Niño de 4 años sin vacunas al día (o adulto con odinofagia fulminante) consulta por fiebre 39,8 °C de inicio brusco hace 6 horas, aspecto tóxico, voz apagada "en papa caliente", sialorrea profusa y postura sentada inclinado hacia adelante con mentón extendido (trípode). Rx lateral docente:',
      question: '¿Qué hallazgo muestra esta radiografía lateral y cuál es la REGLA DE SEGURIDAD absoluta frente a la sospecha clínica?',
      options: [
        'Signo del "Pulgar" (epiglotis globosa edematosa y repliegues aritenoepiglóticos engrosados) — NO acostar, NO examinar faringe con bajalenguas, NO agitar ni retrasar intubación controlada en pabellón',
        'Signo del Campanario subglótico → tomar cultivo faríngeo inmediato con tórula y bajalenguas antes de dar antibióticos',
        'Enviar a radiología en decúbito supino a todo niño en posición de trípode para confirmar antes de avisar a anestesia',
        'Administrar solo salbutamol nebulizado y dar de alta si satura 95%'
      ],
      correct: 0,
      systematic: [
        'Proyección: Radiografía lateral de tejidos blandos de cuello (SOLO ilustrativa/docente — ¡nunca retrasar el control de la vía aérea en paciente inestable!).',
        'Signo patognomónico: **Signo del Pulgar (Thumb sign)** — la epiglotis normalmente fina como un meñique se engruesa y redondea adoptando forma de pulgar adulto, obliterando la vallécula.',
        'Hallazgos asociados: Engrosamiento marcado de los repliegues aritenoepiglóticos y distensión aérea de la hipofaringe.',
        'Clínica clásica ("4D"): **D**isfagia, **D**rooling (sialorrea), **D**istrés, **D**isfonía (sin tos perruna!) + fiebre alta y aspecto tóxico.'
      ],
      pearl: 'Contraste clásico EUNACOM **Epiglotitis vs Crup (`RX-07`)**: Crup = lactante 6m–3a, inicio gradual viral, tos perruna, sin sialorrea, **Rx AP = Campanario**; Epiglotitis = inicio fulminante bacteriano (*H. influenzae* b en no vacunados; *S. pyogenes/aureus/pneumoniae* en vacunados y adultos), **sialorrea + posición en trípode + aspecto tóxico**, **Rx Lateral = Signo del Pulgar**.',
      ucVsEunacom: 'Pediatría / ORL UC (HOSP-16): mantener al niño calmado en brazos de sus padres con O₂ sin forzar mascarilla, activar equipo de vía aérea difícil (Anestesia + ORL) para **intubación en pabellón**, e iniciar **Ceftriaxona + Vancomicina** (o Cloxacilina) EV tras asegurar la vía aérea.',
      fichaCode: 'HOSP-16',
      rx: { view: 'neck_lat', kind: 'epiglottitis', proj: 'RX LATERAL CUELLO' }
    },
    {
      id: 'RX-28',
      modality: 'rx',
      category: 'via_aerea_orl',
      extraCats: ['urgencias', 'pediatria'],
      title: 'Cuerpo Extraño Radiopaco: Plano Coronal (Esófago) vs Sagital (Tráquea)',
      ageTag: 'Preescolar 3 años · Diagnóstico diferencial anatómico AP',
      vignette: 'Se presentan dos radiografías AP cervicotorácicas comparativas (A y B) de preescolares que ingresaron por sospecha de ingesta/aspiración de cuerpo extraño metálico circular:',
      question: '¿Cómo se determina en la placa AP si el disco metálico está en ESÓFAGO o en TRÁQUEA, y qué detalle exige extracción en <2 horas?',
      options: [
        'A (de frente / plano coronal) = ESÓFAGO y muestra doble halo (Pila de botón → endoscopía EMERGENTE <2 h!); B (de canto / plano sagital) = TRÁQUEA (alineado con cuerdas vocales → broncoscopía rígida)',
        'A (plano coronal) = TRÁQUEA y B (de canto) = ESÓFAGO',
        'Ambos corresponden a monedas inofensivas en estómago → observar en domicilio 72 h',
        'Si es pila de botón esofágica se debe esperar 8 horas de ayuno completo antes de la endoscopía'
      ],
      correct: 0,
      systematic: [
        'Panel A — **Plano CORONAL (visto redondo "de frente" en AP)**: El esófago está aplanado anteroposteriormente → monedas y pilas se orientan de frente en AP (y de perfil en lateral). Además el **doble halo concéntrico** delata una **PILA DE BOTÓN** (necrosis alcalina perforante en ≤2 horas!).',
        'Panel B — **Plano SAGITAL (visto lineal "de canto" en AP)**: Las cuerdas vocales y los anillos traqueales en C obligan al disco a pasar verticalmente → se ve **de perfil en la Rx AP** (y redondo en la lateral) = **TRÁQUEA / LARINGE**!',
        'Conducta A (Pila botón esofágica): **Miel 10 mL c/10 min** (si ≥1 año y ≤12 h) + **Endoscopía emergente <2 h sin esperar ayuno**.',
        'Conducta B (Cuerpo extraño traqueal): Asegurar vía aérea + **Broncoscopía RÍGIDA** urgente por ORL/cirugía pediátrica.'
      ],
      pearl: 'Mnemo rápida de guardia para no confundir nunca la orientación en Rx AP: **"En Esófago te mira de frente (Coronal); en Tráquea se pone de perfil (Sagital)"**. Y en todo disco redondo en esófago, hacer **zoom** buscando el **signo del doble halo** (pila botón ≠ moneda lisa!).',
      ucVsEunacom: 'ORL / Pediatría UC / NASPGHAN (HOSP-52): una **moneda lisa** en esófago distal en niño asintomático puede observarse brevemente (12–24 h) para ver si pasa al estómago; una **pila de botón** en esófago JAMÁS se espera (emergencia <2 h!).',
      fichaCode: 'HOSP-52',
      rx: { view: 'ce_compare', kind: 'ce_orientation', proj: 'COMPARATIVA AP · ORL' }
    }
  ];

  // =========================================================================
  // 4. EXPORTACIÓN GLOBAL (consumida por ojo_clinico.js)
  // =========================================================================
  window.EunacomOjoClinicoExt = {
    version: '2.8',
    CASES: EXTRA_CASES,
    canRenderRx: canRenderRx,
    renderRxSvg: renderRxSvg,
    caliper: {
      PX_PER_MM: CALIPER_PX_PER_MM,
      MS_PER_MM: CALIPER_MS_PER_MM,
      PX_PER_SEC: CALIPER_PX_PER_SEC,
      pxToMm: pxToMm,
      pxToMs: pxToMs,
      msToHr: msToHr,
      calcQTcBazett: calcQTcBazett,
      interpretInterval: interpretInterval,
      measure: measureCaliper
    }
  };
})();
