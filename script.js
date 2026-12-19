const cells = [
  document.getElementById('cellR'),
  document.getElementById('cellF'),
  document.getElementById('cellU'),
  document.getElementById('cellJ'),
];
const wrappers = [
  document.getElementById('wrapR'),
  document.getElementById('wrapF'),
  document.getElementById('wrapU'),
  document.getElementById('wrapJ'),
];
const cellResults = [
  document.getElementById('resultR'),
  document.getElementById('resultF'),
  document.getElementById('resultU'),
  document.getElementById('resultJ'),
];
const resultPositions = ['pos-top-left', 'pos-bottom-left', 'pos-top-right', 'pos-bottom-right'];
const equalsWrap = document.getElementById('equalsWrap');
const suggestEl = document.getElementById('suggest');
const NAMES = ['A', 'B', 'C', 'D'];

const navMap = {
  ArrowRight: [2, 3, 0, 1],
  ArrowLeft:  [2, 3, 0, 1],
  ArrowDown:  [1, 0, 3, 2],
  ArrowUp:    [1, 0, 3, 2],
};

const tabOrder = [0, 1, 2, 3];
const codeToIndex = { KeyR: 0, KeyF: 1, KeyU: 2, KeyJ: 3, KeyA: 0, KeyB: 1, KeyC: 2, KeyD: 3 };

function sanitizeInput(input) {
  let val = input.value;
  val = val.replace(/[^\d.,]/g, '');
  val = val.replace(/,/g, '.');
  const parts = val.split('.');
  if (parts.length > 2) {
    val = parts[0] + '.' + parts.slice(1).join('');
  }
  if (input.value !== val) {
    const pos = input.selectionStart - (input.value.length - val.length);
    input.value = val;
    input.setSelectionRange(pos, pos);
  }
}

const _measure = document.createElement('span');
_measure.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;font-family:\'Proportion Digits\',Caveat,cursive;font-weight:600;';
document.body.appendChild(_measure);

// Base font size comes from CSS (labels are never resized inline),
// so breakpoints live in one place: style.css.
const _sizeRef = document.querySelector('.cell-label');
function getBaseSize() {
  return Math.round(parseFloat(getComputedStyle(_sizeRef).fontSize));
}

function autoSizeFont(input) {
  const maxWidth = input.closest('.cell-wrapper').offsetWidth - 16;
  const text = input.value || '';
  const base = getBaseSize();
  if (!text) { input.style.fontSize = base + 'px'; return; }
  let size = base;
  _measure.style.fontSize = size + 'px';
  _measure.textContent = text;
  while (_measure.offsetWidth > maxWidth && size > 20) {
    size -= 2;
    _measure.style.fontSize = size + 'px';
  }
  input.style.fontSize = size + 'px';
}

function updateWrapperStates() {
  cells.forEach((c, i) => {
    wrappers[i].classList.toggle('has-value', c.value.trim() !== '');
  });
}

function getFocusedIndex() {
  return cells.indexOf(document.activeElement);
}

function getValues() {
  return cells.map(c => {
    const v = c.value.replace(/,/g, '.').trim();
    return v === '' ? null : parseFloat(v);
  });
}

function findEmpty(vals) {
  const empties = [];
  for (let i = 0; i < 4; i++) {
    if (vals[i] === null || isNaN(vals[i])) empties.push(i);
  }
  return empties;
}

function solve(vals) {
  const empty = findEmpty(vals);
  if (empty.length !== 1) return null;

  const idx = empty[0];
  const [a, b, c, d] = vals;

  let num, den;
  switch (idx) {
    case 0: num = b * c; den = d; break;
    case 1: num = a * d; den = c; break;
    case 2: num = a * d; den = b; break;
    case 3: num = b * c; den = a; break;
    default: return null;
  }

  if (den === 0) return { index: idx, error: true };
  const result = num / den;
  if (!isFinite(result)) return { index: idx, error: true };
  return { index: idx, value: result };
}

// Relative tolerance: works the same for 1/100000 and 1000000/3
function nearlyEqual(x, y) {
  return Math.abs(x - y) <= 1e-9 * Math.max(Math.abs(x), Math.abs(y));
}

function isProportion([a, b, c, d]) {
  if (b === 0 || d === 0) return false;
  return nearlyEqual(a * d, b * c);
}

function formatNum(n) {
  if (n === 0) return '0';
  const abs = Math.abs(n);
  if (Number.isInteger(n) && abs < 1e15) return n.toString();
  if (abs >= 1e-6 && abs < 1e15) return String(parseFloat(n.toPrecision(8)));
  return n.toExponential(4).replace(/\.?0+e/, 'e');
}

function clearCellResults() {
  cellResults.forEach(r => {
    r.className = 'cell-result';
    r.innerHTML = '';
  });
}

// `fromPreview`: recompute the result for a hovered suggestion without
// rebuilding the suggestion chips under the pointer.
function calculate({ fromPreview = false } = {}) {
  const vals = getValues();
  const empty = findEmpty(vals);
  if (!fromPreview) renderSuggestions([]);

  cells.forEach(c => c.classList.remove('is-result'));
  wrappers.forEach(w => w.classList.remove('is-solved'));
  equalsWrap.classList.remove('not-equal');
  clearCellResults();

  if (empty.length > 1) return;

  if (empty.length === 0) {
    if (!isProportion(vals)) equalsWrap.classList.add('not-equal');
    return;
  }

  const sol = solve(vals);
  if (!sol) return;

  cells[sol.index].classList.add('is-result');
  wrappers[sol.index].classList.add('is-solved');

  const resultEl = cellResults[sol.index];
  const posClass = resultPositions[sol.index];
  resultEl.className = 'cell-result visible ' + posClass + (sol.error ? ' is-error' : '');
  const resultText = sol.error ? '÷0' : formatNum(sol.value);
  resultEl.textContent = resultText;
  resultEl.title = sol.error ? 'Division by zero: no solution' : '';

  const maxResultWidth = wrappers[sol.index].offsetWidth + 40;
  let resultSize = getBaseSize();
  _measure.style.fontSize = resultSize + 'px';
  _measure.textContent = resultText;
  while (_measure.offsetWidth > maxResultWidth && resultSize > 20) {
    resultSize -= 2;
    _measure.style.fontSize = resultSize + 'px';
  }
  resultEl.style.fontSize = resultSize + 'px';

  if (!fromPreview && !sol.error) renderSuggestions(findRoundings(vals, sol));
}

// ---- Round-number suggestions ----
// For each known value, look for the closest "clean" replacement
// (whole or one decimal) that also makes the solved value clean.

function decimals(n) {
  const s = String(+n.toFixed(9));
  if (s.includes('e')) return 99;
  const dot = s.indexOf('.');
  return dot === -1 ? 0 : s.length - dot - 1;
}

const MAX_DECIMALS = 1;       // "без точек или до десятых"
const MAX_REL_CHANGE = 0.25;  // don't suggest moving a value by more than 25%

function findRoundings(vals, sol) {
  if (decimals(sol.value) <= MAX_DECIMALS) return [];
  const picks = [];

  for (let i = 0; i < 4; i++) {
    if (i === sol.index) continue;
    const x0 = vals[i];
    if (!(x0 > 0)) continue;

    let best = null;
    for (const step of [1, 0.1]) {
      const reach = Math.min(Math.max(x0 * MAX_REL_CHANGE, step * 3), step * 400);
      const from = Math.max(step, Math.ceil((x0 - reach) / step));
      const to = Math.floor((x0 + reach) / step);
      for (let k = Math.max(1, from); k <= to; k++) {
        const x = +(k * step).toFixed(1);
        if (x === x0) continue;
        const test = [...vals];
        test[i] = x;
        test[sol.index] = null;
        const r = solve(test);
        if (!r || r.error || !(r.value > 0)) continue;
        const dR = decimals(r.value);
        if (dR > MAX_DECIMALS) continue;
        const rel = Math.abs(x - x0) / x0;
        if (rel > MAX_REL_CHANGE) continue;
        const cost = rel + 0.04 * decimals(x) + 0.06 * dR;
        if (!best || cost < best.cost) best = { cost, index: i, from: x0, value: x, result: r.value };
      }
    }
    if (best) picks.push(best);
  }

  return picks.sort((a, b) => a.cost - b.cost);
}

let preview = null; // { index, original }

function startPreview(sg) {
  if (preview) endPreview();
  preview = { index: sg.index, original: cells[sg.index].value };
  setCellValue(sg.index, formatNum(sg.value));
  wrappers[sg.index].classList.add('is-preview');
  calculate({ fromPreview: true });
}

function endPreview() {
  if (!preview) return;
  const { index, original } = preview;
  preview = null;
  wrappers[index].classList.remove('is-preview');
  setCellValue(index, original);
  calculate({ fromPreview: true });
}

function applySuggestion(sg) {
  if (preview) {
    wrappers[preview.index].classList.remove('is-preview');
    preview = null;
  }
  setCellValue(sg.index, formatNum(sg.value));
  const w = wrappers[sg.index];
  w.classList.remove('just-applied');
  void w.offsetWidth; // restart the animation
  w.classList.add('just-applied');
  calculate();
  scheduleSave();
}

function setCellValue(i, v) {
  cells[i].value = v;
  autoSizeFont(cells[i]);
  updateWrapperStates();
}

function renderSuggestions(list) {
  suggestEl.textContent = '';
  suggestEl.classList.toggle('visible', list.length > 0);
  if (!list.length) return;

  const label = document.createElement('span');
  label.className = 'suggest-label';
  label.textContent = 'Round it';
  suggestEl.appendChild(label);

  list.forEach(sg => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'suggest-chip';
    btn.setAttribute('aria-label',
      `Set ${NAMES[sg.index]} to ${formatNum(sg.value)} to get ${formatNum(sg.result)}`);

    const res = document.createElement('span');
    res.className = 'sg-result';
    res.textContent = formatNum(sg.result);

    const cond = document.createElement('span');
    cond.className = 'sg-if';
    cond.append('if ' + NAMES[sg.index] + ' ');
    const from = document.createElement('s');
    from.textContent = formatNum(sg.from);
    const to = document.createElement('b');
    to.textContent = formatNum(sg.value);
    cond.append(from, ' → ', to);

    btn.append(res, cond);
    btn.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') startPreview(sg); });
    btn.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') endPreview(); });
    btn.addEventListener('focus', () => startPreview(sg));
    btn.addEventListener('blur', () => endPreview());
    btn.addEventListener('click', () => applySuggestion(sg));
    suggestEl.appendChild(btn);
  });
}

cells.forEach(c => {
  c.addEventListener('input', () => {
    if (preview) endPreview();
    sanitizeInput(c);
    autoSizeFont(c);
    updateWrapperStates();
    calculate();
    scheduleSave();
  });
});

document.addEventListener('keydown', (e) => {
  // Leave browser/system shortcuts (Cmd+R, Ctrl+F, Cmd+C…) alone
  if (e.metaKey || e.ctrlKey || e.altKey) return;

  const focused = getFocusedIndex();

  if (e.code in codeToIndex) {
    const target = codeToIndex[e.code];
    if (target !== focused) {
      e.preventDefault();
      cells[target].focus();
      cells[target].select();
      return;
    }
  }

  if (focused === -1) return;

  if (e.key in navMap) {
    e.preventDefault();
    const target = navMap[e.key][focused];
    cells[target].focus();
    cells[target].select();
    return;
  }

  if (e.key === 'Tab') {
    e.preventDefault();
    const curTabIdx = tabOrder.indexOf(focused);
    const nextTabIdx = e.shiftKey
      ? (curTabIdx - 1 + tabOrder.length) % tabOrder.length
      : (curTabIdx + 1) % tabOrder.length;
    cells[tabOrder[nextTabIdx]].focus();
    cells[tabOrder[nextTabIdx]].select();
    return;
  }
});

window.addEventListener('resize', () => {
  cells.forEach(c => autoSizeFont(c));
  calculate();
});

// ---- State persistence: URL (?a=&b=&c=&d=) + localStorage ----
const STATE_KEYS = ['a', 'b', 'c', 'd'];
const STORAGE_KEY = 'proportion:v1';

function cleanValue(raw) {
  if (typeof raw !== 'string') return '';
  let v = raw.replace(/,/g, '.').replace(/[^\d.]/g, '');
  const parts = v.split('.');
  if (parts.length > 2) v = parts[0] + '.' + parts.slice(1).join('');
  return v.slice(0, 32);
}

function readUrlState() {
  const params = new URLSearchParams(location.search);
  if (!STATE_KEYS.some(k => params.has(k))) return null;
  return STATE_KEYS.map(k => cleanValue(params.get(k) || ''));
}

function readStoredState() {
  try {
    const arr = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!Array.isArray(arr) || arr.length !== 4) return null;
    return arr.map(cleanValue);
  } catch {
    return null;
  }
}

function saveState() {
  // Never persist a hover preview, only committed values
  const values = cells.map((c, i) =>
    (preview && preview.index === i ? preview.original : c.value).trim());
  const params = new URLSearchParams(location.search);
  STATE_KEYS.forEach((k, i) => {
    if (values[i]) params.set(k, values[i]); else params.delete(k);
  });
  const query = params.toString();
  const url = location.pathname + (query ? '?' + query : '') + location.hash;
  try { history.replaceState(null, '', url); } catch {}
  try {
    if (values.some(Boolean)) localStorage.setItem(STORAGE_KEY, JSON.stringify(values));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {}
}

let _saveTimer = null;
function scheduleSave() {
  clearTimeout(_saveTimer);
  _saveTimer = setTimeout(saveState, 250);
}

function restoreState() {
  // A shared link wins over what this browser remembers
  const fromUrl = readUrlState();
  const values = fromUrl || readStoredState();
  if (!values) return false;
  values.forEach((v, i) => { cells[i].value = v; });
  cells.forEach(c => autoSizeFont(c));
  updateWrapperStates();
  if (fromUrl) saveState(); else scheduleSave();
  return values.some(Boolean);
}

const restored = restoreState();

// Re-measure once the handwriting font is ready (first measure may use a fallback)
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => {
    cells.forEach(c => autoSizeFont(c));
    calculate();
  });
}

// Only auto-focus on desktop; skip on mobile to avoid keyboard popup
const isMobile = window.innerWidth <= 480 || 'ontouchstart' in window;
if (!isMobile) {
  const firstEmpty = cells.find(c => !c.value);
  (restored && firstEmpty ? firstEmpty : cells[0]).focus();
}

// Fix iOS zoom getting stuck after keyboard dismiss
if ('ontouchstart' in window) {
  cells.forEach(c => {
    c.addEventListener('blur', () => {
      setTimeout(() => {
        window.scrollTo(0, 0);
      }, 100);
    });
  });
}

calculate();
