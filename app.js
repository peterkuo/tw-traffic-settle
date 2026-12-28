'use strict';

const el = id => document.getElementById(id);
const STORAGE_LANG_KEY = 'tw-traffic-settle.language';
const STORAGE_STATE_KEY = 'tw-traffic-settle.state.v1';

const COMPULSORY_TOTAL_CAP = 200000;
const COMPULSORY_TRANSIT_CAP = 20000;
const COMPULSORY_CAREGIVER_DAILY_CAP = 1200;
const COMPULSORY_CAREGIVER_CAP = 36000;
const COMPULSORY_WARD_DAILY_CAP = 1500;
const COMPULSORY_MEAL_DAILY_CAP = 180;

const CATEGORIES = ['medical', 'transit', 'caregiver', 'wages', 'property'];
const CAT_KEYS = {
  medical: 'catMedical',
  transit: 'catTransit',
  caregiver: 'catCaregiver',
  wages: 'catWages',
  property: 'catProperty'
};
const SUBTYPE_KEYS = {
  general: 'subGeneral',
  ward: 'subWard',
  meal: 'subMeal',
  emergency: 'subEmergency',
  certificate: 'subCertificate'
};

const languageSelect = el('language');
const dialog = document.querySelector('dialog');
const toast = el('toast');
const toastMessage = el('toastMessage');
const toastUndoBtn = el('toastUndoBtn');

let toastTimer = 0;
let undoHandler = null;
let currentLang = 'en';
let selectedCat = 'medical';
let filterCat = 'all';
let editingId = null;
let editingOriginal = null;
let activeView = 'ledger';

function showToast(message, options = {}) {
  if (!toast || !toastMessage) return;
  const durationMs = options.durationMs ?? (options.onUndo ? 4500 : 1800);
  clearTimeout(toastTimer);
  toastMessage.textContent = String(message ?? '');
  if (typeof options.onUndo === 'function') {
    undoHandler = options.onUndo;
    toastUndoBtn.hidden = false;
  } else {
    undoHandler = null;
    toastUndoBtn.hidden = true;
  }
  if (typeof toast.showPopover === 'function') {
    try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
    try { toast.showPopover(); } catch {}
  }
  toast.classList.add('show');
  toastTimer = setTimeout(hideToast, durationMs);
}

function hideToast() {
  clearTimeout(toastTimer);
  undoHandler = null;
  if (toastUndoBtn) toastUndoBtn.hidden = true;
  if (!toast) return;
  toast.classList.remove('show');
  if (typeof toast.hidePopover === 'function') {
    try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
  }
}

if (toastUndoBtn) {
  toastUndoBtn.onclick = () => {
    const fn = undoHandler;
    hideToast();
    if (typeof fn === 'function') fn();
  };
}

function defaultState() {
  return {
    schemaVersion: 1,
    entries: [],
    clearId: '',
    faultPct: 70,
    consolation: 0,
    compulsoryMode: 'auto',
    manualCompulsory: 0,
    prepaid: 0,
    meta: {
      accidentDate: '',
      claimant: '',
      respondent: '',
      caseRef: '',
      note: ''
    }
  };
}

function clampInt(val, min, max, fallback = 0) {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function clampNonNeg(val, fallback = 0) {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n) || n < 0) return fallback;
  return n;
}

function sanitizeEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const cat = CATEGORIES.includes(raw.cat) ? raw.cat : 'medical';
  const subtype = cat === 'medical' && Object.hasOwn(SUBTYPE_KEYS, raw.subtype) ? raw.subtype : 'general';
  const desc = typeof raw.desc === 'string' ? raw.desc.trim().slice(0, 80) : '';
  const date = typeof raw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date) ? raw.date : '';
  const amount = clampNonNeg(raw.amount, 0);
  const days = Number.isFinite(Number(raw.days)) && Number(raw.days) > 0 ? Math.min(3650, Number(raw.days)) : 0;
  const rate = clampNonNeg(raw.rate, 0);
  if (!desc || amount <= 0) return null;
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : makeId(),
    cat,
    subtype,
    desc,
    date,
    amount,
    days,
    rate
  };
}

function makeId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'item-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
}

function loadState(strict = false) {
  const fallback = defaultState();
  try {
    const raw = localStorage.getItem(STORAGE_STATE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return fallback;
    const entries = Array.isArray(parsed.entries)
      ? parsed.entries.map(sanitizeEntry).filter(Boolean)
      : [];
    const meta = parsed.meta && typeof parsed.meta === 'object' ? parsed.meta : {};
    return {
      schemaVersion: 1,
      entries,
      clearId: typeof parsed.clearId === 'string' ? parsed.clearId : '',
      faultPct: clampInt(parsed.faultPct, 0, 100, 70),
      consolation: clampNonNeg(parsed.consolation, 0),
      compulsoryMode: parsed.compulsoryMode === 'manual' ? 'manual' : 'auto',
      manualCompulsory: clampNonNeg(parsed.manualCompulsory, 0),
      prepaid: clampNonNeg(parsed.prepaid, 0),
      meta: {
        accidentDate: typeof meta.accidentDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(meta.accidentDate) ? meta.accidentDate : '',
        claimant: typeof meta.claimant === 'string' ? meta.claimant.slice(0, 40) : '',
        respondent: typeof meta.respondent === 'string' ? meta.respondent.slice(0, 40) : '',
        caseRef: typeof meta.caseRef === 'string' ? meta.caseRef.slice(0, 60) : '',
        note: typeof meta.note === 'string' ? meta.note.slice(0, 300) : ''
      }
    };
  } catch (err) {
    if (strict && !(err instanceof SyntaxError)) throw err;
    return fallback;
  }
}

let state = loadState();

// Every command is applied to the latest ledger, never to an old tab snapshot.
const sameValue = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let pendingWrites = 0;
let memoryOnly = false;
const fieldEdits = new Map();

function syncLedger() {
  if (pendingWrites || memoryOnly) return;
  let latest;
  try { latest = loadState(true); } catch { return; }
  if (!sameValue(state, latest)) {
    state = latest;
    renderAll();
  }
}

window.addEventListener('storage', event => {
  if (event.key === STORAGE_STATE_KEY || event.key === null) syncLedger();
});
window.addEventListener('pageshow', syncLedger);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') syncLedger();
});

function storageNotice(key) {
  const banner = el('storageNotice');
  banner.hidden = !key;
  banner.textContent = key ? fmtText(key) : '';
  if (key) showToast(fmtText(key), { durationMs: 5500 });
}

async function commitChange(change, onSaved) {
  pendingWrites++;
  const write = () => {
    let next;
    if (!memoryOnly) {
      try { next = loadState(true); } catch { memoryOnly = true; }
    }
    if (memoryOnly) next = JSON.parse(JSON.stringify(state));
    if (!change(next)) {
      state = next;
      renderAll();
      storageNotice('conflictNotice');
      return false;
    }
    if (!memoryOnly) {
      try {
        localStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(next));
      } catch {
        storageNotice('saveFailed');
        return false;
      }
    }
    state = next;
    storageNotice(memoryOnly ? 'storageUnavailable' : navigator.locks ? '' : 'singleTabNotice');
    renderAll();
    if (onSaved) onSaved();
    return true;
  };
  try {
    return navigator.locks ? await navigator.locks.request(STORAGE_STATE_KEY, write) : write();
  } catch (err) {
    if (err.name !== 'QuotaExceededError' && err.name !== 'SecurityError') throw err;
    storageNotice('saveFailed');
    return false;
  } finally {
    pendingWrites--;
    syncLedger();
  }
}

// Preserve unrelated fields and reject a stale concurrent change to this field.
function saveField(key, value, meta = false) {
  const target = meta ? state.meta : state;
  const before = target[key];
  target[key] = value;
  const edit = fieldEdits.get(key) || { count: 0, conflict: false };
  fieldEdits.set(key, edit);
  edit.count++;
  commitChange(next => {
    const dest = meta ? next.meta : next;
    if (edit.conflict || (dest[key] !== before && dest[key] !== value)) {
      edit.conflict = true;
      return false;
    }
    dest[key] = value;
    return true;
  }).then(ok => {
    if (!ok) edit.conflict = true;
    if (--edit.count === 0) {
      fieldEdits.delete(key);
      if (edit.conflict) {
        const current = document.activeElement;
        if (current && current.matches('input,textarea,select')) current.blur();
        renderAll();
      }
    }
  });
}

function isIdleForUpdate() {
  return !pendingWrites && !editingId && state.entries.length === 0 && state.consolation === 0 && state.prepaid === 0;
}

// Global error fallback (design.md robustness baseline)
function handleFatalError() {
  const banner = el('errorBanner');
  if (banner) banner.hidden = false;
}
window.addEventListener('error', handleFatalError);
window.addEventListener('unhandledrejection', handleFatalError);

const errorResetBtn = el('errorResetBtn');
if (errorResetBtn) {
  errorResetBtn.onclick = () => {
    const before = state;
    commitChange(next => {
      if (!sameValue(next, before)) return false;
      Object.assign(next, defaultState(), { clearId: makeId() });
      return true;
    }, () => {
      resetForm();
      el('errorBanner').hidden = true;
      showToast(fmtText('toastStorageReset'));
    });
  };
}

// Language setup
let choice = matchLanguage(new URLSearchParams(location.search).get('lang'));
try { choice ||= matchLanguage(localStorage.getItem(STORAGE_LANG_KEY)); } catch {}
el('version').textContent = RELEASE;
languageSelect.add(new Option('', 'auto'));
for (const [code, text] of Object.entries(messages)) {
  languageSelect.add(new Option(text.name, code));
}

function renderRichText(node, text) {
  node.replaceChildren();
  const parts = String(text ?? '').split(/(\*\*[^*]+\*\*)/g);
  for (const part of parts) {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      const strong = document.createElement('strong');
      strong.textContent = part.slice(2, -2);
      node.append(strong);
    } else if (part) {
      node.append(document.createTextNode(part));
    }
  }
}

function fmtNT(amount) {
  const n = Math.round(Number(amount) || 0);
  return 'NT$ ' + n.toLocaleString('en-US');
}

function fmtText(key, vars = {}) {
  let str = messages[currentLang]?.[key] ?? messages.en[key] ?? key;
  for (const [k, v] of Object.entries(vars)) {
    str = str.replaceAll('{' + k + '}', String(v));
  }
  return str;
}

function translate() {
  const code = choice || detectLanguage(navigator.languages, navigator.language);
  currentLang = Object.hasOwn(messages, code) ? code : 'en';
  const t = messages[currentLang];
  document.documentElement.lang = currentLang;
  document.documentElement.dir = 'ltr';
  document.title = t.pageTitle;

  languageSelect.options[0].textContent = t.auto;
  languageSelect.value = choice || 'auto';
  for (const id of ['language', 'help', 'close']) {
    const node = el(id);
    if (node) node.setAttribute('aria-label', t[id]);
  }
  for (const node of document.querySelectorAll('[data-text]')) {
    const key = node.dataset.text;
    if (Object.hasOwn(t, key)) node.textContent = t[key];
  }
  for (const node of document.querySelectorAll('[data-rich]')) {
    const key = node.dataset.rich;
    if (Object.hasOwn(t, key)) renderRichText(node, t[key]);
  }

  el('itemDesc').placeholder = t.descPlaceholder;
  el('claimantName').placeholder = t.claimantPlaceholder;
  el('respondentName').placeholder = t.respondentPlaceholder;
  el('caseRef').placeholder = t.caseRefPlaceholder;
  el('caseNote').placeholder = t.caseNotePlaceholder;

  const fb = el('feedback');
  if (fb) {
    const ver = typeof RELEASE === 'string' ? RELEASE : '';
    const params = new URLSearchParams({ app: 'tw-traffic-settle', v: ver, lang: currentLang });
    fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
  }

  const activeVer = el('activeVersion');
  if (activeVer && typeof RELEASE === 'string') {
    activeVer.textContent = RELEASE + ' · Beta';
  }

  renderAll();
}

languageSelect.onchange = () => {
  choice = matchLanguage(languageSelect.value);
  try {
    if (choice) localStorage.setItem(STORAGE_LANG_KEY, choice);
    else localStorage.removeItem(STORAGE_LANG_KEY);
  } catch {}
  if (location.protocol !== 'file:') {
    try {
      const url = new URL(location.href);
      url.searchParams.delete('lang');
      history.replaceState(null, '', url);
    } catch {}
  }
  translate();
};

window.addEventListener('languagechange', () => { if (!choice) translate(); });
el('help').onclick = () => dialog.showModal();

document.addEventListener('keydown', event => {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === '?') {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (!dialog.open) {
      event.preventDefault();
      dialog.showModal();
    }
  }
});

// Calculation engine
function computeSettlement() {
  const sums = { medical: 0, transit: 0, caregiver: 0, wages: 0, property: 0 };
  let eligibleMedical = 0;
  let rawEligibleCaregiver = 0;

  for (const entry of state.entries) {
    sums[entry.cat] += entry.amount;
    if (entry.cat === 'medical') {
      if (entry.subtype === 'ward' && entry.days > 0) {
        eligibleMedical += Math.min(entry.amount, Math.round(entry.days * COMPULSORY_WARD_DAILY_CAP));
      } else if (entry.subtype === 'meal' && entry.days > 0) {
        eligibleMedical += Math.min(entry.amount, Math.round(entry.days * COMPULSORY_MEAL_DAILY_CAP));
      } else {
        eligibleMedical += entry.amount;
      }
    } else if (entry.cat === 'caregiver') {
      if (entry.days > 0) {
        rawEligibleCaregiver += Math.min(entry.amount, Math.round(entry.days * COMPULSORY_CAREGIVER_DAILY_CAP));
      } else {
        rawEligibleCaregiver += entry.amount;
      }
    }
  }

  const eligibleTransit = Math.min(sums.transit, COMPULSORY_TRANSIT_CAP);
  const eligibleCaregiver = Math.min(rawEligibleCaregiver, COMPULSORY_CAREGIVER_CAP);
  const estimatedCompulsory = Math.min(
    COMPULSORY_TOTAL_CAP,
    eligibleMedical + eligibleTransit + eligibleCaregiver
  );

  const receiptsTotal = sums.medical + sums.transit + sums.caregiver + sums.wages + sums.property;
  const consolation = clampNonNeg(state.consolation, 0);
  const grossDamages = receiptsTotal + consolation;
  const faultPct = clampInt(state.faultPct, 0, 100, 70);
  const otherPartyShare = Math.round(grossDamages * (faultPct / 100));
  const compulsoryOffset = state.compulsoryMode === 'manual'
    ? clampNonNeg(state.manualCompulsory, 0)
    : estimatedCompulsory;
  const prepaid = clampNonNeg(state.prepaid, 0);
  const netCivilClaim = Math.max(0, otherPartyShare - compulsoryOffset - prepaid);

  const compulsoryPoolRaw = sums.medical + sums.transit + sums.caregiver;
  const overCompulsory = Math.max(0, compulsoryPoolRaw - estimatedCompulsory);

  return {
    sums,
    receiptsTotal,
    consolation,
    grossDamages,
    faultPct,
    selfPct: 100 - faultPct,
    otherPartyShare,
    eligibleMedical,
    eligibleTransit,
    eligibleCaregiver,
    estimatedCompulsory,
    compulsoryOffset,
    prepaid,
    netCivilClaim,
    overCompulsory
  };
}

// Rendering
function renderAll() {
  const calc = computeSettlement();
  renderSummary(calc);
  renderFormState();
  renderLedger(calc);
  renderTerms(calc);
  renderStatement(calc);
}

function renderSummary(calc) {
  el('netClaimValue').textContent = fmtNT(calc.netCivilClaim);
  el('totalDamageValue').textContent = fmtNT(calc.grossDamages);
  el('faultShareHeading').textContent =
    fmtText('faultShareLabel') + ' (' + calc.faultPct + '%)';
  el('faultShareValue').textContent = fmtNT(calc.otherPartyShare);
  el('compulsoryValue').textContent = fmtNT(calc.compulsoryOffset);
  el('prepaidValue').textContent = fmtNT(calc.prepaid);
}

function renderFormState() {
  el('formHeading').textContent = editingId ? fmtText('editHeading') : fmtText('addHeading');
  el('addItemBtn').textContent = editingId ? fmtText('btnSaveEdit') : fmtText('btnAdd');
  el('cancelEditBtn').hidden = !editingId;

  for (const btn of el('catPills').querySelectorAll('.cat-pill')) {
    const active = btn.dataset.cat === selectedCat;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  }

  el('subtypeRow').hidden = selectedCat !== 'medical';
  const showDaysRate = el('useDaysRateCheck').checked;
  el('daysRateRow').hidden = !showDaysRate;
}

function renderLedger() {
  for (const btn of el('filterPills').querySelectorAll('.filter-pill')) {
    const active = btn.dataset.filter === filterCat;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  }

  const filtered = filterCat === 'all'
    ? state.entries
    : state.entries.filter(item => item.cat === filterCat);

  const sub = filtered.reduce((acc, item) => acc + item.amount, 0);
  el('ledgerCount').textContent = fmtText('itemsCount', { n: filtered.length });
  el('ledgerSubtotal').textContent = fmtNT(sub);

  const hasAny = state.entries.length > 0;
  el('emptyState').hidden = hasAny;
  el('clearAllBtn').hidden = !hasAny;

  const list = el('itemsList');
  list.replaceChildren();

  for (const item of filtered) {
    const li = document.createElement('li');
    li.className = 'item-row';

    const main = document.createElement('div');
    main.className = 'item-main';

    const top = document.createElement('div');
    top.className = 'item-top';

    const catBadge = document.createElement('span');
    catBadge.className = 'item-cat';
    catBadge.textContent = fmtText(CAT_KEYS[item.cat]);
    top.append(catBadge);

    if (item.cat === 'medical' && item.subtype && item.subtype !== 'general') {
      const subTag = document.createElement('span');
      subTag.className = 'item-tag';
      subTag.textContent = fmtText(SUBTYPE_KEYS[item.subtype]);
      top.append(subTag);
    }

    if (item.date) {
      const dateSpan = document.createElement('span');
      dateSpan.className = 'item-date';
      dateSpan.textContent = item.date;
      top.append(dateSpan);
    }

    const desc = document.createElement('div');
    desc.className = 'item-desc';
    desc.textContent = item.desc;

    main.append(top, desc);

    if (item.days > 0 && item.rate > 0) {
      const subDetail = document.createElement('div');
      subDetail.className = 'item-sub';
      subDetail.textContent = fmtText('daysRateSummary', {
        days: item.days,
        rate: item.rate.toLocaleString('en-US')
      });
      main.append(subDetail);
    }

    const right = document.createElement('div');
    right.className = 'item-right';

    const amt = document.createElement('span');
    amt.className = 'item-amount';
    amt.dir = 'ltr';
    amt.textContent = fmtNT(item.amount);

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'item-action-btn';
    editBtn.textContent = fmtText('btnEdit');
    editBtn.setAttribute('aria-label', fmtText('btnEdit') + ': ' + item.desc);
    editBtn.onclick = () => startEdit(item.id);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'item-action-btn delete';
    delBtn.textContent = '×';
    delBtn.setAttribute('aria-label', fmtText('btnDelete') + ': ' + item.desc);
    delBtn.onclick = () => deleteEntry(item.id);

    right.append(amt, editBtn, delBtn);
    li.append(main, right);
    list.append(li);
  }
}

function renderTerms(calc) {
  el('faultPctRange').value = String(calc.faultPct);
  el('faultPctInput').value = String(calc.faultPct);
  el('faultSplitDisplay').textContent =
    fmtText('otherFaultPrefix', { pct: calc.faultPct }) + ' · ' +
    fmtText('selfFaultPrefix', { pct: calc.selfPct });

  for (const btn of document.querySelectorAll('.preset-btn')) {
    const active = Number(btn.dataset.pct) === calc.faultPct;
    btn.classList.toggle('active', active);
  }

  if (document.activeElement !== el('consolationInput')) {
    el('consolationInput').value = state.consolation ? String(state.consolation) : '';
  }
  el('compulsoryModeSelect').value = state.compulsoryMode;
  el('manualCompulsoryRow').hidden = state.compulsoryMode !== 'manual';
  if (document.activeElement !== el('manualCompulsoryInput')) {
    el('manualCompulsoryInput').value = state.manualCompulsory ? String(state.manualCompulsory) : '';
  }
  if (document.activeElement !== el('prepaidInput')) {
    el('prepaidInput').value = state.prepaid ? String(state.prepaid) : '';
  }

  // Compulsory limit tracker
  el('capTotalText').textContent = fmtNT(calc.estimatedCompulsory) + ' / 200,000';
  const pct = Math.min(100, Math.round((calc.estimatedCompulsory / COMPULSORY_TOTAL_CAP) * 100));
  const fill = el('capTotalFill');
  fill.style.width = pct + '%';
  fill.classList.toggle('over', calc.overCompulsory > 0);

  el('capTransitText').textContent = fmtNT(calc.sums.transit) + ' / 20,000';
  el('capCaregiverText').textContent = fmtNT(calc.sums.caregiver) + ' / 36,000';

  const capNote = el('capStatusNote');
  if (calc.overCompulsory > 0) {
    capNote.textContent = fmtText('capOverNote', { amt: fmtNT(calc.overCompulsory) });
    capNote.classList.add('warn');
  } else {
    capNote.textContent = fmtText('capWithinNote');
    capNote.classList.remove('warn');
  }

  // Case meta inputs
  if (document.activeElement !== el('accidentDate')) el('accidentDate').value = state.meta.accidentDate;
  if (document.activeElement !== el('claimantName')) el('claimantName').value = state.meta.claimant;
  if (document.activeElement !== el('respondentName')) el('respondentName').value = state.meta.respondent;
  if (document.activeElement !== el('caseRef')) el('caseRef').value = state.meta.caseRef;
  if (document.activeElement !== el('caseNote')) el('caseNote').value = state.meta.note;
}

function renderStatement(calc) {
  const metaGrid = el('stmtMetaGrid');
  metaGrid.replaceChildren();
  const today = new Date().toISOString().slice(0, 10);
  const metaPairs = [
    [fmtText('stmtMetaAccident'), state.meta.accidentDate || '—'],
    [fmtText('stmtMetaClaimant'), state.meta.claimant || '—'],
    [fmtText('stmtMetaRespondent'), state.meta.respondent || '—'],
    [fmtText('stmtMetaRef'), state.meta.caseRef || '—'],
    [fmtText('stmtMetaGenerated'), today]
  ];
  for (const [label, val] of metaPairs) {
    const wrap = document.createElement('div');
    const dt = document.createElement('dt');
    dt.textContent = label;
    const dd = document.createElement('dd');
    dd.textContent = val;
    wrap.append(dt, dd);
    metaGrid.append(wrap);
  }

  const tbody = el('stmtTableBody');
  tbody.replaceChildren();

  const sorted = [...state.entries].sort((a, b) => {
    const ci = CATEGORIES.indexOf(a.cat) - CATEGORIES.indexOf(b.cat);
    if (ci !== 0) return ci;
    return (a.date || '').localeCompare(b.date || '');
  });

  if (sorted.length === 0 && calc.consolation === 0) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 4;
    td.textContent = fmtText('stmtEmptyRow');
    tr.append(td);
    tbody.append(tr);
  } else {
    for (const item of sorted) {
      const tr = document.createElement('tr');

      const tdCat = document.createElement('td');
      tdCat.textContent = fmtText(CAT_KEYS[item.cat]);

      const tdDate = document.createElement('td');
      tdDate.textContent = item.date || '—';

      const tdDesc = document.createElement('td');
      let detailText = item.desc;
      if (item.cat === 'medical' && item.subtype && item.subtype !== 'general') {
        detailText += ' [' + fmtText(SUBTYPE_KEYS[item.subtype]) + ']';
      }
      if (item.days > 0 && item.rate > 0) {
        detailText += ' (' + fmtText('daysRateSummary', {
          days: item.days,
          rate: item.rate.toLocaleString('en-US')
        }) + ')';
      }
      tdDesc.textContent = detailText;

      const tdAmt = document.createElement('td');
      tdAmt.className = 'num-col';
      tdAmt.textContent = item.amount.toLocaleString('en-US');

      tr.append(tdCat, tdDate, tdDesc, tdAmt);
      tbody.append(tr);
    }

    if (calc.consolation > 0) {
      const tr = document.createElement('tr');
      const tdCat = document.createElement('td');
      tdCat.textContent = fmtText('catConsolation');
      const tdDate = document.createElement('td');
      tdDate.textContent = '—';
      const tdDesc = document.createElement('td');
      tdDesc.textContent = fmtText('stmtConsolationRow');
      const tdAmt = document.createElement('td');
      tdAmt.className = 'num-col';
      tdAmt.textContent = calc.consolation.toLocaleString('en-US');
      tr.append(tdCat, tdDate, tdDesc, tdAmt);
      tbody.append(tr);
    }
  }

  const summaryList = el('stmtSummaryList');
  summaryList.replaceChildren();
  const rows = [
    [fmtText('stmtSumTotal'), fmtNT(calc.grossDamages), false],
    [fmtText('stmtSumFault', { pct: calc.faultPct }), fmtNT(calc.otherPartyShare), false],
    [fmtText('stmtSumCompulsory'), '− ' + fmtNT(calc.compulsoryOffset), false],
    [fmtText('stmtSumPrepaid'), '− ' + fmtNT(calc.prepaid), false],
    [fmtText('stmtSumNet'), fmtNT(calc.netCivilClaim), true]
  ];
  for (const [label, val, isTotal] of rows) {
    const row = document.createElement('div');
    row.className = isTotal ? 'stmt-sum-row total' : 'stmt-sum-row';
    const dt = document.createElement('dt');
    dt.textContent = label;
    const dd = document.createElement('dd');
    dd.dir = 'ltr';
    dd.textContent = val;
    row.append(dt, dd);
    summaryList.append(row);
  }

  const noteBlock = el('stmtNoteBlock');
  const noteTrimmed = state.meta.note.trim();
  if (noteTrimmed) {
    noteBlock.hidden = false;
    noteBlock.textContent = fmtText('caseNoteLabel') + ': ' + noteTrimmed;
  } else {
    noteBlock.hidden = true;
    noteBlock.textContent = '';
  }
}

// Form & Item actions
function resetForm() {
  editingId = null;
  editingOriginal = null;
  el('itemDesc').value = '';
  el('itemAmount').value = '';
  el('itemDays').value = '';
  el('itemRate').value = '';
  el('useDaysRateCheck').checked = false;
  el('medicalSubtype').value = 'general';
  renderFormState();
}

function startEdit(id) {
  const item = state.entries.find(e => e.id === id);
  if (!item) return;
  editingId = id;
  editingOriginal = item;
  selectedCat = item.cat;
  el('medicalSubtype').value = item.subtype || 'general';
  el('itemDesc').value = item.desc;
  el('itemDate').value = item.date || '';
  el('itemAmount').value = String(item.amount);
  const hasDays = item.days > 0 && item.rate > 0;
  el('useDaysRateCheck').checked = hasDays;
  el('itemDays').value = hasDays ? String(item.days) : '';
  el('itemRate').value = hasDays ? String(item.rate) : '';
  renderFormState();
  el('itemDesc').focus();
}

function submitEntry() {
  const desc = el('itemDesc').value.trim().slice(0, 80);
  const amount = clampNonNeg(el('itemAmount').value, 0);
  if (!desc || amount <= 0) {
    showToast(fmtText('toastValidation'));
    if (!desc) el('itemDesc').focus();
    else el('itemAmount').focus();
    return;
  }
  const dateRaw = el('itemDate').value;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) ? dateRaw : '';
  const useDays = el('useDaysRateCheck').checked;
  const days = useDays && Number(el('itemDays').value) > 0 ? Math.min(3650, Number(el('itemDays').value)) : 0;
  const rate = useDays ? clampNonNeg(el('itemRate').value, 0) : 0;
  const subtype = selectedCat === 'medical' ? el('medicalSubtype').value : 'general';

  const original = editingOriginal;
  const item = { id: editingId || makeId(), cat: selectedCat, subtype, desc, date, amount, days, rate };
  const submit = el('addItemBtn');
  if (submit.disabled) return;
  submit.disabled = true;
  commitChange(next => {
    const idx = next.entries.findIndex(e => e.id === item.id);
    if (original) {
      if (!sameValue(next.entries[idx], original)) return false;
      next.entries[idx] = item;
    } else {
      if (idx !== -1) return false;
      next.entries.unshift(item);
    }
    return true;
  }, () => {
    resetForm();
    showToast(fmtText(original ? 'toastUpdated' : 'toastAdded'));
  }).finally(() => { submit.disabled = false; });
}

function deleteEntry(id) {
  const removed = state.entries.find(e => e.id === id);
  if (!removed) return;
  let idx, clearId;
  commitChange(next => {
    idx = next.entries.findIndex(e => e.id === id);
    if (!sameValue(next.entries[idx], removed)) return false;
    clearId = next.clearId;
    next.entries.splice(idx, 1);
    return true;
  }, () => {
    if (editingId === id) resetForm();
    showToast(fmtText('toastDeleted'), {
      onUndo: () => commitChange(next => {
        if (next.clearId !== clearId || next.entries.some(e => e.id === id)) return false;
        next.entries.splice(Math.min(idx, next.entries.length), 0, removed);
        return true;
      }, () => showToast(fmtText('toastUndone')))
    });
  });
}

function clearAllEntries() {
  const snapshot = state.entries;
  if (!snapshot.length) return;
  const clearId = makeId();
  commitChange(next => {
    if (!sameValue(next.entries, snapshot)) return false;
    next.entries = [];
    next.clearId = clearId;
    return true;
  }, () => {
    resetForm();
    showToast(fmtText('toastCleared'), {
      onUndo: () => commitChange(next => {
        if (next.clearId !== clearId) return false;
        next.entries.push(...snapshot);
        return true;
      }, () => showToast(fmtText('toastUndone')))
    });
  });
}

function loadSampleCase() {
  const prevSnapshot = JSON.parse(JSON.stringify(state));
  const today = new Date();
  const isoDaysAgo = d => {
    const dt = new Date(today.getTime() - d * 86400000);
    return dt.toISOString().slice(0, 10);
  };
  const sampleEntries = currentLang === 'zh-TW' ? [
    { id: makeId(), cat: 'medical', subtype: 'emergency', desc: '救護車與急診診療處置費', date: isoDaysAgo(21), amount: 4200, days: 0, rate: 0 },
    { id: makeId(), cat: 'medical', subtype: 'ward', desc: '住院雙人病房費差額（3 日）', date: isoDaysAgo(18), amount: 6000, days: 3, rate: 2000 },
    { id: makeId(), cat: 'medical', subtype: 'general', desc: '骨科門診複診、敷料與診斷證明書', date: isoDaysAgo(10), amount: 3850, days: 0, rate: 0 },
    { id: makeId(), cat: 'transit', subtype: 'general', desc: '術後往返醫院複診計程車資（8 趟）', date: isoDaysAgo(8), amount: 2880, days: 0, rate: 0 },
    { id: makeId(), cat: 'caregiver', subtype: 'general', desc: '住院與返家初期專人看護費（5 日）', date: isoDaysAgo(16), amount: 12000, days: 5, rate: 2400 },
    { id: makeId(), cat: 'wages', subtype: 'general', desc: '依診斷書休養不能工作薪資損失（14 日）', date: isoDaysAgo(7), amount: 25200, days: 14, rate: 1800 },
    { id: makeId(), cat: 'property', subtype: 'general', desc: '機車車殼前叉維修（工資＋零件）與安全帽換新', date: isoDaysAgo(14), amount: 18600, days: 0, rate: 0 }
  ] : [
    { id: makeId(), cat: 'medical', subtype: 'emergency', desc: 'Ambulance & ER treatment', date: isoDaysAgo(21), amount: 4200, days: 0, rate: 0 },
    { id: makeId(), cat: 'medical', subtype: 'ward', desc: 'Hospital room upgrade (3 days)', date: isoDaysAgo(18), amount: 6000, days: 3, rate: 2000 },
    { id: makeId(), cat: 'medical', subtype: 'general', desc: 'Orthopedic follow-up & medical certificate', date: isoDaysAgo(10), amount: 3850, days: 0, rate: 0 },
    { id: makeId(), cat: 'transit', subtype: 'general', desc: 'Taxi fares for clinic follow-ups (8 rides)', date: isoDaysAgo(8), amount: 2880, days: 0, rate: 0 },
    { id: makeId(), cat: 'caregiver', subtype: 'general', desc: 'Inpatient & post-op caregiver (5 days)', date: isoDaysAgo(16), amount: 12000, days: 5, rate: 2400 },
    { id: makeId(), cat: 'wages', subtype: 'general', desc: 'Lost wages per doctor rest note (14 days)', date: isoDaysAgo(7), amount: 25200, days: 14, rate: 1800 },
    { id: makeId(), cat: 'property', subtype: 'general', desc: 'Scooter repair (labor + parts) & helmet', date: isoDaysAgo(14), amount: 18600, days: 0, rate: 0 }
  ];

  const sample = {
    schemaVersion: 1,
    entries: sampleEntries,
    clearId: makeId(),
    faultPct: 70,
    consolation: 60000,
    compulsoryMode: 'auto',
    manualCompulsory: 0,
    prepaid: 5000,
    meta: {
      accidentDate: isoDaysAgo(21),
      claimant: currentLang === 'zh-TW' ? '林小姐（範例）' : 'Ms. Lin (Sample)',
      respondent: currentLang === 'zh-TW' ? '陳先生（範例）' : 'Mr. Chen (Sample)',
      caseRef: 'TW-115-SAMPLE',
      note: currentLang === 'zh-TW'
        ? '機車維修含原廠零件 12,000 元與工資 6,600 元；強制險醫療實支實付另案送件。'
        : 'Scooter repair includes NT$12,000 parts + NT$6,600 labor; compulsory medical claimed separately.'
    }
  };
  commitChange(next => {
    if (!sameValue(next, prevSnapshot)) return false;
    Object.assign(next, sample);
    return true;
  }, () => {
    resetForm();
    showToast(fmtText('toastSampleLoaded'), {
      onUndo: () => commitChange(next => {
        if (!sameValue(next, sample)) return false;
        Object.assign(next, prevSnapshot, { clearId: makeId() });
        return true;
      }, () => showToast(fmtText('toastUndone')))
    });
  });
}

// Plain-text summary builder (for Copy & R102 Share)
function buildPlainSummary() {
  const calc = computeSettlement();
  const lines = [
    fmtText('stmtTitle'),
    '[' + fmtText('regionTag') + ']',
    ''
  ];
  if (state.meta.accidentDate || state.meta.caseRef) {
    lines.push(
      fmtText('stmtMetaAccident') + ': ' + (state.meta.accidentDate || '—') +
      (state.meta.caseRef ? ' | ' + state.meta.caseRef : '')
    );
  }
  for (const cat of CATEGORIES) {
    if (calc.sums[cat] > 0) {
      lines.push('• ' + fmtText(CAT_KEYS[cat]) + ': ' + fmtNT(calc.sums[cat]));
    }
  }
  if (calc.consolation > 0) {
    lines.push('• ' + fmtText('catConsolation') + ': ' + fmtNT(calc.consolation));
  }
  lines.push(
    '',
    fmtText('stmtSumTotal') + ': ' + fmtNT(calc.grossDamages),
    fmtText('stmtSumFault', { pct: calc.faultPct }) + ': ' + fmtNT(calc.otherPartyShare),
    fmtText('stmtSumCompulsory') + ': -' + fmtNT(calc.compulsoryOffset),
    fmtText('stmtSumPrepaid') + ': -' + fmtNT(calc.prepaid),
    fmtText('stmtSumNet') + ': ' + fmtNT(calc.netCivilClaim),
    '',
    fmtText('disclaimerShort')
  );
  return lines.join('\n');
}

async function copyTextFallback(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy selection copy.
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

// Wire controls
for (const btn of el('catPills').querySelectorAll('.cat-pill')) {
  btn.onclick = () => {
    selectedCat = btn.dataset.cat;
    renderFormState();
  };
}

for (const btn of el('filterPills').querySelectorAll('.filter-pill')) {
  btn.onclick = () => {
    filterCat = btn.dataset.filter;
    renderLedger();
  };
}

function syncDaysRateAmount() {
  if (!el('useDaysRateCheck').checked) return;
  const d = Number(el('itemDays').value);
  const r = Number(el('itemRate').value);
  if (Number.isFinite(d) && d > 0 && Number.isFinite(r) && r >= 0) {
    el('itemAmount').value = String(Math.round(d * r));
  }
}

el('useDaysRateCheck').onchange = () => {
  renderFormState();
  if (el('useDaysRateCheck').checked && !el('itemRate').value && selectedCat === 'caregiver') {
    el('itemRate').value = String(COMPULSORY_CAREGIVER_DAILY_CAP);
  }
  syncDaysRateAmount();
};

el('itemDays').oninput = syncDaysRateAmount;
el('itemRate').oninput = syncDaysRateAmount;
el('medicalSubtype').onchange = () => {
  if (el('medicalSubtype').value === 'ward' && !el('itemRate').value) {
    el('itemRate').value = String(COMPULSORY_WARD_DAILY_CAP);
  } else if (el('medicalSubtype').value === 'meal' && !el('itemRate').value) {
    el('itemRate').value = String(COMPULSORY_MEAL_DAILY_CAP);
  }
  syncDaysRateAmount();
};

el('addItemBtn').onclick = submitEntry;
el('cancelEditBtn').onclick = resetForm;
el('itemDesc').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); submitEntry(); } };
el('itemAmount').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); submitEntry(); } };

el('loadSampleBtn').onclick = loadSampleCase;
el('sampleActionBtn').onclick = loadSampleCase;
el('clearAllBtn').onclick = clearAllEntries;

function updateFault(val) {
  saveField('faultPct', clampInt(val, 0, 100, 70));
  renderAll();
}

el('faultPctRange').oninput = e => updateFault(e.target.value);
el('faultPctInput').oninput = e => {
  if (e.target.value === '') return;
  updateFault(e.target.value);
};

for (const btn of document.querySelectorAll('.preset-btn')) {
  btn.onclick = () => updateFault(btn.dataset.pct);
}

el('consolationInput').oninput = e => {
  saveField('consolation', clampNonNeg(e.target.value, 0));
  const calc = computeSettlement();
  renderSummary(calc);
  renderStatement(calc);
};

el('compulsoryModeSelect').onchange = e => {
  saveField('compulsoryMode', e.target.value === 'manual' ? 'manual' : 'auto');
  renderAll();
};

el('manualCompulsoryInput').oninput = e => {
  saveField('manualCompulsory', clampNonNeg(e.target.value, 0));
  const calc = computeSettlement();
  renderSummary(calc);
  renderStatement(calc);
};

el('prepaidInput').oninput = e => {
  saveField('prepaid', clampNonNeg(e.target.value, 0));
  const calc = computeSettlement();
  renderSummary(calc);
  renderStatement(calc);
};

function bindMetaInput(id, key) {
  const input = el(id);
  if (!input) return;
  input.oninput = () => {
    saveField(key, input.value, true);
    renderStatement(computeSettlement());
  };
}
bindMetaInput('accidentDate', 'accidentDate');
bindMetaInput('claimantName', 'claimant');
bindMetaInput('respondentName', 'respondent');
bindMetaInput('caseRef', 'caseRef');
bindMetaInput('caseNote', 'note');

function setActiveView(view) {
  activeView = view === 'statement' ? 'statement' : 'ledger';
  const isStmt = activeView === 'statement';
  el('editorPanel').hidden = isStmt;
  el('statementPanel').hidden = !isStmt;
  el('tabLedgerBtn').classList.toggle('active', !isStmt);
  el('tabStatementBtn').classList.toggle('active', isStmt);
  el('tabLedgerBtn').setAttribute('aria-pressed', !isStmt ? 'true' : 'false');
  el('tabStatementBtn').setAttribute('aria-pressed', isStmt ? 'true' : 'false');
  if (isStmt) renderStatement(computeSettlement());
}

el('tabLedgerBtn').onclick = () => setActiveView('ledger');
el('tabStatementBtn').onclick = () => setActiveView('statement');

el('printBtn').onclick = () => {
  renderStatement(computeSettlement());
  window.print();
};

el('copySummaryBtn').onclick = async () => {
  const ok = await copyTextFallback(buildPlainSummary());
  if (ok) showToast(fmtText('toastCopied'));
};

el('shareBtn').onclick = async () => {
  const text = buildPlainSummary();
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: fmtText('stmtTitle'), text });
      showToast(fmtText('toastShared'));
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }
  const ok = await copyTextFallback(text);
  if (ok) showToast(fmtText('toastCopied'));
};

// Initial render
translate();
