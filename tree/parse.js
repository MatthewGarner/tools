import {readVerdict} from '../assets/verdict-core.js';
import {figureType} from '../assets/typography.js';
/* Decision-tree DSL → model. No DOM. Spec: docs/superpowers/specs/2026-07-04-decision-tree-design.md §1 */
import {SCHEME_NAMES as PALETTE_NAMES} from '../assets/palette-names.js';
import {straySetting} from '../assets/other-settings.js';
import {fmtBig as fmt} from '../assets/big-number.js';
import {amountIn} from './format.js';

const SUFFIX = {k: 1e3, m: 1e6, b: 1e9};

/* "£2M", "-150k", "2M-5M", "2M–5M", "-1M to -0.5M" → {lo, hi} | null.
   A minus sign (U+2212) and an en or em dash read as a hyphen. A letter on the second number alone covers both
   ("800-900k" is 800k to 900k) while that still reads low to high: "500-2k" is 500 to 2,000. */
export function parseMoney(str){
  const clean = s => s.replace(/[£$€,\s]/g, '');
  str = str.replace(/[−–—]/g, '-');
  const one = s => {
    const m = clean(s).match(/^(-?\d*\.?\d+)([kKmMbB])?$/);
    if(!m) return null;
    const n = parseFloat(m[1]), scale = SUFFIX[(m[2] || '').toLowerCase()] || 1;
    return {n, scale, value: n * scale};
  };
  const range = (a, b) => {
    const ends = [a.scale === 1 && a.n <= b.n ? a.n * b.scale : a.value, b.value];
    return {lo: Math.min(...ends), hi: Math.max(...ends)};
  };
  const s = str.trim();
  if(/\sto\s/.test(s)){
    const [a, b] = s.split(/\sto\s/);
    const lo = one(a), hi = one(b);
    return lo === null || hi === null ? null : range(lo, hi);
  }
  /* dash range only when both halves are plain non-negatives */
  const dash = s.match(/^([^-\s]+)\s*-\s*([^-\s]+)$/);
  if(dash){
    const lo = one(dash[1]), hi = one(dash[2]);
    if(lo !== null && hi !== null && lo.n >= 0 && hi.n >= 0) return range(lo, hi);
  }
  const v = one(s);
  return v === null ? null : {lo: v.value, hi: v.value};
}

/* a probability point or range: 0.4, 0.3-0.45, 40%, 30% to 50% → {lo, hi} | null. A "%" anywhere
   means every number in the text is a percentage ("30-50%" is 0.3 to 0.5). */
export function parseProbability(str){
  const s = str.trim();
  if(!s.includes('%')) return parseMoney(s);
  const r = parseMoney(s.replace(/%/g, ''));
  return r && {lo: r.lo / 100, hi: r.hi / 100};
}

function parseP(str, warn){
  const s = str.trim();
  if(/^rest$/i.test(s)) return 'rest';
  const r = parseProbability(s);
  if(!r){ warn('cannot read probability "' + s + '"'); return null; }
  if(r.lo < 0 || r.hi > 1) warn('probability "' + s + '" is outside 0 to 1');
  return r;
}

/* The value colon of a line body: the LAST colon whose tail reads as money, or null.
   glued=true means it sits between two digits ("Meet at 10:30", a ratio "3:1"), so it is
   part of the label and the caller says so. */
export function splitValue(body){
  const index = body.lastIndexOf(':');
  if(index < 0) return null;
  const tail = body.slice(index + 1).trim();
  const value = tail ? parseMoney(tail) : null;
  if(!value) return null;
  const glued = /\d$/.test(body.slice(0, index)) && /^\d/.test(body.slice(index + 1));
  return {index, tail, value, glued};
}

/* The sentence for a range wider than 1,000× on one side of zero (and for an average past a leaf's own
   end). The distribution is unchanged — a wide log-normal's average is carried by its rare extremes. */
export const WIDE_RATIO = 1000;
export const wideRangeSentence = (label, raw, loss = false) =>
  '"' + label + '": the range (' + raw + ') is very wide. Rare extreme values drive its average, so its expected value can be ' + (loss ? 'below the bottom' : 'above the top') + ' of the range.';
export const isWideRange = v => !!v && (v.lo > 0 && v.hi / v.lo > WIDE_RATIO || v.hi < 0 && v.lo / v.hi > WIDE_RATIO);

/* `min: hours` / `max: £`: what the decision counts, and whether less or more is better. A number after the colon makes it an option. */
const GOAL = /^(min|max):(?!\s*-?[£$€]?\s*-?[\d.])\s*(.*)$/;
const CONFIG = /^(title|currency|palette|accent|paper|ink|verdict)\s*:\s*(.*)$/i;
export const isConfigLine = line => CONFIG.test(line) || GOAL.test(line);

export function parse(text){
  const model = {...figureType(text), title: '', currency: '£', palette: '', accent: null, paper: null, ink: null, verdict: null,
    root: null, warnings: []};
  const lines = text.split(/\r?\n/);
  const stack = [];   // {node, level}
  const tops = [];
  let goalUnit = '';

  for(let ln = 0; ln < lines.length; ln++){
    const raw = lines[ln].replace(/\t/g, '  ');
    const line = raw.trim();
    if(!line || line.startsWith('//')) continue;

    const config = line.match(CONFIG);
    if(config && stack.length === 0 && tops.length === 0){
      const key = config[1].toLowerCase(), val = config[2].replace(/(^|\s)\/\/.*$/, '').trim();   // trailing comments are comments here too
      if(key === 'title') model.title = val;
      else if(key === 'verdict') readVerdict(model, val);   // assets/verdict-core.js owns what off, auto and empty mean
      else if(key === 'currency'){
        if(goalUnit) model.warnings.push('line ' + (ln+1) + ': the goal already sets the unit. Keeping ' + goalUnit + '.');
        else if(/^[£$€]$/.test(val)) model.currency = val;
        else model.warnings.push('line ' + (ln+1) + ': currency must be £, $ or €. Keeping ' + model.currency + '.');
      }
      else if(key === 'palette'){
        const p = val.toLowerCase();
        if(PALETTE_NAMES.includes(p)) model.palette = p;
        else model.warnings.push('line ' + (ln+1) + ': unknown palette "' + val + '". Options: ' + PALETTE_NAMES.join(', '));
      }
      else if(key === 'accent' || key === 'paper' || key === 'ink'){
        if(/^#[0-9a-fA-F]{6}$/.test(val)) model[key] = val;
        else model.warnings.push('line ' + (ln+1) + ': ' + key + ' needs a 6-digit hex value, for example ' + {accent: '#C05621', paper: '#FAF8F2', ink: '#1D1A22'}[key]);
      }
      continue;
    }

    const goal = !tops.length && line.match(GOAL);
    if(goal){
      const unit = goal[2].replace(/(^|\s)\/\/.*$/, '').trim();
      if(goalUnit) model.warnings.push('line ' + (ln+1) + ': the goal already sets the unit. Keeping ' + goalUnit + '.');
      else if(/^(?:\p{L}{1,24}|[£$€])$/u.test(unit)){
        model.currency = goalUnit = unit;
        model.goal = goal[1];
        if(goal[1] === 'min') model.min = true;
      }
      else model.warnings.push('line ' + (ln+1) + ': give the goal one unit, such as min: hours or max: £. The line is ignored.');
      continue;
    }

    const stray = !tops.length && straySetting(lines, ln);
    if(stray){ model.warnings.push('line ' + (ln+1) + ': ' + stray); continue; }

    const spaces = raw.match(/^ */)[0].length;
    if(spaces % 2 !== 0) model.warnings.push('line ' + (ln+1) + ': indent of ' + spaces + ' spaces. Use multiples of 2.');
    const level = Math.round(spaces / 2);
    const warn = msg => model.warnings.push('line ' + (ln+1) + ': ' + msg);

    /* pull (p=…) from anywhere in the line */
    let p = null, pRaw = null, pParseValid = null, body = line;
    body = body.replace(/\(p=([^)]+)\)/i, (m, val) => {
      pRaw = val.trim(); p = parseP(val, warn); pParseValid = p !== null; return '';
    }).trim();

    /* value = text after the final colon, if it parses as money */
    let value = null, valueRaw = null, label = body;
    const split = splitValue(body);
    if(split && !split.glued){ value = split.value; valueRaw = split.tail; label = body.slice(0, split.index).trim(); }
    else if(split) warn('"' + body + '": a colon between digits is read as part of the label, for example a time or a ratio. It is not read as a payoff. Write a space after the colon ("Label: value") to give the line a value.');
    if(!label){ warn('no label'); label = '(unnamed)'; }

    const node = {label, kind: 'leaf', value, valueRaw, p, pRaw, pParseValid, children: [], srcLine: ln};
    while(stack.length && stack[stack.length - 1].level >= level) stack.pop();
    if(stack.length === 0) tops.push(node);
    else stack[stack.length - 1].node.children.push(node);
    stack.push({node, level});
  }

  if(tops.length === 0) return model;   // root stays null; app shows placeholder
  model.root = tops.length === 1 ? tops[0]
    : {label: 'Decision', kind: 'leaf', value: null, p: null, children: tops, srcLine: tops[0].srcLine, implicit: true};

  /* post-pass: kinds, probability integrity, warnings */
  /* a figure past the largest unit this tool names (999T) is drawn in powers of ten; say so on its line, once */
  const HUGE = 1e15;
  const warnHuge = node => {
    const big = [node.value?.lo, node.value?.hi].filter(Number.isFinite).sort((x, y) => Math.abs(y) - Math.abs(x))[0];
    if(Math.abs(big) >= HUGE) model.warnings.push('line ' + (node.srcLine + 1) + ': "' + node.label + '" is ' + amountIn(model.currency, fmt)(big) + ', past 999T, so it is drawn in powers of ten. Check the number of zeros.');
  };
  (function finalise(node){
    warnHuge(node);
    if(node.children.length === 0){
      node.kind = 'leaf';
      if(!node.value){
        model.warnings.push('line ' + (node.srcLine + 1) + ': "' + node.label + '" has no value. Using 0.');
        node.value = {lo: 0, hi: 0};
        node.noValue = true;
      }
      if(isWideRange(node.value)) model.warnings.push('line ' + (node.srcLine + 1) + ': ' + wideRangeSentence(node.label, node.valueRaw, node.value.hi < 0));
      return;
    }
    if(isWideRange(node.value)) model.warnings.push('line ' + (node.srcLine + 1) + ': ' + wideRangeSentence(node.label, node.valueRaw, node.value.hi < 0));
    const rest = node.children.filter(c => c.p === 'rest');
    for(const duplicate of rest.slice(1)){
      model.warnings.push('line ' + (duplicate.srcLine + 1) + ': second p=rest under "' +
        node.label + '". It is rejected and p=0 is used.');
      duplicate.p = {lo: 0, hi: 0};
      duplicate.pRaw = '0';
    }
    /* any (p=…) annotation makes a sibling probabilistic, readable or not — an unreadable one is
       warned where it stands and must never quietly turn the chance node into a decision */
    const withP = node.children.filter(c => c.p !== null || c.pRaw !== null);
    if(withP.length > 0){
      node.kind = 'chance';
      const withoutP = node.children.filter(c => c.p === null);
      for(const c of withoutP){
        if(c.pParseValid !== false)
          model.warnings.push('line ' + (c.srcLine + 1) + ': "' + c.label + '" has no p=, but its siblings have one. Using p=0.');
        c.p = {lo: 0, hi: 0};
      }
    } else {
      node.kind = 'decision';
    }
    if(node.implicit && node.kind === 'chance') node.label = 'Chance';
    node.children.forEach(finalise);
  })(model.root);

  return model;
}
