const byId = id => document.getElementById(id);
const cells = ['cellR', 'cellF', 'cellU', 'cellJ'].map(byId);
const wrappers = ['wrapR', 'wrapF', 'wrapU', 'wrapJ'].map(byId);
const proportionEl = byId('proportion');
const fractions = [...proportionEl.querySelectorAll('.fraction')];
const equalsWrap = byId('equalsWrap');
const answerEl = byId('answer');
const answerFormula = byId('answerFormula');
const answerResult = byId('answerResult');
const answerName = byId('answerName');
const answerTop = byId('answerTop');
const answerBottom = byId('answerBottom');
const answerValue = byId('answerValue');
const answerLive = byId('answerLive');
const suggestEl = byId('suggest');

const NAMES = ['A', 'B', 'C', 'D'];
// Unknown → [numerator factors, denominator]
const FORMULAS = [[[1, 2], 3], [[0, 3], 2], [[0, 3], 1], [[1, 2], 0]];
const MAX_LENGTH = 32;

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
  val = val.slice(0, MAX_LENGTH);
  if (input.value !== val) {
    const pos = Math.max(0, input.selectionStart - (input.value.length - val.length));
    input.value = val;
    input.setSelectionRange(pos, pos);
  }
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

// Keeps every integer digit; fractions get 8 significant digits, or two
// decimals when the integer part alone is longer than that.
function formatNum(n) {
  if (n === 0) return '0';
  const abs = Math.abs(n);
  if (abs >= 1e15 || abs < 1e-6) return n.toExponential(4).replace(/\.?0+e/, 'e').replace('e+', 'e');
  if (Number.isInteger(n)) return n.toString();
  const intDigits = Math.floor(abs).toString().length;
  return String(parseFloat(n.toPrecision(Math.min(15, Math.max(8, intDigits + 2)))));
}

// Long operands are shortened in the formula only; the cells show them in full
function formulaText(i) {
  const raw = cells[i].value.trim();
  const n = parseFloat(raw);
  if (raw === '' || isNaN(n)) return NAMES[i];
  return raw.length > 12 ? formatNum(n) : raw;
}

// Writes text, turning 1.2e21 into 1.2×10²¹
function setText(el, ...parts) {
  el.textContent = '';
  parts.forEach(part => {
    const [mantissa, exponent] = /^[\d.]+e-?\d+$/.test(part) ? part.split('e') : [part];
    el.append(mantissa);
    if (exponent === undefined) return;
    const sup = document.createElement('sup');
    sup.textContent = exponent.replace('-', '−');
    el.append('×10', sup);
  });
}

function calculate() {
  const vals = getValues();
  const empty = findEmpty(vals);

  equalsWrap.classList.toggle('not-equal', empty.length === 0 && !isProportion(vals));

  // The last empty cell is the unknown; with all four filled, show what D should be
  const unknown = empty.length ? empty[empty.length - 1] : 3;
  const sol = empty.length > 1 ? null : solve(vals.map((v, i) => (i === unknown ? null : v)));

  const [[x, y], den] = FORMULAS[unknown];
  answerName.textContent = NAMES[unknown];
  setText(answerTop, formulaText(x), '×', formulaText(y));
  setText(answerBottom, formulaText(den));

  const text = !sol ? '__' : sol.error ? '÷0' : formatNum(sol.value);
  setText(answerValue, text);
  answerValue.classList.toggle('is-solved', Boolean(sol && !sol.error));
  answerValue.classList.toggle('is-error', Boolean(sol && sol.error));
  answerLive.textContent = !sol ? '' : sol.error
    ? 'No solution: division by zero'
    : `${NAMES[unknown]} = ${text}`;

  renderSuggestions(empty.length === 1 && sol && !sol.error ? findRoundings(vals, sol) : []);

  layout();
}

// ---- Round-number suggestions ----
// For each known value, look for the smallest change that makes the solved
// value whole. The replacement itself is whole or, if that is closer, in tenths.

function decimals(n) {
  const s = String(+n.toFixed(9));
  if (s.includes('e')) return 99;
  const dot = s.indexOf('.');
  return dot === -1 ? 0 : s.length - dot - 1;
}

const MAX_SUGGESTIONS = 3;
const MAX_REL_CHANGE = 0.25;  // don't suggest moving a value by more than 25%
const TENTHS_PENALTY = 0.04;  // a whole replacement wins unless it is 4% further away

function findRoundings(vals, sol) {
  const current = decimals(sol.value);
  if (current === 0) return [];
  const whole = roundingsWith(vals, sol, 0);
  // No whole result nearby: a long fraction can at least become tenths
  return whole.length || current === 1 ? whole : roundingsWith(vals, sol, 1);
}

function roundingsWith(vals, sol, resultDecimals) {
  const picks = [];

  for (let i = 0; i < 4; i++) {
    if (i === sol.index) continue;
    const x0 = vals[i];
    if (!(x0 > 0 && x0 < 1e15)) continue;

    let best = null;
    for (const step of [1, 0.1]) {
      const reach = Math.min(Math.max(x0 * MAX_REL_CHANGE, step * 3), step * 400);
      const from = Math.max(1, Math.ceil((x0 - reach) / step));
      const to = Math.floor((x0 + reach) / step);
      for (let k = from; k <= to; k++) {
        const x = +(k * step).toFixed(1);
        if (x === x0) continue;
        const rel = Math.abs(x - x0) / x0;
        if (rel > MAX_REL_CHANGE) continue;
        const test = [...vals];
        test[i] = x;
        test[sol.index] = null;
        const r = solve(test);
        if (!r || r.error || !(r.value > 0.05 && r.value < 1e15)) continue;
        if (decimals(r.value) > resultDecimals) continue;
        const cost = rel + TENTHS_PENALTY * decimals(x);
        if (!best || cost < best.cost) best = { cost, index: i, value: x, result: r.value };
      }
    }
    if (best) picks.push(best);
  }

  return picks.sort((a, b) => a.cost - b.cost).slice(0, MAX_SUGGESTIONS);
}

function applySuggestion(sg) {
  cells[sg.index].value = formatNum(sg.value);
  updateWrapperStates();
  calculate();
  scheduleSave();
}

function renderSuggestions(list) {
  suggestEl.textContent = '';
  list.forEach(sg => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'suggest-row';
    btn.innerHTML = '<b></b> <span></span>' +
      '<svg viewBox="0 0 92 4" preserveAspectRatio="none" aria-hidden="true"><path d="M0 4C0 4 14.675 0.518 32.101 0.365C49.528 0.212 69.706 3.389 92 0" /></svg>';
    btn.querySelector('b').textContent = formatNum(sg.result);
    btn.querySelector('span').textContent = `if ${NAMES[sg.index]} = ${formatNum(sg.value)}`;
    // Keep the focus (and the phone keyboard) where it was
    btn.addEventListener('mousedown', e => e.preventDefault());
    btn.addEventListener('click', e => {
      applySuggestion(sg);
      if (e.detail === 0) cells[sg.index].focus(); // activated from the keyboard
    });
    suggestEl.appendChild(btn);
  });
}

// ---- Fitting long numbers ----
const MIN_FONT = 14; // below this the cell scrolls and shows an ellipsis
const _measure = document.createElement('span');
_measure.className = 'measure';
_measure.setAttribute('aria-hidden', 'true');
document.body.appendChild(_measure);

function textWidth(text) {
  _measure.textContent = text;
  return _measure.getBoundingClientRect().width;
}

// Fractions hug their numbers: they widen while the row has room, a long side
// takes space from a short one, and only then does the text itself shrink.
function layoutCells() {
  const css = getComputedStyle(proportionEl);
  const px = name => parseFloat(css.getPropertyValue(name));
  const base = parseFloat(getComputedStyle(_measure).fontSize);
  const pad = px('--cell-pad') * 2;
  const room = proportionEl.clientWidth - equalsWrap.offsetWidth - 2 * parseFloat(css.columnGap);
  const min = Math.min(px('--cell-min'), room / 2);
  const floor = Math.min(px('--cell-floor'), min);

  const texts = cells.map(c => (c.value ? textWidth(c.value) : 0));
  const need = [0, 2].map(i => Math.ceil(Math.max(texts[i], texts[i + 1]) + pad));
  let widths = need.map(n => Math.max(min, n));

  if (widths[0] + widths[1] > room) {
    const tight = need.map(n => Math.max(floor, n));
    const spare = room - tight[0] - tight[1];
    if (spare >= 0) widths = tight.map(w => w + spare / 2);
    else if (tight[0] <= room / 2) widths = [tight[0], room - tight[0]];
    else if (tight[1] <= room / 2) widths = [room - tight[1], tight[1]];
    else widths = [room / 2, room / 2];
  }

  fractions.forEach((f, i) => { f.style.width = widths[i] + 'px'; });
  cells.forEach((c, i) => {
    const space = widths[i < 2 ? 0 : 1] - pad;
    const k = Math.min(1, space / (texts[i] || 1));
    c.style.fontSize = Math.max(MIN_FONT, Math.floor(base * k * 10) / 10) + 'px';
  });
}

// One line if it fits (slightly smaller if need be), otherwise formula above result
function layoutAnswer() {
  const parts = [answerFormula, answerResult];
  const scale = (el, k) => el.style.setProperty('--k', Math.min(1, Math.floor(k * 1000) / 1000));
  answerEl.classList.remove('is-stacked');
  parts.forEach(el => scale(el, 1));

  const room = answerEl.clientWidth - 4; // text widths are rounded, leave some slack
  const widths = parts.map(el => el.getBoundingClientRect().width);
  const fit = room / (widths[0] + widths[1] + parseFloat(getComputedStyle(answerEl).columnGap));

  if (fit >= 0.8) {
    parts.forEach(el => scale(el, fit));
  } else {
    answerEl.classList.add('is-stacked');
    parts.forEach((el, i) => scale(el, room / widths[i]));
  }

  // Suggestions start where the result starts, unless that runs off the page
  scale(suggestEl, 1);
  scale(suggestEl, room / (suggestEl.offsetWidth || 1));
  const left = answerValue.getBoundingClientRect().left - answerEl.getBoundingClientRect().left;
  suggestEl.style.left = Math.max(0, Math.min(left, room - suggestEl.offsetWidth)) + 'px';
}

function layout() {
  layoutCells();
  layoutAnswer();
}

cells.forEach(c => {
  // Any other stray letter must not replace a selected number either
  c.addEventListener('beforeinput', e => {
    if (e.inputType === 'insertText' && e.data && !/[\d.,]/.test(e.data)) e.preventDefault();
  });
  c.addEventListener('input', () => {
    sanitizeInput(c);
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
    // Always swallow the letter: typed over a selected number it would erase it
    e.preventDefault();
    const target = codeToIndex[e.code];
    if (target !== focused) {
      cells[target].focus();
      cells[target].select();
    }
    return;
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
    // From the last cell, Tab goes on to the suggestions
    if (!e.shiftKey && focused === 3 && suggestEl.firstChild) return;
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

// The drawn keys go dark while the real ones are held down
const keyEls = {};
wrappers.forEach(w => {
  const el = w.querySelector('.key');
  keyEls['Key' + el.textContent] = el;
});
const releaseKeys = () => Object.values(keyEls).forEach(el => el.classList.remove('is-pressed'));

document.addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (keyEls[e.code]) keyEls[e.code].classList.add('is-pressed');
});
document.addEventListener('keyup', e => {
  if (keyEls[e.code]) keyEls[e.code].classList.remove('is-pressed');
  if (e.key === 'Meta') releaseKeys(); // macOS sends no keyup for keys held with Cmd
});
window.addEventListener('blur', releaseKeys);

window.addEventListener('resize', layout);

// On phones the keyboard covers half the page: move the calculator to the top
// while it is open, so the answer stays visible as you type.
if (window.visualViewport && matchMedia('(pointer: coarse)').matches) {
  const onViewport = () => {
    const { height, scale } = window.visualViewport;
    const open = height * scale < document.documentElement.clientHeight * 0.75;
    document.body.classList.toggle('keyboard-open', open && getFocusedIndex() !== -1);
  };
  window.visualViewport.addEventListener('resize', onViewport);
}

// ---- State persistence: URL (?a=&b=&c=&d=) + localStorage ----
const STATE_KEYS = ['a', 'b', 'c', 'd'];
const STORAGE_KEY = 'proportion:v1';

function cleanValue(raw) {
  if (typeof raw !== 'string') return '';
  let v = raw.replace(/,/g, '.').replace(/[^\d.]/g, '');
  const parts = v.split('.');
  if (parts.length > 2) v = parts[0] + '.' + parts.slice(1).join('');
  return v.slice(0, MAX_LENGTH);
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
  const values = cells.map(c => c.value.trim());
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
  updateWrapperStates();
  if (fromUrl) saveState(); else scheduleSave();
  return values.some(Boolean);
}

const restored = restoreState();

// Re-measure once the handwriting font is ready (first measure may use a fallback)
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(layout);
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
