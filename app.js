'use strict';

const el = id => document.getElementById(id);
const STORAGE_LANG_KEY = 'tw-traffic-settle.language';
const STORAGE_STATE_KEY = 'tw-traffic-settle.state.v1';
const STORAGE_STATE_V2_KEY = 'tw-traffic-settle.state.v2';

const Kit = globalThis.CalculatorKit;
const Descriptor = globalThis.CalculatorDescriptor;
if (!Kit || !Descriptor) {
  throw new Error('Missing CalculatorKit or CalculatorDescriptor bundle');
}

const LAW_META = Object.freeze({
  region: 'TW',
  taxYear: 2026,
  effectiveFrom: '2026-01-01',
  effectiveTo: '2026-12-31',
  reviewDue: '2027-01-15',
  authority: 'FSC / MOTC / MOJ Taiwan',
  officialUrl: 'https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=G0390067',
  checkedAt: '2026-12-31',
  timeZone: 'Asia/Taipei'
});
const calcEngine = Kit.createCalculatorEngine(Descriptor);
const receiptGridSpec = Descriptor.grids.find(g => g.id === 'receipts');

const DEFAULT_PARAMS = Descriptor.params.tw2026h2;
const COMPULSORY_TOTAL_CAP = Number(DEFAULT_PARAMS.compulsoryTotalCap);
const COMPULSORY_TRANSIT_CAP = Number(DEFAULT_PARAMS.compulsoryTransitCap);
const COMPULSORY_CAREGIVER_DAILY_CAP = Number(DEFAULT_PARAMS.compulsoryCaregiverDailyCap);
const COMPULSORY_CAREGIVER_CAP = Number(DEFAULT_PARAMS.compulsoryCaregiverCap);
const COMPULSORY_WARD_DAILY_CAP = Number(DEFAULT_PARAMS.compulsoryWardDailyCap);
const COMPULSORY_MEAL_DAILY_CAP = Number(DEFAULT_PARAMS.compulsoryMealDailyCap);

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
let pendingWrites = 0;
let memoryOnly = false;
let copyRevision = 0;
let lastCalc = null;
let termErrors = {
  consolation: false,
  manualCompulsory: false,
  prepaid: false,
  faultPct: false
};

function taipeiTodayIso(now = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(now);
}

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

function makeId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'item-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
}

function clampInt(val, min, max, fallback = 0) {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function clampNonNeg(val, fallback = 0) {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.min(999999999, n);
}

function parseStrictWholeTwd(raw) {
  const s = raw === undefined || raw === null ? '' : String(raw).trim();
  if (s === '') return { ok: true, value: 0, big: 0n };
  const parsed = Kit.parseStrictInputNumber(s, {
    digits: 0,
    decimal: '.',
    group: ',',
    allowGrouping: true,
    signed: false,
    min: 0n,
    max: 999999999n
  });
  if (parsed.status !== 'ok') return { ok: false, value: null, big: null, reason: parsed.reason };
  return { ok: true, value: Number(parsed.value), big: parsed.value };
}

function sanitizeEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const cat = CATEGORIES.includes(raw.cat) ? raw.cat : 'medical';
  const subtype = cat === 'medical' && Object.hasOwn(SUBTYPE_KEYS, raw.subtype) ? raw.subtype : 'general';
  const desc = typeof raw.desc === 'string' ? raw.desc.trim().slice(0, 80) : '';
  const dateRaw = typeof raw.date === 'string' ? raw.date : '';
  const date = dateRaw && Kit.parseStrictIsoDate(dateRaw).status === 'ok' ? dateRaw : '';
  const amount = clampNonNeg(raw.amount, 0);
  const daysNum = Number(raw.days);
  const days = Number.isFinite(daysNum) && daysNum > 0
    ? Math.min(3650, Math.round(daysNum * 10) / 10)
    : 0;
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

function normalizeStateObj(raw) {
  const fallback = defaultState();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback;
  const entries = Array.isArray(raw.entries)
    ? raw.entries.map(sanitizeEntry).filter(Boolean).slice(0, 500)
    : [];
  const meta = raw.meta && typeof raw.meta === 'object' ? raw.meta : {};
  const accRaw = typeof meta.accidentDate === 'string' ? meta.accidentDate : '';
  return {
    schemaVersion: 1,
    entries,
    clearId: typeof raw.clearId === 'string' ? raw.clearId : '',
    faultPct: clampInt(raw.faultPct, 0, 100, 70),
    consolation: clampNonNeg(raw.consolation, 0),
    compulsoryMode: raw.compulsoryMode === 'manual' ? 'manual' : 'auto',
    manualCompulsory: clampNonNeg(raw.manualCompulsory, 0),
    prepaid: clampNonNeg(raw.prepaid, 0),
    meta: {
      accidentDate: accRaw && Kit.parseStrictIsoDate(accRaw).status === 'ok' ? accRaw : '',
      claimant: typeof meta.claimant === 'string' ? meta.claimant.slice(0, 40) : '',
      respondent: typeof meta.respondent === 'string' ? meta.respondent.slice(0, 40) : '',
      caseRef: typeof meta.caseRef === 'string' ? meta.caseRef.slice(0, 60) : '',
      note: typeof meta.note === 'string' ? meta.note.slice(0, 300) : ''
    }
  };
}

function stateToV2(v1) {
  const n = normalizeStateObj(v1);
  return {
    schemaVersion: 2,
    entries: n.entries.map(e => ({
      id: e.id,
      cat: e.cat,
      subtype: e.subtype,
      desc: e.desc,
      date: e.date,
      days: String(e.days),
      rate: String(e.rate),
      amount: String(e.amount)
    })),
    clearId: n.clearId,
    faultPct: String(n.faultPct),
    consolation: String(n.consolation),
    compulsoryMode: n.compulsoryMode,
    manualCompulsory: String(n.manualCompulsory),
    prepaid: String(n.prepaid),
    meta: { ...n.meta }
  };
}

function isValidV2State(v2) {
  if (!v2 || typeof v2 !== 'object' || Array.isArray(v2)) return false;
  if (v2.schemaVersion !== 2) return false;
  if (!Array.isArray(v2.entries) || v2.entries.length > 500) return false;
  if (!['auto', 'manual'].includes(v2.compulsoryMode)) return false;
  if (typeof v2.clearId !== 'string') return false;
  if (!v2.meta || typeof v2.meta !== 'object' || Array.isArray(v2.meta)) return false;
  const f = Kit.parseStrictInputNumber(String(v2.faultPct ?? ''), { digits: 0, allowGrouping: false, signed: false, min: 0n, max: 100n });
  if (f.status !== 'ok') return false;
  for (const k of ['consolation', 'manualCompulsory', 'prepaid']) {
    const p = Kit.parseStrictInputNumber(String(v2[k] ?? ''), { digits: 0, allowGrouping: false, signed: false, min: 0n, max: 999999999n });
    if (p.status !== 'ok') return false;
  }
  const seenIds = new Set();
  for (const e of v2.entries) {
    if (!e || typeof e !== 'object' || !e.id || typeof e.id !== 'string' || seenIds.has(e.id)) return false;
    seenIds.add(e.id);
    if (!CATEGORIES.includes(e.cat)) return false;
    if (!Object.hasOwn(SUBTYPE_KEYS, e.subtype)) return false;
    if (typeof e.desc !== 'string' || !e.desc.trim() || e.desc.length > 80) return false;
    if (typeof e.date !== 'string' || (e.date !== '' && Kit.parseStrictIsoDate(e.date).status !== 'ok')) return false;
    const dP = Kit.parseStrictInputNumber(String(e.days ?? '0'), { digits: 1, allowGrouping: false, signed: false, min: 0n, max: 36500n });
    const rP = Kit.parseStrictInputNumber(String(e.rate ?? '0'), { digits: 0, allowGrouping: false, signed: false, min: 0n, max: 999999999n });
    const aP = Kit.parseStrictInputNumber(String(e.amount ?? ''), { digits: 0, allowGrouping: false, signed: false, min: 1n, max: 999999999n });
    if (dP.status !== 'ok' || rP.status !== 'ok' || aP.status !== 'ok') return false;
  }
  return true;
}

function v2ToState(v2) {
  if (!isValidV2State(v2)) return defaultState();
  return {
    schemaVersion: 1,
    entries: v2.entries.map(e => ({
      id: e.id,
      cat: e.cat,
      subtype: e.subtype,
      desc: e.desc,
      date: e.date,
      days: Number(e.days),
      rate: Number(e.rate),
      amount: Number(e.amount)
    })),
    clearId: v2.clearId,
    faultPct: Number(v2.faultPct),
    consolation: Number(v2.consolation),
    compulsoryMode: v2.compulsoryMode,
    manualCompulsory: Number(v2.manualCompulsory),
    prepaid: Number(v2.prepaid),
    meta: {
      accidentDate: typeof v2.meta.accidentDate === 'string' ? v2.meta.accidentDate : '',
      claimant: typeof v2.meta.claimant === 'string' ? v2.meta.claimant.slice(0, 40) : '',
      respondent: typeof v2.meta.respondent === 'string' ? v2.meta.respondent.slice(0, 40) : '',
      caseRef: typeof v2.meta.caseRef === 'string' ? v2.meta.caseRef.slice(0, 60) : '',
      note: typeof v2.meta.note === 'string' ? v2.meta.note.slice(0, 300) : ''
    }
  };
}

function projectV2ToV1Lossless(v2) {
  if (!isValidV2State(v2)) return { lossless: false, v1State: null };
  return { lossless: true, v1State: v2ToState(v2) };
}

const storageCtrl = Kit.createRevisionSafeStorage({
  appId: 'tw-traffic-settle',
  legacyKey: STORAGE_STATE_KEY,
  v2Key: STORAGE_STATE_V2_KEY,
  targetSchemaVersion: 2,
  defaultState: stateToV2(defaultState()),
  validateV2: isValidV2State,
  transformV1ToV2: v1 => stateToV2(v1),
  projectV2ToV1: projectV2ToV1Lossless
});

function toGridRows(entries) {
  return entries.map(e => ({
    id: e.id,
    cat: e.cat,
    subtype: e.subtype,
    desc: e.desc,
    date: e.date,
    days: String(e.days),
    rate: String(e.rate),
    amount: String(e.amount)
  }));
}

function fromGridRows(rows) {
  return rows.map(r => ({
    id: r.id,
    cat: CATEGORIES.includes(r.cat) ? r.cat : 'medical',
    subtype: r.cat === 'medical' && Object.hasOwn(SUBTYPE_KEYS, r.subtype) ? r.subtype : 'general',
    desc: String(r.desc ?? '').trim().slice(0, 80),
    date: String(r.date ?? ''),
    days: r.days === '' ? 0 : Number(r.days),
    rate: r.rate === '' ? 0 : Number(r.rate),
    amount: Number(r.amount)
  }));
}

const initialLoad = storageCtrl.load();
let state = v2ToState(initialLoad.state);
const gridModel = Kit.createEditableGridModel({
  gridSpec: receiptGridSpec,
  format: Descriptor.format,
  initialRows: toGridRows(state.entries)
});
const historyStack = Kit.createHistoryStack({ limit: 50, initial: state });

if (initialLoad.needsRecovery && el('errorBanner')) {
  el('errorBanner').hidden = false;
}

const sameValue = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function syncGridFromState() {
  gridModel.setRows(toGridRows(state.entries));
}

function syncHistoryButtons() {
  const undoBtn = el('undoStepBtn');
  const redoBtn = el('redoStepBtn');
  if (undoBtn) undoBtn.disabled = !historyStack.canUndo();
  if (redoBtn) redoBtn.disabled = !historyStack.canRedo();
}

function storageNotice(key) {
  const banner = el('storageNotice');
  if (!banner) return;
  banner.hidden = !key;
  banner.textContent = key ? fmtText(key) : '';
  if (key) showToast(fmtText(key), { durationMs: 5500 });
}

function syncLedger() {
  if (pendingWrites || memoryOnly) return;
  const loaded = storageCtrl.reloadFromExternal();
  if (loaded.needsRecovery) {
    if (el('errorBanner')) el('errorBanner').hidden = false;
    return;
  }
  const latest = v2ToState(loaded.state);
  if (!sameValue(state, latest)) {
    state = latest;
    syncGridFromState();
    historyStack.replaceCurrent(state, 'external-sync');
    renderAll();
  }
}

window.addEventListener('storage', event => {
  if (event.key === STORAGE_STATE_KEY || event.key === STORAGE_STATE_V2_KEY || event.key === null) {
    syncLedger();
  }
});
window.addEventListener('pageshow', syncLedger);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') syncLedger();
});

async function commitChange(mutator, onSaved, { historyLabel = 'edit', mergeKey = null, recordHistory = true } = {}) {
  pendingWrites++;
  try {
    let baseState = state;
    if (!memoryOnly) {
      const fresh = storageCtrl.reloadFromExternal();
      if (fresh.needsRecovery) {
        storageNotice('conflictNotice');
        return false;
      }
      baseState = v2ToState(fresh.state);
    }
    const candidate = JSON.parse(JSON.stringify(baseState));
    if (!mutator(candidate)) {
      state = baseState;
      syncGridFromState();
      renderAll();
      storageNotice('conflictNotice');
      return false;
    }
    const nextV2 = stateToV2(candidate);
    if (!memoryOnly) {
      const saved = await storageCtrl.saveAsync(nextV2);
      if (!saved.saved) {
        if (saved.conflict) {
          if (saved.externalState) {
            state = v2ToState(saved.externalState);
            syncGridFromState();
            renderAll();
          }
          storageNotice('conflictNotice');
          return false;
        }
        if (saved.reason === 'storage-unavailable') {
          memoryOnly = true;
          storageNotice('storageUnavailable');
        } else {
          storageNotice('saveFailed');
          return false;
        }
      } else {
        storageNotice(storageCtrl.hasWebLocks() ? '' : 'singleTabNotice');
      }
    }
    state = v2ToState(nextV2);
    syncGridFromState();
    if (recordHistory) historyStack.push(state, historyLabel, { mergeKey });
    copyRevision += 1;
    Kit.clearCopyFallback(el('copyFallbackBox'), el('copyFallbackText'));
    renderAll();
    if (onSaved) onSaved();
    return true;
  } finally {
    pendingWrites--;
  }
}

const fieldEdits = new Map();
function saveField(key, value, meta = false, mergeKey = null) {
  const target = meta ? state.meta : state;
  const before = target[key];
  target[key] = value;
  const editKey = (meta ? 'meta.' : '') + key;
  const edit = fieldEdits.get(editKey) || { count: 0, conflict: false };
  fieldEdits.set(editKey, edit);
  edit.count++;
  commitChange(next => {
    const dest = meta ? next.meta : next;
    if (edit.conflict || (dest[key] !== before && dest[key] !== value)) {
      edit.conflict = true;
      return false;
    }
    dest[key] = value;
    return true;
  }, null, { historyLabel: 'field:' + editKey, mergeKey }).then(ok => {
    if (!ok) edit.conflict = true;
    if (--edit.count === 0) {
      fieldEdits.delete(editKey);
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

function handleFatalError() {
  const banner = el('errorBanner');
  if (banner) banner.hidden = false;
}
window.addEventListener('error', handleFatalError);
window.addEventListener('unhandledrejection', handleFatalError);

const errorResetBtn = el('errorResetBtn');
if (errorResetBtn) {
  errorResetBtn.onclick = async () => {
    const res = await storageCtrl.recoverToDefaultsAsync({ allowOverwriteFutureSchema: false });
    if (res.recovered) {
      state = v2ToState(res.state);
      syncGridFromState();
      historyStack.clear(state);
      termErrors = { consolation: false, manualCompulsory: false, prepaid: false, faultPct: false };
      resetForm();
      el('errorBanner').hidden = true;
      renderAll();
      showToast(fmtText('toastStorageReset'));
    } else {
      storageNotice('conflictNotice');
    }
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
  if (amount === null || amount === undefined) return '—';
  return Kit.formatMinorCurrencyBigInt(amount, {
    digits: 0,
    decimal: '.',
    group: ',',
    symbol: 'NT$',
    symbolPosition: 'prefix',
    space: ' '
  });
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
  const pasteEl = el('batchPasteInput');
  if (pasteEl) pasteEl.placeholder = t.batchPastePlaceholder;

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

// Deterministic calculation engine bridge (R274 + calculator-kit DAG)
function capByDaysTenthsBig(amountBig, daysNum, dailyCapBig) {
  if (!daysNum || daysNum <= 0) return amountBig;
  const daysTenths = BigInt(Math.round(daysNum * 10));
  const cap = Kit.divRoundBigInt(daysTenths * dailyCapBig, 10n, 'HALF_UP');
  return amountBig < cap ? amountBig : cap;
}

function computeSettlement() {
  const sums = { medical: 0n, transit: 0n, caregiver: 0n, wages: 0n, property: 0n };
  let medGeneral = 0n;
  let medWardTotal = 0n;
  let medWardEligible = 0n;
  let medMealTotal = 0n;
  let medMealEligible = 0n;
  let careEligibleRaw = 0n;

  const evalInfo = Kit.resolveUiEvaluationDate(Descriptor, state.meta.accidentDate);
  const activeRuleSet = Descriptor.ruleSets.find(r => r.id === evalInfo.ruleSetId) || Descriptor.ruleSets[Descriptor.ruleSets.length - 1];
  const activeParams = Descriptor.params[activeRuleSet.paramsRef];
  const wardCap = BigInt(activeParams.compulsoryWardDailyCap);
  const mealCap = BigInt(activeParams.compulsoryMealDailyCap);
  const careCap = BigInt(activeParams.compulsoryCaregiverDailyCap);

  for (const entry of state.entries) {
    const amt = BigInt(clampNonNeg(entry.amount, 0));
    sums[entry.cat] += amt;
    if (entry.cat === 'medical') {
      if (entry.subtype === 'ward') {
        medWardTotal += amt;
        medWardEligible += capByDaysTenthsBig(amt, entry.days, wardCap);
      } else if (entry.subtype === 'meal') {
        medMealTotal += amt;
        medMealEligible += capByDaysTenthsBig(amt, entry.days, mealCap);
      } else {
        medGeneral += amt;
      }
    } else if (entry.cat === 'caregiver') {
      careEligibleRaw += capByDaysTenthsBig(amt, entry.days, careCap);
    }
  }

  const hasTermError = Object.values(termErrors).some(Boolean);
  if (hasTermError || evalInfo.status === 'notApplicable') {
    return {
      valid: false,
      actionsAllowed: false,
      rawResult: null,
      evalInfo,
      ruleSetId: evalInfo.ruleSetId,
      evalStatus: evalInfo.status,
      reviewDue: evalInfo.reviewDue,
      reason: hasTermError ? 'invalid-term-input' : (evalInfo.reason || 'date-outside-window'),
      sums: Object.fromEntries(Object.entries(sums).map(([k, v]) => [k, Number(v)])),
      receiptsTotal: null,
      consolation: null,
      grossDamages: null,
      bodilyGross: null,
      propertyGross: null,
      faultPct: clampInt(state.faultPct, 0, 100, 70),
      selfPct: 100 - clampInt(state.faultPct, 0, 100, 70),
      otherPartyShare: null,
      selfPartyShare: null,
      bodilyFaultShare: null,
      propertyFaultShare: null,
      eligibleMedical: null,
      eligibleTransit: null,
      eligibleCaregiver: null,
      estimatedCompulsory: null,
      compulsoryOffset: null,
      bodilyAfterCompulsory: null,
      prepaid: null,
      netCivilClaim: null,
      overCompulsory: null,
      compulsoryDeathCap: Number(activeParams.compulsoryDeathCap),
      compulsoryCombinedCap: Number(activeParams.compulsoryCombinedCap),
      isManualOverRefCap: false
    };
  }

  const engineRes = calcEngine.evaluate(
    {
      medicalGeneral: medGeneral.toString(),
      medicalWardTotal: medWardTotal.toString(),
      medicalWardEligible: medWardEligible.toString(),
      medicalMealTotal: medMealTotal.toString(),
      medicalMealEligible: medMealEligible.toString(),
      transitTotal: sums.transit.toString(),
      caregiverTotal: sums.caregiver.toString(),
      caregiverEligibleRaw: careEligibleRaw.toString(),
      wagesTotal: sums.wages.toString(),
      propertyTotal: sums.property.toString(),
      consolation: String(clampNonNeg(state.consolation, 0)),
      faultPct: String(clampInt(state.faultPct, 0, 100, 70)),
      compulsoryMode: state.compulsoryMode === 'manual' ? 'manual' : 'auto',
      manualCompulsory: String(clampNonNeg(state.manualCompulsory, 0)),
      prepaid: String(clampNonNeg(state.prepaid, 0))
    },
    {
      rawGrids: { receipts: toGridRows(state.entries) },
      evaluationDate: evalInfo.evaluationDate
    }
  );

  if (!engineRes.actionsAllowed || !engineRes.snapshot) {
    return {
      valid: false,
      actionsAllowed: false,
      rawResult: engineRes,
      evalInfo,
      ruleSetId: engineRes.ruleSetId,
      evalStatus: engineRes.status,
      reviewDue: evalInfo.reviewDue,
      reason: engineRes.reason || 'invalid-calculation',
      sums: Object.fromEntries(Object.entries(sums).map(([k, v]) => [k, Number(v)])),
      receiptsTotal: null,
      consolation: null,
      grossDamages: null,
      bodilyGross: null,
      propertyGross: null,
      faultPct: clampInt(state.faultPct, 0, 100, 70),
      selfPct: 100 - clampInt(state.faultPct, 0, 100, 70),
      otherPartyShare: null,
      selfPartyShare: null,
      bodilyFaultShare: null,
      propertyFaultShare: null,
      eligibleMedical: null,
      eligibleTransit: null,
      eligibleCaregiver: null,
      estimatedCompulsory: null,
      compulsoryOffset: null,
      bodilyAfterCompulsory: null,
      prepaid: null,
      netCivilClaim: null,
      overCompulsory: null,
      compulsoryDeathCap: Number(activeParams.compulsoryDeathCap),
      compulsoryCombinedCap: Number(activeParams.compulsoryCombinedCap),
      isManualOverRefCap: false
    };
  }

  const out = engineRes.snapshot.outputs;
  return {
    valid: true,
    actionsAllowed: true,
    rawResult: engineRes,
    evalInfo,
    ruleSetId: engineRes.ruleSetId,
    evalStatus: evalInfo.status,
    reviewDue: evalInfo.reviewDue,
    reason: null,
    sums: Object.fromEntries(Object.entries(sums).map(([k, v]) => [k, Number(v)])),
    receiptsTotal: Number(out.receiptsTotal),
    consolation: clampNonNeg(state.consolation, 0),
    grossDamages: Number(out.grossDamages),
    bodilyGross: Number(out.bodilyGross),
    propertyGross: Number(out.propertyGross),
    faultPct: Number(out.faultPct),
    selfPct: Number(out.selfPct),
    otherPartyShare: Number(out.otherPartyShare),
    selfPartyShare: Number(out.selfPartyShare),
    bodilyFaultShare: Number(out.bodilyFaultShare),
    propertyFaultShare: Number(out.propertyFaultShare),
    eligibleMedical: Number(out.eligibleMedical),
    eligibleTransit: Number(out.eligibleTransit),
    eligibleCaregiver: Number(out.eligibleCaregiver),
    estimatedCompulsory: Number(out.estimatedCompulsory),
    compulsoryOffset: Number(out.compulsoryOffset),
    bodilyAfterCompulsory: Number(out.bodilyAfterCompulsory),
    prepaid: Number(out.prepaid),
    netCivilClaim: Number(out.netCivilClaim),
    overCompulsory: Number(out.overCompulsory),
    compulsoryDeathCap: Number(out.compulsoryDeathCap),
    compulsoryCombinedCap: Number(out.compulsoryCombinedCap),
    isManualOverRefCap: Boolean(out.isManualOverRefCap)
  };
}

// Rendering
function renderAll() {
  const calc = computeSettlement();
  lastCalc = calc;
  renderLawBanner(calc);
  renderSummary(calc);
  renderFormState();
  renderLedger();
  renderTerms(calc);
  renderStatement(calc);
  syncHistoryButtons();
}

function renderLawBanner(calc) {
  const banner = el('lawWindowBanner');
  if (!banner) return;
  if (calc.evalStatus === 'notApplicable') {
    banner.hidden = false;
    banner.textContent = fmtText('lawOutOfWindowNotice', { date: state.meta.accidentDate || calc.evalInfo?.evaluationDate || '' });
  } else if (calc.reason === 'invalid-term-input') {
    banner.hidden = false;
    banner.textContent = fmtText('toastAmountInvalid');
  } else if (calc.evalStatus === 'historicalReference' || calc.reviewDue) {
    banner.hidden = false;
    banner.textContent = fmtText('lawReviewDueNotice', { date: LAW_META.effectiveTo });
  } else if (calc.isManualOverRefCap) {
    banner.hidden = false;
    banner.textContent = fmtText('manualOverCapNote', { cap: fmtNT(calc.compulsoryCombinedCap) });
  } else {
    banner.hidden = true;
    banner.textContent = '';
  }
}

function renderSummary(calc) {
  if (!calc.valid) {
    Kit.retractDerivedOutputs([
      'netClaimValue',
      'totalDamageValue',
      'faultShareValue',
      'compulsoryValue',
      'prepaidValue'
    ]);
    el('faultShareHeading').textContent = fmtText('faultShareLabel') + ' (' + calc.faultPct + '%)';
  } else {
    el('netClaimValue').textContent = fmtNT(calc.netCivilClaim);
    el('totalDamageValue').textContent = fmtNT(calc.grossDamages);
    el('faultShareHeading').textContent = fmtText('faultShareLabel') + ' (' + calc.faultPct + '%)';
    el('faultShareValue').textContent = fmtNT(calc.otherPartyShare);
    el('compulsoryValue').textContent = fmtNT(calc.compulsoryOffset);
    el('prepaidValue').textContent = fmtNT(calc.prepaid);
  }
  const disableActions = !calc.actionsAllowed;
  for (const id of ['printBtn', 'copySummaryBtn', 'shareBtn']) {
    const btn = el(id);
    if (btn) btn.disabled = disableActions;
  }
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
  if (!termErrors.faultPct && document.activeElement !== el('faultPctInput')) {
    el('faultPctInput').value = String(calc.faultPct);
  }
  el('faultSplitDisplay').textContent =
    fmtText('otherFaultPrefix', { pct: calc.faultPct }) + ' · ' +
    fmtText('selfFaultPrefix', { pct: calc.selfPct });

  for (const btn of document.querySelectorAll('.preset-btn')) {
    const active = Number(btn.dataset.pct) === calc.faultPct;
    btn.classList.toggle('active', active);
  }

  if (!termErrors.consolation && document.activeElement !== el('consolationInput')) {
    el('consolationInput').value = state.consolation ? String(state.consolation) : '';
  }
  el('compulsoryModeSelect').value = state.compulsoryMode;
  el('manualCompulsoryRow').hidden = state.compulsoryMode !== 'manual';
  if (!termErrors.manualCompulsory && document.activeElement !== el('manualCompulsoryInput')) {
    el('manualCompulsoryInput').value = state.manualCompulsory ? String(state.manualCompulsory) : '';
  }
  if (!termErrors.prepaid && document.activeElement !== el('prepaidInput')) {
    el('prepaidInput').value = state.prepaid ? String(state.prepaid) : '';
  }

  // Compulsory limit tracker
  if (calc.valid) {
    el('capTotalText').textContent = fmtNT(calc.estimatedCompulsory) + ' / 200,000';
    const pct = Math.min(100, Math.round((calc.estimatedCompulsory / COMPULSORY_TOTAL_CAP) * 100));
    const fill = el('capTotalFill');
    fill.style.width = pct + '%';
    fill.classList.toggle('over', calc.overCompulsory > 0);
    const capNote = el('capStatusNote');
    if (calc.overCompulsory > 0) {
      capNote.textContent = fmtText('capOverNote', { amt: fmtNT(calc.overCompulsory) });
      capNote.classList.add('warn');
    } else {
      capNote.textContent = fmtText('capWithinNote');
      capNote.classList.remove('warn');
    }
  } else {
    el('capTotalText').textContent = '— / 200,000';
    el('capTotalFill').style.width = '0%';
    el('capTotalFill').classList.remove('over');
    el('capStatusNote').textContent = '';
    el('capStatusNote').classList.remove('warn');
  }
  el('capTransitText').textContent = fmtNT(calc.sums.transit) + ' / 20,000';
  el('capCaregiverText').textContent = fmtNT(calc.sums.caregiver) + ' / 36,000';

  const ruleTextEl = el('lawRulePeriodText');
  if (ruleTextEl) {
    if (calc.ruleSetId === 'tw-compulsory-2026-h1') {
      ruleTextEl.textContent = fmtText('ruleSetH1Badge');
    } else {
      ruleTextEl.textContent = fmtText('ruleSetH2Badge');
    }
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
  const today = taipeiTodayIso();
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

  if (sorted.length === 0 && !state.consolation) {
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
      tdCat.className = 'stmt-cell-cat';
      tdCat.textContent = fmtText(CAT_KEYS[item.cat]);

      const tdDate = document.createElement('td');
      tdDate.className = 'stmt-cell-date';
      tdDate.textContent = item.date || '—';

      const tdDesc = document.createElement('td');
      tdDesc.className = 'stmt-cell-desc';
      let detailText = item.desc;
      if (item.cat === 'medical' && item.subtype && item.subtype !== 'general') {
        detailText += ' · ' + fmtText(SUBTYPE_KEYS[item.subtype]);
      }
      if (item.days > 0 && item.rate > 0) {
        detailText += ' · ' + fmtText('daysRateSummary', {
          days: item.days,
          rate: item.rate.toLocaleString('en-US')
        });
      }
      tdDesc.textContent = detailText;

      const tdAmt = document.createElement('td');
      tdAmt.className = 'num-col stmt-cell-amt';
      tdAmt.textContent = item.amount.toLocaleString('en-US');

      tr.append(tdCat, tdDate, tdDesc, tdAmt);
      tbody.append(tr);
    }

    if (state.consolation > 0) {
      const tr = document.createElement('tr');
      const tdCat = document.createElement('td');
      tdCat.className = 'stmt-cell-cat';
      tdCat.textContent = fmtText('catConsolation');
      const tdDate = document.createElement('td');
      tdDate.className = 'stmt-cell-date';
      tdDate.textContent = '—';
      const tdDesc = document.createElement('td');
      tdDesc.className = 'stmt-cell-desc';
      tdDesc.textContent = fmtText('stmtConsolationRow');
      const tdAmt = document.createElement('td');
      tdAmt.className = 'num-col stmt-cell-amt';
      tdAmt.textContent = state.consolation.toLocaleString('en-US');
      tr.append(tdCat, tdDate, tdDesc, tdAmt);
      tbody.append(tr);
    }
  }

  const summaryList = el('stmtSummaryList');
  summaryList.replaceChildren();
  const rows = calc.valid ? [
    [fmtText('stmtSumTotal'), fmtNT(calc.grossDamages), false],
    [fmtText('stmtSumFault', { pct: calc.faultPct }), fmtNT(calc.otherPartyShare), false],
    [fmtText('stmtSumBodilyShare'), fmtNT(calc.bodilyFaultShare), false],
    [fmtText('stmtSumPropertyShare'), fmtNT(calc.propertyFaultShare), false],
    [fmtText('stmtSumCompulsory'), '− ' + fmtNT(calc.compulsoryOffset), false],
    [fmtText('stmtSumBodilyNet'), fmtNT(calc.bodilyAfterCompulsory), false],
    [fmtText('stmtSumPrepaid'), '− ' + fmtNT(calc.prepaid), false],
    [fmtText('stmtSumNet'), fmtNT(calc.netCivilClaim), true]
  ] : [
    [fmtText('stmtSumTotal'), '—', false],
    [fmtText('stmtSumNet'), '—', true]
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
  const amtCheck = el('itemAmount').validity?.badInput
    ? { ok: false }
    : parseStrictWholeTwd(el('itemAmount').value);
  if (!desc || !amtCheck.ok || !amtCheck.value || amtCheck.value <= 0) {
    showToast(fmtText('toastValidation'));
    if (!desc) el('itemDesc').focus();
    else el('itemAmount').focus();
    return;
  }
  const dateRaw = el('itemDate').value;
  const date = dateRaw && Kit.parseStrictIsoDate(dateRaw).status === 'ok' ? dateRaw : '';
  const useDays = el('useDaysRateCheck').checked;
  const daysNum = useDays ? Number(el('itemDays').value) : 0;
  const days = useDays && Number.isFinite(daysNum) && daysNum > 0
    ? Math.min(3650, Math.round(daysNum * 10) / 10)
    : 0;
  const rateCheck = useDays ? parseStrictWholeTwd(el('itemRate').value) : { ok: true, value: 0 };
  const rate = useDays && rateCheck.ok ? rateCheck.value : 0;
  const subtype = selectedCat === 'medical' ? el('medicalSubtype').value : 'general';

  const original = editingOriginal;
  let itemId = editingId;
  if (!itemId) {
    const added = gridModel.addRow({
      cat: selectedCat,
      subtype,
      desc,
      date,
      days: String(days),
      rate: String(rate),
      amount: String(amtCheck.value)
    });
    itemId = added.ok ? added.row.id : makeId();
  }
  const item = { id: itemId, cat: selectedCat, subtype, desc, date, amount: amtCheck.value, days, rate };
  const submit = el('addItemBtn');
  if (submit.disabled) return;
  submit.disabled = true;
  commitChange(next => {
    const idx = next.entries.findIndex(e => e.id === item.id);
    if (original) {
      if (idx === -1 || !sameValue(next.entries[idx], original)) return false;
      next.entries[idx] = item;
    } else {
      if (idx !== -1) return false;
      next.entries.unshift(item);
    }
    return true;
  }, () => {
    resetForm();
    showToast(fmtText(original ? 'toastUpdated' : 'toastAdded'));
  }, { historyLabel: original ? 'edit-entry' : 'add-entry' }).finally(() => { submit.disabled = false; });
}

function deleteEntry(id) {
  const removed = state.entries.find(e => e.id === id);
  if (!removed) return;
  let idx, clearId;
  commitChange(next => {
    idx = next.entries.findIndex(e => e.id === id);
    if (idx === -1 || !sameValue(next.entries[idx], removed)) return false;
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
      }, () => showToast(fmtText('toastUndone')), { historyLabel: 'undo-delete' })
    });
  }, { historyLabel: 'delete-entry' });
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
      }, () => showToast(fmtText('toastUndone')), { historyLabel: 'undo-clear' })
    });
  }, { historyLabel: 'clear-all' });
}

function applyBatchPaste() {
  const input = el('batchPasteInput');
  if (!input) return;
  const text = input.value;
  syncGridFromState();
  const prevLen = gridModel.getRows().length;
  const res = gridModel.pasteTsv(text, { startRow: prevLen, startCol: 0 });
  if (!res.ok) {
    showToast(fmtText('toastPasteErr', { row: (res.row ?? 0) + 1, reason: res.reason || 'invalid' }), { durationMs: 4000 });
    return;
  }
  const appended = fromGridRows(res.rows.slice(prevLen));
  commitChange(next => {
    for (const r of appended) {
      if (next.entries.some(e => e.id === r.id)) return false;
    }
    next.entries.unshift(...appended.reverse());
    return true;
  }, () => {
    input.value = '';
    el('batchPasteDetails').open = false;
    showToast(fmtText('toastPasteOk', { n: res.pastedRows }));
  }, { historyLabel: 'batch-paste' });
}

function applyHistoryStep(direction) {
  const target = direction === 'undo' ? historyStack.undo() : historyStack.redo();
  if (!target) return;
  commitChange(next => {
    Object.assign(next, target, { clearId: makeId() });
    return true;
  }, () => {
    resetForm();
    showToast(fmtText(direction === 'undo' ? 'toastUndone' : 'btnRedoStep'));
  }, { recordHistory: false });
}

function loadSampleCase() {
  const prevSnapshot = JSON.parse(JSON.stringify(state));
  const todayIso = taipeiTodayIso();
  const todayParsed = Kit.parseStrictIsoDate(todayIso);
  const baseDayIndex = todayParsed.status === 'ok' && todayIso >= '2026-01-22' && todayIso <= '2026-12-31'
    ? todayParsed.value.dayIndex
    : Kit.parseStrictIsoDate('2026-12-20').value.dayIndex;
  const isoDaysAgo = d => {
    const ms = (baseDayIndex - d) * 86400000;
    return new Date(ms).toISOString().slice(0, 10);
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
    termErrors = { consolation: false, manualCompulsory: false, prepaid: false, faultPct: false };
    resetForm();
    showToast(fmtText('toastSampleLoaded'), {
      onUndo: () => commitChange(next => {
        if (!sameValue(next, sample)) return false;
        Object.assign(next, prevSnapshot, { clearId: makeId() });
        return true;
      }, () => showToast(fmtText('toastUndone')), { historyLabel: 'undo-sample' })
    });
  }, { historyLabel: 'load-sample' });
}

// Plain-text summary builder (Zero URL params, privacy-preserving R053 share)
function buildPlainSummary() {
  const calc = computeSettlement();
  if (!calc.valid) return '';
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
    fmtText('stmtSumBodilyShare') + ': ' + fmtNT(calc.bodilyFaultShare),
    fmtText('stmtSumPropertyShare') + ': ' + fmtNT(calc.propertyFaultShare),
    fmtText('stmtSumCompulsory') + ': -' + fmtNT(calc.compulsoryOffset),
    fmtText('stmtSumBodilyNet') + ': ' + fmtNT(calc.bodilyAfterCompulsory),
    fmtText('stmtSumPrepaid') + ': -' + fmtNT(calc.prepaid),
    fmtText('stmtSumNet') + ': ' + fmtNT(calc.netCivilClaim),
    '',
    fmtText('disclaimerShort')
  );
  return lines.join('\n');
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
    const dTenths = BigInt(Math.round(d * 10));
    const rBig = BigInt(Math.round(r));
    el('itemAmount').value = Kit.divRoundBigInt(dTenths * rBig, 10n, 'HALF_UP').toString();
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
if (el('quickSampleBtn')) el('quickSampleBtn').onclick = loadSampleCase;
el('clearAllBtn').onclick = clearAllEntries;
if (el('applyBatchPasteBtn')) el('applyBatchPasteBtn').onclick = applyBatchPaste;
if (el('undoStepBtn')) el('undoStepBtn').onclick = () => applyHistoryStep('undo');
if (el('redoStepBtn')) el('redoStepBtn').onclick = () => applyHistoryStep('redo');
if (el('copyFallbackCloseBtn')) {
  el('copyFallbackCloseBtn').onclick = () => Kit.clearCopyFallback(el('copyFallbackBox'), el('copyFallbackText'));
}

function updateFault(val, mergeKey = null) {
  termErrors.faultPct = false;
  saveField('faultPct', clampInt(val, 0, 100, 70), false, mergeKey);
  renderAll();
}

el('faultPctRange').oninput = e => updateFault(e.target.value, 'fault-range');
el('faultPctInput').oninput = e => {
  if (e.target.validity?.badInput || e.target.value === '') {
    termErrors.faultPct = e.target.validity?.badInput || e.target.value === '';
    renderAll();
    return;
  }
  const p = Kit.parseStrictInputNumber(e.target.value, { digits: 0, allowGrouping: false, signed: false, min: 0n, max: 100n });
  if (p.status !== 'ok') {
    termErrors.faultPct = true;
    renderAll();
    return;
  }
  termErrors.faultPct = false;
  updateFault(Number(p.value), 'fault-input');
};

for (const btn of document.querySelectorAll('.preset-btn')) {
  btn.onclick = () => updateFault(btn.dataset.pct);
}

function bindStrictAmountTerm(inputId, key) {
  const input = el(inputId);
  if (!input) return;
  input.oninput = e => {
    if (e.target.validity?.badInput) {
      termErrors[key] = true;
      renderAll();
      return;
    }
    const p = parseStrictWholeTwd(e.target.value);
    if (!p.ok) {
      termErrors[key] = true;
      renderAll();
      return;
    }
    termErrors[key] = false;
    saveField(key, p.value, false, 'term-' + key);
    renderAll();
  };
}
bindStrictAmountTerm('consolationInput', 'consolation');
bindStrictAmountTerm('manualCompulsoryInput', 'manualCompulsory');
bindStrictAmountTerm('prepaidInput', 'prepaid');

el('compulsoryModeSelect').onchange = e => {
  saveField('compulsoryMode', e.target.value === 'manual' ? 'manual' : 'auto');
  renderAll();
};

function bindMetaInput(id, key) {
  const input = el(id);
  if (!input) return;
  input.oninput = () => {
    saveField(key, input.value, true, 'meta-' + key);
    renderAll();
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
  const calc = computeSettlement();
  const res = Kit.triggerGuardedPrint(calc.rawResult, () => {
    renderStatement(calc);
  });
  if (!res.ok) showToast(fmtText('toastRetracted'));
};

el('copySummaryBtn').onclick = async () => {
  const text = buildPlainSummary();
  if (!text) {
    showToast(fmtText('toastRetracted'));
    return;
  }
  const capturedRev = copyRevision;
  const res = await Kit.copyTextWithFallback(text, {
    fallbackContainer: el('copyFallbackBox'),
    fallbackTextarea: el('copyFallbackText'),
    isCurrentRevision: () => copyRevision === capturedRev
  });
  if (res.ok) showToast(fmtText('toastCopied'));
};

el('shareBtn').onclick = async () => {
  const text = buildPlainSummary();
  if (!text) {
    showToast(fmtText('toastRetracted'));
    return;
  }
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: fmtText('stmtTitle'), text });
      showToast(fmtText('toastShared'));
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }
  const capturedRev = copyRevision;
  const res = await Kit.copyTextWithFallback(text, {
    fallbackContainer: el('copyFallbackBox'),
    fallbackTextarea: el('copyFallbackText'),
    isCurrentRevision: () => copyRevision === capturedRev
  });
  if (res.ok) showToast(fmtText('toastCopied'));
};

// Initial render
translate();

;(() => {
  const b = typeof document !== 'undefined' && document.getElementById('helpShareApp');
  if (!b || !b.dataset || b.dataset.boundShareApp) return;
  b.dataset.boundShareApp = '1';
  const L = {en:'Share this app','zh-TW':'分享這個 App','zh-CN':'分享这个 App',ja:'このアプリを共有',ko:'이 앱 공유하기',es:'Compartir esta app',pt:'Compartilhar este app',fr:'Partager cette app',de:'Diese App teilen',it:'Condividi questa app',ru:'Поделиться приложением',tr:'Bu uygulamayı paylaş',ar:'شارك هذا التطبيق',hi:'यह ऐप शेयर करें',bn:'এই অ্যাপটি শেয়ার করুন',id:'Bagikan aplikasi ini',vi:'Chia sẻ ứng dụng này',th:'แชร์แอปนี้',da:'Del denne app',fi:'Jaa tämä sovellus',nl:'Deel deze app',no:'Del denne appen',nb:'Del denne appen',pl:'Udostępnij tę aplikację',sv:'Dela den här appen',ms:'Kongsi aplikasi ini',tl:'Ibahagi ang app na ito',fil:'Ibahagi ang app na ito'};
  const syncLabel = () => {
    const lang = (document.documentElement.lang || 'en').trim();
    b.textContent = L[lang] || L[lang.split('-')[0]] || L.en;
  };
  syncLabel();
  if (typeof MutationObserver !== 'undefined') {
    new MutationObserver(syncLabel).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  }
  b.addEventListener('click', async () => {
    const u = (location.protocol === 'http:' || location.protocol === 'https:') ? (location.origin + location.pathname) : location.href;
    const title = document.title || '';
    try {
      if (navigator.share) { await navigator.share({ title, url: u }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(u); } catch { window.prompt('URL', u); }
  });
})();
/* taione-share-result-v1 */
;(function () {
  if (typeof document === 'undefined' || typeof window === 'undefined' || typeof document.getElementById !== 'function') return;
  function getFields() {
    var form = (document.querySelector && (document.querySelector('main form') || document.querySelector('form') || document.querySelector('main'))) || document.body;
    if (!form || typeof form.querySelectorAll !== 'function') return [];
    var out = [];
    var nodes = form.querySelectorAll('input, select');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (!el || !el.id || el.id === 'langSelect' || el.id === 'manualCopyArea' || el.id === 'manualCopyInput') continue;
      if (el.type === 'hidden' || el.type === 'file' || el.type === 'button' || el.type === 'submit' || el.type === 'reset') continue;
      out.push(el);
    }
    return out;
  }
  function encodeState() {
    var fields = getFields();
    var obj = {};
    for (var i = 0; i < fields.length; i++) {
      var el = fields[i];
      if (el.type === 'checkbox') obj[el.id] = el.checked ? 1 : 0;
      else if (el.type === 'radio') { if (el.checked) obj[el.id] = 1; }
      else if (el.value !== '') obj[el.id] = el.value;
    }
    try { return encodeURIComponent(JSON.stringify(obj)); } catch (_) { return ''; }
  }
  function applyHashState() {
    if (typeof location === 'undefined') return;
    var h = location.hash || '';
    if (h.indexOf('#s=') !== 0) return;
    var raw = h.slice(3);
    if (!raw || raw.length > 4096) return;
    var data;
    try { data = JSON.parse(decodeURIComponent(raw)); } catch (_) { return; }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return;
    var fields = getFields();
    var changed = false;
    for (var i = 0; i < fields.length; i++) {
      var el = fields[i];
      if (!Object.prototype.hasOwnProperty.call(data, el.id)) continue;
      var val = data[el.id];
      if (el.type === 'checkbox') {
        el.checked = Boolean(val);
        if (typeof el.dispatchEvent === 'function' && typeof Event === 'function') el.dispatchEvent(new Event('change', { bubbles: true }));
        changed = true;
      } else if (el.type === 'radio') {
        if (val) { el.checked = true; if (typeof el.dispatchEvent === 'function' && typeof Event === 'function') el.dispatchEvent(new Event('change', { bubbles: true })); changed = true; }
      } else if (typeof val === 'string' || typeof val === 'number') {
        el.value = String(val);
        if (typeof el.dispatchEvent === 'function' && typeof Event === 'function') el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
        changed = true;
      }
    }
    if (changed && typeof window.recalc === 'function') { try { window.recalc(); } catch (_) {} }
  }
  function buildSummary() {
    var lines = [document.title || 'TaiOne'];
    for (var i = 0; i < 4; i++) {
      var v = document.getElementById('kpi' + i + 'Val');
      if (!v) continue;
      var txt = (v.textContent || '').trim();
      if (!txt || txt === '—' || txt === '-') continue;
      var card = typeof v.closest === 'function' ? v.closest('.kpi, .kpi-card, .metric, div') : null;
      var lblEl = card && typeof card.querySelector === 'function' ? card.querySelector('.kpi-label, .label, dt, small, span') : null;
      var lbl = lblEl && lblEl !== v ? (lblEl.textContent || '').trim() : '';
      lines.push(lbl ? (lbl + ': ' + txt) : txt);
    }
    if (lines.length === 1 && typeof document.querySelectorAll === 'function') {
      var dts = document.querySelectorAll('main dt');
      for (var j = 0; j < Math.min(4, dts.length); j++) {
        var dd = dts[j].nextElementSibling;
        if (dd && dd.tagName === 'DD' && (dd.textContent || '').trim() && (dd.textContent || '').trim() !== '—') {
          lines.push((dts[j].textContent || '').trim() + ': ' + (dd.textContent || '').trim());
        }
      }
    }
    var isHttp = typeof location !== 'undefined' && /^https?:$/.test(location.protocol || '');
    var url = '';
    if (isHttp) {
      var enc = encodeState();
      url = location.origin + location.pathname + (location.search || '') + (enc ? '#s=' + enc : '');
      lines.push(url);
    }
    return { title: document.title || 'TaiOne', text: lines.join('\\n'), url: url };
  }
  function getMsg(key, fallback) {
    var lang = (document.documentElement && document.documentElement.lang) || 'en';
    var M = (typeof messages === 'object' && messages) ? messages : (window.messages || null);
    if (M) {
      var d = M[lang] || M[lang.split('-')[0]] || M.en;
      if (d && d[key]) return d[key];
    }
    return fallback;
  }
  function initShareResult() {
    applyHashState();
    var btn = document.getElementById('shareResultBtn');
    if (!btn || typeof btn.addEventListener !== 'function') return;
    var copyBtn = document.getElementById('copyBtn');
    if (copyBtn && typeof MutationObserver !== 'undefined') {
      try {
        btn.disabled = !!copyBtn.disabled;
        new MutationObserver(function () { btn.disabled = !!copyBtn.disabled; })
          .observe(copyBtn, { attributes: true, attributeFilter: ['disabled'] });
      } catch (_) {}
    }
    btn.addEventListener('click', function () {
      var payload = buildSummary();
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        var shareData = payload.url ? { title: payload.title, text: payload.text, url: payload.url } : { title: payload.title, text: payload.text };
        navigator.share(shareData).catch(function (err) {
          if (err && err.name === 'AbortError') return;
          fallbackCopy(payload.text, btn);
        });
        return;
      }
      fallbackCopy(payload.text, btn);
    });
  }
  function fallbackCopy(text, btn) {
    var orig = btn.textContent;
    var okMsg = getMsg('shareCopied', 'Copied');
    var showOk = function () {
      btn.textContent = okMsg;
      setTimeout(function () { btn.textContent = getMsg('shareResult', orig); }, 1800);
    };
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(showOk).catch(function () { showManual(text); });
    } else {
      showManual(text);
    }
  }
  function showManual(text) {
    var box = document.getElementById('manualCopyBox');
    var area = document.getElementById('manualCopyArea') || document.getElementById('manualCopyInput');
    if (box && area) {
      area.value = text;
      box.hidden = false;
      if (typeof area.focus === 'function') area.focus();
      if (typeof area.select === 'function') area.select();
    }
  }
  try {
    if (document.readyState === 'loading' && typeof document.addEventListener === 'function') {
      document.addEventListener('DOMContentLoaded', initShareResult);
    } else {
      initShareResult();
    }
  } catch (_) {}
})();
