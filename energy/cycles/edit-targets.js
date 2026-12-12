/* Pure text rewrites for /cycles edit-in-place. Fields address the 1st or 2nd
   number on a key's line; on single-value lines the Lo field edits the lone
   number (the renderer only emits Hi targets for real ranges). */
import {parse} from './parse.js';
const N = '-?\\d+(?:\\.\\d+)?';
export const validators = {num: v => /^-?\d+(\.\d+)?$/.test(v.trim())};

/* field → [key, which] ; which: 0 = first number on the line, 1 = second */
const FIELDS = {
  mw: ['battery', 0], mwh: ['battery', 1],
  spreadLo: ['spread', 0], spreadHi: ['spread', 1],
  chargeLo: ['charge', 0], chargeHi: ['charge', 1],
  secondLo: ['second', 0], secondHi: ['second', 1],
  driftLo: ['drift', 0], driftHi: ['drift', 1],
  rteLo: ['rte', 0], rteHi: ['rte', 1],
  fadeLo: ['fade', 0], fadeHi: ['fade', 1],
  calLo: ['calendar', 0], calHi: ['calendar', 1],
  budget: ['cycles', 0], years: ['cycles', 1], warrantyYears: ['warranty', 0],
  augLo: ['augment', 0], augHi: ['augment', 1],
  discLo: ['discount', 0], discHi: ['discount', 1],
};

const RANGED = ['spread', 'charge', 'second', 'drift', 'rte', 'fade', 'calendar', 'augment', 'discount'];
const PER_DAY_LINE = /\/\s*day\b|\bper\s+day\b|\ba\s+day\b/i;

export function editField(line, field, value){
  const spec = FIELDS[field];
  if(!spec) return line;
  const [key, which] = spec;
  if(!new RegExp('^\\s*' + key + '\\s*:', 'i').test(line)) return line;
  let v = value.trim();
  if(RANGED.includes(key)){
    /* number, then optionally a separator (.. - – — to) and a second number: a sign belongs to its own number */
    const re = new RegExp('^(\\s*' + key + '\\s*:\\s*£?\\s*)(' + N + ')((?:\\s*(?:\\.\\.|–|—|-|to)\\s*£?\\s*)(' + N + '))?', 'i');
    return line.replace(re, (m, pre, a, sepAndB, b) =>
      pre + (which === 0 ? v : a) + (sepAndB ? sepAndB.slice(0, sepAndB.length - b.length) + (which === 1 ? v : b) : ''));
  }
  /* a per-day warranty ("1.5/day over 20 years") has no budget number to edit: the edit states the total instead */
  if(key === 'cycles' && which === 0 && PER_DAY_LINE.test(line)){
    const ci = line.search(/(^|\s)\/\/.*$/);
    const cut = ci >= 0 ? line.slice(0, ci).trimEnd().length : line.length;
    const head = line.slice(0, cut), tail = line.slice(cut);   // tail keeps its own spacing and the comment
    const years = head.match(new RegExp('over\\s+(' + N + ')', 'i'));
    if(years) return head.match(/^\s*cycles\s*:\s*/i)[0] + v + ' over ' + years[1] + 'yr' + tail;
  }
  /* the pills show MW and MWh; a line written in GW / GWh takes the typed value back in its own unit */
  if(key === 'battery'){
    const u = line.match(new RegExp('^\\s*battery\\s*:\\s*' + N + '\\s*(MW|GW)\\s*/\\s*' + N + '\\s*(MWh|GWh)', 'i'));
    if(u && /^g/i.test(u[which + 1]) && /^-?\d+(\.\d+)?$/.test(v)) v = String(Number((parseFloat(v) / 1000).toPrecision(12)));
  }
  let i = -1;
  return line.replace(new RegExp(N, 'g'), m => (++i === which) ? v : m);
}

/* A datasheet pair ("cycles: 1.5/day" + "warranty: 20 years") is read as one total, so the budget pill edits that total.
   The one source form that states a total WITH its own term is "N over Yyr" (what a per-day line already becomes, above),
   so the cycles line is rewritten to it and the warranty line, whose term has moved in, is removed: the parser would
   otherwise warn that the warranty is not used. Returns null unless the text is such a pair. */
export function pairBudgetEdit(text, value){
  const m = parse(text);
  if(!m.cycles || !m.cycles.fromWarranty || !/^-?\d+(\.\d+)?$/.test(String(value).trim())) return null;
  const lines = text.split(/\r?\n/);
  const at = k => lines.findIndex(l => new RegExp('^\\s*' + k + '\\s*:', 'i').test(l));
  const c = at('cycles'), w = at('warranty');
  if(c < 0 || w < 0) return null;
  const ci = lines[c].search(/(^|\s)\/\/.*$/);
  const cut = ci >= 0 ? lines[c].slice(0, ci).trimEnd().length : lines[c].length;
  const next = lines[c].match(/^\s*cycles\s*:\s*/i)[0] + String(value).trim() + ' over ' + m.cycles.years + 'yr' + lines[c].slice(cut);
  return {line: c, next, remove: w};
}

/* ---- structure edits: add / remove an optional key line (phone card menu) ----
   The text stays the model: adding an absent optional key inserts a real,
   editable line with a sensible default; removing one deletes the line and the
   parser's own default takes over (charge → 45%-of-spread, discount → flat 8%).
   Insertion lands after the nearest PRESENT canonical predecessor so the doc
   keeps reading like the examples. Both are pure; the app dispatches the line
   op through CodeMirror (one undoable event). */

/* canonical key order (parse.js KEYS, config stripped) — drives insert position */
const ORDER = ['battery', 'spread', 'charge', 'second', 'drift', 'rte', 'fade', 'calendar', 'cycles', 'augment', 'discount'];
export const ADDABLE = new Set(['charge', 'second', 'drift', 'augment', 'discount']);

const round = x => String(Math.round(x));
/* per-key inline default; charge is derived from the real spread so "add charge"
   just makes the assumption the model was already using explicit + editable. */
function defaultLine(model, key){
  if(key === 'charge'){
    if(!model.spread) return 'charge: 15..45';
    const p50 = Math.sqrt(model.spread.lo * model.spread.hi) || model.spread.lo;
    return 'charge: ' + round(0.45 * p50);
  }
  return {second: 'second: 35..60%', drift: 'drift: -4..0 %/yr',
    augment: 'augment: 120..180 £/kWh', discount: 'discount: 7..10%'}[key];
}

export function addKeyLine(text, key){
  if(!ADDABLE.has(key)) return null;
  const model = parse(text);
  if(model.srcLines[key] != null) return null;        // already present
  const newLine = defaultLine(model, key);
  const idx = ORDER.indexOf(key);
  /* nearest present canonical predecessor (largest ORDER index still < key's) */
  let afterLine = -1, bestRank = -1;
  for(let r = 0; r < idx; r++){
    const src = model.srcLines[ORDER[r]];
    if(src != null && r > bestRank){ bestRank = r; afterLine = src; }
  }
  if(afterLine < 0){                                  // no predecessor: after the config block
    for(const k of ['title', 'accent', 'palette', 'paper', 'ink']) if(model.srcLines[k] != null) afterLine = Math.max(afterLine, model.srcLines[k]);
  }
  return {afterLine, newLine};
}

/* Exact fresh-field identity per optional key. A range deliberately opens its
   high value (the value the compact artefact foregrounds); charge may be a
   single value, so its stable destination is the low/only field. */
const ADD_TARGET_FIELD = {
  charge: 'chargeLo', second: 'secondHi', drift: 'driftHi',
  augment: 'augHi', discount: 'discHi',
};
export function addedKeyTarget(add, key){
  const field = ADD_TARGET_FIELD[key];
  return field ? {kind: 'num', line: add.afterLine + 1, data: {field}} : null;
}

/* The control that replaces the cancelled item after the normal re-render. */
export function addKeyReturnIdentity(key){
  if(key === 'second' || key === 'augment') return {kind: 'addkey', data: {key}};
  return {kind: 'cardmenu', data: {band: key === 'charge' ? 'price' : 'life'}};
}

export function removeKeyLine(text, key){
  if(!ADDABLE.has(key)) return -1;
  const src = parse(text).srcLines[key];
  return src == null ? -1 : src;
}
