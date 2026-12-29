'use strict';

// Main UI & game controller for Liar's Dice (防作弊吹牛骰).
(() => {
  const STORAGE_KEY = 'liars-dice:v1';
  const STORAGE_SCHEMA_VERSION = 1;
  const ALLOWED_ASSIST = new Set(['off', 'both', 'p0', 'p1']);
  const DIE_PIPS = {
    1: [[18, 18, 4.6]],
    2: [[10.5, 10.5, 3.4], [25.5, 25.5, 3.4]],
    3: [[10, 10, 3.3], [18, 18, 3.3], [26, 26, 3.3]],
    4: [[10.5, 10.5, 3.3], [25.5, 10.5, 3.3], [10.5, 25.5, 3.3], [25.5, 25.5, 3.3]],
    5: [[10, 10, 3.1], [26, 10, 3.1], [18, 18, 3.1], [10, 26, 3.1], [26, 26, 3.1]],
    6: [[10.5, 9.5, 3.0], [25.5, 9.5, 3.0], [10.5, 18, 3.0], [25.5, 18, 3.0], [10.5, 26.5, 3.0], [25.5, 26.5, 3.0]]
  };

  function makeDieSvg(face, inline) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 36 36');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', inline ? ('die-svg-inline' + (face === 1 ? ' ace' : '')) : 'die-svg');
    const pips = DIE_PIPS[face] || DIE_PIPS[1];
    for (let i = 0; i < pips.length; i++) {
      const c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', String(pips[i][0]));
      c.setAttribute('cy', String(pips[i][1]));
      c.setAttribute('r', String(pips[i][2]));
      svg.appendChild(c);
    }
    return svg;
  }

  const $ = id => document.getElementById(id);

  // App state
  let lang = 'en';
  let langPref = 'auto';
  let mode = 'ai'; // 'ai' | 'local' | 'online' | 'spectate' | 'study'
  let aiLevel = 4;
  let mySide = 0; // In AI mode: human side (0 or 1); in Online: host=0, guest=1
  let assistMode = 'off'; // 'off' | 'both' | 'p0' | 'p1'
  let evalOn = false;
  let cupHidden = false;

  // Timeline for Undo / Forward / Clickable Move History
  let timeline = [];
  let cursor = 0; // index into timeline
  let state = null;

  // Bid picker state
  let pickQty = 2;
  let pickFace = 2;

  // Study mode state
  let studyPuzzle = null;
  let studyStep = 0;
  let studyGuessMode = false;
  let studyAutoTimer = null;
  let studyReturnSnap = null;

  // Endgame setup draft
  let egDraft = { hand0: [1, 4], hand1: [3, 6], starter: 1 };

  // P2P live transport state
  let p2p = {
    peer: null,
    conn: null,
    spectators: [],
    protocol: null,
    roomCode: '',
    role: null, // 'host' | 'guest' | 'spectator'
    status: 'idle',
    verifiedRounds: []
  };

  // R163: Eye-care background + functional chrome palettes (preset + custom luminance-adaptive hex)
  const BG_PRESETS = {
    warm: { bg: '#f4f1e8', surface: '#fbf9f3', surface2: '#ece7da', btn: '#e7e2d5', active: '#dcd5c4', ink: '#2c2a26', muted: '#575247', line: '#d8d1c2', accent: '#38574a', accentHover: '#2d473c', accentInk: '#ffffff', danger: '#a93b32', dangerHover: '#8d2f27', gold: '#82571f', dark: false },
    parchment: { bg: '#dfd9cb', surface: '#e8e2d5', surface2: '#dad2c1', btn: '#d5cebe', active: '#c8c0ae', ink: '#27231e', muted: '#524b41', line: '#c4bba8', accent: '#355245', accentHover: '#294036', accentInk: '#ffffff', danger: '#a82622', dangerHover: '#8a1e1b', gold: '#7a4e15', dark: false },
    sage: { bg: '#d3dfd4', surface: '#dfe9e0', surface2: '#cddacd', btn: '#c8d6c9', active: '#bacab9', ink: '#1e2820', muted: '#465448', line: '#b4c6b6', accent: '#2c5540', accentHover: '#224232', accentInk: '#ffffff', danger: '#a42622', dangerHover: '#861e1b', gold: '#754e16', dark: false },
    slate: { bg: '#d4dce3', surface: '#e0e7ed', surface2: '#ccd5de', btn: '#c8d2dc', active: '#b9c5d1', ink: '#1d252d', muted: '#47535f', line: '#b2beca', accent: '#2b4f6e', accentHover: '#213f58', accentInk: '#ffffff', danger: '#a42622', dangerHover: '#861e1b', gold: '#754f16', dark: false },
    walnut: { bg: '#231f1b', surface: '#2e2923', surface2: '#373028', btn: '#3a332b', active: '#473e34', ink: '#f3ece0', muted: '#c2b6a3', line: '#4d443a', accent: '#7da68d', accentHover: '#6a947a', accentInk: '#141c17', danger: '#c9564e', dangerHover: '#b04740', gold: '#b5843f', dark: true },
    charcoal: { bg: '#161918', surface: '#202523', surface2: '#272e2b', btn: '#2a312e', active: '#353e3a', ink: '#eef1ed', muted: '#b1bbb5', line: '#3b4440', accent: '#7bb396', accentHover: '#67a083', accentInk: '#111814', danger: '#c9564e', dangerHover: '#b04740', gold: '#b5843f', dark: true }
  };
  const BG_SWATCH_KEYS = { warm: 'bgWarm', parchment: 'bgParchment', sage: 'bgSage', slate: 'bgSlate', walnut: 'bgWalnut', charcoal: 'bgCharcoal' };

  function hexToRgb(hex) {
    const clean = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
    if (!clean) return null;
    const n = parseInt(clean[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgbToHex(r, g, b) {
    const clamp = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
    return '#' + clamp(r) + clamp(g) + clamp(b);
  }
  function relLum([r, g, b]) {
    const f = c => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  }
  function shiftRgb(rgb, delta) {
    return [rgb[0] + delta, rgb[1] + delta, rgb[2] + delta];
  }
  function deriveCustomPalette(hex) {
    const rgb = hexToRgb(hex) || [244, 241, 232];
    const dark = relLum(rgb) < 0.32;
    return {
      bg: rgbToHex(...rgb),
      surface: rgbToHex(...shiftRgb(rgb, dark ? 14 : 11)),
      surface2: rgbToHex(...shiftRgb(rgb, dark ? 24 : -10)),
      btn: rgbToHex(...shiftRgb(rgb, dark ? 26 : -14)),
      active: rgbToHex(...shiftRgb(rgb, dark ? 38 : -26)),
      line: rgbToHex(...shiftRgb(rgb, dark ? 44 : -32)),
      ink: dark ? '#f2f0eb' : '#1f1d1a',
      muted: dark ? '#c2beb5' : '#4a4640',
      accent: dark ? '#7cb396' : '#2f5242',
      accentHover: dark ? '#67a083' : '#244033',
      accentInk: dark ? '#101814' : '#ffffff',
      danger: dark ? '#c9564e' : '#a82622',
      dangerHover: dark ? '#b04740' : '#8a1e1b',
      gold: dark ? '#b5843f' : '#7a4e15',
      dark
    };
  }
  function applyBgTheme(themeKey, customHex) {
    const p = themeKey === 'custom' ? deriveCustomPalette(customHex) : (BG_PRESETS[themeKey] || BG_PRESETS.warm);
    const root = document.documentElement.style;
    root.setProperty('--bg', p.bg);
    root.setProperty('--surface', p.surface);
    root.setProperty('--surface-2', p.surface2);
    root.setProperty('--btn', p.btn);
    root.setProperty('--btn-active', p.active);
    root.setProperty('--ink', p.ink);
    root.setProperty('--muted', p.muted);
    root.setProperty('--line', p.line);
    root.setProperty('--border', p.line);
    root.setProperty('--accent', p.accent);
    root.setProperty('--primary', p.accent);
    root.setProperty('--accent-hover', p.accentHover);
    root.setProperty('--primary-hover', p.accentHover);
    root.setProperty('--accent-ink', p.accentInk);
    root.setProperty('--danger', p.danger);
    root.setProperty('--danger-hover', p.dangerHover);
    root.setProperty('--gold', p.gold);
    document.body.dataset.bgDark = p.dark ? '1' : '0';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', p.bg);
    for (const sw of document.querySelectorAll('.bg-swatch')) {
      sw.setAttribute('aria-checked', sw.dataset.bgTheme === themeKey ? 'true' : 'false');
    }
    if ($('bgColorPicker')) {
      $('bgColorPicker').value = themeKey === 'custom' && /^#[0-9a-f]{6}$/i.test(customHex || '') ? customHex : p.bg;
    }
  }

  let bgTheme = 'warm';
  let bgCustom = '#f4f1e8';
  let aiTimer = null;
  let toastTimer = null;
  let pendingConsent = null;
  let newGameConfirmUntil = 0;
  let resignConfirmUntil = 0;

  function t(key) {
    return (messages[lang] && messages[lang][key]) || (messages.en && messages.en[key]) || '';
  }

  function currentState() {
    return timeline[cursor] || state;
  }

  function isMatchActive() {
    const s = currentState();
    return Boolean(s && s.phase === 'bidding' && s.log.length > 0);
  }
  window.isMatchActive = isMatchActive;

  function showToast(msg) {
    const el = $('appToast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    el.classList.add('visible');
    try {
      if (typeof el.showPopover === 'function') {
        if (el.matches(':popover-open')) el.hidePopover();
        el.showPopover();
      }
    } catch { /* fallback to fixed overlay */ }
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove('visible');
      try {
        if (typeof el.hidePopover === 'function' && el.matches(':popover-open')) el.hidePopover();
      } catch { /* ignore */ }
      el.hidden = true;
    }, 1800);
  }

  function showFatalNotice() {
    const box = $('fatalNotice');
    if (box) box.hidden = false;
  }

  function resetToSafeState() {
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore storage errors */ }
    const box = $('fatalNotice');
    if (box) box.hidden = true;
    mode = 'ai';
    aiLevel = 4;
    assistMode = 'off';
    cupHidden = false;
    if ($('levelSelect')) $('levelSelect').value = String(aiLevel);
    if ($('agreementInput')) $('agreementInput').value = '';
    try {
      resetTimeline(LiarsEngine.createMatch());
    } catch {
      window.history.go(0);
    }
  }

  function sanitizePrefs(rawObj) {
    if (!rawObj || typeof rawObj !== 'object' || Array.isArray(rawObj)) return null;
    const lv = Number(rawObj.aiLevel);
    const rules = rawObj.rules && typeof rawObj.rules === 'object'
      ? LiarsEngine.normalizeRules(rawObj.rules)
      : undefined;
    return {
      schemaVersion: STORAGE_SCHEMA_VERSION,
      langPref: typeof rawObj.langPref === 'string' && (rawObj.langPref === 'auto' || messages[rawObj.langPref])
        ? rawObj.langPref : 'auto',
      aiLevel: Number.isInteger(lv) && lv >= 1 && lv <= 6 ? lv : 4,
      assistMode: ALLOWED_ASSIST.has(rawObj.assistMode) ? rawObj.assistMode : 'off',
      rules,
      agreement: typeof rawObj.agreement === 'string' ? rawObj.agreement.slice(0, 120) : '',
      bgTheme: rawObj.bgTheme === 'custom' || (typeof rawObj.bgTheme === 'string' && Object.hasOwn(BG_PRESETS, rawObj.bgTheme)) ? rawObj.bgTheme : 'warm',
      bgCustom: typeof rawObj.bgCustom === 'string' && /^#[0-9a-f]{6}$/i.test(rawObj.bgCustom) ? rawObj.bgCustom : '#f4f1e8',
      snapshot: typeof rawObj.snapshot === 'string' ? rawObj.snapshot : null
    };
  }

  function savePrefs() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        schemaVersion: STORAGE_SCHEMA_VERSION,
        langPref,
        aiLevel,
        assistMode,
        bgTheme,
        bgCustom,
        rules: state ? state.rules : LiarsEngine.DEFAULT_RULES,
        agreement: state ? state.agreement : '',
        snapshot: state && mode !== 'online' && mode !== 'spectate' ? LiarsEngine.encodeState(state) : null
      }));
    } catch { /* ignore storage quota or private-mode errors */ }
  }

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      const clean = sanitizePrefs(parsed);
      if (!clean) {
        try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
        return null;
      }
      return clean;
    } catch {
      try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
      return null;
    }
  }

  // Language setup
  function initLanguage(savedPref) {
    const params = new URLSearchParams(location.search);
    const urlLang = matchLanguage(params.get('lang'));
    langPref = savedPref || 'auto';
    if (urlLang) lang = urlLang;
    else if (langPref !== 'auto' && messages[langPref]) lang = langPref;
    else lang = detectLanguage(navigator.languages, navigator.language);

    const sel = $('language');
    sel.innerHTML = '';
    const autoOpt = document.createElement('option');
    autoOpt.value = 'auto';
    autoOpt.textContent = t('auto');
    sel.appendChild(autoOpt);
    for (const [code, dict] of Object.entries(messages)) {
      const opt = document.createElement('option');
      opt.value = code;
      opt.textContent = dict.name;
      sel.appendChild(opt);
    }
    sel.value = urlLang ? urlLang : langPref;
    applyTranslations();
  }

  function applyTranslations() {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.title = t('title');
    for (const el of document.querySelectorAll('[data-text]')) {
      const key = el.dataset.text;
      if (key) el.textContent = t(key);
    }
    for (const el of document.querySelectorAll('[data-placeholder]')) {
      const key = el.dataset.placeholder;
      if (key) el.placeholder = t(key);
    }
    const sel = $('language');
    if (sel && sel.options[0]) sel.options[0].textContent = t('auto');
    if ($('shareBtn')) {
      $('shareBtn').setAttribute('aria-label', t('share'));
      $('shareBtn').title = t('share');
    }
    if ($('help')) {
      $('help').setAttribute('aria-label', t('help'));
      $('help').title = t('help');
    }
    if ($('language')) $('language').setAttribute('aria-label', t('language'));
    if ($('levelSelect')) $('levelSelect').setAttribute('aria-label', t('modeAi'));
    if ($('qtyMinus')) $('qtyMinus').setAttribute('aria-label', t('bidQty') + ' -1');
    if ($('qtyPlus')) $('qtyPlus').setAttribute('aria-label', t('bidQty') + ' +1');
    for (const c of document.querySelectorAll('.close-btn, #close')) {
      c.setAttribute('aria-label', t('close'));
    }
    for (const sw of document.querySelectorAll('.bg-swatch')) {
      const lbl = t(BG_SWATCH_KEYS[sw.dataset.bgTheme] || 'bgWarm');
      if (lbl) { sw.setAttribute('aria-label', lbl); sw.title = lbl; }
    }
    if ($('bgThemeSwatches')) $('bgThemeSwatches').setAttribute('aria-label', t('bgThemeLabel'));
    if ($('bgColorPicker')) { $('bgColorPicker').setAttribute('aria-label', t('bgCustom')); $('bgColorPicker').title = t('bgCustom'); }
    if ($('version') && typeof RELEASE !== 'undefined') $('version').textContent = RELEASE;
    updatePureHint();
    renderAll();
  }

  // Timeline helpers
  function resetTimeline(initialState) {
    clearTimeout(aiTimer);
    state = initialState;
    timeline = [LiarsEngine.cloneState(initialState)];
    cursor = 0;
    syncPickerToLegal();
    savePrefs();
    renderAll();
    maybeTriggerAI();
  }

  function pushState(nextState) {
    clearTimeout(aiTimer);
    if (cursor < timeline.length - 1) {
      timeline = timeline.slice(0, cursor + 1);
    }
    timeline.push(LiarsEngine.cloneState(nextState));
    cursor = timeline.length - 1;
    state = timeline[cursor];
    syncPickerToLegal();
    savePrefs();
    renderAll();
    maybeTriggerAI();
  }

  function viewerSide() {
    if (mode === 'ai') return mySide;
    if (mode === 'online') return p2p.protocol ? p2p.protocol.mySide : 0;
    if (mode === 'local') {
      const s = currentState();
      return s ? s.turn : 0;
    }
    if (mode === 'study') return 0;
    return 0;
  }

  function canHumanAct() {
    const s = currentState();
    if (!s || s.phase !== 'bidding') return false;
    if (mode === 'spectate') return false;
    if (mode === 'study') return studyGuessMode;
    if (mode === 'ai') return s.turn === mySide;
    if (mode === 'local') return true;
    if (mode === 'online') {
      return Boolean(p2p.protocol && p2p.protocol.roundState.commitsReady && s.turn === p2p.protocol.mySide);
    }
    return false;
  }

  function isAssistAllowedFor(side) {
    if (mode === 'ai' || mode === 'study') return true;
    if (mode === 'spectate') return false;
    if (assistMode === 'both') return true;
    if (assistMode === 'p0' && side === 0) return true;
    if (assistMode === 'p1' && side === 1) return true;
    return false;
  }

  function syncPickerToLegal() {
    const s = currentState();
    if (!s || s.phase !== 'bidding') return;
    if (LiarsEngine.isValidBid(s, pickQty, pickFace)) return;
    const legal = LiarsEngine.getLegalBids(s);
    if (legal.length > 0) {
      pickQty = legal[0].qty;
      pickFace = legal[0].face;
    }
  }

  // Rendering
  function renderDiceRow(container, dice, hidden, matchedFace, rules, pureActive) {
    container.innerHTML = '';
    for (let i = 0; i < dice.length; i++) {
      const d = dice[i];
      const span = document.createElement('span');
      span.className = 'die';
      if (hidden) {
        span.classList.add('hidden-die');
        span.textContent = '?';
      } else {
        span.setAttribute('aria-label', String(d));
        span.appendChild(makeDieSvg(d, false));
        if (d === 1) span.classList.add('ace');
        const wild = LiarsEngine.isWildActive(rules, pureActive, matchedFace || 2);
        if (d === 1 && rules.wildOnes && !pureActive) span.classList.add('wild');
        if (matchedFace && (d === matchedFace || (wild && d === 1))) span.classList.add('matched');
      }
      container.appendChild(span);
    }
  }

  function formatPlayerName(side) {
    if (mode === 'ai') return side === mySide ? t('myCup') : t('aiName');
    if (mode === 'online') return side === (p2p.protocol ? p2p.protocol.mySide : 0) ? t('myCup') : t('oppCup');
    return side === 0 ? t('p0Name') : t('p1Name');
  }

  function formatBidShort(qty, face) {
    return qty + ' × ' + face;
  }

  function renderAll() {
    const s = currentState();
    if (!s) return;

    const isP2PMode = mode === 'online' || mode === 'spectate';

    // Mode badge
    const badgeMap = { ai: 'modeAi', local: 'modeLocal', online: 'modeOnline', spectate: 'modeSpectate', study: 'modeStudy' };
    $('modeBadge').textContent = t(badgeMap[mode] || 'modeAi');
    $('levelSelect').hidden = (mode !== 'ai');

    // Rule summary
    const r = s.rules;
    const parts = [r.initialDice + ' ' + t('diceLeft')];
    parts.push(r.wildOnes ? t('wildOn') : t('wildOff'));
    if (r.wildOnes && r.pureOnOne === 'dudo') parts.push(t('rulePureDudo'));
    else if (r.wildOnes && r.pureOnOne === 'same') parts.push(t('rulePureSame'));
    if (r.allowExact) parts.push(t('exactOn'));
    $('ruleSummary').textContent = parts.join(' · ');

    // Commit badge (shown only in P2P / Spectate modes to keep solo table clean)
    const cb = $('commitBadge');
    cb.hidden = !isP2PMode;
    cb.className = 'commit-pill';
    if (p2p.protocol && p2p.protocol.roundState.cheatDetected) {
      cb.textContent = '! ' + t('cheatAlert');
      cb.classList.add('cheat');
    } else if (s.phase === 'round_over' || s.phase === 'game_over') {
      cb.textContent = t('commitVerified');
      cb.classList.add('verified');
    } else {
      cb.textContent = t('commitLocked');
    }

    // Agreement banner
    const ag = $('agreementBanner');
    if (s.agreement) {
      ag.hidden = false;
      ag.innerHTML = '';
      const pill = document.createElement('span');
      pill.className = 'tag-pill';
      pill.textContent = t('pledgeTag');
      const txt = document.createElement('span');
      txt.textContent = s.agreement;
      ag.append(pill, txt);
    } else {
      ag.hidden = true;
    }

    // Determine bottom (viewer) and top (opponent) sides
    const bottomSide = viewerSide();
    const topSide = 1 - bottomSide;
    const revealed = s.phase === 'round_over' || s.phase === 'game_over';
    const matchFace = revealed && s.lastResolution ? s.lastResolution.bidFace : (s.currentBid ? s.currentBid.face : null);

    $('oppLabel').textContent = formatPlayerName(topSide);
    $('myLabel').textContent = formatPlayerName(bottomSide);
    $('oppCount').textContent = s.diceCount[topSide] + ' ' + t('diceLeft');
    $('myCount').textContent = s.diceCount[bottomSide] + ' ' + t('diceLeft');

    // Render dice: opponent is hidden until revealed; spectator sees both hidden until revealed
    const hideTop = !revealed;
    const hideBottom = (mode === 'spectate' && !revealed) || (cupHidden && !revealed);
    const topDice = s.hands[topSide].length === s.diceCount[topSide]
      ? s.hands[topSide]
      : new Array(s.diceCount[topSide]).fill(1);
    const bottomDice = s.hands[bottomSide].length === s.diceCount[bottomSide]
      ? s.hands[bottomSide]
      : new Array(s.diceCount[bottomSide]).fill(1);

    renderDiceRow($('oppDice'), topDice, hideTop, revealed ? matchFace : null, r, s.pureActive);
    renderDiceRow($('myDice'), bottomDice, hideBottom, matchFace, r, s.pureActive);

    $('oppCommitText').hidden = !isP2PMode;
    $('myCommitText').hidden = !isP2PMode;
    $('oppCommitText').textContent = isP2PMode && s.commits[topSide] ? ('SHA-256: ' + s.commits[topSide].slice(0, 16) + '…') : '';
    $('myCommitText').textContent = isP2PMode && s.commits[bottomSide] ? ('SHA-256: ' + s.commits[bottomSide].slice(0, 16) + '…') : '';

    // Center table
    $('roundLabel').textContent = 'R' + s.round;
    $('totalDiceLabel').textContent = t('totalDice') + ': ' + LiarsEngine.totalDice(s);
    $('pureTag').hidden = !s.pureActive;

    const bidBox = $('currentBidBox');
    if (s.currentBid) {
      bidBox.innerHTML = '';
      const who = document.createElement('span');
      who.textContent = formatPlayerName(s.currentBid.by) + ': ' + s.currentBid.qty + ' × ';
      bidBox.append(who, makeDieSvg(s.currentBid.face, true));
    } else {
      bidBox.innerHTML = '';
      const ph = document.createElement('span');
      ph.className = 'bid-placeholder';
      ph.textContent = t('noBidYet');
      bidBox.appendChild(ph);
    }

    // Status & resolution
    const resBox = $('resolutionBox');
    if (s.lastResolution) {
      const lr = s.lastResolution;
      resBox.hidden = false;
      const winName = formatPlayerName(lr.winnerOfRound);
      const loseName = formatPlayerName(lr.loser);
      resBox.innerHTML = '';
      const lead = document.createElement('span');
      lead.textContent = lr.bidQty + ' × ';
      const mid = document.createElement('span');
      mid.textContent = ' → ' + lr.actual + ' | ' +
        (s.phase === 'game_over' ? (t('winnerTag') + ': ' + winName) : (winName + ' ✓ · ' + loseName + ' -1'));
      resBox.append(lead, makeDieSvg(lr.bidFace, true), mid);
    } else {
      resBox.hidden = true;
    }

    if (s.phase === 'game_over') {
      $('statusBanner').textContent = t('winnerTag') + ': ' + formatPlayerName(s.winner) + '!';
    } else if (s.phase === 'round_over') {
      $('statusBanner').textContent = t('nextRound') + ' →';
    } else if (mode === 'online' && p2p.protocol && !p2p.protocol.roundState.commitsReady) {
      $('statusBanner').textContent = t('p2pWaiting');
    } else {
      $('statusBanner').textContent = formatPlayerName(s.turn) + ' · ' + (s.currentBid ? t('currentBid') : t('placeBid'));
    }

    // Bid picker & action buttons
    const canAct = canHumanAct();
    const isBidding = s.phase === 'bidding';
    const isRoundOver = s.phase === 'round_over';
    const isGameOver = s.phase === 'game_over';
    const minQForPick = LiarsEngine.minBidForFace(s, pickFace);
    const maxQ = LiarsEngine.totalDice(s);

    if ($('bidPicker')) $('bidPicker').hidden = !isBidding;
    $('qtyVal').textContent = String(pickQty);
    $('qtyMinus').disabled = !canAct || minQForPick === null || pickQty <= minQForPick;
    $('qtyPlus').disabled = !canAct || minQForPick === null || pickQty >= maxQ;
    for (const btn of $('facePicker').querySelectorAll('.face-btn')) {
      const f = Number(btn.dataset.face);
      btn.classList.toggle('selected', f === pickFace);
      const minQ = LiarsEngine.minBidForFace(s, f);
      btn.disabled = !canAct || minQ === null;
    }
    const validPick = LiarsEngine.isValidBid(s, pickQty, pickFace);
    $('bidBtn').hidden = !isBidding;
    $('bidBtn').disabled = !canAct || !validPick;
    $('bidBtn').textContent = t('placeBid') + ' ' + formatBidShort(pickQty, pickFace);
    $('dudoBtn').hidden = !isBidding;
    $('dudoBtn').disabled = !canAct || !s.currentBid;
    $('exactBtn').hidden = !isBidding || !r.allowExact;
    $('exactBtn').disabled = !canAct || !s.currentBid;
    $('nextRoundBtn').hidden = !(isRoundOver && mode !== 'spectate' && mode !== 'study');
    if ($('rematchBtn')) $('rematchBtn').hidden = !(isGameOver && mode !== 'spectate' && mode !== 'study');

    const qShare = $('quickShareBtn');
    if (qShare) qShare.hidden = !((isRoundOver || isGameOver) && mode !== 'spectate');
    $('actionPad').hidden = (mode === 'spectate' || (mode === 'study' && !studyGuessMode && !isBidding));

    // Study controls
    $('studyBar').hidden = (mode !== 'study');
    $('backToStudyBtn').hidden = !(studyReturnSnap && mode !== 'study');

    // P2P bar
    $('p2pBar').hidden = !isP2PMode;
    if (isP2PMode) {
      $('p2pRoomBadge').textContent = 'Room ' + p2p.roomCode;
      $('p2pSpecBadge').textContent = t('spectatorsTag') + ' ' + p2p.spectators.length + '/' + LiarsP2P.MAX_SPECTATORS;
      $('p2pResignBtn').hidden = (mode === 'spectate');
    }

    // Undo / Forward / Swap / AI Move / Eval buttons
    $('undoBtn').disabled = (cursor <= 0 || mode === 'spectate' || mode === 'study' || (mode === 'online' && revealed));
    $('forwardBtn').disabled = (cursor >= timeline.length - 1 || mode === 'online' || mode === 'spectate' || mode === 'study');
    $('swapBtn').disabled = (mode !== 'ai');
    $('aiMoveBtn').disabled = (!canAct || mode === 'online' || !isAssistAllowedFor(s.turn));
    $('evalBtn').setAttribute('aria-pressed', evalOn ? 'true' : 'false');

    renderLog(s);
    renderEval(s);
  }

  function renderLog(s) {
    const ul = $('moveLog');
    ul.innerHTML = '';
    $('logCount').textContent = String(s.log.length);
    if (s.log.length === 0) {
      const li = document.createElement('li');
      li.textContent = t('logEmpty');
      ul.appendChild(li);
      return;
    }
    s.log.forEach((entry, idx) => {
      const li = document.createElement('li');
      const left = document.createElement('span');
      const actText = entry.type === 'bid'
        ? formatBidShort(entry.qty, entry.face) + (entry.brokeWild ? (' [' + t('pureShort') + ']') : '')
        : (entry.type === 'dudo' ? t('callDudo') : t('callExact')) + ' (' + entry.actual + ')';
      left.textContent = 'R' + entry.round + ' · ' + formatPlayerName(entry.by) + ': ' + actText;
      const right = document.createElement('small');
      right.textContent = '#' + entry.ply;
      li.append(left, right);
      if (idx + 1 === cursor) li.classList.add('active');
      li.addEventListener('click', () => {
        if (mode === 'online' || mode === 'spectate') return;
        const targetIdx = Math.min(timeline.length - 1, idx + 1);
        if (targetIdx >= 0 && targetIdx < timeline.length) {
          cursor = targetIdx;
          state = timeline[cursor];
          syncPickerToLegal();
          renderAll();
          if (mode === 'ai') maybeTriggerAI();
        }
      });
      ul.appendChild(li);
    });
    ul.scrollTop = ul.scrollHeight;
  }

  function renderEval(s) {
    const panel = $('evalPanel');
    const side = viewerSide();
    if (!evalOn || mode === 'spectate' || !isAssistAllowedFor(side)) {
      panel.hidden = true;
      return;
    }
    panel.hidden = false;
    const oppLv = mode === 'ai' ? aiLevel : 6;
    const res = LiarsAI.evaluatePosition(s, side, oppLv);
    const pct = Math.round(res.winProb * 100);
    $('evalRateText').textContent = pct + '%';
    $('evalBarFill').style.width = pct + '%';

    if (res.best) {
      const b = res.best;
      const moveLabel = b.type === 'bid' ? formatBidShort(b.qty, b.face)
        : (b.type === 'dudo' ? t('callDudo') : t('callExact'));
      $('evalBestText').textContent = t('evalBest') + ': ' + moveLabel + ' (' + Math.round(b.winProb * 100) + '%)';
    } else {
      $('evalBestText').textContent = '';
    }
    const extras = [];
    if (res.dudoProb !== null) extras.push('Dudo: ' + Math.round(res.dudoProb * 100) + '%');
    if (res.exactProb !== null) extras.push('Exact: ' + Math.round(res.exactProb * 100) + '%');
    if (mode === 'ai' && aiLevel < 6) extras.push('vs Lv.' + aiLevel);
    $('evalExtraText').textContent = extras.join(' · ');
  }

  // Player actions
  function performAction(action) {
    const s = currentState();
    if (!s || s.phase !== 'bidding') return;

    if (mode === 'study' && studyGuessMode && studyPuzzle) {
      const expected = studyPuzzle.moves[studyStep];
      const match = expected && expected.type === action.type &&
        (action.type !== 'bid' || (expected.qty === action.qty && expected.face === action.face));
      const hint = expected.type === 'bid' ? formatBidShort(expected.qty, expected.face) : expected.type.toUpperCase();
      showToast(match ? ('✓ ' + t('studyCorrect')) : ('✗ ' + t('studyWrong') + ' — ' + hint));
      if (match) stepStudy(studyStep + 1);
      return;
    }

    let next;
    try {
      if (action.type === 'bid') next = LiarsEngine.applyBid(s, action.qty, action.face);
      else if (action.type === 'dudo') next = LiarsEngine.applyChallenge(s);
      else if (action.type === 'exact') next = LiarsEngine.applyExact(s);
      else return;
    } catch (err) {
      showToast(err.message);
      return;
    }

    if (mode === 'online' && p2p.protocol && p2p.conn) {
      const pkt = p2p.protocol.makeActionPacket(action, s.round);
      p2p.conn.send(pkt);
      if (action.type === 'dudo' || action.type === 'exact') {
        // Record showdown type so both peers resolve Exact vs Dudo identically on reveal
        p2p.pendingShowdown = action.type;
        p2p.conn.send(p2p.protocol.makeRevealPacket(s.round));
        showToast(t('p2pWaiting'));
        return;
      }
      pushState(next);
      broadcastSpectators();
      return;
    }

    pushState(next);

    // Local 2P: show pass-device cover when switching turn during bidding
    if (mode === 'local' && next.phase === 'bidding') {
      showPassCover(next.turn);
    }
  }

  function showPassCover(nextTurn) {
    $('passDesc').textContent = formatPlayerName(nextTurn);
    $('passCover').hidden = false;
  }

  function maybeTriggerAI() {
    if (mode !== 'ai') return;
    const s = currentState();
    if (!s || s.phase !== 'bidding' || s.turn === mySide) return;
    clearTimeout(aiTimer);
    const timer = aiTimer = setTimeout(() => {
      if (aiTimer !== timer || mode !== 'ai' || currentState() !== s) return;
      const cur = currentState();
      if (!cur || cur.phase !== 'bidding' || cur.turn === mySide) return;
      const act = LiarsAI.chooseAction(cur, aiLevel);
      performAction(act);
    }, 280);
  }

  function handleNextRound() {
    const s = currentState();
    if (!s || s.phase !== 'round_over') return;
    const next = LiarsEngine.startNextRound(s);
    if (mode === 'online' && p2p.protocol && p2p.conn) {
      const myDice = LiarsEngine.rollDice(next.diceCount[p2p.protocol.mySide]);
      next.hands[p2p.protocol.mySide] = myDice;
      const commitPkt = p2p.protocol.resetRound(next.round, myDice);
      next.commits[p2p.protocol.mySide] = commitPkt.commit;
      p2p.conn.send({ type: 'next_round', roomCode: p2p.roomCode, matchId: p2p.protocol.matchId, round: next.round, seq: p2p.protocol.nextSeq(), from: p2p.protocol.mySide });
      p2p.conn.send(commitPkt);
      pushState(next);
      broadcastSpectators();
      return;
    }
    pushState(next);
    if (mode === 'local') showPassCover(next.turn);
  }

  // Mutual-consent Undo (Constitution Rule #4: unconditional vs AI, mutual consent vs human)
  function requestUndo() {
    if (cursor <= 0) return;
    if (mode === 'ai') {
      // Unconditional Undo vs Computer: step back to human's last decision point
      let target = cursor - 1;
      while (target > 0 && timeline[target].turn !== mySide && timeline[target].phase === 'bidding') {
        target -= 1;
      }
      cursor = target;
      state = timeline[cursor];
      syncPickerToLegal();
      renderAll();
      return;
    }
    if (mode === 'local') {
      openConsent(t('undo'), t('p2pUndoAsk'), () => {
        cursor = Math.max(0, cursor - 1);
        state = timeline[cursor];
        syncPickerToLegal();
        renderAll();
      });
      return;
    }
    if (mode === 'online' && p2p.protocol && p2p.conn) {
      const cur = currentState();
      if (!cur || cur.phase !== 'bidding') return;
      p2p.conn.send({
        type: 'undo_req',
        roomCode: p2p.roomCode,
        matchId: p2p.protocol.matchId,
        round: cur.round,
        seq: p2p.protocol.nextSeq(),
        from: p2p.protocol.mySide
      });
      showToast(t('p2pWaiting'));
    }
  }

  function openConsent(title, msg, onAccept, onDecline) {
    $('consentTitle').textContent = title;
    $('consentMsg').textContent = msg;
    pendingConsent = { onAccept, onDecline };
    $('consentDialog').showModal();
  }

  // Study Mode
  function renderStudyList() {
    const q = $('studySearchInput').value;
    const cat = $('studyCatSelect').value;
    const list = LiarsClassics.list(q, cat);
    const box = $('studyList');
    box.innerHTML = '';
    for (const p of list) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'study-item';
      const title = document.createElement('strong');
      title.textContent = (lang.startsWith('zh') ? p.title['zh-TW'] : p.title.en);
      const desc = document.createElement('small');
      desc.textContent = (lang.startsWith('zh') ? p.desc['zh-TW'] : p.desc.en);
      btn.append(title, desc);
      btn.addEventListener('click', () => {
        $('modeDialog').close();
        loadStudyPuzzle(p);
      });
      box.appendChild(btn);
    }
  }

  function loadStudyPuzzle(puzzle) {
    clearInterval(studyAutoTimer);
    studyPuzzle = puzzle;
    studyStep = 0;
    studyGuessMode = false;
    studyReturnSnap = null;
    mode = 'study';
    stepStudy(0);
  }

  function stepStudy(targetStep) {
    if (!studyPuzzle) return;
    const maxStep = studyPuzzle.moves.length;
    studyStep = Math.max(0, Math.min(maxStep, targetStep));
    let s = LiarsEngine.createMatch({
      rules: studyPuzzle.rules,
      hand0: studyPuzzle.hand0,
      hand1: studyPuzzle.hand1,
      starter: studyPuzzle.starter
    });
    const frames = [LiarsEngine.cloneState(s)];
    for (let i = 0; i < studyStep; i++) {
      const m = studyPuzzle.moves[i];
      if (m.type === 'bid') s = LiarsEngine.applyBid(s, m.qty, m.face);
      else if (m.type === 'dudo') s = LiarsEngine.applyChallenge(s);
      else if (m.type === 'exact') s = LiarsEngine.applyExact(s);
      frames.push(LiarsEngine.cloneState(s));
    }
    timeline = frames;
    cursor = frames.length - 1;
    state = timeline[cursor];
    $('studyPuzzleTitle').textContent = (lang.startsWith('zh') ? studyPuzzle.title['zh-TW'] : studyPuzzle.title.en) +
      ' (' + studyStep + '/' + maxStep + ')';
    const prevMove = studyStep > 0 ? studyPuzzle.moves[studyStep - 1] : null;
    const noteObj = prevMove && prevMove.note ? prevMove.note : studyPuzzle.desc;
    $('studyPuzzleNote').textContent = lang.startsWith('zh') ? noteObj['zh-TW'] : noteObj.en;
    syncPickerToLegal();
    renderAll();
  }

  // Endgame Dice Setup
  function renderEndgameEditor() {
    $('egP0Count').textContent = String(egDraft.hand0.length);
    $('egP1Count').textContent = String(egDraft.hand1.length);
    $('egStarterSelect').value = String(egDraft.starter);
    for (const [key, containerId] of [['hand0', 'egP0Dice'], ['hand1', 'egP1Dice']]) {
      const box = $(containerId);
      box.innerHTML = '';
      egDraft[key].forEach((val, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'eg-die-btn' + (val === 1 ? ' ace' : '');
        btn.setAttribute('aria-label', String(val));
        btn.appendChild(makeDieSvg(val, false));
        btn.addEventListener('click', () => {
          egDraft[key][idx] = (egDraft[key][idx] % 6) + 1;
          renderEndgameEditor();
        });
        box.appendChild(btn);
      });
    }
  }

  function startEndgameMatch(draft) {
    mode = 'ai';
    mySide = 0;
    const r = readRulesForm();
    const s = LiarsEngine.createMatch({
      rules: r,
      hand0: draft.hand0,
      hand1: draft.hand1,
      starter: draft.starter,
      agreement: $('agreementInput').value
    });
    resetTimeline(s);
  }

  // Rules form helpers
  function readRulesForm() {
    return LiarsEngine.normalizeRules({
      initialDice: Number($('ruleInitialSelect').value) || 5,
      wildOnes: $('ruleWildCheck').checked,
      pureOnOne: $('rulePureSelect').value,
      allowExact: $('ruleExactCheck').checked
    });
  }

  function updatePureHint() {
    const el = $('rulePureHint');
    const sel = $('rulePureSelect');
    if (!el || !sel) return;
    const keyMap = { dudo: 'rulePureDudoHint', same: 'rulePureSameHint', off: 'rulePureOffHint' };
    el.textContent = t(keyMap[sel.value] || 'rulePureDudoHint');
  }

  function syncRulesForm(r) {
    $('ruleInitialSelect').value = String(r.initialDice);
    $('ruleWildCheck').checked = Boolean(r.wildOnes);
    $('rulePureSelect').value = r.pureOnOne;
    $('ruleExactCheck').checked = Boolean(r.allowExact);
    $('assistSelect').value = assistMode;
    updatePureHint();
  }

  // Share, QR Code & Settlement Proof Canvas Image
  function cleanShareUrl() {
    const fallback = 'https://peterkuo.github.io/liars-dice/';
    const isProd = location.origin === 'https://peterkuo.github.io';
    const base = (location.origin === 'null' || location.protocol === 'file:' || isProd)
      ? fallback
      : (location.origin + location.pathname);
    if ((mode === 'online' || mode === 'spectate') && p2p.roomCode) {
      return base + '?room=' + encodeURIComponent(p2p.roomCode);
    }
    return base;
  }

  function buildResultShareText() {
    const s = currentState();
    if (!s) return t('subtitle');
    const parts = [t('title')];
    if (s.phase === 'game_over' && s.winner !== null) {
      parts.push(t('winnerTag') + ': ' + formatPlayerName(s.winner) + ' (' + s.diceCount[0] + ':' + s.diceCount[1] + ')');
    } else if (s.lastResolution) {
      parts.push('R' + s.round + ' · ' + formatPlayerName(s.lastResolution.winnerOfRound) + ' ✓ (' + s.diceCount[0] + ':' + s.diceCount[1] + ')');
    }
    if (s.agreement) parts.push(t('pledgeTag') + ': ' + s.agreement);
    parts.push(t('commitVerified'));
    return parts.join(' | ');
  }

  function shareResultOrOpenProof() {
    const url = cleanShareUrl();
    const text = buildResultShareText();
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      navigator.share({ title: t('title'), text, url }).catch(err => {
        if (err && err.name === 'AbortError') return;
        openShareDialog();
      });
      return;
    }
    openShareDialog();
  }

  function shareAppClean() {
    const url = cleanShareUrl();
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      navigator.share({ title: t('title'), text: t('subtitle'), url }).catch(err => {
        if (err && err.name === 'AbortError') return;
        copyText(url);
      });
      return;
    }
    copyText(url);
  }

  function openShareDialog() {
    const url = cleanShareUrl();
    $('shareUrlInput').value = url;
    const qrBox = $('shareQrBox');
    qrBox.innerHTML = '';
    try {
      if (typeof QrEncode === 'function') {
        qrBox.innerHTML = QrEncode(url, 'svg');
      }
    } catch { /* fallback if QR fails */ }
    $('shareDialog').showModal();
  }

  function downloadProofImage() {
    const s = currentState();
    if (!s) return;
    const canvas = document.createElement('canvas');
    canvas.width = 760;
    canvas.height = 460;
    const ctx = canvas.getContext('2d');
    const maxW = canvas.width - 80;
    ctx.fillStyle = '#f4f1e8';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#38574a';
    ctx.lineWidth = 8;
    ctx.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);

    ctx.fillStyle = '#38574a';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(t('title') + ' · ' + t('commitVerified'), 40, 68, maxW);

    ctx.fillStyle = '#2c2a26';
    ctx.font = '20px system-ui, sans-serif';
    const agText = s.agreement ? (t('pledgeTag') + ': ' + s.agreement) : (t('pledgeTag') + ': —');
    ctx.fillText(agText, 40, 118, maxW);

    const statusLine = s.phase === 'game_over'
      ? (t('winnerTag') + ': ' + formatPlayerName(s.winner) + '  (' + s.diceCount[0] + ' : ' + s.diceCount[1] + ')')
      : ('Round ' + s.round + '  |  Dice: ' + s.diceCount[0] + ' : ' + s.diceCount[1]);
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(statusLine, 40, 170, maxW);

    ctx.font = '15px ui-monospace, monospace';
    ctx.fillStyle = '#555148';
    ctx.fillText('Match ID: ' + s.matchId + '   Room: ' + s.roomCode, 40, 224, maxW);
    ctx.fillText('P0 SHA-256: ' + (s.commits[0] || '').slice(0, 44) + '…', 40, 256, maxW);
    ctx.fillText('P1 SHA-256: ' + (s.commits[1] || '').slice(0, 44) + '…', 40, 286, maxW);
    ctx.fillText('Timestamp:  ' + new Date().toISOString(), 40, 324, maxW);
    ctx.fillText('Protocol:   FIPS 180-4 SHA-256 Commit-Reveal (Zero-Tamper)', 40, 356, maxW);

    ctx.fillStyle = '#38574a';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText('by TaiOne · liars-dice ' + (typeof RELEASE !== 'undefined' ? RELEASE : ''), 40, 412, maxW);

    const a = document.createElement('a');
    a.setAttribute('href', canvas.toDataURL('image/png'));
    a.setAttribute('download', 'liars-dice-proof-' + s.matchId + '.png');
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast(t('proofBtn') + ' ✓');
  }

  // P2P live session helpers
  function broadcastSpectators() {
    if (!p2p.spectators.length || !state) return;
    const snap = LiarsP2P.buildSpectatorSnapshot(state, {
      verified: !(p2p.protocol && p2p.protocol.roundState.cheatDetected),
      spectatorCount: p2p.spectators.length
    });
    for (const sc of p2p.spectators) {
      try { sc.send(snap); } catch { /* ignore closed spectator */ }
    }
  }

  async function startP2P(role, inputCode) {
    const msgEl = $('p2pStatusMsg');
    msgEl.textContent = t('p2pWaiting');
    try {
      const PeerCtor = await LiarsP2P.loadPeerJS();
      const code = role === 'host' ? LiarsP2P.randomRoomCode() : String(inputCode || '').trim().toUpperCase();
      if (!/^[A-Z0-9]{4}$/.test(code)) {
        msgEl.textContent = 'Invalid 4-char room code.';
        return;
      }
      clearTimeout(aiTimer);
      aiTimer = null;
      if (p2p.peer) { try { p2p.peer.destroy(); } catch {} }
      p2p.roomCode = code;
      p2p.role = role;
      p2p.spectators = [];

      const peerId = role === 'host' ? ('ld-room-' + code) : undefined;
      const peer = new PeerCtor(peerId);
      p2p.peer = peer;

      peer.on('error', err => {
        msgEl.textContent = 'P2P error: ' + (err.message || err.type || 'disconnected');
      });
      peer.on('disconnected', () => {
        showToast(t('p2pDisconnectSelf'));
      });

      if (role === 'host') {
        peer.on('open', () => {
          mode = 'online';
          const rules = readRulesForm();
          const matchId = 'm' + Math.random().toString(36).slice(2, 10);
          p2p.protocol = LiarsP2P.createProtocol({ roomCode: code, matchId, role: 'host' });
          const s = LiarsEngine.createMatch({ rules, matchId, roomCode: code, agreement: $('agreementInput').value });
          const commitPkt = p2p.protocol.resetRound(1, s.hands[0]);
          s.commits[0] = commitPkt.commit;
          resetTimeline(s);
          msgEl.textContent = 'Room ' + code + ' ready!';
          $('modeDialog').close();
          openShareDialog();
        });
        peer.on('connection', conn => {
          const isSpec = conn.metadata && conn.metadata.spectate;
          if (isSpec) {
            if (p2p.spectators.length >= LiarsP2P.MAX_SPECTATORS) { conn.close(); return; }
            p2p.spectators.push(conn);
            conn.on('open', () => broadcastSpectators());
            conn.on('close', () => { p2p.spectators = p2p.spectators.filter(c => c !== conn); renderAll(); });
            renderAll();
            return;
          }
          p2p.conn = conn;
          conn.on('open', () => {
            conn.send({ type: 'hello', roomCode: code, matchId: state.matchId, rules: state.rules, agreement: state.agreement });
            const cPkt = { type: 'commit', roomCode: code, matchId: state.matchId, round: state.round, seq: p2p.protocol.nextSeq(), from: 0, commit: p2p.protocol.roundState.myCommit };
            conn.send(cPkt);
          });
          conn.on('data', pkt => handleP2PPacket(pkt));
          conn.on('close', () => showToast(t('p2pTimeoutOpp')));
        });
      } else {
        peer.on('open', () => {
          const conn = peer.connect('ld-room-' + code, { metadata: { spectate: role === 'spectator' } });
          p2p.conn = conn;
          conn.on('data', pkt => handleP2PPacket(pkt));
          conn.on('close', () => showToast(t('p2pTimeoutOpp')));
          if (role === 'spectator') {
            mode = 'spectate';
            $('modeDialog').close();
            renderAll();
          }
        });
      }
    } catch (err) {
      msgEl.textContent = err.message;
    }
  }

  function handleP2PPacket(pkt) {
    if (!pkt || typeof pkt !== 'object') return;
    if (mode === 'spectate' && pkt.type === 'spectator_sync') {
      const s = LiarsEngine.createMatch({
        rules: pkt.rules,
        matchId: pkt.matchId,
        roomCode: pkt.roomCode,
        round: pkt.round,
        diceCount0: pkt.diceCount[0],
        diceCount1: pkt.diceCount[1],
        hand0: pkt.revealedHands ? pkt.revealedHands[0] : new Array(pkt.diceCount[0]).fill(1),
        hand1: pkt.revealedHands ? pkt.revealedHands[1] : new Array(pkt.diceCount[1]).fill(1),
        starter: pkt.starter,
        turn: pkt.turn,
        currentBid: pkt.currentBid,
        pureActive: pkt.pureActive,
        agreement: pkt.agreement,
        log: pkt.log
      });
      s.commits = pkt.commits || ['', ''];
      s.phase = pkt.phase;
      s.winner = pkt.winner;
      s.lastResolution = pkt.lastResolution;
      state = s;
      timeline = [s];
      cursor = 0;
      renderAll();
      return;
    }

    if (pkt.type === 'hello' && p2p.role === 'guest') {
      mode = 'online';
      p2p.protocol = LiarsP2P.createProtocol({ roomCode: pkt.roomCode, matchId: pkt.matchId, role: 'guest' });
      const s = LiarsEngine.createMatch({ rules: pkt.rules, matchId: pkt.matchId, roomCode: pkt.roomCode, agreement: pkt.agreement });
      const cPkt = p2p.protocol.resetRound(1, s.hands[1]);
      s.commits[1] = cPkt.commit;
      resetTimeline(s);
      p2p.conn.send(cPkt);
      $('modeDialog').close();
      return;
    }

    if (!p2p.protocol) return;
    const res = p2p.protocol.receive(pkt, state);
    if (!res.ok) {
      if (res.cheat) {
        showToast(t('cheatAlert'));
        const next = LiarsEngine.cloneState(state);
        next.phase = 'game_over';
        next.winner = p2p.protocol.mySide;
        pushState(next);
        broadcastSpectators();
      }
      return;
    }

    if (res.event === 'commit_received') {
      state.commits[p2p.protocol.oppSide] = pkt.commit;
      renderAll();
      broadcastSpectators();
    } else if (res.event === 'action_received') {
      const a = res.action;
      if (a.type === 'bid') {
        pushState(LiarsEngine.applyBid(state, a.qty, a.face));
        broadcastSpectators();
      } else if (a.type === 'dudo' || a.type === 'exact') {
        p2p.pendingShowdown = a.type;
        p2p.conn.send(p2p.protocol.makeRevealPacket(state.round));
      }
    } else if (res.event === 'reveal_verified') {
      const s = LiarsEngine.cloneState(state);
      s.hands[p2p.protocol.oppSide] = res.dice;
      const showType = p2p.pendingShowdown || 'dudo';
      p2p.pendingShowdown = null;
      const resolved = showType === 'exact' ? LiarsEngine.applyExact(s) : LiarsEngine.applyChallenge(s);
      pushState(resolved);
      broadcastSpectators();
    } else if (res.event === 'next_round') {
      if (state && state.phase === 'round_over') {
        const next = LiarsEngine.startNextRound(state);
        const myDice = LiarsEngine.rollDice(next.diceCount[p2p.protocol.mySide]);
        next.hands[p2p.protocol.mySide] = myDice;
        const commitPkt = p2p.protocol.resetRound(next.round, myDice);
        next.commits[p2p.protocol.mySide] = commitPkt.commit;
        p2p.pendingShowdown = null;
        if (p2p.conn) p2p.conn.send(commitPkt);
        pushState(next);
        broadcastSpectators();
      }
    } else if (res.event === 'undo_req') {
      if (!state || state.phase !== 'bidding') {
        p2p.conn.send({ type: 'undo_res', accepted: false, roomCode: p2p.roomCode, matchId: p2p.protocol.matchId, round: state ? state.round : 1, seq: p2p.protocol.nextSeq(), from: p2p.protocol.mySide });
        return;
      }
      openConsent(t('undo'), t('p2pUndoAsk'), () => {
        p2p.conn.send({ type: 'undo_res', accepted: true, roomCode: p2p.roomCode, matchId: p2p.protocol.matchId, round: state.round, seq: p2p.protocol.nextSeq(), from: p2p.protocol.mySide });
        cursor = Math.max(0, cursor - 1);
        state = timeline[cursor];
        renderAll();
      }, () => {
        p2p.conn.send({ type: 'undo_res', accepted: false, roomCode: p2p.roomCode, matchId: p2p.protocol.matchId, round: state.round, seq: p2p.protocol.nextSeq(), from: p2p.protocol.mySide });
      });
    } else if (res.event === 'undo_res') {
      if (res.packet.accepted) {
        cursor = Math.max(0, cursor - 1);
        state = timeline[cursor];
        showToast(t('undo') + ' ✓');
        renderAll();
      } else {
        showToast(t('decline'));
      }
    } else if (res.event === 'resign') {
      const next = LiarsEngine.cloneState(state);
      next.phase = 'game_over';
      next.winner = p2p.protocol.mySide;
      pushState(next);
      showToast(t('p2pResigned'));
    }
  }

  // Event bindings
  function bindEvents() {
    $('language').addEventListener('change', e => {
      langPref = e.target.value;
      lang = langPref === 'auto' ? detectLanguage(navigator.languages, navigator.language) : langPref;
      applyTranslations();
      savePrefs();
    });

    $('levelSelect').addEventListener('change', e => {
      aiLevel = Number(e.target.value) || 4;
      savePrefs();
      renderAll();
    });

    $('help').addEventListener('click', () => $('helpDialog').showModal());
    $('shareBtn').addEventListener('click', openShareDialog);

    $('peekBtn').addEventListener('click', () => {
      cupHidden = !cupHidden;
      renderAll();
    });

    $('qtyMinus').addEventListener('click', () => {
      const s = currentState();
      if (!s) return;
      const minQ = LiarsEngine.minBidForFace(s, pickFace);
      if (minQ === null) return;
      pickQty = Math.max(minQ, pickQty - 1);
      renderAll();
    });

    $('qtyPlus').addEventListener('click', () => {
      const s = currentState();
      if (!s) return;
      pickQty = Math.min(LiarsEngine.totalDice(s), pickQty + 1);
      renderAll();
    });

    $('facePicker').addEventListener('click', e => {
      const btn = e.target.closest('.face-btn');
      if (!btn || btn.disabled) return;
      const f = Number(btn.dataset.face);
      const s = currentState();
      pickFace = f;
      if (s && !LiarsEngine.isValidBid(s, pickQty, pickFace)) {
        const minQ = LiarsEngine.minBidForFace(s, pickFace);
        if (minQ !== null) pickQty = minQ;
      }
      renderAll();
    });

    function startFreshGame() {
      newGameConfirmUntil = 0;
      studyReturnSnap = null;
      if (mode === 'study' || mode === 'spectate') mode = 'ai';
      const r = state ? state.rules : readRulesForm();
      const s = LiarsEngine.createMatch({ rules: r, agreement: $('agreementInput').value });
      resetTimeline(s);
    }

    $('bidBtn').addEventListener('click', () => performAction({ type: 'bid', qty: pickQty, face: pickFace }));
    $('dudoBtn').addEventListener('click', () => performAction({ type: 'dudo' }));
    $('exactBtn').addEventListener('click', () => performAction({ type: 'exact' }));
    $('nextRoundBtn').addEventListener('click', handleNextRound);
    if ($('rematchBtn')) $('rematchBtn').addEventListener('click', startFreshGame);

    $('undoBtn').addEventListener('click', requestUndo);
    $('forwardBtn').addEventListener('click', () => {
      if (cursor < timeline.length - 1) {
        cursor += 1;
        state = timeline[cursor];
        syncPickerToLegal();
        renderAll();
      }
    });

    $('swapBtn').addEventListener('click', () => {
      if (mode === 'ai') {
        mySide = 1 - mySide;
        renderAll();
        maybeTriggerAI();
      }
    });

    $('evalBtn').addEventListener('click', () => {
      evalOn = !evalOn;
      renderAll();
    });

    $('aiMoveBtn').addEventListener('click', () => {
      const s = currentState();
      if (!s || s.phase !== 'bidding') return;
      const act = LiarsAI.chooseAction(s, 6);
      performAction(act);
    });

    $('newGameBtn').addEventListener('click', () => {
      if (isMatchActive() && Date.now() > newGameConfirmUntil) {
        newGameConfirmUntil = Date.now() + 3000;
        showToast(t('confirmNewGame'));
        return;
      }
      startFreshGame();
    });

    if ($('rulePureSelect')) $('rulePureSelect').addEventListener('change', updatePureHint);

    $('modeBtn').addEventListener('click', () => {
      if (state) syncRulesForm(state.rules);
      renderStudyList();
      renderEndgameEditor();
      for (const b of document.querySelectorAll('.pill-btn')) {
        b.classList.toggle('active', b.dataset.playmode === mode);
      }
      $('modeDialog').showModal();
    });

    // Mode dialog tabs
    document.querySelector('.modal-tabs').addEventListener('click', e => {
      const btn = e.target.closest('.tab-btn');
      if (!btn) return;
      const tab = btn.dataset.tab;
      for (const b of document.querySelectorAll('.tab-btn')) b.classList.toggle('active', b === btn);
      for (const p of document.querySelectorAll('.tab-pane')) p.classList.toggle('active', p.id === 'tab-' + tab);
    });

    for (const b of document.querySelectorAll('.pill-btn')) {
      b.addEventListener('click', () => {
        mode = b.dataset.playmode;
        for (const x of document.querySelectorAll('.pill-btn')) x.classList.toggle('active', x === b);
      });
    }

    $('applyRulesBtn').addEventListener('click', () => {
      assistMode = $('assistSelect').value;
      const r = readRulesForm();
      if (mode === 'study' || mode === 'spectate') mode = 'ai';
      const s = LiarsEngine.createMatch({ rules: r, agreement: $('agreementInput').value });
      $('modeDialog').close();
      resetTimeline(s);
      if (mode === 'local') showPassCover(s.turn);
    });

    // Pass device confirm
    $('passConfirmBtn').addEventListener('click', () => {
      $('passCover').hidden = true;
      cupHidden = false;
      renderAll();
    });

    // P2P buttons
    $('p2pCreateBtn').addEventListener('click', () => startP2P('host'));
    $('p2pJoinBtn').addEventListener('click', () => startP2P('guest', $('p2pRoomInput').value));
    $('p2pSpectateBtn').addEventListener('click', () => startP2P('spectator', $('p2pRoomInput').value));
    $('p2pResignBtn').addEventListener('click', () => {
      if (!(p2p.protocol && p2p.conn)) return;
      if (Date.now() > resignConfirmUntil) {
        resignConfirmUntil = Date.now() + 3000;
        showToast(t('pvpResignConfirm'));
        return;
      }
      resignConfirmUntil = 0;
      p2p.conn.send({ type: 'resign', roomCode: p2p.roomCode, matchId: p2p.protocol.matchId, round: state.round, seq: p2p.protocol.nextSeq(), from: p2p.protocol.mySide });
      const next = LiarsEngine.cloneState(state);
      next.phase = 'game_over';
      next.winner = p2p.protocol.oppSide;
      pushState(next);
      showToast(t('p2pResigned'));
    });

    // R163 background theme swatches & custom color picker
    for (const sw of document.querySelectorAll('.bg-swatch')) {
      sw.addEventListener('click', () => {
        bgTheme = sw.dataset.bgTheme || 'warm';
        savePrefs();
        applyBgTheme(bgTheme, bgCustom);
      });
    }
    if ($('bgColorPicker')) {
      $('bgColorPicker').addEventListener('input', () => {
        bgTheme = 'custom';
        bgCustom = $('bgColorPicker').value;
        savePrefs();
        applyBgTheme('custom', bgCustom);
      });
    }

    // Study controls
    $('studySearchInput').addEventListener('input', renderStudyList);
    $('studyCatSelect').addEventListener('change', renderStudyList);
    $('studyFirst').addEventListener('click', () => stepStudy(0));
    $('studyPrev').addEventListener('click', () => stepStudy(studyStep - 1));
    $('studyNext').addEventListener('click', () => stepStudy(studyStep + 1));
    $('studyAuto').addEventListener('click', () => {
      if (studyAutoTimer) {
        clearInterval(studyAutoTimer);
        studyAutoTimer = null;
        return;
      }
      studyAutoTimer = setInterval(() => {
        if (!studyPuzzle || studyStep >= studyPuzzle.moves.length) {
          clearInterval(studyAutoTimer);
          studyAutoTimer = null;
          return;
        }
        stepStudy(studyStep + 1);
      }, 1100);
    });
    $('studyGuess').addEventListener('click', () => {
      studyGuessMode = !studyGuessMode;
      showToast(studyGuessMode ? t('studyGuess') + ' ON' : t('studyGuess') + ' OFF');
      renderAll();
    });
    $('studyPlay').addEventListener('click', () => {
      clearInterval(studyAutoTimer);
      studyReturnSnap = { puzzle: studyPuzzle, step: studyStep };
      mode = 'ai';
      mySide = 0;
      renderAll();
      maybeTriggerAI();
    });
    $('backToStudyBtn').addEventListener('click', () => {
      if (!studyReturnSnap) return;
      const snap = studyReturnSnap;
      loadStudyPuzzle(snap.puzzle);
      stepStudy(snap.step);
    });

    // Endgame editor
    $('egP0Minus').addEventListener('click', () => { if (egDraft.hand0.length > 1) { egDraft.hand0.pop(); renderEndgameEditor(); } });
    $('egP0Plus').addEventListener('click', () => { if (egDraft.hand0.length < 6) { egDraft.hand0.push(1); renderEndgameEditor(); } });
    $('egP1Minus').addEventListener('click', () => { if (egDraft.hand1.length > 1) { egDraft.hand1.pop(); renderEndgameEditor(); } });
    $('egP1Plus').addEventListener('click', () => { if (egDraft.hand1.length < 6) { egDraft.hand1.push(1); renderEndgameEditor(); } });
    $('egStarterSelect').addEventListener('change', e => { egDraft.starter = Number(e.target.value) === 1 ? 1 : 0; });
    $('egStartBtn').addEventListener('click', () => {
      $('modeDialog').close();
      startEndgameMatch(egDraft);
    });
    $('egShareBtn').addEventListener('click', () => {
      const base = location.origin === 'null' ? 'https://peterkuo.github.io/liars-dice/' : (location.origin + location.pathname);
      const url = base + '#eg=' + encodeURIComponent(JSON.stringify({ h0: egDraft.hand0, h1: egDraft.hand1, st: egDraft.starter, r: readRulesForm() }));
      copyText(url);
    });

    // #ioDialog (Save / Load with Paste Import)
    $('ioBtn').addEventListener('click', () => {
      const s = currentState();
      $('ioTextarea').value = s ? LiarsEngine.encodeState(s) : '';
      $('ioDialog').showModal();
    });
    $('ioCopyBtn').addEventListener('click', () => copyText($('ioTextarea').value));
    $('ioDownloadBtn').addEventListener('click', () => {
      const text = $('ioTextarea').value;
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.setAttribute('href', blobUrl);
      a.setAttribute('download', 'liars-dice-record.txt');
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
      showToast(t('ioDownload') + ' ✓');
    });
    $('ioImportBtn').addEventListener('click', () => {
      try {
        const decoded = LiarsEngine.decodeState($('ioTextarea').value);
        mode = 'ai';
        $('ioDialog').close();
        resetTimeline(decoded);
        showToast(t('ioImport') + ' ✓');
      } catch (err) {
        showToast('Import error: ' + err.message);
      }
    });

    // Share dialog & R053 direct share actions
    if ($('quickShareBtn')) $('quickShareBtn').addEventListener('click', shareResultOrOpenProof);
    if ($('nativeShareBtn')) $('nativeShareBtn').addEventListener('click', shareAppClean);
    $('copyShareUrlBtn').addEventListener('click', () => copyText($('shareUrlInput').value));
    $('copyRecordBtn').addEventListener('click', () => {
      const s = currentState();
      if (s) copyText(LiarsEngine.encodeState(s));
    });
    $('downloadProofBtn').addEventListener('click', downloadProofImage);

    // Error escape hatch actions
    if ($('fatalResetBtn')) $('fatalResetBtn').addEventListener('click', resetToSafeState);
    if ($('fatalReloadBtn')) $('fatalReloadBtn').addEventListener('click', () => window.history.go(0));

    // Unified keyboard shortcuts: ? opens Help, Esc closes top dialog, 1-6/↑↓/Enter/D/E for fast play
    document.addEventListener('keydown', e => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
      const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable);
      if (e.key === 'Escape') {
        const openDialogs = document.querySelectorAll('dialog[open]');
        if (openDialogs.length) {
          e.preventDefault();
          openDialogs[openDialogs.length - 1].close();
        }
        return;
      }
      if (typing || document.querySelector('dialog[open]')) return;
      if (e.key === '?') {
        e.preventDefault();
        $('helpDialog').showModal();
        return;
      }
      const s = currentState();
      if (!s) return;
      if (e.key === 'Enter') {
        if (s.phase === 'round_over' && !$('nextRoundBtn').hidden) {
          e.preventDefault();
          handleNextRound();
        } else if (s.phase === 'game_over' && $('rematchBtn') && !$('rematchBtn').hidden) {
          e.preventDefault();
          startFreshGame();
        } else if (canHumanAct() && LiarsEngine.isValidBid(s, pickQty, pickFace)) {
          e.preventDefault();
          performAction({ type: 'bid', qty: pickQty, face: pickFace });
        }
        return;
      }
      if (!canHumanAct()) return;
      if (e.key >= '1' && e.key <= '6') {
        const f = Number(e.key);
        const minQ = LiarsEngine.minBidForFace(s, f);
        if (minQ !== null) {
          e.preventDefault();
          pickFace = f;
          if (!LiarsEngine.isValidBid(s, pickQty, pickFace)) pickQty = minQ;
          renderAll();
        }
      } else if (e.key === 'ArrowUp' || e.key === '+' || e.key === '=') {
        e.preventDefault();
        pickQty = Math.min(LiarsEngine.totalDice(s), pickQty + 1);
        renderAll();
      } else if (e.key === 'ArrowDown' || e.key === '-') {
        const minQ = LiarsEngine.minBidForFace(s, pickFace);
        if (minQ !== null) {
          e.preventDefault();
          pickQty = Math.max(minQ, pickQty - 1);
          renderAll();
        }
      } else if ((e.key === 'd' || e.key === 'D') && s.currentBid) {
        e.preventDefault();
        performAction({ type: 'dudo' });
      } else if ((e.key === 'e' || e.key === 'E') && s.currentBid && s.rules.allowExact) {
        e.preventDefault();
        performAction({ type: 'exact' });
      }
    });

    // Consent dialog
    $('consentAcceptBtn').addEventListener('click', () => {
      $('consentDialog').close();
      if (pendingConsent && pendingConsent.onAccept) pendingConsent.onAccept();
      pendingConsent = null;
    });
    $('consentDeclineBtn').addEventListener('click', () => {
      $('consentDialog').close();
      if (pendingConsent && pendingConsent.onDecline) pendingConsent.onDecline();
      pendingConsent = null;
    });
  }

  function copyText(str) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(str).then(() => showToast(t('copied')), () => fallbackCopy(str));
    } else {
      fallbackCopy(str);
    }
  }

  function fallbackCopy(str) {
    const ta = document.createElement('textarea');
    ta.value = str;
    ta.readOnly = true;
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
    document.body.appendChild(ta);
    ta.setSelectionRange(0, str.length);
    ta.select();
    try { document.execCommand('copy'); showToast(t('copied')); } catch {}
    ta.remove();
  }

  // Global runtime error escape hatch (filters harmless third-party / cancelled noise)
  window.addEventListener('error', event => {
    const msg = String(event && event.message || '');
    const file = String(event && event.filename || '');
    if (!msg || /ResizeObserver loop|Script error\.?$/i.test(msg)) return;
    if (/^https?:\/\//i.test(file) && !file.startsWith(location.origin)) return;
    showFatalNotice();
  });
  window.addEventListener('unhandledrejection', event => {
    const reason = event && event.reason;
    const name = reason && reason.name ? String(reason.name) : '';
    const msg = reason && reason.message ? String(reason.message) : String(reason || '');
    if (name === 'AbortError' || /PeerJS|ResizeObserver|network/i.test(msg)) return;
    showFatalNotice();
  });

  // Boot
  function init() {
    const saved = loadPrefs();
    if (saved) {
      if (saved.aiLevel) aiLevel = saved.aiLevel;
      if (saved.assistMode) assistMode = saved.assistMode;
      if (saved.bgTheme) bgTheme = saved.bgTheme;
      if (saved.bgCustom) bgCustom = saved.bgCustom;
      if (saved.agreement) $('agreementInput').value = saved.agreement;
    }
    applyBgTheme(bgTheme, bgCustom);
    $('levelSelect').value = String(aiLevel);

    initLanguage(saved && saved.langPref);
    bindEvents();

    // Check URL #eg=... endgame deep link
    let restored = null;
    if (location.hash && location.hash.startsWith('#eg=')) {
      try {
        const obj = JSON.parse(decodeURIComponent(location.hash.slice(4)));
        if (Array.isArray(obj.h0) && Array.isArray(obj.h1)) {
          restored = LiarsEngine.createMatch({
            rules: obj.r,
            hand0: obj.h0,
            hand1: obj.h1,
            starter: obj.st === 1 ? 1 : 0
          });
        }
      } catch { /* ignore invalid hash */ }
    }

    if (!restored && saved && saved.snapshot) {
      try { restored = LiarsEngine.decodeState(saved.snapshot); } catch { restored = null; }
    }

    if (!restored) {
      restored = LiarsEngine.createMatch({ rules: saved && saved.rules ? saved.rules : undefined });
    }
    resetTimeline(restored);

    // Check ?room=XXXX deep link for instant P2P join
    const params = new URLSearchParams(location.search);
    const roomParam = params.get('room');
    if (roomParam && /^[A-Za-z0-9]{4}$/.test(roomParam)) {
      $('p2pRoomInput').value = roomParam.toUpperCase();
      $('modeDialog').showModal();
      document.querySelector('.tab-btn[data-tab="p2p"]').click();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
