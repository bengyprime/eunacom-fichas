/* EUNACOM 2027 PWA 2.7 — Motor principal (Biblioteca, Full-Text Search, Simulacro, Turno Ped., Ojo Clínico, Lab Gases & Progreso) */
(function () {
  'use strict';

  const PROG_KEY = 'eunacom-progress-v2';
  const TAB_LABELS = {
    'tab-1min': '⚡ 1-Minuto',
    'tab-fisio': '🧬 Fisiología',
    'tab-dx': '🔍 Clínica y Dx',
    'tab-tx': '💊 Tratamiento',
    'tab-decisor': '🧭 Decisor',
    'tab-compare': '⚖️ UC vs EUNACOM'
  };

  const FOLDER_META = {
    'Pediatría': {
      icon: '🧒',
      desc: 'Rotación activa · 16% EUNACOM (29 preg.)',
      subfolders: [
        { name: 'Neonatología', icon: '👶', desc: 'Manual Dr. Tapia 4ª Ed. · Dossier EUNACOM' },
        { name: 'Hospitalario', icon: '🏥', desc: 'Manual Pediatría UC 3ª Ed. · MINSAL · Guías intl.' },
        { name: 'Ambulatorio', icon: '🩺', desc: 'Control sano · IRA alta · PNI 2026 · Obesidad v3' }
      ]
    },
    'Ginecología y Obstetricia': { icon: '🤰', desc: '16% EUNACOM (29 preg.)', subfolders: [] },
    'Medicina Interna': {
      icon: '🫀',
      desc: '37% EUNACOM (67 preg.)',
      subfolders: [
        { name: 'Neurología', icon: '⚡', desc: 'ACV GES 37 · Estatus · Cefalea · HINTS (3%)' }
      ]
    },
    'Cirugía': { icon: '🔪', desc: '12% EUNACOM (20 preg.)', subfolders: [] },
    'Urgencias': { icon: '🚑', desc: 'ACLS · ATLS · Toxicología · Shock', subfolders: [] },
    'Psiquiatría': { icon: '🧠', desc: '8% EUNACOM (14 preg.)', subfolders: [] },
    'Especialidades Menores': {
      icon: '👁️',
      desc: 'Oftalmología · ORL · Dermatología (6%)',
      subfolders: [
        { name: 'Oftalmología', icon: '👁️', desc: 'F3 (22 feb–07 mar) · GES 25/29/30/52/53 · Ojo rojo y urgencias' },
        { name: 'ORL', icon: '👂', desc: 'F5 (19 abr–02 may) · Vértigo · Hipoacusia · Epistaxis' },
        { name: 'Dermatología', icon: '🩹', desc: 'F8 (20 sep–03 oct) · Melanoma · Infecciones · RAM' }
      ]
    },
    'Salud Pública': { icon: '📊', desc: '5% EUNACOM (9 preg.) · Ley 21.746 · ENO DS N° 7 · MBE', subfolders: [] }
  };

  // Estado global de datos cargados desde ./data/*.json
  let SHEETS = [];
  let CASES = [];
  let FLASHCARDS = [];
  let SEARCH_INDEX = [];
  let SEARCH_READY = false;

  // Estado de navegación
  let activeView = 'fichas'; // fichas | simulacro | ojo | bolsillo | progreso
  let fichasMode = 'folders'; // folders | all
  let fichasFilter = 'all';
  let currentFolder = null;
  let currentSubfolder = null;
  let sortMode = 'code'; // code | alpha | impact

  // Estado Simulacro & Ojo/Lab
  let simSubMode = 'cases'; // cases | flash | turno
  let ojoSubMode = 'visual'; // visual | gases
  let quizState = null; // { mode, items, idx, answers, timerSec, timerHandle, finished }
  let flashState = { deck: 'compare', scope: 'all', pool: 'pending', queue: [], idx: 0, flipped: false };

  // Utilidades
  function norm(s) {
    return (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }
  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function todayIso() {
    return new Date().toISOString().slice(0, 10);
  }
  function addDaysIso(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  }
  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove('show'), 2100);
  }
  async function copyText(txt, okMsg) {
    try {
      await navigator.clipboard.writeText(txt);
      showToast(okMsg || '¡Copiado al portapapeles!');
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = txt;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); showToast(okMsg || '¡Copiado!'); } catch (e2) {}
      document.body.removeChild(ta);
    }
  }
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // Persistencia localStorage
  function loadProg() {
    try {
      const p = JSON.parse(localStorage.getItem(PROG_KEY) || '{}') || {};
      if (!p.sheets) p.sheets = {};
      if (!p.cases) p.cases = {};
      if (!p.flash) p.flash = {};
      if (!p.visual) p.visual = {};
      if (!p.turno) p.turno = {};
      if (!p.labGases) p.labGases = {};
      if (!p.activity) p.activity = {};
      return p;
    } catch (e) {
      return { sheets: {}, cases: {}, flash: {}, visual: {}, turno: {}, labGases: {}, activity: {} };
    }
  }
  function saveProg(p) {
    try { localStorage.setItem(PROG_KEY, JSON.stringify(p)); } catch (e) {}
    updateDueNavBadge();
  }
  function sheetKey(s) {
    return s.code || s.title;
  }
  function getSheetEntry(p, s) {
    return p.sheets[sheetKey(s)] || { status: 'pending', fav: false, reviews: 0, nextReview: '' };
  }
  function isSheetDue(entry) {
    if (!entry || !entry.nextReview || entry.status === 'pending') return false;
    return entry.nextReview <= todayIso();
  }
  function cycleSheetStatus(codeOrTitle, title) {
    const p = loadProg();
    const e = p.sheets[codeOrTitle] || { status: 'pending', fav: false, reviews: 0 };
    const order = ['pending', 'review', 'mastered'];
    const next = order[(order.indexOf(e.status || 'pending') + 1) % order.length];
    e.status = next;
    e.title = title || e.title || codeOrTitle;
    e.updatedAt = todayIso();
    if (next === 'review') {
      e.reviews = (e.reviews || 0) + 1;
      e.nextReview = addDaysIso(3);
    } else if (next === 'mastered') {
      e.reviews = (e.reviews || 0) + 1;
      e.nextReview = addDaysIso(e.reviews >= 3 ? 30 : 10);
    } else {
      e.nextReview = '';
    }
    p.sheets[codeOrTitle] = e;
    p.activity[todayIso()] = (p.activity[todayIso()] || 0) + 1;
    saveProg(p);
    return e;
  }
  function toggleSheetFav(codeOrTitle, title) {
    const p = loadProg();
    const e = p.sheets[codeOrTitle] || { status: 'pending', fav: false, reviews: 0 };
    e.fav = !e.fav;
    e.title = title || e.title || codeOrTitle;
    p.sheets[codeOrTitle] = e;
    saveProg(p);
    return e;
  }

  function updateDueNavBadge() {
    const p = loadProg();
    let due = 0;
    SHEETS.forEach(s => { if (isSheetDue(getSheetEntry(p, s))) due++; });
    const b = document.getElementById('navDueBadge');
    if (!b) return;
    if (due > 0) {
      b.textContent = due > 99 ? '99+' : String(due);
      b.classList.remove('hidden');
    } else {
      b.classList.add('hidden');
    }
  }

  // Tema claro/oscuro
  const rootEl = document.documentElement;
  try {
    const saved = localStorage.getItem('eunacom-theme');
    if (saved === 'light' || saved === 'dark') rootEl.setAttribute('data-theme', saved);
  } catch (e) {}
  document.getElementById('btnTheme').addEventListener('click', () => {
    const cur = rootEl.getAttribute('data-theme');
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const next = (cur ? cur === 'dark' : prefersDark) ? 'light' : 'dark';
    rootEl.setAttribute('data-theme', next);
    try { localStorage.setItem('eunacom-theme', next); } catch (e) {}
  });

  const btnMethod = document.getElementById('btnMethod');
  if (btnMethod) {
    btnMethod.addEventListener('click', () => {
      if (!window.EunacomMetodo) return;
      const impMap = { imp6: '6', imp5: '5', imp4: '4', imp3: '3' };
      window.EunacomMetodo.open({
        impact: impMap[fichasFilter] || '6',
        insideSheet: false
      });
    });
  }

  // Tip iOS Safari
  (function () {
    const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent);
    const isStandalone = window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
    let dismissed = false;
    try { dismissed = localStorage.getItem('eunacom-tip-closed') === '1'; } catch (e) {}
    if (isIos && !isStandalone && !dismissed) {
      document.getElementById('installTip').style.display = 'block';
    }
    document.getElementById('btnCloseTip').addEventListener('click', () => {
      document.getElementById('installTip').style.display = 'none';
      try { localStorage.setItem('eunacom-tip-closed', '1'); } catch (e) {}
    });
  })();

  // Navegación Hash + Vistas
  function saveNavHash(push) {
    let h = '';
    if (activeView === 'simulacro') h = '#v=simulacro';
    else if (activeView === 'ojo') h = '#v=ojo';
    else if (activeView === 'bolsillo') h = '#v=bolsillo';
    else if (activeView === 'progreso') h = '#v=progreso';
    else if (fichasMode === 'all') h = '#todas';
    else if (currentFolder && currentSubfolder) h = '#' + encodeURIComponent(currentFolder) + '/' + encodeURIComponent(currentSubfolder);
    else if (currentFolder) h = '#' + encodeURIComponent(currentFolder);
    try { sessionStorage.setItem('eunacom-last-path', h); } catch (e) {}
    if (location.hash !== h) {
      try {
        if (push) history.pushState(null, '', h || './index.html');
        else history.replaceState(null, '', h || './index.html');
      } catch (e) {}
    }
  }

  function loadNavFromHash() {
    const raw = (location.hash || '').replace(/^#/, '');
    if (!raw) {
      activeView = 'fichas'; fichasMode = 'folders'; currentFolder = null; currentSubfolder = null;
      return;
    }
    if (raw === 'v=simulacro') { activeView = 'simulacro'; return; }
    if (raw === 'v=turno') { activeView = 'simulacro'; simSubMode = 'turno'; return; }
    if (raw === 'v=ojo') { activeView = 'ojo'; return; }
    if (raw === 'v=gases') { activeView = 'ojo'; ojoSubMode = 'gases'; return; }
    if (raw === 'v=bolsillo') { activeView = 'bolsillo'; return; }
    if (raw === 'v=progreso') { activeView = 'progreso'; return; }
    activeView = 'fichas';
    if (raw === 'todas') { fichasMode = 'all'; currentFolder = null; currentSubfolder = null; return; }
    const parts = raw.split('/').map(p => { try { return decodeURIComponent(p); } catch (e) { return p; } });
    fichasMode = 'folders';
    currentFolder = parts[0] || null;
    currentSubfolder = parts[1] || null;
  }

  function switchView(view, push = true) {
    activeView = view;
    document.querySelectorAll('.app-view').forEach(el => el.classList.add('hidden'));
    const target = document.getElementById('view-' + view);
    if (target) target.classList.remove('hidden');
    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.view === view);
    });
    saveNavHash(push);
    if (view === 'fichas') renderFichas(false);
    else if (view === 'simulacro') renderSimulacro();
    else if (view === 'ojo') renderOjoView();
    else if (view === 'bolsillo' && window.EunacomBolsillo) window.EunacomBolsillo.mount(document.getElementById('bolsilloRoot'), SHEETS);
    else if (view === 'progreso') renderProgreso();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => switchView(btn.dataset.view, true));
  });

  // =========================================================================
  // VISTA 1: BIBLIOTECA DE FICHAS + FULL-TEXT SEARCH
  // =========================================================================
  function getFoldersList() {
    const names = ['Pediatría'];
    SHEETS.forEach(s => {
      const f = s.folder || 'General';
      if (!names.includes(f)) names.push(f);
    });
    return names;
  }

  function getSubfoldersFor(folderName) {
    const meta = FOLDER_META[folderName];
    const subs = [];
    const seen = new Set();
    if (meta && meta.subfolders) {
      meta.subfolders.forEach(sf => {
        if (SHEETS.some(s => s.folder === folderName && s.subfolder === sf.name)) {
          subs.push({ ...sf });
          seen.add(sf.name);
        }
      });
    }
    SHEETS.filter(s => s.folder === folderName && s.subfolder).forEach(s => {
      if (!seen.has(s.subfolder)) {
        subs.push({ name: s.subfolder, icon: '📂', desc: 'Subcarpeta de ' + folderName });
        seen.add(s.subfolder);
      }
    });
    return subs;
  }

  function sortSheets(arr) {
    const copy = arr.slice();
    if (sortMode === 'alpha') {
      copy.sort((a, b) => norm(a.title).localeCompare(norm(b.title)));
    } else if (sortMode === 'impact') {
      copy.sort((a, b) => (b.impact || 0) - (a.impact || 0) || norm(a.title).localeCompare(norm(b.title)));
    }
    return copy;
  }

  function filterSheetList(arr, prog) {
    if (fichasFilter === 'all') return arr;
    return arr.filter(s => {
      const e = getSheetEntry(prog, s);
      if (fichasFilter === 'due') return isSheetDue(e);
      if (fichasFilter === 'review') return e.status === 'review';
      if (fichasFilter === 'mastered') return e.status === 'mastered';
      if (fichasFilter === 'pending') return !e.status || e.status === 'pending';
      if (fichasFilter === 'fav') return !!e.fav;
      if (fichasFilter === 'imp6') return s.impact === 6;
      if (fichasFilter === 'imp5') return s.impact === 5;
      if (fichasFilter === 'imp4') return s.impact === 4;
      if (fichasFilter === 'imp3') return s.impact === 3;
      return true;
    });
  }

  function statusBadgeHtml(entry) {
    const st = (entry && entry.status) || 'pending';
    const due = isSheetDue(entry);
    if (st === 'mastered') {
      return `<button type="button" class="status-pill-btn badge-ok" data-cycle-status="1">🟢 Dominada${due ? ' · ⏰ Repasar' : (entry.nextReview ? ' · ' + entry.nextReview.slice(5) : '')}</button>`;
    }
    if (st === 'review') {
      return `<button type="button" class="status-pill-btn badge-warn" data-cycle-status="1">🟡 Repasar${due ? ' · ⏰ Hoy' : (entry.nextReview ? ' · ' + entry.nextReview.slice(5) : '')}</button>`;
    }
    return `<button type="button" class="status-pill-btn badge-muted" data-cycle-status="1">⚪ Pendiente</button>`;
  }

  function sheetCardHtml(s, showPath, prog) {
    const entry = getSheetEntry(prog, s);
    const pathLabel = showPath
      ? (s.subfolder ? `${s.folder} › ${s.subfolder}` : s.folder)
      : (s.subfolder || s.area);
    const impBadge = s.impact >= 3 && s.impact <= 6
      ? `<span class="imp-tag imp-${s.impact}">Imp ${s.impact}</span>`
      : `<span class="imp-tag imp-4">Proc</span>`;
    return `
      <div class="sheet-card" data-skey="${escHtml(sheetKey(s))}" data-stitle="${escHtml(s.title)}" data-simp="${s.impact || 0}" data-sexig="${escHtml(s.exigencia || '')}">
        <a class="sheet-link" href="./${s.url}">
          <div class="card-top">
            <div class="card-badges">
              ${s.code ? `<span class="code-tag">${escHtml(s.code)}</span>` : ''}
              ${impBadge}
              <span class="txt-xs txt-muted">${escHtml(pathLabel)}</span>
            </div>
            <span class="txt-muted fw-bold">›</span>
          </div>
          <div class="card-title">${escHtml(s.title)}</div>
          <div class="card-sub">${escHtml(s.subtitle)}</div>
        </a>
        <div class="card-foot">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            ${statusBadgeHtml(entry)}
            <span class="txt-xs txt-muted">${s.casesCount || 5} casos · ${s.clozes || 0} clozes</span>
          </div>
          <div style="display:flex;align-items:center;gap:5px;">
            <button type="button" class="btn-sm" data-open-method="1" title="Ver método de estudio para esta ficha">📖</button>
            <button type="button" class="btn-sm" data-toggle-fav="1" title="Favorito">${entry.fav ? '⭐' : '☆'}</button>
          </div>
        </div>
      </div>
    `;
  }

  function bindSheetCardEvents(root) {
    root.querySelectorAll('[data-cycle-status]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        const card = btn.closest('.sheet-card');
        const st = cycleSheetStatus(card.dataset.skey, card.dataset.stitle);
        showToast(st.status === 'mastered' ? '🟢 Marcada Dominada (+10d/+30d)' : (st.status === 'review' ? '🟡 Marcada para Repasar (+3d)' : '⚪ Marcada Pendiente'));
        renderFichas(false);
      });
    });
    root.querySelectorAll('[data-open-method]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        const card = btn.closest('.sheet-card');
        if (window.EunacomMetodo && card) {
          window.EunacomMetodo.open({
            code: card.dataset.skey,
            title: card.dataset.stitle,
            impact: card.dataset.simp,
            exigencia: card.dataset.sexig,
            insideSheet: false
          });
        }
      });
    });
    root.querySelectorAll('[data-toggle-fav]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        const card = btn.closest('.sheet-card');
        toggleSheetFav(card.dataset.skey, card.dataset.stitle);
        renderFichas(false);
      });
    });
  }

  function renderFullTextSearch(qRaw, prog) {
    const root = document.getElementById('contentRoot');
    const countEl = document.getElementById('countLabel');
    const q = norm(qRaw);

    const titleHits = sortSheets(SHEETS.filter(s =>
      norm(`${s.title} ${s.code} ${s.folder} ${s.subfolder} ${s.area} ${s.subtitle}`).includes(q)
    ));

    // Búsqueda dentro del texto completo de las 6 pestañas
    const contentHits = [];
    if (SEARCH_READY && q.length >= 2) {
      const titleUrls = new Set(titleHits.map(x => x.url));
      for (const item of SEARCH_INDEX) {
        const secs = item.sections || {};
        for (const [tabId, txt] of Object.entries(secs)) {
          const nTxt = norm(txt);
          const pos = nTxt.indexOf(q);
          if (pos !== -1) {
            const start = Math.max(0, pos - 65);
            const end = Math.min(txt.length, pos + qRaw.length + 95);
            const before = txt.slice(start, pos);
            const match = txt.slice(pos, pos + qRaw.length);
            const after = txt.slice(pos + qRaw.length, end);
            contentHits.push({
              code: item.code,
              title: item.title,
              url: item.url,
              subfolder: item.subfolder || item.folder,
              tabId,
              tabLabel: TAB_LABELS[tabId] || tabId,
              snippet: `${start > 0 ? '…' : ''}${escHtml(before)}<mark>${escHtml(match)}</mark>${escHtml(after)}${end < txt.length ? '…' : ''}`,
              alreadyInTitle: titleUrls.has(item.url)
            });
            break; // 1 mejor coincidencia por ficha
          }
        }
      }
    }

    const extraContent = contentHits.filter(h => !h.alreadyInTitle);
    const total = titleHits.length + extraContent.length;
    countEl.textContent = `${titleHits.length} por título · ${contentHits.length} menciones dentro del contenido`;

    if (!total && !contentHits.length) {
      root.innerHTML = '<div class="empty">No se encontraron fichas ni menciones internas para tu búsqueda.</div>';
      return;
    }

    let html = '';
    if (titleHits.length) {
      html += `<div class="sec-title">📄 Coincidencias por tema (${titleHits.length})</div>`;
      html += `<div class="sheet-list" style="margin-bottom:14px;">${titleHits.map(s => sheetCardHtml(s, true, prog)).join('')}</div>`;
    }
    if (contentHits.length) {
      html += `<div class="sec-title">🔎 Menciones dentro del contenido (${contentHits.length}) <span class="txt-xs txt-muted">— toca para saltar directo a la pestaña</span></div>`;
      html += `<div class="sheet-list">${contentHits.slice(0, 40).map(h => `
        <a class="snippet-card" href="./${h.url}#tab=${encodeURIComponent(h.tabId)}&q=${encodeURIComponent(qRaw)}">
          <div class="card-top">
            <div class="card-badges">
              ${h.code ? `<span class="code-tag">${escHtml(h.code)}</span>` : ''}
              <span class="fw-bold txt-sm">${escHtml(h.title)}</span>
            </div>
            <span class="badge badge-pri">${h.tabLabel}</span>
          </div>
          <div class="snippet-txt">${h.snippet}</div>
        </a>
      `).join('')}</div>`;
    }
    root.innerHTML = html;
    bindSheetCardEvents(root);
  }

  function renderBreadcrumbs() {
    const bar = document.getElementById('breadcrumbBar');
    const q = document.getElementById('searchInput').value.trim();
    if (q || fichasMode === 'all' || fichasFilter !== 'all' || !currentFolder) {
      bar.classList.add('hidden');
      bar.innerHTML = '';
      return;
    }
    bar.classList.remove('hidden');
    let html = `<button type="button" class="crumb-btn" id="crumbHome">🏠 Inicio</button>`;
    if (currentFolder && !currentSubfolder) {
      html += `<span class="crumb-sep">›</span><span class="crumb-cur">${(FOLDER_META[currentFolder]?.icon || '📁')} ${escHtml(currentFolder)}</span>`;
    } else if (currentFolder && currentSubfolder) {
      html += `<span class="crumb-sep">›</span><button type="button" class="crumb-btn" id="crumbFolder">${(FOLDER_META[currentFolder]?.icon || '📁')} ${escHtml(currentFolder)}</button>`;
      html += `<span class="crumb-sep">›</span><span class="crumb-cur">${escHtml(currentSubfolder)}</span>`;
    }
    bar.innerHTML = html;
    const bH = document.getElementById('crumbHome');
    if (bH) bH.addEventListener('click', () => { currentFolder = null; currentSubfolder = null; renderFichas(true); });
    const bF = document.getElementById('crumbFolder');
    if (bF) bF.addEventListener('click', () => { currentSubfolder = null; renderFichas(true); });
  }

  function folderMasteryStats(items, prog) {
    let mastered = 0, review = 0;
    items.forEach(s => {
      const st = getSheetEntry(prog, s).status;
      if (st === 'mastered') mastered++;
      else if (st === 'review') review++;
    });
    const pct = items.length ? Math.round((mastered / items.length) * 100) : 0;
    return { mastered, review, total: items.length, pct };
  }

  function renderFichas(push = false) {
    if (activeView === 'fichas') saveNavHash(push);
    const prog = loadProg();
    document.getElementById('modeFolders').classList.toggle('active', fichasMode === 'folders');
    document.getElementById('modeAll').classList.toggle('active', fichasMode === 'all');
    renderBreadcrumbs();

    const root = document.getElementById('contentRoot');
    const countEl = document.getElementById('countLabel');
    const qRaw = document.getElementById('searchInput').value.trim();

    if (qRaw) {
      renderFullTextSearch(qRaw, prog);
      return;
    }

    // Si hay un filtro de chip activo (ej. Repaso hoy, Dominadas, Imp 6), mostrar lista filtrada directa
    if (fichasFilter !== 'all' || fichasMode === 'all') {
      const list = sortSheets(filterSheetList(SHEETS, prog));
      countEl.textContent = `${list.length} ${list.length === 1 ? 'ficha' : 'fichas'} mostradas`;
      if (!list.length) {
        root.innerHTML = `<div class="empty">No hay fichas en este filtro todavía.</div>`;
        return;
      }
      root.innerHTML = `<div class="sheet-list">${list.map(s => sheetCardHtml(s, true, prog)).join('')}</div>`;
      bindSheetCardEvents(root);
      return;
    }

    // Nivel 1: Carpetas
    if (!currentFolder) {
      const folders = getFoldersList();
      countEl.textContent = `${folders.length} áreas · ${SHEETS.length} fichas interactivas · ${CASES.length} casos clínicos`;
      root.innerHTML = `<div class="folder-grid">${folders.map(fName => {
        const meta = FOLDER_META[fName] || { icon: '📁', desc: 'Especialidad', subfolders: [] };
        const items = SHEETS.filter(s => s.folder === fName);
        const st = folderMasteryStats(items, prog);
        const subs = getSubfoldersFor(fName);
        const subPills = subs.length
          ? `<div class="sub-pills">${subs.map(sf => {
              const cnt = items.filter(s => s.subfolder === sf.name).length;
              return `<span class="sub-pill ${cnt > 0 ? 'has-items' : ''}">${sf.icon} ${escHtml(sf.name)} (${cnt})</span>`;
            }).join('')}</div>`
          : '';
        return `
          <button type="button" class="folder-card" data-open-folder="${escHtml(fName)}">
            <div class="folder-head">
              <div class="folder-icon-row">
                <div class="folder-icon">${meta.icon}</div>
                <div>
                  <div class="folder-title">${escHtml(fName)}</div>
                  <div class="folder-desc">${escHtml(meta.desc)}</div>
                </div>
              </div>
              <span class="badge ${items.length ? 'badge-pri' : 'badge-muted'}">${items.length}</span>
            </div>
            ${items.length ? `
              <div>
                <div class="row-between txt-xs txt-muted" style="margin-bottom:4px;">
                  <span>🟢 ${st.mastered} dom. · 🟡 ${st.review} repaso</span>
                  <span class="fw-bold">${st.pct}%</span>
                </div>
                <div class="pbar"><div class="pbar-fill" style="width:${st.pct}%"></div></div>
              </div>` : ''}
            ${subPills}
          </button>
        `;
      }).join('')}</div>`;
      root.querySelectorAll('[data-open-folder]').forEach(btn => {
        btn.addEventListener('click', () => {
          currentFolder = btn.dataset.openFolder;
          currentSubfolder = null;
          renderFichas(true);
        });
      });
      return;
    }

    // Nivel 2: Subcarpetas
    const folderSheets = SHEETS.filter(s => s.folder === currentFolder);
    const subfolders = getSubfoldersFor(currentFolder);
    if (subfolders.length && !currentSubfolder) {
      countEl.textContent = `${currentFolder} · ${subfolders.length} subcarpetas · ${folderSheets.length} fichas`;
      root.innerHTML = `<div class="folder-grid">${subfolders.map(sf => {
        const subItems = folderSheets.filter(s => s.subfolder === sf.name);
        const st = folderMasteryStats(subItems, prog);
        return `
          <button type="button" class="folder-card ${subItems.length === 0 ? 'is-empty' : ''}" data-open-sub="${escHtml(sf.name)}">
            <div class="folder-head">
              <div class="folder-icon-row">
                <div class="folder-icon">${sf.icon}</div>
                <div>
                  <div class="folder-title">${escHtml(sf.name)}</div>
                  <div class="folder-desc">${escHtml(sf.desc)}</div>
                </div>
              </div>
              <span class="badge ${subItems.length ? 'badge-ok' : 'badge-muted'}">${subItems.length ? subItems.length + ' fichas' : 'Próximamente'}</span>
            </div>
            ${subItems.length ? `
              <div>
                <div class="row-between txt-xs txt-muted" style="margin-bottom:4px;">
                  <span>🟢 ${st.mastered}/${st.total} dominadas · 🟡 ${st.review} repaso</span>
                  <span class="fw-bold">${st.pct}%</span>
                </div>
                <div class="pbar"><div class="pbar-fill" style="width:${st.pct}%"></div></div>
              </div>` : ''}
          </button>
        `;
      }).join('')}</div>`;
      root.querySelectorAll('[data-open-sub]').forEach(btn => {
        btn.addEventListener('click', () => {
          currentSubfolder = btn.dataset.openSub;
          renderFichas(true);
        });
      });
      return;
    }

    // Nivel 3: Fichas dentro de la subcarpeta
    const list = sortSheets(currentSubfolder ? folderSheets.filter(s => s.subfolder === currentSubfolder) : folderSheets);
    const scopeLabel = currentSubfolder ? `${currentFolder} › ${currentSubfolder}` : currentFolder;
    countEl.textContent = `${scopeLabel} · ${list.length} ${list.length === 1 ? 'ficha' : 'fichas'}`;
    if (!list.length) {
      root.innerHTML = `<div class="empty">📂 Aún no hay fichas en <strong>${escHtml(scopeLabel)}</strong>.</div>`;
      return;
    }
    root.innerHTML = `<div class="sheet-list">${list.map(s => sheetCardHtml(s, false, prog)).join('')}</div>`;
    bindSheetCardEvents(root);
  }

  document.getElementById('modeFolders').addEventListener('click', () => {
    fichasMode = 'folders'; fichasFilter = 'all';
    document.querySelectorAll('#fichasFilterChips .chip').forEach(c => c.classList.toggle('active', c.dataset.filter === 'all'));
    renderFichas(true);
  });
  document.getElementById('modeAll').addEventListener('click', () => { fichasMode = 'all'; renderFichas(true); });
  document.getElementById('btnSort').addEventListener('click', () => {
    const order = ['code', 'alpha', 'impact'];
    sortMode = order[(order.indexOf(sortMode) + 1) % order.length];
    const labels = { code: '↕️ Código', alpha: '↕️ A–Z', impact: '↕️ Impacto' };
    document.getElementById('btnSort').textContent = labels[sortMode];
    renderFichas(false);
  });
  document.querySelectorAll('#fichasFilterChips .chip').forEach(chip => {
    chip.addEventListener('click', () => {
      fichasFilter = chip.dataset.filter;
      document.querySelectorAll('#fichasFilterChips .chip').forEach(c => c.classList.toggle('active', c === chip));
      renderFichas(false);
    });
  });
  document.getElementById('searchInput').addEventListener('input', () => renderFichas(false));

  // =========================================================================
  // VISTA 2: SIMULACRO MIXTO (370 CASOS) + FLASHCARDS RÁPIDAS
  // =========================================================================
  function getScopesList(items) {
    const set = new Map();
    items.forEach(x => {
      const k = x.subfolder ? `${x.folder} › ${x.subfolder}` : (x.folder || 'General');
      set.set(k, (set.get(k) || 0) + 1);
    });
    return Array.from(set.entries());
  }

  function updateSimStatsMini() {
    const prog = loadProg();
    const mini = document.getElementById('simStatsMini');
    if (!mini) return;
    if (simSubMode === 'turno') {
      const tVals = Object.values(prog.turno || {});
      const tTotal = (window.EunacomModoTurno && window.EunacomModoTurno.getTotalCount) ? window.EunacomModoTurno.getTotalCount() : 15;
      const tPassed = tVals.filter(x => x.passed).length;
      const tPerfect = tVals.filter(x => x.perfect).length;
      mini.textContent = `${tPassed}/${tTotal} aprob. · 🏆 ${tPerfect}`;
      return;
    }
    const doneCases = Object.keys(prog.cases || {}).length;
    const wrongCases = Object.values(prog.cases || {}).filter(x => x.lastCorrect === false).length;
    mini.textContent = `${doneCases}/${CASES.length} vistos · ${wrongCases} fallados`;
  }

  function renderSimulacro() {
    document.getElementById('simTabCases').classList.toggle('active', simSubMode === 'cases');
    document.getElementById('simTabFlash').classList.toggle('active', simSubMode === 'flash');
    const turnoTab = document.getElementById('simTabTurno');
    if (turnoTab) turnoTab.classList.toggle('active', simSubMode === 'turno');
    updateSimStatsMini();

    if (simSubMode === 'cases') {
      if (quizState) renderQuizRunner();
      else renderQuizSetup();
    } else if (simSubMode === 'flash') {
      renderFlashcards();
    } else if (simSubMode === 'turno') {
      if (window.EunacomModoTurno) {
        window.EunacomModoTurno.mount(document.getElementById('simRoot'), SHEETS, { onProgressChange: updateSimStatsMini });
      }
    }
  }

  function renderQuizSetup() {
    const root = document.getElementById('simRoot');
    const prog = loadProg();
    const scopes = getScopesList(CASES);
    const wrongCnt = CASES.filter(c => prog.cases[c.uid] && prog.cases[c.uid].lastCorrect === false).length;
    const unseenCnt = CASES.filter(c => !prog.cases[c.uid]).length;
    const favCnt = CASES.filter(c => prog.cases[c.uid] && prog.cases[c.uid].flag).length;

    root.innerHTML = `
      <div class="card stack">
        <div>
          <div class="sec-title">🎯 Simulacro Mixto Inter-Fichas (Offline)</div>
          <div class="txt-xs txt-muted">Entrena con los <strong>${CASES.length} casos clínicos</strong> de tus fichas sin saber de qué ficha viene cada pregunta hasta responder (como en el EUNACOM real).</div>
        </div>
        <div class="grid-2">
          <div>
            <label class="field-lbl" for="qScope">Área / Rotación</label>
            <select id="qScope">
              <option value="all">Todas las áreas (${CASES.length})</option>
              ${scopes.map(([k, n]) => `<option value="${escHtml(k)}">${escHtml(k)} (${n})</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="field-lbl" for="qTag">Enfoque / Tipo de Trampa</label>
            <select id="qTag">
              <option value="all">Todos los tipos</option>
              <option value="CRITERIO_UC_EUNACOM">⚖️ Solo UC vs EUNACOM / MINSAL</option>
              <option value="CONFUNDI_DX">🔀 Diferenciales (CONFUNDI_DX)</option>
              <option value="LAGUNA">📌 Conocimiento clave (LAGUNA)</option>
              <option value="LECTURA">🔍 Trampas de lectura (LECTURA)</option>
            </select>
          </div>
          <div>
            <label class="field-lbl" for="qPool">Selección de Preguntas</label>
            <select id="qPool">
              <option value="all">Todas (aleatorio)</option>
              <option value="unseen">🆕 Solo no vistas (${unseenCnt})</option>
              <option value="wrong">❌ Solo falladas (${wrongCnt})</option>
              <option value="flag">⭐ Solo marcadas (${favCnt})</option>
            </select>
          </div>
          <div>
            <label class="field-lbl" for="qCount">Cantidad y Modalidad</label>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
              <select id="qCount">
                <option value="5">5 preguntas</option>
                <option value="10" selected>10 preguntas</option>
                <option value="15">15 preguntas</option>
                <option value="20">20 preguntas</option>
                <option value="30">30 preguntas</option>
                <option value="999">Todas</option>
              </select>
              <select id="qMode">
                <option value="tutor">📖 Tutor</option>
                <option value="exam">⏱️ Examen</option>
              </select>
            </div>
          </div>
        </div>
        <div class="row-between">
          <span id="qMatchCount" class="txt-xs txt-muted"></span>
          <button type="button" id="btnStartQuiz" class="btn-primary">▶ Comenzar Simulacro</button>
        </div>
      </div>

      <div class="grid-2">
        <button type="button" class="card" id="quickPed29" style="text-align:left;border-color:var(--tint-primary-bd);background:var(--tint-primary-bg);">
          <div class="fw-bold txt-pri">🩺 Mini-Ensayo Pediatría Real (29 preg · 43:30)</div>
          <div class="txt-xs txt-muted" style="margin-top:2px;">Ponderado Neo (5) + Hosp (11) + Amb (13) · ritmo oficial 1,5 min/preg</div>
        </button>
        <button type="button" class="card" id="quickWrong" style="text-align:left;">
          <div class="fw-bold txt-err">❌ Repasar fallados (${wrongCnt})</div>
          <div class="txt-xs txt-muted" style="margin-top:2px;">Cola directa de casos erróneos pendientes de corregir</div>
        </button>
        <button type="button" class="card" id="quickTraps" style="text-align:left;">
          <div class="fw-bold txt-pri">⚖️ 10 Trampas UC/EUNACOM</div>
          <div class="txt-xs txt-muted" style="margin-top:2px;">Solo divergencias UC vs MINSAL/EUNACOM</div>
        </button>
        <button type="button" class="card" id="quickExam15" style="text-align:left;">
          <div class="fw-bold txt-warn">⏱️ Bloque Rápido Mixto (15 preg · 22:30)</div>
          <div class="txt-xs txt-muted" style="margin-top:2px;">Todas las áreas disponibles en modo Examen</div>
        </button>
      </div>
    `;

    function getFiltered() {
      const sc = document.getElementById('qScope').value;
      const tg = document.getElementById('qTag').value;
      const pl = document.getElementById('qPool').value;
      return CASES.filter(c => {
        const ck = c.subfolder ? `${c.folder} › ${c.subfolder}` : (c.folder || 'General');
        if (sc !== 'all' && ck !== sc) return false;
        if (tg !== 'all') {
          if (tg === 'CRITERIO_UC_EUNACOM') {
            if (c.tag !== 'CRITERIO_UC_EUNACOM' && c.tag !== 'CRITERIO_MINSAL') return false;
          } else if (c.tag !== tg) {
            return false;
          }
        }
        const st = prog.cases[c.uid];
        if (pl === 'unseen' && st) return false;
        if (pl === 'wrong' && (!st || st.lastCorrect !== false)) return false;
        if (pl === 'flag' && (!st || !st.flag)) return false;
        return true;
      });
    }
    function refreshMatch() {
      const n = getFiltered().length;
      document.getElementById('qMatchCount').textContent = `${n} ${n === 1 ? 'caso disponible' : 'casos disponibles'} con estos filtros`;
      document.getElementById('btnStartQuiz').disabled = n === 0;
    }
    ['qScope', 'qTag', 'qPool'].forEach(id => document.getElementById(id).addEventListener('change', refreshMatch));
    refreshMatch();

    document.getElementById('btnStartQuiz').addEventListener('click', () => {
      const cnt = parseInt(document.getElementById('qCount').value, 10) || 10;
      const mode = document.getElementById('qMode').value;
      startQuiz(getFiltered(), cnt, mode);
    });
    document.getElementById('quickPed29').addEventListener('click', () => {
      const pick = (sub, n) => {
        const allSub = CASES.filter(c => c.folder === 'Pediatría' && c.subfolder === sub);
        const hi = shuffle(allSub.filter(c => (c.impact || 0) >= 5));
        const lo = shuffle(allSub.filter(c => (c.impact || 0) < 5));
        const hiTarget = Math.min(hi.length, Math.ceil(n * 0.65));
        const chosen = hi.slice(0, hiTarget);
        const rest = shuffle(hi.slice(hiTarget).concat(lo));
        return chosen.concat(rest.slice(0, Math.max(0, n - chosen.length)));
      };
      const items = pick('Neonatología', 5).concat(pick('Hospitalario', 11)).concat(pick('Ambulatorio', 13));
      if (!items.length) { showToast('No hay casos de Pediatría disponibles.'); return; }
      startQuiz(items, items.length, 'exam', 'Mini-Ensayo Pediatría EUNACOM (29 preg)');
    });
    document.getElementById('quickWrong').addEventListener('click', () => {
      const pool = CASES.filter(c => prog.cases[c.uid] && prog.cases[c.uid].lastCorrect === false);
      if (!pool.length) { showToast('¡No tienes casos fallados pendientes!'); return; }
      startQuiz(pool, 15, 'tutor');
    });
    document.getElementById('quickTraps').addEventListener('click', () => {
      const pool = CASES.filter(c => c.tag === 'CRITERIO_UC_EUNACOM' || c.tag === 'CRITERIO_MINSAL');
      startQuiz(pool, 10, 'tutor');
    });
    document.getElementById('quickExam15').addEventListener('click', () => {
      startQuiz(CASES, 15, 'exam');
    });
  }

  function startQuiz(pool, count, mode, label) {
    if (!pool.length) { showToast('No hay casos con esos filtros.'); return; }
    const items = shuffle(pool).slice(0, Math.min(count, pool.length));
    if (quizState && quizState.timerHandle) clearInterval(quizState.timerHandle);
    quizState = {
      mode,
      label: label || (mode === 'exam' ? 'Simulacro Modo Examen' : 'Práctica Modo Tutor'),
      items,
      idx: 0,
      answers: {},
      secLeft: mode === 'exam' ? items.length * 90 : 0,
      secElapsed: 0,
      timerHandle: null,
      finished: false
    };
    quizState.timerHandle = setInterval(() => {
      if (!quizState || quizState.finished) return;
      quizState.secElapsed++;
      if (quizState.mode === 'exam') {
        quizState.secLeft = Math.max(0, quizState.secLeft - 1);
        if (quizState.secLeft === 0) finishQuiz();
      }
      const el = document.getElementById('quizTimer');
      if (el) el.textContent = formatClock(quizState.mode === 'exam' ? quizState.secLeft : quizState.secElapsed);
    }, 1000);
    renderQuizRunner();
  }

  function formatClock(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function recordCaseResult(c, isCorrect) {
    const p = loadProg();
    const prev = p.cases[c.uid] || { attempts: 0, correct: 0, flag: false };
    prev.attempts++;
    if (isCorrect) prev.correct++;
    prev.lastCorrect = isCorrect;
    prev.lastAt = todayIso();
    prev.tag = c.tag;
    prev.scope = c.subfolder || c.folder;
    p.cases[c.uid] = prev;
    p.activity[todayIso()] = (p.activity[todayIso()] || 0) + 1;
    saveProg(p);
  }

  function finishQuiz() {
    if (!quizState) return;
    if (quizState.timerHandle) { clearInterval(quizState.timerHandle); quizState.timerHandle = null; }
    if (quizState.mode === 'exam' && !quizState.finished) {
      quizState.items.forEach(c => {
        const chosen = quizState.answers[c.uid];
        if (chosen !== undefined) recordCaseResult(c, chosen === c.correct);
      });
    }
    quizState.finished = true;
    renderQuizResults();
  }

  function renderQuizRunner() {
    if (!quizState) { renderQuizSetup(); return; }
    if (quizState.finished) { renderQuizResults(); return; }
    const root = document.getElementById('simRoot');
    const c = quizState.items[quizState.idx];
    const total = quizState.items.length;
    const chosen = quizState.answers[c.uid];
    const reveal = quizState.mode === 'tutor' && chosen !== undefined;
    const prog = loadProg();
    const isFlag = !!(prog.cases[c.uid] && prog.cases[c.uid].flag);
    const pct = Math.round(((quizState.idx + 1) / total) * 100);

    const optsHtml = c.options.map((o, oi) => {
      let cls = 'quiz-opt';
      if (reveal) {
        if (oi === c.correct) cls += ' opt-correct';
        else if (oi === chosen) cls += ' opt-wrong';
        else cls += ' opt-dim';
      } else if (chosen === oi) {
        cls += ' opt-selected';
      }
      return `<button type="button" class="${cls}" data-oi="${oi}"><strong class="mono">${String.fromCharCode(65 + oi)})</strong> ${escHtml(o)}</button>`;
    }).join('');

    const fbHtml = reveal ? `
      <div class="box-tint ${chosen === c.correct ? 'tint-ok' : 'tint-err'} stack-sm">
        <div class="row-between">
          <strong>${chosen === c.correct ? '✓ Correcto' : '✗ Ojo aquí'} · ${escHtml(c.code)} ${escHtml(c.title)}</strong>
          <span class="badge badge-muted mono">${escHtml(c.tag)}</span>
        </div>
        <div class="txt-sm">${escHtml(c.explain)}</div>
        <div class="row-between">
          <a class="btn-sm" style="text-decoration:none;border:1px solid var(--border);border-radius:8px;padding:4px 9px;color:var(--primary);background:var(--card);font-weight:700;" href="./${c.url}#tab=tab-1min">📖 Abrir ficha completa</a>
          ${c.errPerla ? `<span class="txt-xs txt-muted">💎 Perla guardada</span>` : ''}
        </div>
      </div>
    ` : '';

    const answeredCnt = Object.keys(quizState.answers).length;
    root.innerHTML = `
      <div class="card stack-sm">
        <div class="row-between">
          <span class="fw-bold">Pregunta ${quizState.idx + 1} / ${total}</span>
          <div style="display:flex;align-items:center;gap:6px;">
            <span class="badge ${quizState.mode === 'exam' ? 'badge-warn' : 'badge-pri'} mono" id="quizTimer">${formatClock(quizState.mode === 'exam' ? quizState.secLeft : quizState.secElapsed)}</span>
            <button type="button" id="btnFlagQ" class="btn-sm" title="Marcar pregunta">${isFlag ? '⭐' : '☆'}</button>
            <button type="button" id="btnQuitQuiz" class="btn-sm">✕ Salir</button>
          </div>
        </div>
        <div class="pbar"><div class="pbar-fill pbar-fill-pri" style="width:${pct}%"></div></div>
        <div class="row-between txt-xs txt-muted">
          <span>${reveal ? `${escHtml(c.subfolder || c.folder)} · ${escHtml(c.code)} (${escHtml(c.title)})` : '🔒 Tema oculto hasta responder (modo ciego EUNACOM)'}</span>
          <span>Respondidas: ${answeredCnt}/${total}</span>
        </div>
      </div>

      <div class="card stack">
        <div style="font-size:15px;line-height:1.52;font-weight:500;">${escHtml(c.stem)}</div>
        <div class="stack-sm">${optsHtml}</div>
        ${fbHtml}
      </div>

      <div class="row-between">
        <button type="button" id="btnPrevQ" ${quizState.idx === 0 ? 'disabled' : ''}>← Anterior</button>
        <div style="display:flex;gap:8px;">
          ${quizState.idx < total - 1
            ? `<button type="button" id="btnNextQ" class="btn-primary">Siguiente →</button>`
            : `<button type="button" id="btnFinishQ" class="btn-primary">🏁 Finalizar y ver resultados</button>`}
        </div>
      </div>
    `;

    root.querySelectorAll('.quiz-opt').forEach(btn => {
      btn.addEventListener('click', () => {
        const oi = parseInt(btn.dataset.oi, 10);
        if (quizState.mode === 'tutor' && quizState.answers[c.uid] !== undefined) return;
        quizState.answers[c.uid] = oi;
        if (quizState.mode === 'tutor') recordCaseResult(c, oi === c.correct);
        renderQuizRunner();
      });
    });

    document.getElementById('btnFlagQ').addEventListener('click', () => {
      const p = loadProg();
      const prev = p.cases[c.uid] || { attempts: 0, correct: 0, flag: false };
      prev.flag = !prev.flag;
      p.cases[c.uid] = prev;
      saveProg(p);
      renderQuizRunner();
    });
    document.getElementById('btnQuitQuiz').addEventListener('click', () => {
      if (quizState.timerHandle) clearInterval(quizState.timerHandle);
      quizState = null;
      renderSimulacro();
    });
    const prevBtn = document.getElementById('btnPrevQ');
    if (prevBtn) prevBtn.addEventListener('click', () => { if (quizState.idx > 0) { quizState.idx--; renderQuizRunner(); } });
    const nextBtn = document.getElementById('btnNextQ');
    if (nextBtn) nextBtn.addEventListener('click', () => { quizState.idx++; renderQuizRunner(); });
    const finBtn = document.getElementById('btnFinishQ');
    if (finBtn) finBtn.addEventListener('click', finishQuiz);
  }

  function renderQuizResults() {
    const root = document.getElementById('simRoot');
    const items = quizState.items;
    let right = 0;
    const wrongs = [];
    const byTag = {};
    const byScope = {};
    items.forEach(c => {
      const chosen = quizState.answers[c.uid];
      const ok = chosen === c.correct;
      if (ok) right++;
      else wrongs.push({ c, chosen });
      byTag[c.tag] = byTag[c.tag] || { ok: 0, tot: 0 };
      byTag[c.tag].tot++;
      if (ok) byTag[c.tag].ok++;
      const sc = c.subfolder ? `${c.folder} › ${c.subfolder}` : (c.folder || 'General');
      byScope[sc] = byScope[sc] || { ok: 0, tot: 0 };
      byScope[sc].tot++;
      if (ok) byScope[sc].ok++;
    });
    const pct = Math.round((right / Math.max(1, items.length)) * 100);
    const tone = pct >= 80 ? 'tint-ok' : (pct >= 51 ? 'tint-warn' : 'tint-err');

    const inboxLines = wrongs.map(({ c }) =>
      `- Error ${c.code} (${c.tag}): ${c.errPerla || c.title} [${c.errEscenario || c.title}]`
    ).join('\n');

    const scopeEntries = Object.entries(byScope);
    const scopeBreakdownHtml = scopeEntries.length > 1 ? `
      <div class="card stack-sm">
        <div class="sec-title" style="margin:0;">📊 Desglose por Subárea</div>
        <div class="grid-2">${scopeEntries.map(([sc, v]) => {
          const sp = Math.round((v.ok / Math.max(1, v.tot)) * 100);
          return `<div class="subcard">
            <div class="row-between txt-xs"><span class="fw-bold">${escHtml(sc)}</span><span class="fw-bold ${sp >= 80 ? 'txt-ok' : (sp >= 51 ? 'txt-warn' : 'txt-err')}">${sp}% (${v.ok}/${v.tot})</span></div>
            <div class="pbar" style="margin-top:5px;"><div class="pbar-fill" style="width:${sp}%"></div></div>
          </div>`;
        }).join('')}</div>
      </div>
    ` : '';

    root.innerHTML = `
      <div class="box-tint ${tone} stack-sm">
        <div class="row-between">
          <div>
            <div class="sec-title" style="margin:0;">🏁 ${escHtml(quizState.label || 'Resultado del Simulacro')}</div>
            <div class="txt-xs txt-muted">Tiempo: ${formatClock(quizState.secElapsed)} · Meta EUNACOM: ≥ 80% (aprobación 51%)</div>
          </div>
          <div class="mono fw-bold" style="font-size:1.65rem;">${pct}% <span class="txt-sm">(${right}/${items.length})</span></div>
        </div>
        <div class="pbar"><div class="pbar-fill" style="width:${pct}%"></div></div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px;">
          ${Object.entries(byTag).map(([t, v]) => `<span class="badge badge-muted mono">${t}: ${v.ok}/${v.tot}</span>`).join('')}
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:6px;">
          <button type="button" id="btnNewSim" class="btn-primary">🔄 Nuevo Simulacro</button>
          ${wrongs.length ? `<button type="button" id="btnRetryWrongs" class="btn-error">🔁 Repetir solo fallados (${wrongs.length})</button>` : ''}
          ${wrongs.length ? `<button type="button" id="btnCopyWrongs">📋 Copiar errores para Inbox_Hospital</button>` : ''}
        </div>
      </div>

      ${scopeBreakdownHtml}

      ${wrongs.length ? `
        <div class="sec-title">🔍 Revisión de Fallados (${wrongs.length})</div>
        ${wrongs.map(({ c, chosen }) => `
          <div class="card stack-sm">
            <div class="row-between">
              <span class="fw-bold txt-sm">${escHtml(c.code)} · ${escHtml(c.title)}</span>
              <span class="badge badge-err mono">${escHtml(c.tag)}</span>
            </div>
            <div class="txt-sm">${escHtml(c.stem)}</div>
            <div class="subcard txt-xs">
              <div class="txt-err"><strong>Tu respuesta:</strong> ${chosen !== undefined ? escHtml(c.options[chosen]) : 'Sin responder'}</div>
              <div class="txt-ok" style="margin-top:4px;"><strong>Correcta:</strong> ${escHtml(c.options[c.correct])}</div>
            </div>
            <div class="txt-xs txt-muted">${escHtml(c.explain)}</div>
            <div><a class="btn-sm" style="text-decoration:none;border:1px solid var(--border);border-radius:8px;padding:4px 9px;color:var(--primary);font-weight:700;" href="./${c.url}#tab=tab-1min">📖 Repasar ficha</a></div>
          </div>
        `).join('')}
      ` : `<div class="card txt-ok fw-bold">🎉 ¡100% de acierto en este bloque!</div>`}
    `;

    document.getElementById('btnNewSim').addEventListener('click', () => { quizState = null; renderSimulacro(); });
    const rw = document.getElementById('btnRetryWrongs');
    if (rw) rw.addEventListener('click', () => startQuiz(wrongs.map(w => w.c), wrongs.length, 'tutor'));
    const cp = document.getElementById('btnCopyWrongs');
    if (cp) cp.addEventListener('click', () => copyText(inboxLines, '¡Errores listos para pegar en Inbox_Hospital!'));
  }

  // Flashcards Rápidas (Trampas UC vs EUNACOM + Números 1-Min) con filtro SRS
  function buildFlashQueue() {
    const scopes = flashState.scope;
    const deck = flashState.deck;
    const poolMode = flashState.pool || 'pending';
    const prog = loadProg();
    const pool = FLASHCARDS.filter(f => {
      if (deck !== 'mix' && f.kind !== deck) return false;
      const sk = f.subfolder ? `${f.folder} › ${f.subfolder}` : (f.folder || 'General');
      if (scopes !== 'all' && sk !== scopes) return false;
      const st = prog.flash[f.uid];
      if (poolMode === 'again') return st === 'again';
      if (poolMode === 'pending') return st !== 'ok';
      return true;
    });
    // Prioriza las marcadas como "Repasar luego" al principio de la cola
    const againCards = shuffle(pool.filter(f => prog.flash[f.uid] === 'again'));
    const restCards = shuffle(pool.filter(f => prog.flash[f.uid] !== 'again'));
    flashState.queue = againCards.concat(restCards);
    flashState.idx = 0;
    flashState.flipped = false;
  }

  function renderFlashcards() {
    const root = document.getElementById('simRoot');
    const scopes = getScopesList(FLASHCARDS);
    if (!flashState.queue.length) buildFlashQueue();
    const card = flashState.queue[flashState.idx];
    const prog = loadProg();
    const knownCnt = Object.values(prog.flash || {}).filter(v => v === 'ok').length;
    const againCnt = Object.values(prog.flash || {}).filter(v => v === 'again').length;

    const controlsHtml = `
      <div class="card stack-sm">
        <div class="grid-3">
          <div>
            <label class="field-lbl" for="flDeck">Mazo Flash</label>
            <select id="flDeck">
              <option value="compare" ${flashState.deck === 'compare' ? 'selected' : ''}>⚖️ UC vs EUNACOM</option>
              <option value="number" ${flashState.deck === 'number' ? 'selected' : ''}>🔢 Números 1-Min</option>
              <option value="mix" ${flashState.deck === 'mix' ? 'selected' : ''}>🔀 Mixto (Todo)</option>
            </select>
          </div>
          <div>
            <label class="field-lbl" for="flScope">Carpeta</label>
            <select id="flScope">
              <option value="all">Todas (${FLASHCARDS.length})</option>
              ${scopes.map(([k, n]) => `<option value="${escHtml(k)}" ${flashState.scope === k ? 'selected' : ''}>${escHtml(k)} (${n})</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="field-lbl" for="flPool">Cola SRS</label>
            <select id="flPool">
              <option value="pending" ${flashState.pool === 'pending' ? 'selected' : ''}>🆕 Pendientes + ❌ (${FLASHCARDS.length - knownCnt})</option>
              <option value="again" ${flashState.pool === 'again' ? 'selected' : ''}>❌ Solo falladas (${againCnt})</option>
              <option value="all" ${flashState.pool === 'all' ? 'selected' : ''}>📚 Todas (${FLASHCARDS.length})</option>
            </select>
          </div>
        </div>
        <div class="row-between txt-xs txt-muted">
          <span>Tarjeta ${flashState.queue.length ? flashState.idx + 1 : 0} / ${flashState.queue.length} · ✅ ${knownCnt} · ❌ ${againCnt}</span>
          <button type="button" id="btnShuffleFlash" class="btn-sm">🔀 Mezclar</button>
        </div>
      </div>
    `;

    if (!card) {
      root.innerHTML = controlsHtml + `<div class="empty">No hay flashcards con este filtro.</div>`;
    } else {
      const backHtml = card.kind === 'compare'
        ? `
          <div class="grid-2">
            <div class="box-tint tint-pri txt-xs">
              <div class="fw-bold txt-pri" style="margin-bottom:4px;">🏥 Criterio UC</div>
              <div>${escHtml(card.uc)}</div>
            </div>
            <div class="box-tint tint-ok txt-xs">
              <div class="fw-bold txt-ok" style="margin-bottom:4px;">🇨🇱 EUNACOM / Guías</div>
              <div>${escHtml(card.eunacom)}</div>
            </div>
          </div>
        `
        : `
          <div class="box-tint tint-pri">
            <div class="flash-val">${escHtml(card.back)}</div>
            ${card.note ? `<div class="txt-xs txt-muted" style="margin-top:4px;">${escHtml(card.note)}</div>` : ''}
          </div>
        `;

      root.innerHTML = controlsHtml + `
        <div class="flash-card" id="flashCardBox">
          <div class="row-between">
            <span class="badge ${card.kind === 'compare' ? 'badge-warn' : 'badge-pri'}">${card.kind === 'compare' ? '⚖️ UC vs EUNACOM' : '🔢 Dato Clave'}</span>
            <span class="code-tag">${escHtml(card.code)} · ${escHtml(card.title)}</span>
          </div>
          <div class="flash-front">${escHtml(card.front)}</div>
          ${flashState.flipped ? backHtml : `<div class="subcard txt-xs txt-muted" style="text-align:center;">👆 Toca la tarjeta para revelar la respuesta</div>`}
          <div class="row-between txt-xs">
            <a href="./${card.url}#tab=${card.kind === 'compare' ? 'tab-compare' : 'tab-1min'}" style="color:var(--primary);font-weight:700;text-decoration:none;" onclick="event.stopPropagation()">📖 Ver en ficha</a>
            <span class="txt-muted">${flashState.flipped ? '¿La dominabas?' : 'Repaso activo'}</span>
          </div>
        </div>
        <div class="grid-2">
          <button type="button" id="btnFlAgain" class="btn-error">❌ Repasar luego</button>
          <button type="button" id="btnFlOk" class="btn-success">✅ La sé → Siguiente</button>
        </div>
      `;

      document.getElementById('flashCardBox').addEventListener('click', () => {
        flashState.flipped = !flashState.flipped;
        renderFlashcards();
      });
      document.getElementById('btnFlAgain').addEventListener('click', () => {
        const p = loadProg();
        p.flash[card.uid] = 'again';
        saveProg(p);
        // Re-encola 4 tarjetas más adelante
        const insertAt = Math.min(flashState.queue.length, flashState.idx + 4);
        flashState.queue.splice(insertAt, 0, card);
        flashState.idx = (flashState.idx + 1) % flashState.queue.length;
        flashState.flipped = false;
        renderFlashcards();
      });
      document.getElementById('btnFlOk').addEventListener('click', () => {
        const p = loadProg();
        p.flash[card.uid] = 'ok';
        p.activity[todayIso()] = (p.activity[todayIso()] || 0) + 1;
        saveProg(p);
        flashState.idx = (flashState.idx + 1) % flashState.queue.length;
        flashState.flipped = false;
        renderFlashcards();
      });
    }

    document.getElementById('flDeck').addEventListener('change', e => { flashState.deck = e.target.value; buildFlashQueue(); renderFlashcards(); });
    document.getElementById('flScope').addEventListener('change', e => { flashState.scope = e.target.value; buildFlashQueue(); renderFlashcards(); });
    document.getElementById('flPool').addEventListener('change', e => { flashState.pool = e.target.value; buildFlashQueue(); renderFlashcards(); });
    document.getElementById('btnShuffleFlash').addEventListener('click', () => { buildFlashQueue(); renderFlashcards(); });
  }

  document.getElementById('simTabCases').addEventListener('click', () => { simSubMode = 'cases'; renderSimulacro(); });
  document.getElementById('simTabFlash').addEventListener('click', () => { simSubMode = 'flash'; renderSimulacro(); });
  const simTabTurnoBtn = document.getElementById('simTabTurno');
  if (simTabTurnoBtn) simTabTurnoBtn.addEventListener('click', () => { simSubMode = 'turno'; renderSimulacro(); });

  // =========================================================================
  // VISTA 3: OJO CLÍNICO (ECG/RX) & LAB GASES / ELP
  // =========================================================================
  function updateOjoStatsMini() {
    const mini = document.getElementById('ojoStatsMini');
    if (!mini) return;
    const prog = loadProg();
    if (ojoSubMode === 'gases') {
      const gTotal = (window.EunacomLabGases && window.EunacomLabGases.getTotalCount) ? window.EunacomLabGases.getTotalCount() : 20;
      const gDone = Object.values(prog.labGases || {}).filter(x => x.completed).length;
      mini.textContent = `${gDone}/${gTotal} casos dom.`;
    } else {
      const vTotal = (window.EunacomOjoClinico && window.EunacomOjoClinico.getTotalCount) ? window.EunacomOjoClinico.getTotalCount() : 32;
      const vOk = Object.values(prog.visual || {}).filter(x => x.lastCorrect === true).length;
      mini.textContent = `${vOk}/${vTotal} dominados`;
    }
  }

  function renderOjoView() {
    const tVis = document.getElementById('ojoTabVisual');
    const tGas = document.getElementById('ojoTabGases');
    if (tVis) tVis.classList.toggle('active', ojoSubMode === 'visual');
    if (tGas) tGas.classList.toggle('active', ojoSubMode === 'gases');
    updateOjoStatsMini();
    const root = document.getElementById('ojoRoot');
    if (ojoSubMode === 'gases') {
      if (window.EunacomLabGases) window.EunacomLabGases.mount(root, SHEETS, { onProgressChange: updateOjoStatsMini });
    } else {
      if (window.EunacomOjoClinico) window.EunacomOjoClinico.mount(root, SHEETS);
    }
  }

  const ojoTabVisBtn = document.getElementById('ojoTabVisual');
  if (ojoTabVisBtn) ojoTabVisBtn.addEventListener('click', () => { ojoSubMode = 'visual'; renderOjoView(); });
  const ojoTabGasBtn = document.getElementById('ojoTabGases');
  if (ojoTabGasBtn) ojoTabGasBtn.addEventListener('click', () => { ojoSubMode = 'gases'; renderOjoView(); });

  // =========================================================================
  // VISTA 4: PROGRESO, REPASO ESPACIADO Y EXPORTADOR A INBOX_HOSPITAL
  // =========================================================================
  function renderProgreso() {
    const root = document.getElementById('progresoRoot');
    const prog = loadProg();

    let mastered = 0, review = 0, pending = 0;
    const dueSheets = [];
    const upcomingSheets = [];
    const today = todayIso();
    const weekLater = addDaysIso(7);

    SHEETS.forEach(s => {
      const e = getSheetEntry(prog, s);
      if (e.status === 'mastered') mastered++;
      else if (e.status === 'review') review++;
      else pending++;
      if (isSheetDue(e)) dueSheets.push({ s, e });
      else if (e.nextReview && e.nextReview > today && e.nextReview <= weekLater) upcomingSheets.push({ s, e });
    });

    const caseVals = Object.values(prog.cases || {});
    const totalAttempts = caseVals.reduce((a, b) => a + (b.attempts || 0), 0);
    const totalCorrect = caseVals.reduce((a, b) => a + (b.correct || 0), 0);
    const accPct = totalAttempts ? Math.round((totalCorrect / totalAttempts) * 100) : 0;

    // Precisión por tipo de error
    const tagStats = {};
    caseVals.forEach(v => {
      const t = v.tag || 'LAGUNA';
      tagStats[t] = tagStats[t] || { a: 0, c: 0 };
      tagStats[t].a += v.attempts || 0;
      tagStats[t].c += v.correct || 0;
    });

    const visualVals = Object.values(prog.visual || {});
    const visualTotal = (window.EunacomOjoClinico && window.EunacomOjoClinico.getTotalCount) ? window.EunacomOjoClinico.getTotalCount() : 32;
    const visualOk = visualVals.filter(v => v.lastCorrect === true).length;
    const visualWrong = visualVals.filter(v => v.lastCorrect === false).length;

    const turnoVals = Object.values(prog.turno || {});
    const turnoTotal = (window.EunacomModoTurno && window.EunacomModoTurno.getTotalCount) ? window.EunacomModoTurno.getTotalCount() : 15;
    const turnoPassed = turnoVals.filter(v => v.passed).length;
    const turnoPerfect = turnoVals.filter(v => v.perfect).length;

    const gasesVals = Object.values(prog.labGases || {});
    const gasesTotal = (window.EunacomLabGases && window.EunacomLabGases.getTotalCount) ? window.EunacomLabGases.getTotalCount() : 20;
    const gasesDone = gasesVals.filter(v => v.completed).length;

    // Generar texto exportable para Inbox_Hospital
    const todayStudied = SHEETS.filter(s => getSheetEntry(prog, s).updatedAt === today);
    const failedToday = CASES.filter(c => prog.cases[c.uid] && prog.cases[c.uid].lastCorrect === false && prog.cases[c.uid].lastAt === today);
    const visualFailedToday = Object.entries(prog.visual || {}).filter(([, v]) => v.lastCorrect === false && v.lastAt === today);
    const turnoToday = Object.entries(prog.turno || {}).filter(([, v]) => v.lastAt === today);
    const gasesToday = Object.entries(prog.labGases || {}).filter(([, v]) => v.lastAt === today);
    const inboxLines = [];
    if (todayStudied.length) {
      todayStudied.forEach(s => {
        const st = getSheetEntry(prog, s).status;
        inboxLines.push(`- PWA Estudio ${s.code} (${s.title}): marcado ${st === 'mastered' ? 'Dominada' : 'Repasar'}`);
      });
    }
    if (failedToday.length) {
      failedToday.forEach(c => {
        inboxLines.push(`- Error ${c.code} (${c.tag}): ${c.errPerla || c.title}`);
      });
    }
    if (visualFailedToday.length) {
      visualFailedToday.forEach(([vid, v]) => {
        inboxLines.push(`- Error Ojo Clínico ${vid} (${v.modality === 'ecg' ? 'ECG' : 'Rx'}): ${v.title}`);
      });
    }
    if (turnoToday.length) {
      turnoToday.forEach(([tid, v]) => {
        inboxLines.push(`- Modo Turno ${tid} (${v.title || tid}): ${v.lastScore}/${v.maxSteps || 4} ${v.perfect ? '(Perfecto)' : (v.passed ? '(Aprobado)' : '(Repasar)')}`);
      });
    }
    if (gasesToday.length) {
      gasesToday.forEach(([gid, v]) => {
        inboxLines.push(`- Lab Gases ${gid} (${v.title || gid}): ${v.completed ? 'Dominado (2/2)' : 'Repasar'}`);
      });
    }
    if (!inboxLines.length) {
      inboxLines.push(`- Resumen PWA (${today}): ${mastered}/${SHEETS.length} fichas dominadas, ${review} en repaso, ${caseVals.length}/${CASES.length} casos vistos (${accPct}% acierto), Turno Ped ${turnoPassed}/${turnoTotal}, Ojo Clínico ${visualOk}/${visualTotal}, Lab Gases ${gasesDone}/${gasesTotal}.`);
    }
    const inboxText = inboxLines.join('\n');

    root.innerHTML = `
      <div class="grid-4">
        <div class="stat-tile">
          <div class="txt-xs txt-muted">🟢 Dominadas</div>
          <div class="stat-val txt-ok">${mastered} / ${SHEETS.length}</div>
          <div class="txt-xs txt-muted">${SHEETS.length ? Math.round((mastered / SHEETS.length) * 100) : 0}% cobertura</div>
        </div>
        <div class="stat-tile">
          <div class="txt-xs txt-muted">🎯 Simulacro</div>
          <div class="stat-val txt-pri">${accPct}%</div>
          <div class="txt-xs txt-muted">${caseVals.length}/${CASES.length} casos</div>
        </div>
        <div class="stat-tile">
          <div class="txt-xs txt-muted">🩻 Ojo Clínico</div>
          <div class="stat-val txt-pri">${visualOk} / ${visualTotal}</div>
          <div class="txt-xs txt-muted">${visualWrong ? visualWrong + ' por reforzar' : (visualVals.length + ' vistos')}</div>
        </div>
        <div class="stat-tile">
          <div class="txt-xs txt-muted">⏰ Repasos Hoy</div>
          <div class="stat-val ${dueSheets.length ? 'txt-err' : 'txt-ok'}">${dueSheets.length}</div>
          <div class="txt-xs txt-muted">${review} repaso · ${upcomingSheets.length} próx. 7d</div>
        </div>
      </div>

      <div class="grid-2">
        <button type="button" id="btnGoTurno" class="card" style="text-align:left;">
          <div class="row-between">
            <span class="fw-bold txt-sm">🏥 Modo Turno Pediátrico UC</span>
            <span class="badge badge-ok">${turnoPassed}/${turnoTotal}</span>
          </div>
          <div class="txt-xs txt-muted" style="margin-top:3px;">🏆 ${turnoPerfect} guardias 4/4 · Simulador clínico ramificado →</div>
        </button>
        <button type="button" id="btnGoGases" class="card" style="text-align:left;">
          <div class="row-between">
            <span class="fw-bold txt-sm">🧪 Lab Gases &amp; ELP</span>
            <span class="badge badge-pri">${gasesDone}/${gasesTotal}</span>
          </div>
          <div class="txt-xs txt-muted" style="margin-top:3px;">Calculadora viva + 20 casos ácido-base/ELP →</div>
        </button>
      </div>

      <div class="card stack-sm">
        <div class="row-between">
          <div class="sec-title" style="margin:0;">⏰ Agenda de Repaso Espaciado</div>
          ${dueSheets.length ? `<button type="button" id="btnQuizDue" class="btn-primary btn-sm">🎯 Practicar vencidos</button>` : ''}
        </div>
        ${dueSheets.length ? `
          <div class="sheet-list">${dueSheets.map(({ s, e }) => `
            <a class="snippet-card" href="./${s.url}">
              <div class="row-between">
                <div><span class="code-tag">${escHtml(s.code)}</span> <strong>${escHtml(s.title)}</strong></div>
                <span class="badge badge-err">Venció ${e.nextReview}</span>
              </div>
            </a>
          `).join('')}</div>
        ` : `<div class="box-tint tint-ok txt-xs">✅ Sin repasos vencidos hoy. Marca fichas como <strong>🟡 Repasar (+3d)</strong> o <strong>🟢 Dominada (+10d/+30d)</strong> para activar tu agenda automática.</div>`}
        ${upcomingSheets.length ? `
          <div class="txt-xs txt-muted fw-bold" style="margin-top:6px;">Próximos 7 días:</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            ${upcomingSheets.map(({ s, e }) => `<a class="badge badge-muted" style="text-decoration:none;" href="./${s.url}">${escHtml(s.code)} · ${e.nextReview.slice(5)}</a>`).join('')}
          </div>
        ` : ''}
      </div>

      <div class="card stack-sm">
        <div class="sec-title" style="margin:0;">📉 Precisión por Tipo de Error (Simulacro)</div>
        ${Object.keys(tagStats).length ? `
          <div class="grid-2">${Object.entries(tagStats).map(([t, v]) => {
            const p = Math.round((v.c / Math.max(1, v.a)) * 100);
            return `
              <div class="subcard">
                <div class="row-between txt-xs"><span class="mono fw-bold">${t}</span><span class="fw-bold ${p >= 80 ? 'txt-ok' : (p >= 60 ? 'txt-warn' : 'txt-err')}">${p}% (${v.c}/${v.a})</span></div>
                <div class="pbar" style="margin-top:5px;"><div class="pbar-fill" style="width:${p}%"></div></div>
              </div>`;
          }).join('')}</div>
        ` : `<div class="txt-xs txt-muted">Responde un bloque en <strong>🎯 Simulacro</strong> para ver en qué tipo de pregunta fallas más.</div>`}
      </div>

      <div class="card stack-sm">
        <div class="row-between">
          <div class="sec-title" style="margin:0;">📋 Exportar actividad a Inbox_Hospital</div>
          <button type="button" id="btnCopyInbox" class="btn-primary btn-sm">📋 Copiar texto</button>
        </div>
        <div class="txt-xs txt-muted">Pega esto en tu Google Doc <strong>Inbox_Hospital</strong> para que Antigravity actualice tus trackers CSV y bitácora a las 21:00.</div>
        <pre class="export-box">${escHtml(inboxText)}</pre>
      </div>

      <div class="card stack-sm">
        <div class="sec-title" style="margin:0;">💾 Respaldo / Transferencia de Progreso (iPhone ↔ PC)</div>
        <div class="txt-xs txt-muted">Tu avance vive 100% offline en este dispositivo. Puedes copiar un respaldo JSON o restaurarlo en otro dispositivo.</div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <button type="button" id="btnExportJson" class="btn-sm">⬇️ Copiar Backup JSON</button>
          <button type="button" id="btnImportJson" class="btn-sm">⬆️ Restaurar desde JSON</button>
          <button type="button" id="btnResetProg" class="btn-sm btn-error">🗑️ Reiniciar progreso</button>
        </div>
      </div>
    `;

    const bGoT = document.getElementById('btnGoTurno');
    if (bGoT) bGoT.addEventListener('click', () => { simSubMode = 'turno'; switchView('simulacro', true); });
    const bGoG = document.getElementById('btnGoGases');
    if (bGoG) bGoG.addEventListener('click', () => { ojoSubMode = 'gases'; switchView('ojo', true); });

    const qd = document.getElementById('btnQuizDue');
    if (qd) qd.addEventListener('click', () => {
      const codes = new Set(dueSheets.map(x => x.s.code));
      const pool = CASES.filter(c => codes.has(c.code));
      simSubMode = 'cases';
      switchView('simulacro', true);
      startQuiz(pool.length ? pool : CASES, Math.min(15, pool.length || 10), 'tutor');
    });
    document.getElementById('btnCopyInbox').addEventListener('click', () => copyText(inboxText, '¡Resumen copiado para Inbox_Hospital!'));
    document.getElementById('btnExportJson').addEventListener('click', () => copyText(JSON.stringify(prog), '¡Backup JSON copiado!'));
    document.getElementById('btnImportJson').addEventListener('click', () => {
      const raw = prompt('Pega aquí tu respaldo JSON de progreso:');
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw);
        if (typeof parsed !== 'object' || !parsed) throw new Error('inválido');
        saveProg(parsed);
        showToast('✅ Progreso restaurado');
        renderProgreso();
      } catch (e) {
        showToast('❌ JSON inválido');
      }
    });
    document.getElementById('btnResetProg').addEventListener('click', () => {
      if (!confirm('¿Borrar todo el progreso local de fichas y simulacros en este dispositivo?')) return;
      localStorage.removeItem(PROG_KEY);
      updateDueNavBadge();
      showToast('Progreso reiniciado');
      renderProgreso();
    });
  }

  // =========================================================================
  // SERVICE WORKER + BOOTSTRAP
  // =========================================================================
  const badge = document.getElementById('offlineBadge');
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').then(reg => {
      const markOk = () => { badge.textContent = '✓ Offline'; badge.className = 'badge badge-ok'; };
      if (reg.active) markOk();
      navigator.serviceWorker.ready.then(markOk);
    }).catch(() => { badge.textContent = 'Web'; });
  } else {
    badge.textContent = 'Local';
    badge.className = 'badge badge-pri';
  }

  document.getElementById('btnRefresh').addEventListener('click', async () => {
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) await reg.update();
      }
    } catch (e) {}
    location.reload();
  });

  async function init() {
    try {
      const [sRes, cRes, fRes] = await Promise.all([
        fetch('./data/sheets.json'),
        fetch('./data/cases.json'),
        fetch('./data/flashcards.json')
      ]);
      SHEETS = await sRes.json();
      CASES = await cRes.json();
      FLASHCARDS = await fRes.json();
      updateDueNavBadge();
      loadNavFromHash();
      switchView(activeView, false);

      // Carga diferida del índice full-text para no bloquear el primer render
      fetch('./data/search.json').then(r => r.json()).then(idx => {
        SEARCH_INDEX = idx;
        SEARCH_READY = true;
        if (document.getElementById('searchInput').value.trim()) renderFichas(false);
      }).catch(() => {});
    } catch (e) {
      document.getElementById('contentRoot').innerHTML =
        `<div class="empty">⚠️ No se pudieron cargar los índices locales (si estás abriendo <code>index.html</code> directo vía <code>file://</code>, ábrelo desde GitHub Pages o un servidor HTTP local).</div>`;
    }
  }

  window.addEventListener('hashchange', () => { loadNavFromHash(); switchView(activeView, false); });
  window.addEventListener('popstate', () => { loadNavFromHash(); switchView(activeView, false); });

  init();
})();
