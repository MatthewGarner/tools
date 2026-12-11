/* Import: read the documents people already have — a Markdown status note, an issue-tracker export, a
   spreadsheet paste — and write Roadmap source. Pure text in, text out. Every line that does not become a card is
   named in the report, so nothing disappears silently; every guess is a note. The tool's own Markdown export is
   one of the shapes it reads (see roadmapToMarkdown), so the round trip stays whole. */
import {parse, genHorizons, DEFAULT_HORIZONS, STATUS_ALIASES, parseFixedDate} from './parse.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL_MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const CONFIG = /^`?(links|horizons|basis|font|palette|paper|ink|accent|style|focus|group|date|verdict):\s*(.*?)`?$/i;
const DSL_KEY = /^(title|date|headline|story|horizons|wip|fade|palette|accent|paper|ink|font|style|focus|verdict|group|basis)$/i;
const BULLET = /^(\s*)([-*+•]|\d+[.)])\s+(\S.*)$/;
const words = list => list.split(',').map(s => s.trim());

/* ---------- status words ---------- */
const STATUS_OF = new Map();
for(const [status, list] of Object.entries({
  done: 'done,complete,completed,closed,shipped,released,resolved,delivered,finished,live,launched,merged',
  doing: 'in progress,doing,wip,started,underway,in flight,ongoing,active,in development,in dev,in review,in qa,in testing,testing',
  risk: 'at risk,risk,delayed,slipping,behind,off track,late',
  blocked: 'blocked,stuck,waiting,on hold,paused',
})) for(const w of words(list)) STATUS_OF.set(w, status);
const QUIET = new Set(words('not started,to do,todo,backlog,planned,open,new,proposed,pending,on track,tbd,n/a,none,-,—,empty,selected for development,ready,ready for development,queued,upcoming'));
const EMOJI = {'✅': 'done', '🚧': 'doing', '⚠': 'risk', '⛔': 'blocked', '🚫': 'blocked'};
const EMOJI_RE = '(✅|🚧|⚠️|⚠|⛔|🚫)';

/* a mapped status, '' for a word that deliberately means "no status", null for a word we do not know */
function statusWord(s){
  const k = String(s).toLowerCase().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  if(STATUS_OF.has(k)) return STATUS_OF.get(k);
  return QUIET.has(k) || QUIET.has(String(s).trim()) || k === '' ? '' : null;
}

/* ---------- periods: headings and period cells normalise the same way ---------- */
const monthIdx = name => {
  const l = name.toLowerCase();
  return l.length >= 3 ? FULL_MONTHS.findIndex(f => f.startsWith(l) || (l === 'sept' && f === 'september')) : -1;
};
const year = y => y.length === 2 ? '20' + y : y;

function normPeriod(text){
  const s = String(text).replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
  let m;
  if((m = s.match(/^Q([1-4])(?:[\s\/.-]*'?(\d{4}|\d{2}))?$/i))) return 'Q' + m[1] + (m[2] ? ' ' + year(m[2]) : '');
  if((m = s.match(/^(\d{4})[\s\/.-]*Q([1-4])$/i))) return 'Q' + m[2] + ' ' + m[1];
  if((m = s.match(/^H([12])(?:[\s\/.-]*'?(\d{4}|\d{2}))?$/i))) return 'H' + m[1] + (m[2] ? ' ' + year(m[2]) : '');
  if((m = s.match(/^([A-Za-z]{3,9})\.?[\s\/.-]*'?(\d{4}|\d{2})$/)) && monthIdx(m[1]) >= 0) return MONTHS[monthIdx(m[1])] + ' ' + year(m[2]);
  const d = DEFAULT_HORIZONS.find(h => h.toLowerCase() === s.toLowerCase());
  return d || s;
}
/* words a tracker uses for work with no date */
const UNDATED_WORD = /^(later|backlog|someday|tbd|unscheduled|unplanned|not planned)$/i;
const isQuarter = n => /^Q[1-4] \d{4}$/.test(n);
const isMonth = n => /^[A-Z][a-z]{2} \d{4}$/.test(n) && monthIdx(n.slice(0, 3)) >= 0;
const quarterKey = n => +n.slice(3) * 4 + +n[1];
const monthKey = n => +n.slice(4) * 12 + monthIdx(n.slice(0, 3));
function isTemporal(text){
  const s = normPeriod(text);
  return /^(now|next|later|soon|future|backlog|done)$/i.test(s) || /^Q[1-4]( \d{4})?$/.test(s) || /^H[12]( \d{4})?$/.test(s) ||
    isMonth(s) || monthIdx(s) >= 0 || /^(19|20)\d\d$/.test(s);
}

/* A date cell → {y, m, d}, or {a, b, y} when it is numeric and the order is not yet known. */
function parseDate(s){
  let m;
  if((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/))) return {y: +m[1], m: +m[2], d: +m[3]};
  if((m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4}|\d{2})$/))) return {a: +m[1], b: +m[2], y: +year(m[3])};
  if((m = s.match(/^(\d{1,2})(?:st|nd|rd|th)?[\s\/-]+([A-Za-z]{3,9})\.?,?[\s\/-]+(\d{4}|\d{2})$/)) && monthIdx(m[2]) >= 0) return {y: +year(m[3]), m: monthIdx(m[2]) + 1, d: +m[1]};
  if((m = s.match(/^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/)) && monthIdx(m[1]) >= 0) return {y: +m[3], m: monthIdx(m[1]) + 1, d: +m[2]};
  return null;
}
/* a deadline cell the roadmap's own reader does not take: numeric day/month, or month-day-year */
function fixedFromCell(s){
  const p = parseDate(s.trim());
  if(!p) return null;
  const two = n => String(n).padStart(2, '0');
  if(p.a === undefined){ const d = parseFixedDate(p.y + '-' + two(p.m) + '-' + two(p.d)); return d; }
  const dayFirst = p.b > 12 ? false : true, [d, m] = dayFirst ? [p.a, p.b] : [p.b, p.a];
  const out = parseFixedDate(p.y + '-' + two(m) + '-' + two(d));
  return out ? (p.a > 12 || p.b > 12 ? out : {guess: out.iso}) : null;
}
/* A whole column of dates → one column name each: months if they fit in eight, else quarters. */
function readDates(values){
  const parsed = values.map(parseDate);
  if(!parsed.length || parsed.some(p => !p)) return null;
  const nums = parsed.filter(p => p.a !== undefined);
  const dayFirst = nums.some(p => p.a > 12), monthFirst = !dayFirst && nums.some(p => p.b > 12);
  let guess = null;
  const dates = parsed.map((p, i) => {
    if(p.a === undefined) return p;
    const [d, m] = monthFirst ? [p.b, p.a] : [p.a, p.b];
    if(!guess && !dayFirst && !monthFirst && p.a !== p.b) guess = {raw: values[i], d, m};
    return {y: p.y, m, d};
  });
  if(dates.some(x => x.m < 1 || x.m > 12 || x.d < 1 || x.d > 31)) return null;
  const idx = dates.map(x => x.y * 12 + x.m - 1);
  const months = Math.max(...idx) - Math.min(...idx) + 1 <= 8;
  return {names: dates.map(x => months ? MONTHS[x.m - 1] + ' ' + x.y : 'Q' + Math.ceil(x.m / 3) + ' ' + x.y), guess};
}

/* ---------- table vocabulary ---------- */
const ROLES = {
  title: words('summary,title,item,name,task,feature,initiative,epic,deliverable,milestone,workstream,work item,issue,project,what,epic name,item name,task name,feature name,issue summary'),
  lane: words('lane,team,squad,component,components,area,stream,workstream,pillar,theme'),
  owner: words('owner,assignee,assigned to,dri,responsible'),
  status: words('status,state,progress,stage,status category'),
  period: words('horizon,quarter,timeframe,when,period,target,target quarter,target date,target release,release,fix version,sprint,iteration,month,due,due date,eta,date,milestone'),
  note: words('notes,note,comment,comments,commentary,update,details,detail,description'),
  link: words('url,link'),
  needs: words('depends on,blocked by,needs,dependencies,dependency,depends,requires'),
  /* only a column that says it is a commitment; "Due date" stays the period */
  fixed: words('deadline,fixed,fixed date,hard deadline,fixed deadline,deadline date'),
};
/* an identifier column is read only to resolve a dependency cell that names another row by its key */
const KEY_NAMES = words('key,issue key,issue id,id,ticket,ticket id,ref,reference');
const headerKey = h => h.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/ s$/, '');
/* Each role takes the columns that share its best-ranked name; a column already taken by an earlier role is not
   offered to a later one (a "Milestone" that is the title is not also the period). */
function assignRoles(cells){
  const keys = cells.map(headerKey), taken = new Set(), roles = {};
  for(const role of Object.keys(ROLES)){
    roles[role] = [];
    for(const name of ROLES[role]){
      const hit = keys.map((k, i) => k === name && !taken.has(i) ? i : -1).filter(i => i >= 0);
      if(hit.length){ roles[role] = hit; hit.forEach(i => taken.add(i)); break; }
    }
  }
  return {roles, taken};
}
const looksLikeHeader = cells => cells.some(c => ['title', 'status', 'period', 'lane'].some(r => ROLES[r].includes(headerKey(c))));

function csvCells(line){
  const out = []; let cur = '', quoted = false;
  for(let i = 0; i < line.length; i++){
    const c = line[i];
    if(quoted){
      if(c !== '"') cur += c;
      else if(line[i + 1] === '"'){ cur += '"'; i++; }
      else quoted = false;
    }
    else if(c === '"' && !cur.trim()){ quoted = true; cur = ''; }
    else if(c === ','){ out.push(cur.trim()); cur = ''; }
    else cur += c;
  }
  if(quoted) return null;
  out.push(cur.trim());
  return out;
}
const pipeCells = line => line.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '').split(/(?<!\\)\|/).map(c => c.replace(/\\\|/g, '|').trim());
const isSep = cells => cells.length > 0 && cells.every(c => /^:?-+:?$/.test(c));

/* ---------- reading lines into blocks ---------- */
const cleanHeading = h => h.replace(/\s+#+\s*$/, '').trim().replace(/^(\*\*|__|`)(.*)\1$/, '$2').replace(/:$/, '').trim();

/* A table starts at line i, or does not. Tabs and pipes need no header; commas do, since prose has commas. */
function tableAt(lines, i){
  const raw = lines[i], t = raw.trim();
  const run = (test, cells) => {
    const rows = [];
    for(let j = i; j < lines.length && lines[j].trim() && test(lines[j]); j++) rows.push({ln: j + 1, cells: cells(lines[j])});
    return rows;
  };
  const next = lines[i + 1] && lines[i + 1].trim();
  if(t.startsWith('|') || (t.includes('|') && !BULLET.test(raw) && next && isSep(pipeCells(next)))){
    return {kind: 'pipe', rows: run(l => l.includes('|'), pipeCells)};
  }
  if(/\S\t/.test(raw) && !BULLET.test(raw)){   // a tab after text: an indent is not a column
    return {kind: 'tsv', rows: run(l => l.includes('\t'), l => l.replace(/\r$/, '').split('\t').map(c => c.trim()))};
  }
  if(t.includes(',') && next && !BULLET.test(raw)){
    /* a header, not a sentence: short cells, a name the import knows, and a next line of the same width */
    const head = csvCells(t), second = csvCells(next);
    if(head && head.length >= 2 && looksLikeHeader(head) && head.every(c => c && c.length <= 40 && !/[.!?]$/.test(c)) &&
       (!second || second.length === head.length)){
      const rows = [];
      let end = i - 1;
      for(let j = i; j < lines.length && lines[j].trim() && lines[j].includes(','); j++){
        let rec = lines[j].trim(), last = j;
        while(csvCells(rec) === null && last + 1 < lines.length) rec += '\n' + lines[++last];   // a quoted cell that runs over lines
        const cells = csvCells(rec);
        // a quote that never closes costs its own line, not the rest of the document
        if(cells){ rows.push({ln: j + 1, cells: cells.map(c => c.replace(/\s*\n\s*/g, ' '))}); j = last; }
        else rows.push({ln: j + 1, cells: null});
        end = j;
      }
      return {kind: 'csv', rows, end};
    }
  }
  return null;
}

function tokenise(lines){
  const blocks = [];
  let story = false, headline = false;
  const nextIsBullet = i => { for(let j = i + 1; j < lines.length; j++) if(lines[j].trim()) return BULLET.test(lines[j]); return false; };
  for(let i = 0; i < lines.length; i++){
    const raw = lines[i], t = raw.trim(), ln = i + 1;
    if(!t) continue;
    let m;
    // the tool's own export: `key: value` lines, one > story, one _headline_, and a footer link nobody needs back
    if((m = t.match(CONFIG))){ blocks.push({type: 'config', ln, line: m[1].toLowerCase() + ': ' + m[2].trim().replace(/`$/, '')}); continue; }
    if(/^_\[Live roadmap\]/.test(t)) continue;
    if(!story && (m = t.match(/^>\s+(.*)$/))){ story = true; blocks.push({type: 'config', ln, line: 'story: ' + m[1].trim()}); continue; }
    if(!headline && (m = t.match(/^_([^_](?:.*[^_])?)_$/))){ headline = true; blocks.push({type: 'config', ln, line: 'headline: ' + m[1].trim()}); continue; }
    if((m = t.match(/^(#{1,6})\s+(.*)$/))){ blocks.push({type: 'heading', ln, level: m[1].length, text: cleanHeading(m[2])}); continue; }
    if(!BULLET.test(raw)){
      // a bold line, or a short "Now:" line above a list, is a heading too (Slack and wiki notes)
      if((m = t.match(/^(?:\*\*([^*]+)\*\*|__([^_]+)__):?$/)) ||
         (t.length <= 40 && t.endsWith(':') && nextIsBullet(i) && (m = [t, t]))){
        blocks.push({type: 'heading', ln, level: 7, text: cleanHeading(m[1] || m[2])}); continue;
      }
      const tb = tableAt(lines, i);
      if(tb){ blocks.push({type: 'table', ln, kind: tb.kind, rows: tb.rows}); i = tb.end ?? i + tb.rows.length - 1; continue; }
    }
    if((m = raw.match(BULLET))){
      const box = m[3].match(/^\[(.)\]\s+(.*)$/);
      blocks.push({type: 'bullet', ln, indent: m[1].replace(/\t/g, '    ').length,
        text: (box ? box[2] : m[3]).trim(), box: box ? ({x: 'done', X: 'done', '/': 'doing'}[box[1]] || null) : null});
      continue;
    }
    blocks.push({type: 'text', ln});
  }
  return blocks;
}

/* ---------- one line of item text ---------- */
const decode = s => String(s ?? '').replace(/&mdash;/g, '—').replace(/&amp;mdash;/g, '&mdash;');
const cleanLane = s => {
  const lane = s.replace(/^\*\*(.*)\*\*$/, '$1').replace(/:$/, '').replace(/[[\]]/g, '').replace(/:/g, ' -').replace(/^\/{2,}\s*/, '').replace(/\s+/g, ' ').trim();
  return DSL_KEY.test(lane) ? lane + ' lane' : lane;   // "Focus: x" would be read as the focus setting
};
/* "Billing: usage pricing" names a lane; "LAN-123: fix sign-in", "Phase 2: rollout" and a sentence with a colon do not */
const mayBeLane = label => label.split(/\s+/).length <= 3 && label.length <= 24 && !/\d/.test(label) && !DSL_KEY.test(label);

/* Pull the status out of a bullet's text: task box, the export's _(in progress)_, an emoji, a trailing phrase. The
   first one found wins; the rest are still removed so they do not linger in the title. */
function pullStatus(s, status){
  const take = v => { status = status || v || null; };
  let m = s.match(/_\(([^)]+)\)_/);
  if(m){ take(statusWord(m[1])); s = (s.slice(0, m.index).trimEnd() + ' ' + s.slice(m.index + m[0].length).trimStart()).trim(); }
  const emoji = c => EMOJI[String.fromCodePoint(c.codePointAt(0))];
  if((m = s.match(new RegExp('^' + EMOJI_RE + '\\s*', 'u')))){ take(emoji(m[1])); s = s.slice(m[0].length); }
  if((m = s.match(new RegExp('\\s*' + EMOJI_RE + '$', 'u')))){ take(emoji(m[1])); s = s.slice(0, m.index); }
  const phrase = (re, at, rebuild) => {
    const x = s.match(re);
    // a status already read (box, export marker, emoji) leaves these words as text
    if(!status && x && statusWord(x[at])){ take(statusWord(x[at])); s = rebuild(x); }
  };
  phrase(/^(.*\S)\s*\(([^()]+)\)$/, 2, x => x[1]);
  phrase(/^(.+?)\s+(?:—|–|-{1,2})\s+([^—–]+?)\s+(—|–|--)\s+(.+)$/, 2, x => x[1] + ' ' + x[3] + ' ' + x[4]);
  phrase(/^(.+)\s+(?:—|–|-{1,2})\s+([^—–]+?)$/, 2, x => x[1]);
  return {text: s.trim(), status};
}

/* ---------- making text safe for the Roadmap syntax ---------- */
const TOKEN = /^(key:\s*\S{1,32}|owner:\s*[^\]]+|bet:\s*[a-z0-9-]+(\s+(won|lost))?|(if|unless)\s+[a-z0-9-]+|needs:\s*[^\]]+|fixed:\s*[^\]]+)$/i;
/* [..] means a status or a bet; anything else in brackets would be warned about and dropped, so it becomes (..) */
const defang = (s, keep) => s.replace(/\[([^\]]*)\]/g, (all, inner) => TOKEN.test(inner.trim()) || (keep && STATUS_ALIASES[inner.trim().toLowerCase()]) ? all : '(' + inner + ')');
const tidy = s => s.replace(/\s+->\s+/g, ' → ').replace(/\s+--\s+/g, ' – ').replace(/\s*:+$/, '').replace(/^\/{2,}\s*/, '').trim();   // spacing inside the text is the author's; only the edges are trimmed

function takeLinks(s, it){
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (all, text, url) => { it.url = it.url || url; return text; });
  return s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
}

/* an owner cell as text the roadmap will read back whole; "Unassigned" and its kin mean nobody */
const NOBODY = new Set(['unassigned', 'none', 'n/a', 'tbd', 'nobody', '-', '—']);
const cleanOwner = v => {
  const s = String(v ?? '').replace(/[[\]]/g, m => m === '[' ? '(' : ')').replace(/\s+->\s+/g, ' → ').replace(/\s+--\s+/g, ' – ').replace(/\s+/g, ' ').trim();
  return NOBODY.has(s.toLowerCase()) ? '' : s;
};

/* ---------- the importer ---------- */
export function importRoadmap(text){
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
  const prevLine = [];
  let last = 0;
  lines.forEach((l, i) => { prevLine[i + 1] = last; if(l.trim()) last = i + 1; });
  const blocks = tokenise(lines);
  const report = [];
  const skip = (ln, why) => report.push({kind: 'skipped', from: ln, to: ln, text: 'not imported: ' + why, lines: 1});
  const note = (ln, msg) => report.push({kind: 'note', from: ln, to: ln, text: msg});

  /* the first heading is the title when everything after it nests deeper; otherwise headings are columns */
  const headings = blocks.filter(b => b.type === 'heading');
  const hasItems = blocks.some(b => b.type === 'bullet' || b.type === 'table');
  if(headings.length){
    const [first, ...rest] = headings;
    if(rest.length ? rest.every(h => h.level > first.level) && !isTemporal(first.text) : !hasItems) first.isTitle = true;
  }
  const levels = [...new Set(headings.filter(h => !h.isTitle).map(h => h.level))].sort((a, b) => a - b);
  const deeper = headings.filter(h => !h.isTitle && h.level === levels[1]);
  /* two levels: usually the shallow one is the column; when the deeper ones are all dates and the shallow ones are
     not, the document is grouped by team first and the dates are the columns */
  const swap = levels.length > 1 && deeper.every(h => isTemporal(h.text)) &&
    !headings.filter(h => !h.isTitle && h.level === levels[0]).every(h => isTemporal(h.text));
  const isColumn = h => levels.length < 2 || (swap ? h.level === levels[1] : h.level === levels[0]);

  const cols = [], items = [], config = [], labels = [];
  let ownHorizons = null, titleAt = -1, curCol = null, curLane = '', parent = null, child = null;
  const useCol = name => {
    const have = cols.find(c => c.toLowerCase() === name.toLowerCase());
    if(have) return have;
    cols.push(name);
    return name;
  };
  const addItem = (ln, fields) => {
    const it = {ln, col: curCol && useCol(curCol), lane: curLane, status: null, note: '', url: null, sub: [], ...fields};
    items.push(it);
    return it;
  };

  /* a bullet → fields for an item, or null when nothing is left of it */
  function bulletFields(b, lane){
    let s = b.text, m;
    const it = {url: null};
    if((m = s.match(/^\*\*(.+?):\*\*\s+(.*)$/) || s.match(/^\*\*(.+?)\*\*:\s+(.*)$/))){ lane = m[1]; s = m[2]; }
    if((m = s.match(/\s->\s+(https?:\/\/\S+)\s*$/i))){ it.url = m[1]; s = s.slice(0, m.index).trim(); }
    s = takeLinks(s, it);
    const got = pullStatus(s, b.box);
    const cut = got.text.match(/^(.*?)\s+(?:—|–|--)\s+(.*)$/);
    let title = decode(cut ? cut[1] : got.text).trim();
    if(!lane && (m = title.match(/^([^:[\]]+?)\s*:\s+(\S.*)$/)) && mayBeLane(m[1].trim())){ lane = m[1].trim(); title = m[2]; }
    return title ? {lane, title, status: got.status, note: cut ? decode(cut[2]).trim() : '', url: it.url} : null;
  }

  function bullet(b){
    const label = b.text.match(/^(?:\*\*([^*]+)\*\*|__([^_]+)__):?$/) || b.text.match(/^(.*\S):$/);
    if(parent && b.indent > parent.indent){
      if(parent.label){
        if(child && b.indent > child.indent){ child.item.sub.push(decode(b.text)); return; }
        const f = bulletFields(b, parent.label);
        if(f){ parent.kids++; child = {indent: b.indent, item: addItem(b.ln, f)}; } else skip(b.ln, 'nothing left of the line once the status was read');
        return;
      }
      parent.item.sub.push(decode(b.text));   // commentary on the card above
      return;
    }
    child = null;
    if(label){
      parent = {indent: b.indent, label: cleanLane(label[1] || label[2] || label[0]), kids: 0, ln: b.ln};
      labels.push(parent);
      return;
    }
    const f = bulletFields(b, curLane);
    if(f) parent = {indent: b.indent, item: addItem(b.ln, f)};
    else { parent = null; skip(b.ln, 'nothing left of the line once the status was read'); }
  }

  function table(tb){
    let rows = tb.rows, head = null;
    if(tb.kind === 'pipe'){
      const sep = rows.findIndex(r => r.cells && isSep(r.cells));
      if(sep === 1) head = rows[0];
      rows = rows.filter(r => !(r.cells && isSep(r.cells)));
      if(head) rows = rows.slice(1);
    } else if(rows[0].cells && looksLikeHeader(rows[0].cells)){ head = rows[0]; rows = rows.slice(1); }
    const roles = head ? assignRoles(head.cells) : {roles: {title: [], lane: [], owner: [], status: [], period: [], note: [], link: [], needs: [], fixed: []}, taken: new Set()};
    const r = roles.roles, first = (head || rows[0]).ln;
    const used = new Set(roles.taken);
    if(!r.title.length){
      const free = head ? head.cells.findIndex((c, i) => !roles.taken.has(i)) : 0;
      r.title = [free < 0 ? 0 : free]; used.add(r.title[0]);
      if(head) note(head.ln, 'no Item / Title / Summary column: read the first column, "' + head.cells[r.title[0]] + '", as the item');
      else note(first, 'no header row: read the first column as the item');
    }
    if(!head){   // a column of mostly status words is the status column
      const col = (rows[0].cells || []).findIndex((_, c) => {
        const vals = rows.map(x => (x.cells || [])[c]).filter(Boolean);
        return c > 0 && vals.length && vals.filter(v => statusWord(v) !== null).length / vals.length >= 0.6;
      });
      if(col > 0){ r.status = [col]; used.add(col); }
    }
    const keyCol = head ? head.cells.findIndex((c, i) => !used.has(i) && KEY_NAMES.includes(headerKey(c))) : -1;
    if(keyCol >= 0) used.add(keyCol);
    if(head){
      const unused = head.cells.filter((c, i) => c && !used.has(i));
      if(unused.length) note(head.ln, 'columns not used: ' + unused.join(', '));
    }
    const cell = (row, idx) => idx.map(i => row.cells[i] || '').find(Boolean) || '';
    const titleHdr = head ? head.cells[r.title[0]] : 'Item';
    const periodHdr = r.period.length ? head.cells[r.period[0]] : '';
    const live = rows.filter(x => x.cells);
    const raw = live.map(x => r.period.map(i => x.cells[i] || '').filter(Boolean).pop() || '');
    const dates = readDates(raw.filter(Boolean));
    if(dates && dates.guess) note((head || rows[0]).ln, periodHdr + ': dates read day first (' + dates.guess.raw + ' as ' + dates.guess.d + ' ' + FULL_MONTHS[dates.guess.m - 1][0].toUpperCase() + FULL_MONTHS[dates.guess.m - 1].slice(1) + ')');
    let dateAt = 0;
    for(const row of rows){
      if(!row.cells){ skip(row.ln, 'a quoted value is not closed on this line'); continue; }
      const i = live.indexOf(row);
      const period = !raw[i] ? '' : dates ? dates.names[dateAt++] : normPeriod(raw[i]);
      const it = {url: null};
      let title = takeLinks(cell(row, r.title), it);
      if(!title){ skip(row.ln, 'the row has no ' + titleHdr + ' value'); continue; }
      const lane = cell(row, r.lane);
      const tail = title.match(/^(.*\S)\s*\(([^()]+)\)$/);
      if(lane && tail && tail[2].trim().toLowerCase() === lane.toLowerCase()) title = tail[1];
      const sw = cell(row, r.status);
      const status = sw ? statusWord(sw) : '';
      if(status === null) note(row.ln, 'status "' + sw + '" is not one this roadmap has (done / in progress / at risk / blocked): imported without a status');
      const link = cell(row, r.link);
      let fixedIso = '';
      const fixedCell = cell(row, r.fixed);
      if(fixedCell){
        const d = parseFixedDate(fixedCell) || fixedFromCell(fixedCell);
        if(d && d.iso) fixedIso = d.iso;
        else if(d && d.guess) { fixedIso = d.guess; note(row.ln, head.cells[r.fixed[0]] + ': "' + fixedCell + '" read day first'); }
        else note(row.ln, head.cells[r.fixed[0]] + ': "' + fixedCell + '" is not a date: imported without a fixed date');
      }
      const f = {fixedIso, lane: lane || curLane, title: decode(title), status: status || null, note: decode(cell(row, r.note)),
        url: /^https?:\/\/\S+$/i.test(link) ? link : it.url, table: {hdr: periodHdr},
        keyVal: keyCol >= 0 ? (row.cells[keyCol] || '').trim() : '',
        needRaw: r.needs.length ? r.needs.map(i => row.cells[i] || '').filter(Boolean).join(';') : '', needHdr: r.needs.length ? head.cells[r.needs[0]] : ''};
      const keyVal = f.keyVal;
      if(keyVal && /^\S{1,32}$/.test(keyVal) && !/[\[\]]/.test(keyVal)) f.key = keyVal;
      else if(keyVal) note(row.ln, 'key "' + keyVal + '" is not one word of at most 32 characters: imported without a key tag');
      const own = cleanOwner(cell(row, r.owner));
      if(own) f.owner = own;
      const at = addItem(row.ln, f);
      at.col = period ? useCol(period) : at.col;
    }
  }

  for(const b of blocks){
    if(b.type === 'config'){
      config.push(b.line);
      if(b.line.startsWith('horizons:')) ownHorizons = b.line.slice(9).trim();
    } else if(b.type === 'heading'){
      parent = child = null;
      if(b.isTitle){ titleAt = config.length; config.push('title: ' + b.text); }
      else if(!b.text) continue;
      else if(isColumn(b)){
        curCol = normPeriod(b.text);
        if(isTemporal(b.text)) useCol(curCol);
        if(!swap) curLane = '';
      } else curLane = cleanLane(b.text);
    } else if(b.type === 'bullet') bullet(b);
    else if(b.type === 'table'){ parent = child = null; table(b); }
    else { parent = child = null; skip(b.ln, 'plain text, not a bullet or a table row'); }
  }
  for(const l of labels) if(!l.kids) skip(l.ln, 'a label with nothing under it');

  /* items that no heading or period placed */
  const named = cols.length > 0;
  let nowNoted = false;
  for(const it of items){
    if(it.col) continue;
    if(named && it.table){
      it.col = useCol('Unscheduled');
      note(it.ln, it.table.hdr ? 'no ' + it.table.hdr + ' value: placed in Unscheduled' : 'not under a heading: placed in Unscheduled');
    } else if(named){ it.dropped = true; skip(it.ln, 'comes before the first heading, so there is no column to put it in'); }
    else {
      it.col = useCol('Now');
      if(!nowNoted){ note(it.ln, 'no headings or period column: everything placed in Now'); nowNoted = true; }
    }
  }
  const placed = items.filter(it => !it.dropped);

  /* which columns the roadmap has */
  let horizons = DEFAULT_HORIZONS, horizonsLine = null;
  const names = cols.filter(c => placed.some(it => it.col === c) || (isTemporal(c) && c !== 'Unscheduled'));
  if(ownHorizons){
    horizons = genHorizons(ownHorizons) || ownHorizons.split(',').map(s => s.trim()).filter(Boolean);
  } else if(names.length){
    ({list: horizons, line: horizonsLine} = buildHorizons(names));
  }
  const find = c => horizons.find(h => h.toLowerCase() === c.toLowerCase());
  const lowerHz = new Set(horizons.map(h => h.toLowerCase()));

  /* a dependency cell names another row by title or by key: written as that row's title, as the roadmap will read it */
  const lc = v => String(v).trim().toLowerCase();
  const byName = new Map();
  for(const it of placed){ if(it.keyVal) byName.set(lc(it.keyVal), it); if(!byName.has(lc(it.title))) byName.set(lc(it.title), it); }
  for(const it of placed){
    if(!it.needRaw) continue;
    const found = [], missing = [];
    const look = v => byName.get(lc(v));
    const take = v => { const t = look(v); if(!t) return false; if(t === it) note(it.ln, '"' + v + '" in ' + it.needHdr + ' is this row itself: not imported as a need'); else if(!found.includes(t)) found.push(t); return true; };
    if(!take(it.needRaw.replace(/;$/, ''))){
      for(const piece of it.needRaw.split(/[;\n]/).map(v => v.trim()).filter(Boolean)){
        if(take(piece)) continue;
        const parts = piece.split(',').map(v => v.trim()).filter(Boolean);
        if(parts.length > 1) parts.forEach(v => { if(!take(v)) missing.push(v); }); else missing.push(piece);
      }
    }
    for(const v of missing) note(it.ln, '"' + v + '" in ' + it.needHdr + ' matches no row: not imported as a need');
    it.needTitles = found.map(t => finalTitle(t));
  }

  const body = [], written = [];
  let shown = null;
  for(const it of placed){
    const col = find(it.col);
    if(!col){
      skip(it.ln, ownHorizons ? '"' + it.col + '" is not in the horizons: line' : '"' + it.col + '" is a ninth column. A roadmap has eight columns');
      continue;
    }
    const line = render(it, lowerHz);
    if(!line){ skip(it.ln, 'nothing left of the line once it was made safe for the roadmap syntax'); continue; }
    if(col !== shown){ body.push('', col); shown = col; }
    body.push(line);
    written.push({ln: it.ln, at: config.length + (horizonsLine ? 1 : 0) + body.length - 1});
  }
  if(horizonsLine) config.splice(titleAt + 1, 0, 'horizons: ' + horizonsLine);
  const dsl = body.length || config.length ? [...config, ...body].join('\n') : '';
  if(!body.length && !config.length) return {dsl: '', count: 0, report: finish(report, prevLine)};
  /* The count is what the roadmap reads, not what was written: a line the parser takes as nothing (a bare
     "[done]") is found here and named. */
  const read = new Set(parse(dsl).items.map(i => i.srcLine));
  for(const w of written) if(!read.has(w.at)) skip(w.ln, 'the roadmap reads nothing on this line');
  return {dsl, count: read.size, report: finish(report, prevLine)};
}

/* Sorted by line, document-level notes last; a run of the same finding on neighbouring lines is one entry. */
function finish(report, prevLine){
  const rank = e => e.from === null ? Infinity : e.from;
  const sorted = [...report].sort((a, b) => rank(a) - rank(b));
  const out = [];
  for(const e of sorted){
    const p = out[out.length - 1];
    if(p && e.from !== null && p.kind === e.kind && p.text === e.text && prevLine[e.from] === p.to){
      p.to = e.to;
      if(p.lines) p.lines += e.lines;
    } else out.push({...e});
  }
  return out;
}

/* Order the columns: Now/Next/Later as they are, quarters and months as a generated time axis, otherwise in the
   order they appear. Returns the list and the horizons: line to write (null for the defaults). */
function buildHorizons(names){
  if(names.every(n => DEFAULT_HORIZONS.includes(n))) return {list: DEFAULT_HORIZONS, line: null};
  /* a run of quarters or months, plus up to two words that mean "no date": a generated axis with undated columns,
     so a pasted export keeps the fixed-date check that only a generated axis has */
  const generated = (kind, test, key) => {
    const undated = names.filter(n => UNDATED_WORD.test(n)), dated = names.filter(n => !UNDATED_WORD.test(n));
    if(!dated.length || !dated.every(test) || undated.length > 2) return null;
    const sorted = [...dated].sort((a, b) => key(a) - key(b));
    const span = key(sorted[sorted.length - 1]) - key(sorted[0]) + 1;
    if(span > 8) return {list: sorted.slice(0, 8), line: sorted.slice(0, 8).join(', ')};
    const line = kind + ' from ' + sorted[0] + ' x' + Math.max(span, 2) + undated.map(n => ', ' + n).join('');
    return {list: genHorizons(line), line};
  };
  const timed = generated('quarterly', isQuarter, quarterKey) || generated('monthly', isMonth, monthKey);
  if(timed) return timed;
  const rest = names.filter(n => n !== 'Unscheduled');
  const numbered = rest.map(n => n.match(/^(.*\D)\s*(\d+)$/));
  if(rest.length > 1 && numbered.every(m => m && m[1] === numbered[0][1])) rest.sort((a, b) => +a.match(/(\d+)$/)[1] - +b.match(/(\d+)$/)[1]);
  else if(rest.every(isQuarter)) rest.sort((a, b) => quarterKey(a) - quarterKey(b));
  else if(rest.every(isMonth)) rest.sort((a, b) => monthKey(a) - monthKey(b));
  let list = names.includes('Unscheduled') ? [...rest, 'Unscheduled'] : rest;
  list = list.slice(0, 8);
  if(list.length === 1) list.push(list[0] === 'Later' ? 'Next' : 'Later');
  return {list, line: list.join(', ')};
}

/* The title as the roadmap will read it back, so a dependency can name it. */
function finalTitle(it){
  let t = tidy(defang(it.title, !it.table)).replace(/\[|\]/g, '');
  if(!it.lane){
    t = t.replace(/^(title|date|headline|story|horizons|wip|fade|palette|accent|paper|ink|font|style|focus|verdict|group|basis)\s*:\s*/i, '$1 – ');
    for(let m; (m = t.match(/^([^[\]]+?)\s*:\s+/)); ) t = m[1] + ' – ' + t.slice(m[0].length);
  }
  return t.replace(/\s+\[needs:[^\]]*\]/gi, '').trim();
}

/* One item as a Roadmap line: [Lane: ]Title[ [status]][ -- note][ -> url], with nothing in it that the parser
   would read as something else. */
function render(it, columns){
  const keep = !it.table;   // a table has its own status column, so a bracket in a cell is just text
  let title = tidy(defang(it.title, keep));
  const note = tidy(defang([it.note, ...it.sub].filter(Boolean).join('; '), false));
  const lane = it.lane ? cleanLane(it.lane) : '';
  if(!title) return null;
  let line = (lane ? lane + ': ' : '') + title + (it.status ? ' [' + it.status + ']' : '') +
    (it.key ? ' [key: ' + it.key + ']' : '') + (it.owner ? ' [owner: ' + it.owner + ']' : '') +
    (it.needTitles || []).map(t => ' [needs: ' + t + ']').join('') + (it.fixedIso ? ' [fixed: ' + it.fixedIso + ']' : '') + (note ? ' -- ' + note : '') + (it.url ? ' -> ' + it.url : '');
  if(!lane){
    // with no lane, any "word: " before the first bracket would be read as one
    line = line.replace(/^(title|date|headline|story|horizons|wip|fade|palette|accent|paper|ink|font|style|focus|verdict|group|basis)\s*:\s*/i, '$1 – ');
    for(let m; (m = line.match(/^([^[\]]+?)\s*:\s+/)); ) line = m[1] + ' – ' + line.slice(m[0].length);
    if(columns.has(line.toLowerCase())) line += '.';   // a line that is a column name is a header
  }
  return line;
}

/* the name the export's round-trip tests know it by */
export const markdownToRoadmapDsl = md => importRoadmap(md).dsl;

export function formatImportReport(result){
  const {count, report, dsl} = result;
  const columns = count ? new Set(parse(dsl).items.map(i => i.h)).size : 0;
  const left = report.reduce((n, e) => e.kind === 'skipped' ? n + (e.lines ?? e.to - e.from + 1) : n, 0);
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  return {
    summary: (count ? 'Imported ' + plural(count, 'item') + ' into ' + plural(columns, 'column') + '.' : 'Nothing imported.') +
      (left ? ' ' + plural(left, 'line') + ' not imported.' : ''),
    lines: report.map(e => e.from === null ? e.text : (e.from === e.to ? 'line ' + e.from : 'lines ' + e.from + '–' + e.to) + ': ' + e.text),
  };
}
