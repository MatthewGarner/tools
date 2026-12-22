import {readVerdict} from '../assets/verdict-core.js';
import {figureType} from '../assets/typography.js';
/* /timeline DSL → model. No DOM. Dates live as integer days since the epoch
   (UTC), so the renderer and the slip differ do plain arithmetic. Soft
   line-numbered warnings, never hard errors; srcLine on every item. */
import {SCHEME_NAMES as PALETTE_NAMES} from '../assets/palette-names.js';
import {parseTakes, parseBefore, deriveNodes} from './derive.js';
import {localDay} from './clock.js';

const DAY = 86400000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const STATUSES = ['done', 'risk', 'fixed'];
export const STYLES = ['field', 'review', 'decisions', 'register'];
export const FONTS = ['Chapter', 'DM Sans'];

/* an item whose single date is a legitimate point, not false precision:
   [done] happened, [fixed] is an external fact nobody here controls. A BARE
   single date is neither — it keeps the ±? nag. One predicate, because render.js
   MEASURES this string in two places and DRAWS it in a third; disagreement
   reserves width for a mark that never appears. */
export const isPointDate = it => it.status === 'done' || it.status === 'fixed';

export function parseDate(s){
  const m = String(s).trim().match(/^(\d{4})-(\d{2})(?:-(\d{2}))?$/);
  if(!m) return null;
  const y = +m[1], mo = +m[2], d = m[3] ? +m[3] : 15;   // bare month → its 15th
  if(y < 1000) return null;                              // Date.UTC reads 0000–0099 as 1900–1999: refuse the whole range
  if(mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const t = Date.UTC(y, mo - 1, d);
  const dt = new Date(t);
  if(dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;   // e.g. Feb 30
  return Math.round(t / DAY);
}
export function parseStarted(value){
  const raw = String(value).trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? parseDate(raw) : null;
}
export const dayToISO = day => new Date(day * DAY).toISOString().slice(0, 10);
export function fmtDay(day, {month = false} = {}){
  const d = new Date(day * DAY);
  return (month ? '' : d.getUTCDate() + ' ') + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
}
/* The one printer for an item's own date: at the precision it was WRITTEN (a bare
   month prints as a month), whatever separator was typed. `end` is 'p50' or 'p90'.
   parse() records the precision per end and swaps it with a reversed range. */
export const writtenAsMonth = (it, end = 'p50') => !!it?.month?.[end];
export const fmtItemDay = (it, end = 'p50') => fmtDay(it[end], {month: writtenAsMonth(it, end)});
/* In a sentence a bare month is not a day: "mid-Nov 2026", never an invented "15 Nov". */
export const fmtQuoted = (day, bareMonth) => bareMonth ? 'mid-' + fmtDay(day, {month: true}) : fmtDay(day);

export const MAX_LEAD_DAYS = 3650;                       // ten years
export const FAR_YEARS = 50;                             // a date further than this from today is warned about

const DATE_RE = /\d{4}-\d{2}(?:-\d{2})?/;
/* a fragment that LOOKS like a date but is not one we read (2026-9-5, 2026-10-5): say so
   by name rather than letting it sink into the label */
const LOOSE_DATE_RE = /(?<![\d-])\d{4}-\d{1,2}(?:-\d{1,2})?(?![\d-])/g;
const unreadFragment = text => [...String(text).matchAll(LOOSE_DATE_RE)].map(m => m[0]).find(f => !/^\d{4}-\d{2}(?:-\d{2})?$/.test(f)) || null;

export function parseLead(s){
  const m = String(s).trim().match(/^(\d+)\s*(d|w)$/i);
  if(!m) return null;
  const n = +m[1];
  if(!Number.isSafeInteger(n) || n < 1) return null;
  const days = n * (m[2].toLowerCase() === 'w' ? 7 : 1);
  return days > MAX_LEAD_DAYS ? null : days;
}

export function parse(text, {today: clock, cache = true} = {}){
  const model = {...figureType(text), title: '', palette: '', accent: null, paper: null, ink: null, font: 'Chapter', style: 'field', today: null, verdict: null,
    lanes: [], items: [], warnings: []};
  const nodes = [];                                        // every milestone line that can be linked: dated, derived, or unplaceable
  const lines = String(text).split(/\r?\n/);
  const laneNames = new Map();                             // folded identity -> the first spelling, which is the one shown

  for(let ln = 0; ln < lines.length; ln++){
    const line = lines[ln].trim();
    if(!line || line.startsWith('//')) continue;
    const warn = msg => model.warnings.push('line ' + (ln + 1) + ': ' + msg);

    /* a dated value means a milestone whose lane shares a config key's name —
       except today:, whose value IS a date, and verdict:, whose value is free
       prose. Both are exempt for the same reason: the guard exists to rescue a
       LANE that happens to be named like a key, and neither of these keys can be
       a lane. Without the verdict exemption a perfectly ordinary sentence in a
       DATE tool — "verdict: We ship by 2027-03" — was silently reparsed as a
       phantom milestone in a lane called "verdict", losing the verdict entirely
       (found in review, 2026-07-31). */
    const DATE_EXEMPT = /^(today|verdict)$/i;
    const config = line.match(/^(title|palette|accent|paper|ink|font|style|today|verdict)\s*:\s*(.*)$/i);
    if(config && !(DATE_RE.test(config[2]) && !DATE_EXEMPT.test(config[1]))){
      const key = config[1].toLowerCase(), val = config[2].replace(/(^|\s)\/\/.*$/, '').trim();   // trailing comments are comments here too
      if(key === 'title') model.title = val;
      else if(key === 'verdict') readVerdict(model, val);   // assets/verdict-core.js owns what off, auto and empty mean
      else if(key === 'font'){
        model.font = val.toLowerCase() === 'dm sans' ? 'DM Sans' : 'Chapter';
        if(!FONTS.some(name => name.toLowerCase() === val.toLowerCase()))
          warn('unknown font "' + val + '". The tool uses Chapter. Options: Chapter, DM Sans');
      } else if(key === 'style'){
        model.style = STYLES.includes(val.toLowerCase()) ? val.toLowerCase() : 'field';
        if(!STYLES.includes(val.toLowerCase())) warn('unknown style "' + val + '". The tool uses field. Options: ' + STYLES.join(', '));
      } else if(key === 'palette'){
        const p = val.toLowerCase();
        if(PALETTE_NAMES.includes(p)) model.palette = p;
        else warn('unknown palette "' + val + '". Options: ' + PALETTE_NAMES.join(', '));
      } else if(key === 'accent' || key === 'paper' || key === 'ink'){
        if(/^#[0-9a-fA-F]{6}$/.test(val)) model[key] = val;
        else warn(key + ' wants a 6-digit hex like ' + {accent: '#C05621', paper: '#FAF8F2', ink: '#1D1A22'}[key]);
      } else {
        const d = parseDate(val);
        if(d === null) warn('today wants a date like 2026-07-06');
        else model.today = d;
      }
      continue;
    }

    /* item line: [Lane:] Label DATE [.. DATE] [status] [// note] */
    let body = line, note = null;
    const noteM = body.match(/\/\/(.*)$/);
    if(noteM){ note = noteM[1].trim() || null; body = body.slice(0, noteM.index).trim(); }

    let status = null, leadDays = null, started = null, takes = null, takesBad = false;
    const afterRefs = [];
    let before = null;
    body = body.replace(/\[([^\]]+)\]/g, (m, t) => {
      const tag = t.trim().toLowerCase();
      if(STATUSES.includes(tag)){
        if(status) warn('more than one status. The tool uses [' + status + ']');
        else status = tag;
      } else if(/^started\s*:/i.test(tag)){
        const parsed = parseStarted(tag.slice(tag.indexOf(':') + 1));
        if(parsed === null) warn('actual start wants a full date like [started: 2026-08-24]');
        else if(started !== null) warn('more than one actual start. The tool uses the first one');
        else started = parsed;
      } else if(/^lead\s*:/i.test(tag)){
        const parsed = parseLead(tag.slice(tag.indexOf(':') + 1));
        if(parsed === null){
          const rawLead = tag.slice(tag.indexOf(':') + 1).trim();
          warn(/^[1-9]\d*\s*[dw]$/i.test(rawLead)
            ? 'decision lead is over ten years. The tool ignores it. Try [lead: 6w]'
            : 'decision lead wants a positive duration like [lead: 6w]');
        }
        else if(leadDays !== null) warn('more than one decision lead. The tool uses the first one');
        else leadDays = parsed;
      } else if(/^after\s*:/i.test(tag)){
        const ref = t.trim().replace(/^after\s*:\s*/i, '');
        if(ref) afterRefs.push(ref);
        else warn('[after:] names no milestone, like [after: Sync engine], so it is ignored');
      } else if(/^takes\s*:/i.test(tag)){
        const raw = t.trim().replace(/^takes\s*:\s*/i, '');
        const parsed = parseTakes(raw);
        if(takes !== null || takesBad) warn('more than one [takes:]. The tool uses the first one');
        else if(!parsed.ok){
          takesBad = true;
          warn(parsed.reason === 'zero' ? '[takes: ' + raw + '] must be longer than zero, so it is ignored'
            : parsed.reason === 'long' ? '[takes: ' + raw + '] is over ten years, so it is ignored'
            : 'takes wants a duration like [takes: 6w..8w] or [takes: 3w] (days or weeks), so it is ignored');
        } else {
          takes = {p50: parsed.p50, p90: parsed.p90, single: parsed.single, raw, written: parsed.written};
          if(parsed.swapped) warn('[takes: ' + raw + '] was reversed. The tool swaps it so the shorter duration, P50, comes first');
        }
      } else if(/^before\s*:/i.test(tag)){
        const parsed = parseBefore(t.trim().replace(/^before\s*:\s*/i, ''));
        if(before !== null) warn('more than one [before:]. The tool uses the first one');
        else if(!parsed.ok) warn(parsed.msg);
        else before = parsed;
      } else if(/^before\s+\S/i.test(tag)) warn('[' + t.trim() + '] needs a colon: write "[before: ' + t.trim().replace(/^before\s+/i, '') + ']" instead. The tool ignores it');
      else if(/^after\s+\S/i.test(tag)) warn('[' + t.trim() + '] needs a colon: write "[after: ' + t.trim().replace(/^after\s+/i, '') + ']" instead. The tool ignores it');
      else if(/^takes\s+\S/i.test(tag)) warn('[' + t.trim() + '] needs a colon: write "[takes: ' + t.trim().replace(/^takes\s+/i, '') + ']" instead. The tool ignores it');
      else warn('unknown tag [' + t.trim() + ']. Use ' + STATUSES.join(' / ') + ' / lead: 6w / started: YYYY-MM-DD / after: Label / before: Label / takes: 6w..8w');
      return '';
    }).trim();

    const firstDate = body.match(DATE_RE);
    const loose = unreadFragment(firstDate ? body.slice(0, firstDate.index) : body);
    if(loose) warn('couldn’t read the date "' + loose + '". Dates are YYYY-MM or YYYY-MM-DD, two digits each');
    if(!firstDate && (takes || takesBad || afterRefs.length || before)){
      /* no date, but a dependency or a duration: either a DERIVED milestone (its finish is
         worked out from what it comes after and how long it takes) or one that cannot be placed */
      let head = body, lane = '';
      const laneM = head.match(/^([^:]+):\s*(.*)$/);
      if(laneM){ lane = laneM[1].trim(); head = laneM[2].trim(); }
      if(!head){ warn('missing label'); head = '(unnamed)'; }
      const name = '"' + head.slice(0, 30) + '"';
      const base = {srcLine: ln, lane, label: head, afterRefs, takes, started, before};
      if(takes && (status === 'done' || status === 'fixed')){
        warn(name + ' is [' + status + '] with no date. Give it a date; [takes: …] does not apply to it');
        nodes.push({...base, kind: 'unplaceable'}); continue;
      }
      if(takes && !afterRefs.length && started === null && !before){
        warn(name + ' cannot be placed because it has nothing to start from. Add [after: Other milestone] or [started: YYYY-MM-DD]');
        nodes.push({...base, kind: 'unplaceable'}); continue;
      }
      if(!takes){
        if(!takesBad) warn(name + ' cannot be placed because it has no date and no duration. Add [takes: 6w..8w] or a date');
        nodes.push({...base, kind: 'unplaceable'}); continue;
      }
      const laneKey = lane.toLowerCase().replace(/\s+/g, ' ').trim();
      if(!laneNames.has(laneKey)){ laneNames.set(laneKey, lane); model.lanes.push(lane); }
      lane = laneNames.get(laneKey);
      const item = {lane, label: head, p50: null, p90: null, month: {p50: false, p90: false}, rawDates: takes.raw, status: status === 'risk' ? 'risk' : null,
        note, single: false, leadDays: null, started, srcLine: ln, derived: true, takes, afterRefs};
      if(before) item.beforeRef = before;
      model.items.push(item);
      nodes.push({...base, lane, kind: 'derived', item}); continue;
    }
    if(!firstDate){
      if(loose) continue;                                  // already named above
      const looksConfig = body.match(/^([a-z][a-z0-9_-]*)\s*:\s*\S/i);
      if(looksConfig && !body.slice(looksConfig[1].length + 1).trim().includes(' '))
        warn('unknown config "' + looksConfig[1] + '"');
      else warn('no date on this line. Milestones need one (YYYY-MM or YYYY-MM-DD)');
      continue;
    }

    let head = body.slice(0, firstDate.index).trim();
    const dateText = body.slice(firstDate.index).trim();
    let lane = '';
    const laneM = head.match(/^([^:]+):\s*(.*)$/);
    if(laneM){ lane = laneM[1].trim(); head = laneM[2].trim(); }
    if(!head){ warn('missing label'); head = '(unnamed)'; }

    const dates = dateText.split(/\s*(?:\.\.|–|—)\s*/).map(s => s.trim()).filter(Boolean);
    let p50 = parseDate(dates[0]);
    let p90 = dates.length > 1 ? parseDate(dates[1]) : null;
    const isMonth = t => /^\d{4}-\d{2}$/.test(t || '');
    let month = {p50: isMonth(dates[0]), p90: dates.length > 1 && p90 !== null ? isMonth(dates[1]) : isMonth(dates[0])};
    if(p50 === null){ warn('couldn’t read the date "' + dates[0] + '"'); continue; }
    if(dates.length > 1 && p90 === null){
      warn('couldn’t read the second date "' + dates[1] + '". The tool treats it as a single date');
    }
    if(dates.length > 2) warn('more than two dates. The tool uses the first two');

    let single = p90 === null;
    if(single) p90 = p50;
    if(p90 < p50){
      warn('range reversed. The tool swaps the dates so P50 comes first');
      const t = p50; p50 = p90; p90 = t;
      month = {p50: month.p90, p90: month.p50};            // each end keeps the precision it was written with
    }
    /* two ends on the same day is one date, not a range: same warning, same reading */
    const sameDay = !single && p90 === p50;
    if(sameDay) single = true;
    if(status === 'done' || status === 'fixed'){
      /* "earlier", not "first": the reversed-range swap above already ran, so a
         "2026-12 .. 2026-10" input genuinely keeps the earlier of the two. */
      if(!single) warn('[' + status + '] with a range. ' + (status === 'done'
        ? 'The milestone happened on a date, so the tool uses the earlier date'
        : 'A fixed date has no range, so the tool uses the earlier date'));
      p90 = p50;
      single = true;
    } else if(single){
      warn('"' + head.slice(0, 30) + '" ' + (sameDay ? 'has the same day at both ends' : 'has no range') +
        '. A single date shows no uncertainty. Add ' + (sameDay ? 'a later ".. P90"' : '".. P90"') + ', or mark it [fixed]');
    }
    if(leadDays !== null && status !== 'fixed'){
      warn('[lead: …] only belongs on a [fixed] external event. The tool ignores it');
      leadDays = null;
    }

    if(started !== null && status === 'fixed'){
      warn('[started: …] describes work, not a [fixed] external event. The tool ignores it');
      started = null;
    }
    if(started !== null && started > p50)
      warn('actual start is after ' + (status === 'done' ? 'completion' : 'P50 finish') + '. Check the dates');

    /* a lane is one lane however it is cased or spaced (as Compare and the joint already read it) */
    const laneKey = lane.toLowerCase().replace(/\s+/g, ' ').trim();
    if(!laneNames.has(laneKey)){ laneNames.set(laneKey, lane); model.lanes.push(lane); }
    lane = laneNames.get(laneKey);
    if(takes || takesBad)
      warn('"' + head.slice(0, 30) + '" has dates, so they are used as written and [takes: …] is ignored' + (status === 'done' || status === 'fixed' ? ' (it does not apply to a [' + status + '] milestone)' : ''));
    const item = {lane, label: head, p50, p90, month: single ? {p50: month.p50, p90: month.p50} : month, rawDates: dateText, status, note, single, leadDays, started, srcLine: ln};
    if(afterRefs.length){ item.afterRefs = afterRefs; }
    if(before && (status === 'done' || status === 'fixed')){ warn('[before:] does not apply to a [' + status + '] milestone, so it is ignored'); before = null; }
    if(before) item.beforeRef = before;
    model.items.push(item);
    nodes.push({srcLine: ln, lane, label: head, kind: 'dated', item, afterRefs, before});
  }
  /* a date more than FAR_YEARS from today is likelier a mistyped year than a plan: still drawn (the axis thins to fit), and named */
  {
    const todayDay = model.today ?? clock ?? localDay(), limit = FAR_YEARS * 365.25;
    const farthest = it => [it.p50, it.p90].reduce((far, d) => Math.abs(d - todayDay) > Math.abs(far - todayDay) ? d : far);
    const far = model.items.filter(it => !it.derived && Number.isFinite(it.p50) && Math.abs(farthest(it) - todayDay) > limit);
    const todayIso = dayToISO(todayDay), years = day => Math.round(Math.abs(day - todayDay) / 365.25);
    if(far.length > 2){
      model.warnings.push('line ' + (far[0].srcLine + 1) + ': ' + far.length + ' lines (lines ' + (far[0].srcLine + 1) + ' to ' + (far.at(-1).srcLine + 1) +
        ') have a date more than ' + FAR_YEARS + ' years from today (' + todayIso + '), such as ' + dayToISO(farthest(far.at(-1))) +
        '. Check the year. The tool still draws them, with fewer labels on the axis.');
    } else for(const it of far){
      const day = farthest(it);
      model.warnings.push('line ' + (it.srcLine + 1) + ': ' + dayToISO(day) + ' is ' + years(day) + ' years ' + (day < todayDay ? 'before' : 'after') + ' today (' + todayIso +
        '). Check the year. The tool still draws it, with fewer labels on the axis. Dates more than ' + FAR_YEARS + ' years from today have this warning.');
    }
  }
  // today: is order-free. Validate actual facts after the final config wins.
  if(model.today !== null) for(const item of model.items){
    if(item.started !== null && item.started > model.today)
      model.warnings.push('line ' + (item.srcLine + 1) + ': actual start is after today. Check the dates');
  }
  /* dependencies and durations: link what was written, work out every derived finish, and
     leave off the chart whatever cannot be placed (each is named by a warning) */
  if(nodes.some(n => n.afterRefs?.length || n.before || n.kind !== 'dated')){
    const {dropped, unplaced, refLinks, beforeLinks} = deriveNodes(nodes, model.today ?? clock ?? localDay(), {
      warn: (srcLine, msg) => model.warnings.push('line ' + (srcLine + 1) + ': ' + msg), fmtItemDay, cache});
    if(unplaced.length) model.unplaced = unplaced;           // named by a warning, and listed by the Register
    if(beforeLinks) model.beforeLinks = beforeLinks;         // every [before: …] that resolved, so a rename can carry it
    if(refLinks) model.refLinks = refLinks;                  // every [after: …] that resolved: which line, as written, to which line
    if(dropped.length){
      model.items = model.items.filter(it => !dropped.includes(it));
      const kept = new Set(model.items.map(it => it.lane));
      model.lanes = model.lanes.filter(l => kept.has(l));
    }
    for(const it of model.items) if(it.derived && it.single && !it.startBy)
      model.warnings.push('line ' + (it.srcLine + 1) + ': "' + it.label.slice(0, 30) + '" has no range: a single date and a single duration claim certainty nobody has. Give the duration a range like [takes: 3w..4w], or mark it [fixed]');
  }
  /* Snapshot comparison must not silently merge repeated labels. A lane remains
     part of the identity (a move is a portfolio change), while an ordinal makes
     repeated labels within that lane independently comparable. Keep the common
     unique case byte-compatible for motion and old links. */
  const stem = it => (it.lane + '|' + it.label).toLowerCase().replace(/\s+/g, ' ').trim();
  const totals = new Map();
  for(const it of model.items) totals.set(stem(it), (totals.get(stem(it)) || 0) + 1);
  const seen = new Map();
  for(const it of model.items){
    const key = stem(it), n = (seen.get(key) || 0) + 1;
    seen.set(key, n);
    it.identity = totals.get(key) > 1 ? key + '#' + n : key;
  }
  /* links carry the identity of the milestone they point at */
  const firstAt = new Map();
  for(const it of model.items){
    const first = firstAt.get(stem(it));
    if(first === undefined){ firstAt.set(stem(it), it); continue; }
    model.warnings.push('line ' + (it.srcLine + 1) + ': duplicate milestone "' + it.label.replace(/\s+/g, ' ') + '"' +
      (it.lane ? ' in lane "' + first.lane + '"' : '') + '. Already on line ' + (first.srcLine + 1) +
      '; both are drawn and counted. Rename one, so a [after:] can name it.');
  }
  const idOf = new Map(model.items.map(it => [it.srcLine, it.identity]));
  for(const it of model.items) for(const l of [...(it.after || []), ...(it.waiting || [])]) l.identity = idOf.get(l.srcLine);
  /* warnings read in line order, whichever phase found them (stable within a line) */
  const at = w => { const m = /^line (\d+):/.exec(w); return m ? +m[1] : Infinity; };
  model.warnings = model.warnings.map((w, i) => [w, i]).sort((a, b) => at(a[0]) - at(b[0]) || a[1] - b[1]).map(x => x[0]);
  return model;
}
