import {readVerdict} from '../assets/verdict-core.js';
import {figureType} from '../assets/typography.js';
/* Roadmap DSL → model. No DOM. */
import {parseProjectionBasis} from '../assets/projection-basis.js';
import {SCHEME_NAMES as PALETTE_NAMES} from '../assets/palette-names.js';
export {PALETTE_NAMES};
export const DEFAULT_HORIZONS = ['Now', 'Next', 'Later'];
export const STATUS_ALIASES = {
  'done':'done', 'shipped':'done', 'complete':'done', 'completed':'done',
  'doing':'doing', 'in-progress':'doing', 'in progress':'doing', 'wip':'doing', 'started':'doing',
  'risk':'risk', 'at-risk':'risk', 'at risk':'risk',
  'blocked':'blocked', 'stuck':'blocked',
};
/* Words that mean "nothing to flag": accepted silently, written nowhere. */
export const QUIET_STATUS = new Set(['on track', 'on-track', 'not started', 'not-started', 'todo', 'to do', 'to-do', 'planned']);
const statusKey = tag => String(tag).trim().toLowerCase().replace(/\s+/g, ' ');
export const isStatusWord = tag => !!STATUS_ALIASES[statusKey(tag)] || QUIET_STATUS.has(statusKey(tag));
/* The settings, in syntax-reference order: every reader of the DSL builds on this one list. links: is a setting
   only above the first header, so it is not in it, and nor is column: (a lane may be called either). */
export const KEYS = 'title|date|headline|story|horizons|wip|fade|palette|accent|paper|ink|font|style|focus|verdict|group|basis';
const SETTING = new RegExp('^(' + KEYS + ')\\s*:\\s*(.*)$', 'i'), NO_COLON = new RegExp('^(' + KEYS + ')\\s+\\S', 'i');
export const STATUS_LABEL = {done:'Done', doing:'In progress', risk:'At risk', blocked:'Blocked'};

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

/* The shapes of the non-status tags, shared by the parser and the editor's highlighter so
   what the editor calls recognised can never drift from what the parser accepts. */
export const TAG_BET = /^bet\s*:\s*(.+)$/i;
export const TAG_COND = /^(if|unless)\s+(.+)$/i;
export const TAG_NEEDS = /^needs\s*:\s*(.*)$/i;
export const TAG_FIXED = /^fixed\s*:\s*(.*)$/i;
export const TAG_KEY = /^key\s*:\s*(.*)$/i;
export const TAG_OWNER = /^owner\s*:\s*(.*)$/i;
/* a tracker key is one run of characters, at most 32; an owner is free text that cannot hold a note or link marker */
export const keyOk = v => /^\S{1,32}$/.test(v);
export const ownerOk = v => !!v && !/\s(?:--|->)\s/.test(v) && !/[\r\n]/.test(v);
/* 'status' | 'bet' | 'cond' | 'needs' | 'fixed' for a bracket tag the parser takes without a warning; null otherwise */
/* How much of an item line can hold tags: up to the first ` -- ` or ` -> ` that is not inside a bracket (so an
   owner written `[owner: A -- B]` is still seen, and refused, as a tag). */
export function tagHeadLength(line){
  let depth = 0;
  for(let i = 0; i < line.length; i++){
    const c = line[i];
    if(c === '[') depth++;
    else if(c === ']') depth = Math.max(0, depth - 1);
    else if(!depth && /^\s(?:--|->)\s/.test(line.slice(i, i + 4))) return i;
  }
  return line.length;
}

export function classifyTag(text){
  const tag = String(text).trim();
  if(isStatusWord(tag)) return 'status';
  let m;
  if((m = tag.match(TAG_BET))){
    const words = m[1].trim().split(/\s+/).filter(Boolean);
    const last = words.length >= 2 ? words[words.length - 1].toLowerCase() : null;
    const name = last === 'won' || last === 'lost' ? words.slice(0, -1).join(' ') : words.length === 1 ? words[0] : '';
    return /^[a-z0-9-]+$/i.test(name) && !/^(won|lost)$/i.test(name) ? 'bet' : null;
  }
  if((m = tag.match(TAG_COND))) return /^[a-z0-9-]+$/i.test(m[2].trim()) ? 'cond' : null;
  if((m = tag.match(TAG_NEEDS))) return m[1].trim() ? 'needs' : null;
  if((m = tag.match(TAG_FIXED))) return parseFixedDate(m[1]) ? 'fixed' : null;
  if((m = tag.match(TAG_KEY))) return keyOk(m[1].trim()) ? 'key' : null;
  if((m = tag.match(TAG_OWNER))) return ownerOk(m[1].trim()) ? 'owner' : null;
  return null;
}

/* A fixed date: `2027-11-30`, `2027-11`, `30 Nov 2027`, `Nov 2027` (full month names too).
   The tool writes ISO back; a month alone means "by the end of that month". */
const MONTH_FULL = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const monthNo = name => {
  const l = String(name).toLowerCase();
  if(l === 'sept') return 9;
  return l.length >= 3 ? MONTH_FULL.findIndex(f => f.startsWith(l)) + 1 : 0;
};
const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const two = n => String(n).padStart(2, '0');
export function parseFixedDate(value){
  const s = String(value ?? '').trim();
  let m, y, mo, d = null;
  if((m = s.match(/^(\d{4})-(\d{2})(?:-(\d{2}))?$/))){ y = +m[1]; mo = +m[2]; d = m[3] ? +m[3] : null; }
  else if((m = s.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})$/))){ d = +m[1]; mo = monthNo(m[2]); y = +m[3]; }
  else if((m = s.match(/^([A-Za-z]{3,9})\.?,?\s+(\d{4})$/))){ mo = monthNo(m[1]); y = +m[2]; }
  else return null;
  if(!(mo >= 1 && mo <= 12) || y < 1900 || y > 2200) return null;
  if(d !== null && (d < 1 || d > daysIn(y, mo))) return null;
  const month = MONTHS[mo - 1];
  return {iso: y + '-' + two(mo) + (d === null ? '' : '-' + two(d)), precision: d === null ? 'month' : 'day', y, m: mo, d,
    label: (d === null ? '' : d + ' ') + month + ' ' + y};
}
/* the last day a fixed date allows, as YYYY-MM-DD */
const fixedDeadline = f => f.y + '-' + two(f.m) + '-' + two(f.d === null ? daysIn(f.y, f.m) : f.d);

/* A generated axis, optionally followed by undated columns: `quarterly from Q1 2027 x4, Later`
   (also `then Later`, `+ Later`; one or two names). `dated` are the calendar columns; `undated` follow them and
   hold work with no date. `notes` are what was dropped and why, for the caller to warn about. */
export const MAX_UNDATED = 2;
export function parseHorizonSpec(spec){
  const m = String(spec).match(/^(monthly|quarterly)\s+from\s+(.+?)\s*x\s*(\d+)(?:\s*(?:,|\+|\bthen\b)\s*(.*))?$/i);
  if(!m) return null;
  const asked = parseInt(m[3], 10), n = Math.min(8, Math.max(2, asked));
  const quarterly = m[1].toLowerCase() === 'quarterly';
  let dated = null;
  if(quarterly){
    const q = m[2].match(/^Q([1-4])\s*(\d{4})$/i);
    if(!q) return null;
    let qi = parseInt(q[1], 10) - 1, yr = parseInt(q[2], 10);
    dated = [];
    for(let i = 0; i < n; i++){
      dated.push('Q' + (qi + 1) + ' ' + yr);
      qi++; if(qi === 4){ qi = 0; yr++; }
    }
  } else {
    const mm = m[2].match(/^([A-Za-z]+)\s+(\d{4})$/);
    if(!mm) return null;
    let mi = MONTHS.findIndex(x => mm[1].toLowerCase().startsWith(x.toLowerCase()));
    if(mi < 0) mi = MONTHS.findIndex(x => x.toLowerCase().startsWith(mm[1].toLowerCase().slice(0, 3)));
    if(mi < 0) return null;
    let yr = parseInt(mm[2], 10);
    dated = [];
    for(let i = 0; i < n; i++){
      dated.push(MONTHS[mi] + ' ' + yr);
      mi++; if(mi === 12){ mi = 0; yr++; }
    }
  }
  const undated = [], notes = [];
  if(asked !== n) notes.push('a generated axis has 2–8 columns. Drawing ' + n + ', ' + dated[0] + ' to ' + dated.at(-1));
  const isPeriod = name => quarterly ? /^Q[1-4]\s*\d{4}$/i.test(name) : (() => { const x = name.match(/^([A-Za-z]{3,9})\.?\s+\d{4}$/); return !!x && monthNo(x[1]) > 0; })();
  for(const name of (m[4] || '').split(',').map(t => t.trim()).filter(Boolean)){
    if(isPeriod(name)) notes.push('"' + name + '" is a period of the generated axis, not an undated column. Dropping it');
    else if([...dated, ...undated].some(h => h.toLowerCase() === name.toLowerCase())) notes.push('"' + name + '" is named twice. Dropping it');
    else if(undated.length >= MAX_UNDATED) notes.push('at most ' + MAX_UNDATED + ' undated columns can follow a generated axis. Dropping "' + name + '"');
    else undated.push(name);
  }
  return {dated, undated, notes};
}
export function genHorizons(spec){
  const r = parseHorizonSpec(spec);
  return r ? [...r.dated, ...r.undated] : null;
}

/* Continue the board's cadence past its last column, so an item that runs off the
   edge can still NAME its true end. 24 steps is far more than any board needs. */
export function horizonContinuation(horizons){
  const last = horizons[horizons.length - 1];
  const out = [];
  const q = String(last).match(/^Q([1-4])\s*(\d{4})$/i);
  if(q){
    let qi = parseInt(q[1], 10) - 1, yr = parseInt(q[2], 10);
    for(let i = 0; i < 24; i++){ qi++; if(qi === 4){ qi = 0; yr++; } out.push('Q' + (qi + 1) + ' ' + yr); }
    return out;
  }
  const mm = String(last).match(/^([A-Za-z]{3,})\s+(\d{4})$/);
  if(!mm) return null;
  let mi = MONTHS.findIndex(x => mm[1].toLowerCase().startsWith(x.toLowerCase()));
  if(mi < 0) return null;
  let yr = parseInt(mm[2], 10);
  for(let i = 0; i < 24; i++){ mi++; if(mi === 12){ mi = 0; yr++; } out.push(MONTHS[mi] + ' ' + yr); }
  return out;
}

/* edit distance ≤ 1 (one substitution, insertion, or deletion) — enough to
   catch header typos like NOWW or Q3 2027 without fuzzy-matching real items */
function near(a, b){
  a = a.toLowerCase(); b = b.toLowerCase();
  if(a === b) return true;
  const [s, t] = a.length <= b.length ? [a, b] : [b, a];
  if(t.length - s.length > 1) return false;
  if(s.length === t.length){
    let diff = 0;
    for(let i = 0; i < s.length; i++) if(s[i] !== t[i]) diff++;
    return diff <= 1;
  }
  let i = 0, j = 0, skipped = false;
  while(i < s.length && j < t.length){
    if(s[i] === t[j]){ i++; j++; }
    else if(!skipped){ skipped = true; j++; }
    else return false;
  }
  return true;
}

/* a bare line that reads as a period: Q3, Q3 2027, March, H2 27, 2027, or now/next/… */
const TEMPORAL_WORD = /^(?:q[1-4]|h[12]|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s+(?:20)?\d{2})?$|^20\d{2}$|^(?:now|next|later|soon|future|backlog|done)$/i;
const snippet = s => '"' + s.slice(0, 30) + (s.length > 30 ? '…' : '') + '"';

/* deck export compositions (roadmap/render-deck.js). `style:` is null when unset —
   the app decides the default (grid for a time axis, board otherwise). */
export const DECK_STYLES = ['board', 'focus', 'register', 'grid'];

/* Items ACTIVE in a column: those whose span covers it. On a span-free doc this is
   exactly "items written in this column", so span-free behaviour is unchanged by
   construction. Dropped items (a bet resolved against their condition) leave WIP —
   the work isn't happening — UNLESS still marked [doing]: work in flight counts
   regardless of what the fork says, and that combination warns (parse/applyWorld). */
export function activeCount(model, h){
  return model.items.filter(i => i.h <= h && h <= i.h + Math.max(1, i.span || 1) - 1)
    .filter(i => i.worldState !== 'dropped' || i.status === 'doing')
    .length;
}

/* Of activeCount's set, the ones still hinging on an open fork (worldState
   === 'cond') — same span-coverage filter shape, so the two counts are
   always comparable column-for-column. activeCount INCLUDES cond items (a
   maybe still counts as work in the column); the honest DISPLAYED split
   used by every renderer is F = activeCount(model, h) − condCount(model, h)
   (settled/unconditional) and M = condCount(model, h) (conditional). */
export function condCount(model, h){
  return model.items.filter(i => i.h <= h && h <= i.h + Math.max(1, i.span || 1) - 1)
    .filter(i => i.worldState === 'cond')
    .length;
}

/* One plain sentence per breaching column. STATES THE FACT — the tool reports what
   is true and leaves the judgement to the author (the rule the deck headline set).
   app.js appends its own "(Raise or silence …)" hint to the list. */
export function wipBreaches(model){
  if(!(model.wip > 0)) return [];
  const out = [];
  for(let h = 0; h < model.horizons.length; h++){
    const n = activeCount(model, h);
    if(n > model.wip) out.push(model.horizons[h] + ' has ' + n + ' items in flight (wip: ' + model.wip + ').');
  }
  return out;
}

/* ---------- the verdict (Swiss 6b) ----------
   One quotable line + the ONE figure it turns on. /roadmap has no dates, so
   nothing here may claim one: the material is counts per horizon, the declared
   wip limit (spans included, via activeCount) and the [risk]/[blocked] flags.
   The first horizon IS the commitment — everything past it is shaped, not
   promised — and that is the mechanism every tier names.
   It never writes the deck's `headline:`: a headline is a claim the author
   makes to a room (about copy), this is the tool arguing on the page. */

const FLAGGED = new Set(['risk', 'blocked']);
const plural = (n, one, many) => n + ' ' + (n === 1 ? one : (many || one + 's'));
/* "n of t items": noun follows t, verb follows n; a one-item board is singular
   throughout, so "0 of 1 item SITS". */
const nOfT = (n, t, one, many) => n + ' of ' + t + ' ' + (t === 1 ? one : (many || one + 's'));
const vb = (n, t, sing, plur) => (n === 1 || t === 1) ? sing : plur;

/* E9 metrics range (DOM header only — deckMetrics/SVG exports never call
   this): min/max whole-model "still in play" item count across every
   won/lost combination of the OPEN (effective === 'unresolved'), non-cycle
   bets. A cycle bet can't be assumed either way (deriveWorld refuses it),
   so it's excluded from both the trigger and the enumeration — a doc that
   has only cycle bets shows no range, same as a doc with none open.
   "In play" mirrors activeCount's dropped-exemption rule but WHOLE-MODEL,
   each item counted once (never per-horizon, never summed across horizons).
   Capped at 2^6 worlds; past the cap the segment is omitted rather than
   burning perf on a doc nobody will read the range for. Memoised per model
   OBJECT (WeakMap) — repeat roadmapMetrics calls on the same parsed/
   projected model (e.g. re-renders that didn't change the model) don't
   re-enumerate; a what-if preview hands in a NEW object each time (applyWorld
   never mutates), so the memo is never stale, just occasionally cold. */
const RANGE_CACHE = new WeakMap();
function itemsInPlay(model, assumed){
  const w = applyWorld(model, assumed);
  return w.items.filter(i => i.worldState !== 'dropped' || i.status === 'doing').length;
}
function inPlayRange(model){
  if(RANGE_CACHE.has(model)) return RANGE_CACHE.get(model);
  const openBets = Object.keys(model.bets || {})
    .filter(k => model.bets[k].effective === 'unresolved' && !model.bets[k].cycle);
  let result = null;
  if(openBets.length >= 1 && openBets.length <= 6){
    const n = openBets.length;
    let lo = Infinity, hi = -Infinity;
    for(let mask = 0; mask < (1 << n); mask++){
      const assumed = {};
      for(let i = 0; i < n; i++) assumed[openBets[i]] = (mask & (1 << i)) ? 'won' : 'lost';
      const count = itemsInPlay(model, assumed);
      if(count < lo) lo = count;
      if(count > hi) hi = count;
    }
    result = {lo, hi};
  }
  RANGE_CACHE.set(model, result);
  return result;
}

export function roadmapMetrics(model){
  if(!model || !model.items || !model.items.length) return [];
  const lanes = model.lanes.filter(Boolean).length;
  const nBets = Object.keys(model.bets || {}).length;
  const range = inPlayRange(model);
  return [
    plural(model.items.length, 'item'),
    plural(model.horizons.length, 'horizon'),
    lanes ? plural(lanes, 'lane') : null,
    nBets ? plural(nBets, 'bet') : null,
    model.wip > 0 ? 'WIP limit ' + model.wip : null,
    range ? (range.lo === range.hi ? range.lo + ' in play' : 'between ' + range.lo + ' and ' + range.hi + ' in play') : null,
  ].filter(Boolean);
}

/* ---------- verdict tiers 2/3 (2026-08-09): resolved-bet aftermath + open fork ----------
   Both walk model.items/model.bets as baked by parse() (the text world) — never
   call applyWorld themselves except the fork tier's OWN diff, which is pure and
   throws its projections away immediately (never mutates model). */

/* A dropped item's dropReason names the bet it's conditioned on, but that bet
   may itself be MOOT (its own item dropped by something else) — walk up the
   chain to the resolved (won/lost) bet actually responsible, so a cascade of
   moot bets attributes every drop to the one bet that really answered.
   Returns null when the chain never reaches a resolved bet (shouldn't happen
   for an item that's actually dropped, but a cycle-guard costs nothing). */
function rootResolvedBet(model, nameLc, visited){
  visited = visited || new Set();
  if(visited.has(nameLc)) return null;
  visited.add(nameLc);
  const b = (model.bets || {})[nameLc];
  if(!b) return null;
  if(b.effective === 'won' || b.effective === 'lost') return nameLc;
  if(b.effective === 'moot'){
    const declaring = model.items[b.itemIndex];
    if(declaring && declaring.dropReason)
      return rootResolvedBet(model, declaring.dropReason.name.toLowerCase(), visited);
  }
  return null;
}

/* Tier 2 — aftermath: a resolved bet (won OR lost — both are quotable) whose
   resolution transitively dropped items. Moot bets never speak for themselves;
   their drops attribute to the resolved root that caused the moot cascade. */
export function aftermathTier(model){
  const bets = model.bets || {};
  const total = model.items.length;
  const counts = {};
  const allDirect = {};   // true if every drop for root is a direct [unless root]
  for(const it of model.items){
    if(it.worldState !== 'dropped' || !it.dropReason) continue;
    const root = rootResolvedBet(model, it.dropReason.name.toLowerCase());
    if(!root) continue;
    counts[root] = (counts[root] || 0) + 1;
    const direct = !!(it.cond && it.cond.when === 'unless' && it.cond.name.toLowerCase() === root);
    allDirect[root] = (root in allDirect) ? (allDirect[root] && direct) : direct;
  }
  const entries = Object.keys(counts).map(nameLc =>
    ({nameLc, n: counts[nameLc], srcLine: bets[nameLc].srcLine}));
  if(!entries.length) return null;
  entries.sort((a, b) => b.n - a.n || a.srcLine - b.srcLine);   // most dropped speaks; ties = earliest declared
  const {nameLc, n} = entries[0];
  const b = bets[nameLc];
  const kind = allDirect[nameLc] ? 'fallback item' : 'item';
  /* the line embeds the fig verbatim — markFigure only colours a substring it
     can find, and a bare count ("3") could false-match a digit in a bet name */
  const fig = n + ' of ' + total;
  const outcomeWord = {won: 'paid off', lost: 'did not pay off'}[b.effective] || b.effective;
  return {fig, line: 'The ' + b.display + ' bet ' + outcomeWord + '. ' +
    nOfT(n, total, kind) + ' ' + vb(n, total, 'falls', 'fall') + ' away.'};
}

/* Tier 3 — fork: an unresolved bet (not moot — a bet nobody can answer yet
   isn't a live fork) with conditioned items. "Transitive" reach is measured by
   diffing the won/lost projections: whatever changes state between the two
   worlds genuinely turns on this bet, riders and moot-cascade fallbacks alike,
   without hand-rolling the cascade a second time. */
export function forkTier(model){
  const bets = model.bets || {};
  const total = model.items.length;
  const unresolved = Object.keys(bets).filter(nameLc => bets[nameLc].effective === 'unresolved' && !bets[nameLc].cycle);
  if(!unresolved.length) return null;
  const entries = unresolved.map(nameLc => {
    const won = applyWorld(model, {[nameLc]: 'won'});
    const lost = applyWorld(model, {[nameLc]: 'lost'});
    let n = 0;
    for(let i = 0; i < model.items.length; i++)
      if(won.items[i].worldState !== lost.items[i].worldState) n++;
    return {nameLc, n, srcLine: bets[nameLc].srcLine};
  }).filter(e => e.n > 0);
  if(!entries.length) return null;
  entries.sort((a, b) => b.n - a.n || a.srcLine - b.srcLine);   // most riders+fallbacks speaks; ties = earliest declared
  const {nameLc, n} = entries[0];
  const b = bets[nameLc];
  const fig = n + ' of ' + total;   // bare pair; the line's own nOfT prefix is what actually highlights
  return {fig, line: nOfT(n, total, 'item') + ' ' + vb(n, total, 'depends', 'depend') +
    ' on the ' + b.display + ' bet. The plan forks there.'};
}

/* ---------- verdict: what is held up (dependencies) ----------
   A need that is [risk] or [blocked] (so never done) and has at least one live,
   not-done dependent. Links inside a needs cycle read unresolved and never speak;
   an item that never runs in this world neither waits nor holds anyone up. */
const FLAG_WORD = {risk: 'at risk', blocked: 'blocked'};
function heldUp(model){
  const items = model.items, byNeed = new Map();
  items.forEach((it, i) => {
    if(it.status === 'done' || it.worldState === 'dropped') return;
    for(const n of it.needs || []){
      const need = items[n.index];
      if(n.cycle || !FLAGGED.has(need.status) || need.worldState === 'dropped') continue;
      if(!byNeed.has(n.index)) byNeed.set(n.index, []);
      byNeed.get(n.index).push(i);
    }
  });
  return byNeed;
}
export function dependencyTier(model){
  const byNeed = heldUp(model);
  if(!byNeed.size) return null;
  const ranked = [...byNeed.entries()].sort((a, b) => b[1].length - a[1].length || a[0] - b[0]);
  const [needIdx, waiting] = ranked[0], need = model.items[needIdx];
  const fig = plural(waiting.length, 'item');
  const others = ranked.length - 1;
  return {fig, line: fig + ' ' + (waiting.length === 1 ? 'waits' : 'wait') + ' on ' + need.title + ', which is ' + FLAG_WORD[need.status] +
    (others ? '. ' + others + ' other flagged ' + (others === 1 ? 'item also holds' : 'items also hold') + ' up work.' : '.')};
}

/* A fixed date the plan runs past: the earliest date speaks (ties by source line). */
export function missedFixedTier(model){
  const late = model.items.filter(it => missesFixed(model, it))
    .sort((a, b) => fixedDeadline(a.fixed).localeCompare(fixedDeadline(b.fixed)) || a.srcLine - b.srcLine);
  if(!late.length) return null;
  const it = late[0];
  return {fig: it.fixed.label, line: it.title + ' is planned to finish after its fixed date, ' + it.fixed.label + '.'};
}
/* A fixed item that waits, directly or through a chain, on something at risk or blocked. */
export function fixedWaitTier(model){
  const items = model.items;
  const cand = items.map((it, i) => ({it, i})).filter(({it}) => it.fixed && it.status !== 'done' && it.worldState !== 'dropped')
    .sort((a, b) => fixedDeadline(a.it.fixed).localeCompare(fixedDeadline(b.it.fixed)) || a.it.srcLine - b.it.srcLine);
  for(const {it, i} of cand){
    const seen = new Set([i]); let queue = [i];
    while(queue.length){
      const next = [];
      for(const q of queue) for(const n of items[q].needs || []){
        if(n.cycle || seen.has(n.index)) continue;
        seen.add(n.index);
        const need = items[n.index];
        if(need.status === 'done' || need.worldState === 'dropped') continue;
        if(FLAGGED.has(need.status))
          return {fig: it.fixed.label, line: it.title + ' is fixed for ' + it.fixed.label + ' and waits on ' + need.title + ', which is ' + FLAG_WORD[need.status] + '.'};
        next.push(n.index);
      }
      queue = next;
    }
  }
  return null;
}

export function roadmapVerdict(model){
  if(!model || !model.items || !model.items.length) return null;
  const first = model.horizons[0];

  /* a commitment date the plan misses, then one that rests on flagged work */
  const missed = missedFixedTier(model) || fixedWaitTier(model);
  if(missed) return missed;

  /* 0 — work held up: something still to do waits on a need that is at risk or
     blocked. It outranks the WIP limit; with no needs written it never speaks. */
  const held = dependencyTier(model);
  if(held) return held;

  /* 1 — a column over its declared wip limit: the limit is a plan the author
     already made, so breaking it outranks everything else. The worst column
     speaks; the warning list still names them all. */
  if(model.wip > 0){
    let worst = -1, worstN = 0;
    for(let h = 0; h < model.horizons.length; h++){
      const n = activeCount(model, h);
      if(n > model.wip && n > worstN){ worst = h; worstN = n; }
    }
    if(worst >= 0){
      const fig = worstN + ' of ' + model.wip;
      return {fig, line: model.horizons[worst] + ' is over its WIP limit: ' + fig + '.'};
    }
  }

  /* 2 — aftermath: a resolved bet (won or lost) whose resolution transitively
     dropped items — quotable in either direction, moot bets never speak. */
  const aftermath = aftermathTier(model);
  if(aftermath) return aftermath;

  /* 3 — fork: an unresolved bet with conditioned items still turning on it. */
  const fork = forkTier(model);
  if(fork) return fork;

  /* Dropped items (reality already answered) leave the flags and shape tiers —
     both the numerator and the denominator — else a resolved-away [risk] still
     reads as live trouble on a plan the text says isn't happening. */
  const live = model.items.filter(i => i.worldState !== 'dropped');
  const total = live.length;

  /* 4 — flags: inside the commitment they ARE the story, beyond it a warning. */
  const inFirst = live.filter(i => i.h === 0);
  const flaggedFirst = inFirst.filter(i => FLAGGED.has(i.status)).length;
  if(flaggedFirst){
    const fig = flaggedFirst + ' of ' + inFirst.length;
    return {fig, line: nOfT(flaggedFirst, inFirst.length, 'item') + ' in ' + first + ' ' +
      vb(flaggedFirst, inFirst.length, 'is', 'are') +
      " flagged. The risk is in committed work."};
  }
  const flagged = live.filter(i => FLAGGED.has(i.status)).length;
  if(flagged){
    const fig = flagged + ' of ' + total;
    return {fig, line: nOfT(flagged, total, 'item') + ' ' + vb(flagged, total, 'is', 'are') +
      ' flagged. None is in ' + first + ', so the risk is outside committed work.'};
  }

  /* 5 — otherwise the shape: how much is committed vs only shaped. */
  const n = inFirst.length;
  const fig = n + ' of ' + total;
  const head = nOfT(n, total, 'item') + ' ' + vb(n, total, 'sits', 'sit') + ' in ' + first;
  const tail = n === total ? '. All items are committed.'
    : n === 0 ? '. No item is committed. All items are shaped.'
    : '. The other items are shaped, not committed.';
  return {fig, line: head + tail};
}

/* A Paths projection basis is one provenance datum, never a collection of
   independently recoverable settings. Returning an error for any malformed
   clause lets parse() discard the WHOLE value instead of accidentally
   presenting a partial world as the plan's basis. */
export function parse(text, opts = {}){
  const model = {...figureType(text), title:'', dateStr:null, headline:'', story:'', horizons:[...DEFAULT_HORIZONS],
    lanes:[], items:[], warnings:[], wip:6, fade:true, palette:'house', accent:null, paper:null, ink:null, column:null, font:'Chapter',
    style:null, focus:undefined, timeAxis:false, datedCount:DEFAULT_HORIZONS.length, bets:{}, verdict:null, group:'lane', basis:null, linksBase:null};
  let currentH = -1;
  let basisSeen = false, basisInvalid = false, basisWarning = false;
  const preHeader = [];   // line numbers skipped before the first horizon header
  const lines = text.split(/\r?\n/);
  for(let ln = 0; ln < lines.length; ln++){
    let line = lines[ln].trim();
    if(!line || line.startsWith('//')) continue;

    /* links: is a setting only above the first header (or below it with an address as its value), so a lane
       that happens to be called "Links" keeps working */
    let config = line.match(SETTING);
    if(!config){
      const lk = line.match(/^(links)\s*:\s*(.*)$/i);
      if(lk && (currentH < 0 || /^https?:\/\//i.test(lk[2].trim()))) config = lk;
      else if(currentH < 0) config = line.match(/^(column)\s*:\s*(.*)$/i);
    }
    if(config){
      const key = config[1].toLowerCase();
      const val = config[2].replace(/(^|\s)\/\/.*$/, '').trim();   // trailing comments are comments here too (except atomic basis: below)
      /* A settings key and a lane prefix are the same shape (`X: y`), so a lane
         genuinely called "Headline" (or "Date", or "Style") is eaten as config —
         its items vanish from the board and, worse, its text would surface on the
         exported deck. Settings below the first header are always either that
         collision or a stray, so say what was read. Never fires for the UI, which
         writes into the config block above the first horizon. */
      if(currentH >= 0)
        model.warnings.push('line ' + (ln+1) + ': ' + snippet(line) + ' read as the ' + key +
          ': setting, not an item in a lane called "' + config[1] + '". Settings belong above the first horizon header');
      if(key === 'basis'){
        if(basisSeen){
          model.basis = null;
          basisInvalid = true;
          if(!basisWarning){
            model.warnings.push('line ' + (ln+1) + ': duplicate basis: setting. The whole projection basis is ignored. Write one complete basis: line');
            basisWarning = true;
          }
        } else {
          basisSeen = true;
          /* Unlike ordinary settings, a trailing // is data corruption here:
             provenance must round-trip exactly, so parse the unstripped value. */
          const parsed = parseProjectionBasis(config[2].trim(), ln);
          if(parsed.error){
            basisInvalid = true;
            model.basis = null;
            model.warnings.push('line ' + (ln+1) + ': invalid basis: ' + parsed.error + '. The whole projection basis is ignored');
            basisWarning = true;
          } else model.basis = parsed.value;
        }
      }
      else if(key === 'links'){
        if(/^https?:\/\/\S+$/i.test(val) && !/^https?:\/\/$/i.test(val)) model.linksBase = val;
        else model.warnings.push('line ' + (ln+1) + ': links wants an http(s) address like https://tracker.example.com/browse/ (or with {key} in it). It is ignored');
      }
      else if(key === 'title') model.title = val;
      else if(key === 'date') model.dateStr = val;
      else if(key === 'headline') model.headline = val;
      /* the diff narrative — a claim about the CHANGE, where headline is a claim
         about the plan. Shown only while a comparison is active. */
      else if(key === 'story') model.story = val;
      else if(key === 'font'){
        const name = val.toLowerCase();
        model.font = name === 'dm sans' ? 'DM Sans' : 'Chapter';
        if(name !== 'chapter' && name !== 'dm sans') model.warnings.push('line ' + (ln+1) + ': unknown font "' + val + '". Using Chapter. Options: Chapter, DM Sans');
      }
      else if(key === 'palette'){
        const p = val.toLowerCase();
        if(PALETTE_NAMES.includes(p)) model.palette = p;
        else model.warnings.push('line ' + (ln+1) + ': unknown palette "' + val + '". Options: ' + PALETTE_NAMES.join(', '));
      }
      else if(key === 'accent' || key === 'paper' || key === 'ink'){
        if(/^#[0-9a-fA-F]{6}$/.test(val)) model[key] = val;
        else model.warnings.push('line ' + (ln+1) + ': ' + key + ' wants a 6-digit hex like ' + {accent:'#C05621', paper:'#FAF8F2', ink:'#1D1A22'}[key]);
      }
      else if(key === 'column'){
        const c = val.toLowerCase();
        if(c === 'accent' || /^#[0-9a-f]{6}$/.test(c)) model.column = c;
        else if(c === 'plain' || c === 'off') model.column = null;
        else model.warnings.push('line ' + (ln+1) + ': column wants accent, plain or a 6-digit hex like #604485');
      }
      else if(key === 'wip'){
        if(/^off$/i.test(val)) model.wip = 0;
        else if(/^\d+$/.test(val)) model.wip = parseInt(val, 10);
        else model.warnings.push('line ' + (ln+1) + ': wip wants a number or off. Keeping ' + model.wip);
      }
      else if(key === 'fade') model.fade = !/^off$/i.test(val);
      else if(key === 'style'){
        const st = val.toLowerCase();
        if(DECK_STYLES.includes(st)) model.style = st;
        else model.warnings.push('line ' + (ln+1) + ': unknown style "' + snippet(val) + '". Use ' + DECK_STYLES.join(' / '));
      }
      else if(key === 'focus') model.focus = val || undefined;
      else if(key === 'verdict') readVerdict(model, val);   // assets/verdict-core.js owns what off, auto and empty mean
      /* S4 (E10): the register's grouping LENS — lane (default, current
         per-horizon behaviour) or outcome (either-way / per-bet pays-off /
         doesn't / cycle / not-needed sections). Registered here AND in
         edit-targets.js's CONFIG_KEYS, app.js's configRe + wireSyntaxTry list —
         missing CONFIG_KEYS specifically would let a lane genuinely named
         "group" collide with this key and vanish (spec's data-loss vector). */
      else if(key === 'group'){
        const g = val.toLowerCase();
        if(g === 'lane' || g === 'outcome' || g === 'status' || g === 'owner') model.group = g;
        else model.warnings.push('line ' + (ln+1) + ': group: wants lane, outcome, status or owner. Using lane');
      }
      else {
        const gen = parseHorizonSpec(val);
        const hs = gen ? [...gen.dated, ...gen.undated] : val.split(',').map(s => s.trim()).filter(Boolean);
        if(hs.length >= 2 && hs.length <= (gen ? 8 + MAX_UNDATED : 8)){
          model.horizons = hs;
          model.datedCount = gen ? gen.dated.length : hs.length;
          if(gen) for(const note of gen.notes) model.warnings.push('line ' + (ln+1) + ': horizons: ' + note);
          /* recomputed per horizons line, never sticky: a later manual list must clear
             it, or the flag would claim a time axis the doc no longer uses (last wins) */
          model.timeAxis = !!gen;
        }
        else model.warnings.push('line ' + (ln+1) + ': horizons needs 2–8 names, or e.g. "quarterly from Q3 2026 x4". Keeping ' + model.horizons.join('/'));
      }
      if(basisInvalid) model.basis = null;
      continue;
    }

    const asHeader = line.replace(/:$/, '').trim();
    const hIdx = model.horizons.findIndex(h => h.toLowerCase() === asHeader.toLowerCase());
    if(hIdx >= 0){ currentH = hIdx; continue; }

    /* near-miss header: a typo here silently misfiles everything below it, so
       flag it — but only where header intent is clear (before the first real
       header, or written with a trailing colon), never for ordinary items */
    const hNear = model.horizons.find(h => near(asHeader, h));
    const period = TEMPORAL_WORD.test(asHeader);
    const notColumn = what => model.warnings.push('line ' + (ln+1) + ': ' + snippet(asHeader) + ' is not one of this roadmap\'s columns (' +
      model.horizons.join(' / ') + '). ' + what + '.' + ((model.datedCount ?? model.horizons.length) < 8 ? ' To make it a column, add it to horizons:' : ''));
    if(hNear && (currentH < 0 || /:$/.test(line))){
      if(period) notColumn('The line is skipped');   // Q1 2028 beside Q1 2027 is another period, not a typo
      else model.warnings.push('line ' + (ln+1) + ': ' + snippet(line) + '. Write "' + hNear + '" instead. The line is skipped');
      continue;
    }

    /* item line */
    if(currentH < 0){
      const ck = line.match(NO_COLON);
      if(ck) model.warnings.push('line ' + (ln+1) + ': ' + snippet(line) + ' has a missing colon. Write "' + ck[1].toLowerCase() + ':" instead. The line is skipped');
      else preHeader.push(ln + 1);
      continue;
    }
    /* a bare period word that is no column: stays a card, but is likely a mistyped header */
    if(period && !/[[\]]|\s--\s|\s->\s|:\s/.test(line))
      notColumn('It is read as an item');
    let lane = '';
    const laneMatch = line.match(/^([^[\]]+?)\s*:\s+(.*)$/);
    /* a colon after ` -- ` or ` -> ` belongs to the note or link, never to a lane */
    if(laneMatch && !/\s(?:--|->)\s/.test(laneMatch[1])){ lane = laneMatch[1].trim(); line = laneMatch[2].trim(); }

    let status = null, betTag = null, condTag = null;
    const needRefs = [];
    let fixedTag = null, keyTag = null, ownerTag = null;
    /* tags live in the head, before ` -- note` / ` -> url`: a bracket in a note is a word, as it is to every writer */
    const headLen = tagHeadLength(line);
    const noteTail = line.slice(headLen);
    line = (line.slice(0, headLen).replace(/\[([^\]]+)\]/g, (m, tagRaw) => {
      const tag = tagRaw.trim();
      const s = STATUS_ALIASES[statusKey(tag)];
      if(s){ status = s; return ''; }   // status stays LAST-wins — deliberately unlike bet/cond below
      if(QUIET_STATUS.has(statusKey(tag))) return '';   // "on track", "todo": nothing to say, nothing written

      /* [bet: name] / [bet: name won|lost] — the fork itself. First bet token on
         a line wins; a second is a duplicate and warns rather than silently
         overwriting (a resolution must not be clobbered by a stray later token). */
      const betM = tag.match(TAG_BET);
      if(betM){
        const rest = betM[1].trim();
        const words = rest.split(/\s+/).filter(Boolean);
        let name, outcome = null;
        const lastLc = words.length >= 2 ? words[words.length - 1].toLowerCase() : null;
        if(lastLc === 'won' || lastLc === 'lost'){
          outcome = lastLc;
          name = words.slice(0, -1).join(' ');
        } else if(words.length >= 2){
          model.warnings.push('line ' + (ln+1) +
            ': bet name wants one word (letters, numbers, hyphens). For a resolution write ' +
            '[bet: name won] or [bet: name lost]. It is ignored');
          return '';
        } else {
          name = words[0] || rest;
        }
        if(!/^[a-z0-9-]+$/i.test(name)){
          model.warnings.push('line ' + (ln+1) + ': bet name ' + snippet(name) +
            '. Use letters, numbers, hyphens only. Ignoring [bet: …]');
          return '';
        }
        const nameLc = name.toLowerCase();
        if(nameLc === 'won' || nameLc === 'lost'){
          model.warnings.push('line ' + (ln+1) + ': "' + name +
            '" is reserved (won/lost are outcomes, not names). Ignoring [bet: ' + name + ']');
          return '';
        }
        if(betTag){
          const sameName = betTag.name.toLowerCase() === nameLc;
          const oneResolves = (betTag.outcome == null) !== (outcome == null);
          if(sameName && oneResolves){
            model.warnings.push('line ' + (ln+1) + ': [' + betTag.tagText + '] and [' + tag +
              '] on one line. Using the resolution');
            if(outcome != null) betTag = {name, outcome, tagText: tag};
          } else {
            model.warnings.push('line ' + (ln+1) + ': duplicate [bet: ' + name +
              '] on one line. Using the first one');
          }
        } else {
          betTag = {name, outcome, tagText: tag};
        }
        return '';
      }
      /* near-miss: [bet x] (missing colon) reads as a status typo otherwise —
         give it a bet-specific hint, never the done/doing/risk/blocked one. */
      const betNear = tag.match(/^bet\s+(\S.*)$/i);
      if(betNear){
        model.warnings.push('line ' + (ln+1) + ': [' + tag + ']. Write "[bet: ' +
          betNear[1].trim() + ']" instead. It is ignored');
        return '';
      }

      /* [if name] / [unless name] — at most one condition per item; first wins. */
      const condM = tag.match(TAG_COND);
      if(condM){
        const when = condM[1].toLowerCase();
        const name = condM[2].trim();
        if(name.startsWith(':')){   // [if : x]: \s+ ate the space, name became ": x"
          const cleaned = name.replace(/^:\s*/, '').trim();
          model.warnings.push('line ' + (ln+1) + ': [' + tag + ']. Write "[' +
            when + ' ' + cleaned + ']" instead. It is ignored');
          return '';
        }
        if(!/^[a-z0-9-]+$/i.test(name)){
          model.warnings.push('line ' + (ln+1) + ': condition name ' + snippet(name) +
            '. Use letters, numbers, hyphens only. Ignoring [' + when + ' …]');
          return '';
        }
        if(condTag){
          model.warnings.push('line ' + (ln+1) + ': second condition [' + tag +
            '] on this line is ignored. Using the first one');
        } else {
          condTag = {name, when};
        }
        return '';
      }
      /* near-miss: [if: x] / [unless: x] (colon instead of space) */
      const condNear = tag.match(/^(if|unless)\s*:\s*(.+)$/i);
      if(condNear){
        model.warnings.push('line ' + (ln+1) + ': [' + tag + ']. Write "[' +
          condNear[1].toLowerCase() + ' ' + condNear[2].trim() + ']" instead. It is ignored');
        return '';
      }
      const condBare = tag.match(/^(if|unless)$/i);
      if(condBare){
        const when = condBare[1].toLowerCase();
        model.warnings.push('line ' + (ln+1) + ': [' + when + '] needs a bet name. Example: [' + when + ' reminders]');
        return '';
      }

      /* [key: LAN-101] and [owner: Priya] — one each per item, first wins */
      const keyM = tag.match(TAG_KEY) || (/^key$/i.test(tag) ? ['', ''] : null);
      if(keyM){
        const v = keyM[1].trim();
        if(!v) model.warnings.push('line ' + (ln+1) + ': [' + tag + '] names no key. Example: [key: LAN-101]. It is ignored');
        else if(!keyOk(v)) model.warnings.push('line ' + (ln+1) + ': [' + tag + ']. A key is one word of at most 32 characters, with no spaces. It is ignored');
        else if(keyTag) model.warnings.push('line ' + (ln+1) + ': second [' + tag + '] on this line is ignored. Using the first one');
        else keyTag = v;
        return '';
      }
      const ownerM = tag.match(TAG_OWNER) || (/^owner$/i.test(tag) ? ['', ''] : null);
      if(ownerM){
        const v = ownerM[1].trim();
        if(!v) model.warnings.push('line ' + (ln+1) + ': [' + tag + '] names no owner. Example: [owner: Priya]. It is ignored');
        else if(!ownerOk(v)) model.warnings.push('line ' + (ln+1) + ': [' + tag + ']. An owner cannot hold " -- " or " -> ". It is ignored');
        else if(ownerTag) model.warnings.push('line ' + (ln+1) + ': second [' + tag + '] on this line is ignored. Using the first one');
        else ownerTag = v;
        return '';
      }
      const trackerNear = tag.match(/^(key|owner)\s+(\S.*)$/i);
      if(trackerNear){
        model.warnings.push('line ' + (ln+1) + ': [' + tag + ']. Write "[' + trackerNear[1].toLowerCase() + ': ' + trackerNear[2].trim() + ']" instead. It is ignored');
        return '';
      }

      /* [needs: Title of another item] — repeat it for several. Resolved after every
         line is read (a title may name an item further down). */
      const needsM = tag.match(TAG_NEEDS) || (/^needs$/i.test(tag) ? ['', ''] : null);
      if(needsM){
        const ref = needsM[1].trim();
        if(ref) needRefs.push(ref);
        else model.warnings.push('line ' + (ln+1) + ': [needs:] names no item. Example: [needs: Sync engine rewrite]. It is ignored');
        return '';
      }
      /* [fixed: 2027-11-30] — one per item; a commitment date, not a hint */
      const fixedM = tag.match(TAG_FIXED) || (/^fixed$/i.test(tag) ? ['', ''] : null);
      if(fixedM){
        const when = parseFixedDate(fixedM[1]);
        if(!when) model.warnings.push('line ' + (ln+1) + ': [' + tag + '] wants a date like 2027-11-30, 30 Nov 2027 or Nov 2027. It is ignored');
        else if(fixedTag) model.warnings.push('line ' + (ln+1) + ': second [' + tag + '] on this line is ignored. Using the first one');
        else fixedTag = when;
        return '';
      }
      const fixedNear = tag.match(/^fixed\s+(\S.*)$/i);
      if(fixedNear){
        model.warnings.push('line ' + (ln+1) + ': [' + tag + ']. Write "[fixed: ' + fixedNear[1].trim() + ']" instead. It is ignored');
        return '';
      }
      const needsNear = tag.match(/^needs\s+(\S.*)$/i);
      if(needsNear){
        model.warnings.push('line ' + (ln+1) + ': [' + tag + ']. Write "[needs: ' + needsNear[1].trim() + ']" instead. It is ignored');
        return '';
      }

      model.warnings.push('line ' + (ln+1) + ': unknown status [' + tag + ']. It is ignored. Use done, doing, risk or blocked.');
      return '';
    }) + noteTail).trim();

    /* self-condition: an item conditioning on the very bet it declares — the
       fork can never answer about itself, so the condition is dropped. */
    if(betTag && condTag && betTag.name.toLowerCase() === condTag.name.toLowerCase()){
      model.warnings.push('line ' + (ln+1) + ': item conditions on its own bet ("' +
        betTag.name + '"). The condition is dropped');
      condTag = null;
    }

    /* time axis: a trailing xN after a note/link is the span too (canonical is title-adjacent, read below) */
    let tailSpan = null;
    if(model.timeAxis){
      const tm = line.match(/\s+x(\d+)\s*$/i);
      if(tm && /\s(?:--|->)\s/.test(line.slice(0, tm.index))){
        tailSpan = Math.max(1, parseInt(tm[1], 10));
        line = line.slice(0, tm.index).trim();
      }
    }

    let url = null;
    const linkMatch = line.match(/\s->\s+(\S+)\s*$/);
    if(linkMatch){
      /* http(s) only: the rendered SVG is downloadable, and a file opened
         outside the site has no CSP to stop a javascript: href */
      if(/^https?:\/\//i.test(linkMatch[1])) url = linkMatch[1];
      else model.warnings.push('line ' + (ln+1) + ': link dropped. Only http(s) URLs travel with the artefact');
      line = line.slice(0, linkMatch.index).trim();
    }

    let note = '';
    const noteMatch = line.match(/\s--\s+(.*)$/);
    if(noteMatch){ note = noteMatch[1].trim(); line = line.slice(0, noteMatch.index).trim(); }

    /* `xN` = span in COLUMNS. Parsed last, so [status], -> url and -- note have
       already been stripped off the end of the line. Time axis only: on now/next/
       later a duration is meaningless, so the token stays part of the title and
       says so (never silently eaten). /why never sets timeAxis, so /why can never
       parse a span. */
    let span = 1, declaredSpan = 1, spanEnd = null;
    const xM = line.match(/\s+x(\d+)\s*$/i);
    if(xM){
      if(model.timeAxis){
        span = declaredSpan = Math.max(1, parseInt(xM[1], 10));
        line = line.slice(0, xM.index).trim();
        if(tailSpan !== null){
          model.warnings.push('line ' + (ln+1) + ': span written twice. Keeping x' + span + ' and ignoring x' + tailSpan);
          tailSpan = null;
        }
      } else if(parseInt(xM[1], 10) > 1){
        model.warnings.push('line ' + (ln+1) + ': ' + snippet(line) +
          '. Spans need a time axis (horizons: quarterly/monthly …); "' + xM[0].trim() +
          '" kept as part of the title');
      }
    }
    if(tailSpan !== null) span = declaredSpan = tailSpan;
    /* an undated column has no length: a span there is ignored, and says so */
    if(model.timeAxis && currentH >= model.datedCount && (xM || tailSpan !== null)){
      model.warnings.push('line ' + (ln+1) + ': ' + snippet(line) + ' is in ' + model.horizons[currentH] +
        ', which has no dates. Its span x' + declaredSpan + ' is ignored');
      span = declaredSpan = 1;
    }
    if(span > 1){
      const nHz = model.datedCount;
      const declaredEnd = currentH + span - 1;
      if(declaredEnd > nHz - 1){
        const cont = horizonContinuation(model.horizons.slice(0, model.datedCount));
        const k = declaredEnd - nHz;
        /* the continuation walks 24 steps; past that there is simply no label —
           null, never undefined (the spanEnd contract is string | null) */
        spanEnd = (cont && k < cont.length) ? cont[k] : null;
        span = nHz - currentH;              // clamp the PAINTED width to the board
      }
    }

    if(!line) continue;
    if(!model.lanes.includes(lane)) model.lanes.push(lane);
    model.items.push({lane, h: currentH, title: line, note, status, url,
      span, declaredSpan, spanEnd, srcLine: ln,
      needRefs, needs: [], waiters: [], fixed: fixedTag, key: keyTag, owner: ownerTag, link: url,
      bet: betTag ? {name: betTag.name, outcome: betTag.outcome} : null,
      cond: condTag ? {name: condTag.name, when: condTag.when} : null});
  }
  if(preHeader.length === 1){
    const n = preHeader[0];
    model.warnings.push('line ' + n + ': ' + snippet(lines[n - 1].trim()) +
      ' appears before any horizon header (' + model.horizons.join(' / ') + '). It is skipped.');
  } else if(preHeader.length > 1){
    model.warnings.push('lines ' + preHeader[0] + '–' + preHeader[preHeader.length - 1] + ': ' +
      preHeader.length + ' lines appear before any horizon header (' + model.horizons.join(' / ') + '). They are skipped.');
  }
  /* unnamed lane renders last */
  if(model.lanes.includes('') && model.lanes.length > 1){
    model.lanes = model.lanes.filter(l => l !== '').concat(['']);
  }

  /* Assemble the bets map + every structural (world-independent) warning:
     duplicate/conflicting declarations, dangling conditions, horizon ordering,
     bets nothing conditions on. Then bake the TEXT world (assumed = {}) onto
     the model directly — activeCount and every renderer read worldState/
     effective straight off model.items/model.bets, never calling applyWorld
     themselves. This is also the ONLY place cascade/drop-derived warnings are
     appended: applyWorld() (below) recomputes states for a preview but never
     re-appends warnings, so a what-if preview can never disagree with the text
     world about what's wrong with the text (see deriveWorld's comment). */
  checkKeys(model);
  buildBets(model);
  resolveNeeds(model);
  const baked = deriveWorld(model, {});
  model.items = baked.items;
  model.bets = baked.bets;
  model.warnings.push(...baked.warnings);
  checkFixed(model, opts.today || new Date().toISOString().slice(0, 10));
  /* group: outcome and group: status only mean anything on the register — checked once, here,
     after style/horizons (which set timeAxis) are both fully resolved,
     because group: may be written before either in the config block. */
  if(model.group === 'outcome' || model.group === 'status' || model.group === 'owner'){
    const eff = model.style || 'grid';
    if(eff !== 'register') model.warnings.push('group: only affects the register view');
  }
  return model;
}

/* Where a fixed date falls on a GENERATED axis, as a column index (negative before the
   axis, past its end after it); null on a named axis, which has no calendar to compare. */
function dateColumn(model, f){
  if(!model.timeAxis) return null;
  const first = String(model.horizons[0]);
  let m;
  if((m = first.match(/^Q([1-4])\s*(\d{4})$/i))) return (f.y * 4 + Math.floor((f.m - 1) / 3)) - (+m[2] * 4 + (+m[1] - 1));
  if((m = first.match(/^([A-Za-z]{3,})\s+(\d{4})$/)) && monthNo(m[1])) return (f.y * 12 + f.m - 1) - (+m[2] * 12 + monthNo(m[1]) - 1);
  return null;
}
/* the column an item's plan ends in, counting the part that runs off the board */
const lastColumn = it => it.h + Math.max(1, it.declaredSpan || it.span || 1) - 1;
/* true when the plan ends in a later column than the one holding the fixed date */
function missesFixed(model, it){
  if(!it.fixed || it.status === 'done' || it.worldState === 'dropped') return false;
  const col = dateColumn(model, it.fixed);
  if(col === null) return false;
  /* undated work has no end, so a date the dated columns reach is a date the plan cannot be said to keep;
     a date beyond the axis says nothing about work with no date */
  if(undatedItem(model, it)) return col <= model.datedCount - 1;
  return lastColumn(it) > col;
}
const undatedItem = (model, it) => model.timeAxis && it.h >= model.datedCount;

/* Fixed dates against the plan: planned past the date (generated axis only), and a date
   already past relative to `date:` (when readable) or today. Runs after the world is
   baked, so work that never runs and finished work stay quiet. */
function checkFixed(model, today){
  const ref = parseFixedDate(model.dateStr);
  const refIso = ref ? (ref.d === null ? ref.iso + '-01' : ref.iso) : today;
  for(const it of model.items){
    if(!it.fixed || it.status === 'done' || it.worldState === 'dropped') continue;
    if(missesFixed(model, it) && undatedItem(model, it)){
      model.warnings.push('line ' + (it.srcLine + 1) + ': "' + it.title + '" is in ' + model.horizons[it.h] + ' but is fixed for ' + it.fixed.label);
    } else if(missesFixed(model, it)){
      const last = lastColumn(it);
      model.warnings.push('line ' + (it.srcLine + 1) + ': "' + it.title + '" runs to ' +
        (it.spanEnd || model.horizons[Math.min(last, model.datedCount - 1)]) + ' but is fixed for ' + it.fixed.label);
    }
    if(fixedDeadline(it.fixed) < refIso)
      model.warnings.push('line ' + (it.srcLine + 1) + ': "' + it.title + '" is fixed for ' + it.fixed.label + ', which is already past (' + refIso + ')');
  }
}

/* The address a tracker key opens: links: with the encoded key on the end, or in place of {key}. */
export function keyLink(base, key){
  if(!base || !key) return null;
  const k = encodeURIComponent(key);
  return base.includes('{key}') ? base.split('{key}').join(k) : base + k;
}

/* Tracker keys: the address each opens (an item's own -> url wins), and a key two items share. */
function checkKeys(model){
  const seen = new Map();
  for(const it of model.items){
    if(!it.key) continue;
    if(!it.url) it.link = keyLink(model.linksBase, it.key);
    const k = it.key.toLowerCase();
    if(seen.has(k)) model.warnings.push('line ' + (it.srcLine + 1) + ': key "' + it.key + '" is already on line ' + (seen.get(k) + 1) + '. A key names one item');
    else seen.set(k, it.srcLine);
  }
}

/* Levenshtein distance, stopping early once it must exceed `max`. */
function editDistance(a, b, max){
  if(Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({length: b.length + 1}, (_, j) => j);
  for(let i = 1; i <= a.length; i++){
    const cur = [i];
    for(let j = 1; j <= b.length; j++)
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

/* [needs: …] references → item links. The reference is another item's TITLE,
   case-insensitive and trimmed; with no exact match, the one item whose title
   starts with it. Sets, per item, `needs` ([{index, title, status, cycle?}], source
   order) and `waiters` ([{index, title}] — who waits on it). Every problem is a
   soft, line-numbered warning and the link is simply not made. Links inside a
   cycle are kept (the author wrote them) but flagged, and read unresolved for
   ordering. World-dependent facts (a needed item dropped by its bet) are deriveWorld's. */
function resolveNeeds(model){
  const items = model.items;
  if(!items.some(it => it.needRefs.length)) return;
  const key = t => t.trim().toLowerCase();
  const lower = items.map(it => key(it.title));
  const keys = items.map(it => it.key ? key(it.key) : null);
  const lineList = idx => idx.map(i => items[i].srcLine + 1).join(', ');
  items.forEach((it, from) => {
    for(const ref of it.needRefs){
      const r = key(ref);
      let hits = keys.flatMap((k, i) => k === r ? [i] : []);   // a key is exact and is tried before any title
      if(!hits.length) hits = lower.flatMap((t, i) => t === r ? [i] : []);
      if(!hits.length) hits = lower.flatMap((t, i) => t.startsWith(r) ? [i] : []);
      if(hits.length > 1){
        model.warnings.push('line ' + (it.srcLine + 1) + ': "' + ref + '" matches more than one item (lines ' + lineList(hits) + '). The need is ignored');
      } else if(hits.length === 1){
        const to = hits[0];
        if(to === from) model.warnings.push('line ' + (it.srcLine + 1) + ': "' + it.title + '" needs itself. The need is ignored');
        else {
          /* `refs` keeps the words each link was written with, so an editor can tell which tags a link came from */
          const have = it.needs.find(n => n.index === to);
          if(have) have.refs.push(ref); else it.needs.push({index: to, title: items[to].title, status: items[to].status, refs: [ref]});
        }
      } else {
        const others = items.filter((o, i) => i !== from);
        const near = others.map(o => o.title).find(t => editDistance(r, key(t), 2) <= 2) ||
          others.filter(o => o.key).map(o => o.key).find(k => editDistance(r, key(k), 2) <= 2);
        model.warnings.push('line ' + (it.srcLine + 1) + ': no item titled "' + ref + '"' +
          (near ? '. Write "' + near + '" instead' : '') + '. The need is ignored');
      }
    }
  });
  items.forEach((it, from) => it.needs.forEach(n => items[n.index].waiters.push({index: from, title: it.title})));

  /* cycles: a link u→v is in a cycle when v reaches u again */
  const reach = (start, goal) => {
    const seen = new Set(), stack = [start];
    while(stack.length){
      const u = stack.pop();
      for(const n of items[u].needs){
        if(n.index === goal) return true;
        if(!seen.has(n.index)){ seen.add(n.index); stack.push(n.index); }
      }
    }
    return false;
  };
  const named = new Set();
  items.forEach((it, u) => it.needs.forEach(n => {
    if(!reach(n.index, u)) return;
    n.cycle = true;
    if(named.has(u)) return;
    /* one warning per cycle, spoken from its earliest line: walk it round */
    const members = items.map((_, i) => i).filter(i => i === u || (reach(u, i) && reach(i, u)));
    members.forEach(i => named.add(i));
    const first = members.reduce((a, b) => items[b].srcLine < items[a].srcLine ? b : a);
    const path = [first];
    for(let cur = first, guard = 0; guard < members.length; guard++){
      const nxt = items[cur].needs.find(x => members.includes(x.index) && (x.index === first || !path.includes(x.index)));
      if(!nxt) break;
      path.push(nxt.index); cur = nxt.index;
      if(cur === first) break;
    }
    model.warnings.push('line ' + (items[first].srcLine + 1) + ': "' + items[first].title + '" sits in a needs cycle (' +
      path.map(i => items[i].title).join(' → ') + '). Those links are treated as unresolved');
  }));

  items.forEach(it => it.needs.forEach(n => {
    const need = items[n.index];
    if(n.cycle || it.h >= need.h) return;
    model.warnings.push('line ' + (it.srcLine + 1) + ': "' + it.title + '" is in ' + model.horizons[it.h] +
      ' but needs "' + need.title + '", which is in ' + model.horizons[need.h]);
  }));
}

/* Structural bet/condition bookkeeping — independent of any world (resolved,
   assumed or otherwise). Mutates model.warnings and model.items[].cond (a
   dangling condition is dropped once warned) and sets model.bets to a plain
   {nameLc: {name, display, outcome, srcLine, itemIndex, h}} map, `outcome`
   being the WRITTEN resolution only (null when unresolved) — `effective`
   (which folds in cascade/assumed) is added later by deriveWorld. */
function buildBets(model){
  const rawBets = {};
  model.items.forEach((it, idx) => {
    if(!it.bet) return;
    const nameLc = it.bet.name.toLowerCase();
    (rawBets[nameLc] = rawBets[nameLc] || []).push(
      {name: it.bet.name, outcome: it.bet.outcome, srcLine: it.srcLine, itemIndex: idx});
  });

  const bets = {};
  for(const nameLc in rawBets){
    const entries = rawBets[nameLc];
    const resolutions = entries.filter(e => e.outcome);
    let outcome = null, conflict = false;
    if(resolutions.length){
      const distinct = new Set(resolutions.map(e => e.outcome));
      if(distinct.size > 1){
        conflict = true;
        const last = resolutions[resolutions.length - 1];
        model.warnings.push('line ' + (last.srcLine + 1) + ': bet "' + entries[0].name +
          '" has conflicting resolutions (won and lost). It is treated as unresolved');
      } else {
        outcome = resolutions[0].outcome;   // a resolution beats a bare declaration, any order
      }
    }
    if(!conflict){   // beyond the true first is a duplicate, bare or resolved
      for(let k = 1; k < entries.length; k++){
        model.warnings.push('line ' + (entries[k].srcLine + 1) + ': duplicate [bet: ' + entries[k].name +
          (entries[k].outcome ? ' ' + entries[k].outcome : '') +
          ']. Already declared at line ' + (entries[0].srcLine + 1) + '. Using the first one');
      }
    }
    const canonical = entries[0];
    bets[nameLc] = {name: canonical.name, display: canonical.name, outcome,
      srcLine: canonical.srcLine, itemIndex: canonical.itemIndex, h: model.items[canonical.itemIndex].h};
  }
  model.bets = bets;

  const betNames = Object.keys(bets);
  const conditioned = new Set();
  model.items.forEach(it => {
    if(!it.cond) return;
    const nameLc = it.cond.name.toLowerCase();
    if(!bets[nameLc]){
      const suggestion = betNames.find(n => near(it.cond.name, bets[n].display));
      model.warnings.push('line ' + (it.srcLine + 1) + ': no bet named "' + it.cond.name + '"' +
        (suggestion ? '. Write "' + bets[suggestion].display + '" instead' : '') + '. The condition is ignored');
      it.cond = null;
      return;
    }
    conditioned.add(nameLc);
    // moved to deriveWorld (worldState==='cond')
  });
  betNames.forEach(nameLc => {
    if(!conditioned.has(nameLc)){
      model.warnings.push('line ' + (bets[nameLc].srcLine + 1) + ': bet "' + bets[nameLc].display +
        '" has no items that depend on it');
    }
  });
}

/* The shared cascade engine. Computes, for a given `assumed` (per-bet
   {nameLc: 'won'|'lost'} preview map, {} for the text-only world):
     - per-item worldState: null | 'cond' (ghosted, fork unresolved) | 'dropped'
     - per-item dropReason: null | {name, display, effective} for wording
     - per-bet effective: 'unresolved' | 'won' | 'lost' | 'moot'
   Rules: a WRITTEN resolution always wins, over both `assumed` and cascade.
   [done] outranks the fork — a done item is never cond/dropped. A cycle in the
   condition graph (a depends on b depends on a) can't be evaluated; it warns
   and every bet in it reads unresolved. Moot (own item dropped, transitively)
   is a distinct outcome from won/lost — a cascade never claims a resolution
   reality never produced. [if b] dependents of a moot b DROP (never ran);
   [unless b] fallbacks of a moot b are LIVE (b certainly didn't pay off, so
   the fallback world applies) — this is the one place if/unless truly diverge.
   Returns NEW items/bets (never mutates its inputs) plus a `warnings` array
   that the CALLER decides whether to keep: parse() bakes the text world
   (assumed={}) and appends these to model.warnings; the exported applyWorld()
   (previews) throws them away, so a what-if preview never disagrees with the
   text world about what's wrong with the text — only parse-time warnings ever
   reach the model, once. */
function deriveWorld(model, assumed){
  const worldWarnings = [];
  const bets = {};
  for(const k in model.bets) bets[k] = {...model.bets[k]};
  const items = model.items.map(it => ({...it}));
  const cache = {}, visiting = new Set();

  function effectiveOf(nameLc){
    if(Object.prototype.hasOwnProperty.call(cache, nameLc)) return cache[nameLc];
    const b = bets[nameLc];
    if(!b) return 'unresolved';
    if(visiting.has(nameLc)){
      worldWarnings.push('line ' + (b.srcLine + 1) + ': bet "' + b.display + '" sits in a condition cycle. It is treated as unresolved');
      for(const v of visiting) if(bets[v]) bets[v].cycle = true;
      return 'unresolved';
    }
    visiting.add(nameLc);
    let result;
    if(b.outcome === 'won' || b.outcome === 'lost'){
      result = b.outcome;                                   // written beats everything
    } else {
      const st = stateOf(items[b.itemIndex]);   // moot outranks assumed
      if(st === 'dropped'){
        result = 'moot';
      } else if(assumed && (assumed[nameLc] === 'won' || assumed[nameLc] === 'lost')){
        result = assumed[nameLc];
      } else {
        result = 'unresolved';
      }
    }
    visiting.delete(nameLc);
    cache[nameLc] = result;
    return result;
  }

  function stateOf(item){
    if(item.status === 'done') return null;                 // the past can't be conditional
    if(!item.cond) return null;
    const nameLc = item.cond.name.toLowerCase();
    const eff = effectiveOf(nameLc);
    if(item.cond.when === 'if'){
      if(eff === 'lost' || eff === 'moot') return 'dropped';
      if(eff === 'unresolved') return 'cond';
      return null;                                            // won
    }
    /* unless: the fallback runs whenever the bet did NOT pay off, including
       when it never ran at all (moot) — only a WON bet drops the fallback. */
    if(eff === 'won') return 'dropped';
    if(eff === 'unresolved') return 'cond';
    return null;                                              // lost or moot
  }

  for(const it of items){
    it.worldState = stateOf(it);
    it.dropReason = null;
    if(it.worldState === 'dropped' && it.cond){
      const nameLc = it.cond.name.toLowerCase();
      const b = bets[nameLc];
      it.dropReason = {name: it.cond.name, display: b ? b.display : it.cond.name, effective: effectiveOf(nameLc)};
    }
    if(it.worldState === 'cond' && it.cond){   // fires only while the fork is open
      const nameLc = it.cond.name.toLowerCase();
      const b = bets[nameLc];
      if(it.h === 0){
        worldWarnings.push('line ' + (it.srcLine + 1) + ': ' + snippet(it.title) +
          ' is conditioned on "' + (b ? b.display : it.cond.name) + '" but sits in ' + model.horizons[0] +
          '. A conditional item sits in the commitment column');
      }
      if(b && it.h < b.h){
        worldWarnings.push('line ' + (it.srcLine + 1) + ': ' + snippet(it.title) +
          ' is conditioned on "' + b.display + '", declared later (in ' +
          model.horizons[b.h] + '). The condition sits in an earlier horizon than its bet');
      }
    }
    if(it.status === 'doing' && it.worldState === 'dropped'){
      worldWarnings.push('line ' + (it.srcLine + 1) + ': [doing] item is not needed under its condition' +
        (it.cond ? ' ("' + it.cond.name + '")' : '') + '. The item is still in flight, so it counts toward WIP');
    }
    if(it.status === 'done' && it.cond){
      const eff = effectiveOf(it.cond.name.toLowerCase());
      if(eff === 'unresolved' || eff === 'lost' || eff === 'moot'){
        const clause = eff === 'moot' ? 'which never ran'
          : eff === 'lost' ? "which did not pay off" : 'which is ' + eff;
        worldWarnings.push('line ' + (it.srcLine + 1) + ': [done] item is conditioned on bet "' +
          it.cond.name + '", ' + clause + '. Done has priority over the fork. Keeping the item');
      }
    }
  }
  for(const it of items){   // a needed item that never runs: the dependent keeps its tag, and the warning says so
    if(it.worldState === 'dropped') continue;
    for(const n of it.needs || []){
      const need = items[n.index];
      if(need.worldState !== 'dropped') continue;
      worldWarnings.push('line ' + (it.srcLine + 1) + ': "' + it.title + '" needs "' + need.title +
        '", which never runs. It is not needed under its condition' + (need.cond ? ' ("' + need.cond.name + '")' : ''));
    }
  }
  for(const nameLc in bets) bets[nameLc].effective = effectiveOf(nameLc);
  return {items, bets, warnings: worldWarnings};
}

/* Pure model → model: never mutates `model`. `assumed` is a per-bet preview
   map ({name: 'won'|'lost'}, any casing; {} or undefined = the text-only
   world) used by roadmap's what-if UI (later slice) to feed renderers/verdict/
   metrics/WIP a self-consistent projected world. Never appends warnings — see
   deriveWorld's comment. */
export function applyWorld(model, assumed){
  const a = {};
  if(assumed) for(const k in assumed) a[k.toLowerCase()] = assumed[k];
  const {items, bets} = deriveWorld(model, a);
  return {...model, items, bets, warnings: model.warnings};
}
