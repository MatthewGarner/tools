import {figureType} from '../assets/typography.js';
/* /case DSL → model. The binder layer: config + exhibit lines, soft
   line-numbered warnings, srcLine on every node. An exhibit reuses roadmap's
   link grammar — `[Lane:] Label -> url [// note]` — so nothing new to learn.
   URLs are allowlisted to the suite's own tools (relative /tool/ paths or the
   two full origins, http(s) only): anything else still renders, as a dead
   (ghost) exhibit, never a live link. */
import {SCHEME_NAMES as PALETTE_NAMES} from '../assets/palette-names.js';

const STATUSES = ['open', 'decided', 'parked'];
export const CONFIG_KEYS = ['title', 'question', 'status', 'verdict', 'palette', 'accent', 'headline', 'decision', 'unresolved', 'owner', 'date', 'review-by', 'reconsider', 'constraints', 'view', 'font', 'theme', 'paper', 'ink'];
export const BLOCK_FIELDS = {
  option: ['value', 'requires', 'downside', 'reconsider'],
  claim: ['basis', 'detail', 'qualification', 'assumptions', 'url'],
  review: ['date', 'change', 'implication', 'decision', 'url', 'previous'],
};
/* Natural names an author reaches for, read as the option field they mean (no warning). */
const OPTION_SYNONYMS = {
  requires: ['require', 'needs', 'need', 'cost', 'costs', 'effort', 'depends-on', 'dependencies'],
  downside: ['downsides', 'risk', 'risks', 'cons', 'con'],
  value: ['benefit', 'benefits', 'upside', 'pros', 'pro', 'outcome'],
  reconsider: ['reconsider-if', 'revisit', 'revisit-if'],
};
const SYNONYM_OF = Object.fromEntries(Object.entries(OPTION_SYNONYMS).flatMap(([field, names]) => names.map(name => [name, field])));
/* The field a block line means: its own name, or for an option a synonym of it. */
export const canonField = (kind, key) => kind === 'option' && SYNONYM_OF[key] ? SYNONYM_OF[key] : key;
const ENUMS = {status: STATUSES, view: ['brief', 'compare', 'review'], font: ['chapter', 'dm-sans'], theme: ['system', 'light', 'dark']};
const commentValue = value => value.replace(/(^|\s)\/\/.*$/, '').trim();
export function validDate(value){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

/* A reference is navigation, never evidence validation. A non-empty hash may
   carry a model; only the receiving tool can establish that it is meaningful. */
export function classifyReference(value){
  const raw = String(value || '');
  const invalid = {safe: false, kind: 'invalid', tool: '', capture: 'none'};
  if(!raw || /[\s\u0000-\u001f\u007f\\]/.test(raw) || raw.startsWith('//')) return invalid;
  let url;
  try{ url = new URL(raw, 'https://tools.matthewgarner.me'); }catch{ return invalid; }
  if(!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return invalid;
  if(!raw.startsWith('/') && !/^https?:\/\//i.test(raw)) return invalid;
  const local = raw.startsWith('/');
  const suite = ['https://tools.matthewgarner.me', 'https://energy.matthewgarner.me'].includes(url.origin);
  const tool = url.pathname.match(/^\/([a-z-]+)\/$/)?.[1] || '';
  const allowed = url.origin === 'https://energy.matthewgarner.me' ? ENERGY_TOOLS : SUITE_TOOLS;
  const rawPath = local ? raw.split(/[?#]/)[0] : raw.replace(/^https?:\/\/[^/]+/i, '').split(/[?#]/)[0];
  if(local || suite){
    if(!suite || !allowed.includes(tool) || rawPath !== url.pathname || url.search) return invalid;
    const hash = url.hash.slice(1);
    return {safe: true, kind: 'tool', tool, capture: !hash || hash === 'eyJ2IjoxfQ' ? 'missing' : 'unverified'};
  }
  return {safe: true, kind: 'external', tool: '', capture: 'external'};
}

/* the tools each origin serves — the pill name derives from the path segment.
   Kept as a literal (not an import of dev/tool-dirs.mjs, which is dev-only and
   never shipped); dev/case-allowlist.test.mjs pins it to TOOL_DIRS so it can't
   drift when a tool ships. */
export const SUITE_TOOLS = ['fermi', 'rank', 'roadmap', 'why', 'tree', 'map', 'gauge', 'flow',
  'timeline', 'wardley', 'alarm', 'duel', 'premortem', 'bets', 'signal-vs-noise', 'case', 'paths', 'proxy'];
export const ENERGY_TOOLS = ['cycles', 'risk', 'frequency', 'merit-order'];

/* → {tool, live} — tool is the pill name ('' when nothing derivable) */
export function classifyUrl(url){
  const u = String(url || '');
  let path = null, energy = false;
  const mTools = u.match(/^https:\/\/tools\.matthewgarner\.me(\/.*)$/i);
  const mEnergy = u.match(/^https:\/\/energy\.matthewgarner\.me(\/.*)$/i);
  if(mTools) path = mTools[1];
  else if(mEnergy){ path = mEnergy[1]; energy = true; }
  else if(u.startsWith('/')) path = u;
  else return {tool: '', live: false};
  const seg = (path.match(/^\/([a-z-]+)\//i) || [])[1];
  if(!seg) return {tool: '', live: false};
  const lc = seg.toLowerCase();
  if(!energy && SUITE_TOOLS.includes(lc)) return {tool: lc, live: true};
  if(energy && ENERGY_TOOLS.includes(lc)) return {tool: lc, live: true};
  return {tool: lc, live: false};
}

/* ---- line grammar shared with edit-targets.js ---------------------------------
   A key is letters with spaces, hyphens or underscores between them, in any case
   ("Review by", "review-by", "reviewBy" are one key). */
const KEY_LINE = /^([A-Za-z][A-Za-z _-]*?)\s*:(?!\/\/)\s*(.*)$/;
export const normKey = raw => String(raw).trim().replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase().replace(/[\s_-]+/g, '-');
export function splitKeyLine(line){
  const m = String(line).trim().match(KEY_LINE);
  return m ? {key: normKey(m[1]), raw: m[1], value: m[2]} : null;
}
const FIXED_KEYS = ['title', 'question', 'status', 'verdict', 'palette', 'accent'];
/* "-> url" at the end of a value: the one place an arrow means a link. What follows
   must be a URL or a site path; "v1 -> v2" or "A -> B" is just words. */
const LINK_TAIL = /\s->\s+(?:https?:\/\/\S+|\/\S*)(?:\s+\/\/.*)?$/i;
export const hasLinkTail = value => LINK_TAIL.test(String(value));
/* Under an older grammar "Decision: Label -> /tool/#x" was an exhibit in a lane called
   Decision. That still holds, but only when a link really follows the arrow. */
export const isLegacyLane = (key, value) => !FIXED_KEYS.includes(key) && CONFIG_KEYS.includes(key) && hasLinkTail(value);
export const ID_RULE = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
export const suggestId = (id, kind) => String(id).toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^[-_]+|[-_]+$/g, '') || kind;
const BLOCK_START = /^(option|claim|review)\s+([^:]+?)\s*:(?!\/\/)\s*(.*)$/i;
/* An id with spaces is read as a block only when it is short enough to be an id
   ("option big win:") and the line is not an exhibit lane ("Review the model: x -> /map/#y"). */
export function parseBlockStart(line){
  const m = String(line).trim().match(BLOCK_START);
  if(!m) return null;
  if(CONFIG_KEYS.includes(normKey(m[1] + ' ' + m[2]))) return null;   // "Review by: …" is a setting, not a review called "by"
  const rawId = m[2].trim();
  if(!ID_RULE.test(rawId) && (rawId.split(/\s+/).length > 2 || rawId.length > 32 || hasLinkTail(m[3]))) return null;
  return {kind: m[1].toLowerCase(), rawId, valid: ID_RULE.test(rawId), rest: m[3]};
}
export const fieldList = names => names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names.at(-1) : names[0];
const BASIS_VALUES = ['observation', 'assumption', 'model', 'judgement'];
const MISSPELLED = {judgment: 'judgement'};
export function normBasis(value){
  const v = String(value).trim().replace(/[.;,]+$/, '').toLowerCase();
  return MISSPELLED[v] || v;
}
const ISO_SHAPED = /^\d{4}-\d{1,2}-\d{1,2}$/;
const BLOCK_ONLY_FIELDS = [...new Set(Object.values(BLOCK_FIELDS).flat())].filter(key => !CONFIG_KEYS.includes(key));
export const NOT_RECOGNISED = 'not recognised. Lines are a key and a value (question: …) or an option, claim or review block.';
const quoteText = text => '"' + String(text).replace(/\s+/g, ' ').slice(0, 60) + (String(text).replace(/\s+/g, ' ').length > 60 ? '…' : '') + '"';
const indentOf = raw => raw.match(/^[ \t]*/)[0].length;

/* A value may continue on the lines under it: indented deeper than its own line and
   not shaped like another field ("key: …") or a block heading. → joined text + last line used. */
export function continuation(lines, from, base = indentOf(lines[from])){
  let extra = '', end = from;
  for(let k = from + 1; k < lines.length; k++){
    const raw = lines[k], t = raw.trim();
    if(!t || t.startsWith('//')) continue;
    if(indentOf(raw) <= base || KEY_LINE.test(t) || parseBlockStart(t)) break;
    extra += ' ' + commentValue(t); end = k;
  }
  return {extra: extra.trim(), end};
}

export function parse(text){
  const model = {...figureType(text), title: '', question: '', status: 'open', verdict: null,
    palette: null, accent: null, paper: null, ink: null, headline: '', decision: '', unresolved: '', owner: '', date: '', reviewBy: '', reconsider: '', constraints: '', view: 'brief', font: 'chapter', theme: 'system', options: [], claims: [], reviews: [], exhibits: [], lanes: [], warnings: [], srcLines: {}};
  const lines = String(text ?? '').split(/\r?\n/);
  const notes = [];
  const warn = (ln, msg, prefix = 'line ' + (ln + 1) + ': ') => notes.push({ln, msg: prefix + msg});
  const unrecognised = [];

  const absorb = (from, base) => continuation(lines, from, base);

  let block = null, blockIgnored = false;
  for(let ln = 0; ln < lines.length; ln++){
    const raw = lines[ln], line = raw.trim();
    if(!line || line.startsWith('//')) continue;

    if(/^\s+/.test(raw) && (block || blockIgnored)){
      if(blockIgnored) continue;       // the fields of a duplicate block went with it
      const field = splitKeyLine(line), kind = block.kind;
      if(!field){
        // Continuations are absorbed with their field below, so this is stray text.
        warn(ln, quoteText(line) + ' is not a field of ' + kind + ' "' + block.id + '". Write ' + fieldList(BLOCK_FIELDS[kind]) + ' as "name: text", one per indented line.');
        continue;
      }
      field.key = canonField(kind, field.key);
      if(!BLOCK_FIELDS[kind].includes(field.key)){
        warn(ln, 'unknown ' + kind + ' field "' + field.raw.trim() + ':". ' + kind[0].toUpperCase() + kind.slice(1) + ' fields are ' + fieldList(BLOCK_FIELDS[kind]) + '. Line ignored.');
        ln = absorb(ln, indentOf(raw)).end;
        continue;
      }
      const key = field.key, {extra, end} = absorb(ln, indentOf(raw));
      let value = [commentValue(field.value), extra].filter(Boolean).join(' ');
      ln = end;
      block.fields[key] = ln;
      if(key === 'basis' && value){
        const basis = normBasis(value);
        if(!BASIS_VALUES.includes(basis)){
          warn(ln, 'basis "' + value + '" is not recognised. Use observation, assumption, model or judgement (any case). The basis is left unstated.'); continue;
        }
        value = basis;
      }
      if(key === 'date' && value && ISO_SHAPED.test(value) && !validDate(value)){ warn(ln, 'date "' + value + '" is not a real calendar date. Use YYYY-MM-DD, or plain words such as "last week".'); continue; }
      // Two lines for one field are both kept, in source order.
      block[key] = block[key] && value ? block[key] + '; ' + value : (value || block[key]);
      if(key === 'url' || key === 'previous'){
        const reference = classifyReference(value);
        block[key === 'url' ? 'reference' : 'previousReference'] = reference;
        if(value && !reference.safe) warn(ln, key + ' "' + value + '" is not a usable link. Kept as text, never a live link. Use a site path such as /paths/#… or a full https:// address.');
      }
      continue;
    }
    block = null; blockIgnored = false;
    const start = parseBlockStart(line);
    const bare = !start && line.match(/^(option|claim|review)\s*:/i);
    if(bare){ warn(ln, bare[1].toLowerCase() + ' needs an id before the colon, as in "' + bare[1].toLowerCase() + ' first: Label". The line was ignored.'); continue; }
    if(start){
      const kind = start.kind, label = commentValue(start.rest);
      const collection = model[kind === 'option' ? 'options' : kind === 'claim' ? 'claims' : 'reviews'];
      let id = start.rawId;
      if(!start.valid){
        id = suggestId(id, kind);
        warn(ln, kind + ' id "' + start.rawId + '" is not a valid id: use one word of letters, digits, - or _. Read as "' + id + '"; write "' + kind + ' ' + id + ': …" to remove this warning.');
      }
      if(collection.some(node => node.id === id)){ warn(ln, 'duplicate ' + kind + ' id "' + id + '". Use a unique id. This ' + kind + ' and its fields were ignored.'); blockIgnored = true; continue; }
      block = {kind, id, label, srcLine: ln, fields: {}, ...Object.fromEntries(BLOCK_FIELDS[kind].map(key => [key, '']))};
      if(kind !== 'option') block.reference = classifyReference('');
      if(kind === 'review') block.previousReference = classifyReference('');
      collection.push(block);
      if(!label) warn(ln, kind + ' "' + id + '" needs a label after the colon.');
      continue;
    }
    const config = splitKeyLine(line);
    // New review config names also occur as old exhibit lanes (Decision: ...).
    // An exhibit-shaped value (a real link after "->") keeps that legacy meaning.
    if(config && CONFIG_KEYS.includes(config.key) && !isLegacyLane(config.key, config.value)){
      const key = config.key, {extra, end} = absorb(ln, indentOf(raw));
      const val = [commentValue(config.value), extra].filter(Boolean).join(' ');
      ln = end;
      const property = key === 'review-by' ? 'reviewBy' : key;
      if(ENUMS[key]){
        const option = val.toLowerCase().replace(/[\s_]+/g, '-');
        if(ENUMS[key].includes(option)) model[property] = option;
        else warn(ln, 'unknown ' + key + ' "' + val + '". Options: ' + ENUMS[key].join(', '));
      }else if(key === 'palette'){
        if(PALETTE_NAMES.includes(val.toLowerCase())) model.palette = val.toLowerCase();
        else warn(ln, 'unknown palette "' + val + '". Options: ' + PALETTE_NAMES.join(', '));
      }else if(key === 'accent' || key === 'paper' || key === 'ink'){
        if(/^#[0-9a-fA-F]{6}$/.test(val)) model[key] = val;
        else warn(ln, key + ' "' + val + '" is not a colour. Use a 6-digit hex like ' + {accent: '#C05621', paper: '#FAF8F2', ink: '#1D1A22'}[key] + '.');
      }else if((key === 'date' || key === 'review-by') && ISO_SHAPED.test(val) && !validDate(val)) warn(ln, key + ' "' + val + '" is not a real calendar date. Use YYYY-MM-DD, or plain words such as "end of March".');
      else model[property] = val;
      model.srcLines[key] = ln;
      continue;
    }

    const keyed = splitKeyLine(line);
    if(keyed && BLOCK_ONLY_FIELDS.includes(keyed.key) && !hasLinkTail(line)){
      warn(ln, '"' + keyed.raw.trim() + ':" is a field, not a setting. Indent it two spaces under its option, claim or review line.');
      continue;
    }

    /* exhibit: [Lane:] Label -> url [// note] — note peeled FIRST (a URL's //
       never splits: the comment needs a whitespace boundary). Only a line with an
       arrow can be an exhibit; anything else is not recognised. */
    let body = line, note = '';
    const cm = body.match(/\s\/\/\s?(.*)$/);
    if(cm){ note = cm[1].trim(); body = body.slice(0, cm.index).trim(); }
    if(!body.includes('->')){ unrecognised.push(ln); continue; }
    const linkM = body.match(/\s->\s+(\S+)\s*$/);
    if(!linkM || !/^(https?:\/\/|\/)/i.test(linkM[1])){
      const after = body.slice(body.indexOf('->') + 2).trim();
      warn(ln, '"->" needs a URL or site path after it (https://… or /fermi/#…), but found ' + quoteText(after) + '. The line was ignored. A setting starts with its key, as in "decision: …".');
      continue;
    }
    const url = linkM[1];
    let head = body.slice(0, linkM.index).trim();
    let lane = '';
    const laneM = head.match(/^([^:]+):\s*(.*)$/);   // \s* not \s+: "Money: -> url" is an EMPTY label (warned), not a label called "Money:"
    if(laneM){ lane = laneM[1].trim(); head = laneM[2].trim(); }
    if(!head){ warn(ln, 'an exhibit needs a label before its ->'); continue; }
    const {tool, live} = classifyUrl(url);
    if(!live) warn(ln, 'not a suite tool URL. Kept as a dead exhibit (link one of the tools, e.g. /fermi/#…)');
    model.exhibits.push({lane, label: head, url, note, tool, live, srcLine: ln});
    if(lane && !model.lanes.includes(lane)) model.lanes.push(lane);
  }

  // Lines nobody could read: one warning each, or one for a run of three or more.
  const runs = [];
  for(const ln of unrecognised){
    const last = runs.at(-1);
    const between = last && lines.slice(last.end + 1, ln).some((l, i) => { const t = l.trim(); return t && !t.startsWith('//') && !unrecognised.includes(last.end + 1 + i); });
    if(last && !between){ last.end = ln; last.n++; } else runs.push({start: ln, end: ln, n: 1});
  }
  for(const run of runs){
    if(run.n >= 3) warn(run.start, NOT_RECOGNISED, 'lines ' + (run.start + 1) + '-' + (run.end + 1) + ': ');
    else for(const ln of unrecognised.filter(l => l >= run.start && l <= run.end)) warn(ln, NOT_RECOGNISED);
  }
  notes.sort((a, b) => a.ln - b.ln);
  model.warnings.push(...notes.map(n => n.msg));

  const vRaw = model.verdict == null ? '' : String(model.verdict).trim();
  if(model.status === 'decided' && (vRaw === '' || vRaw.toLowerCase() === 'off'))
    model.warnings.push('a decided case states its verdict. Add a verdict: line (or set status: open)');
  if(model.status === 'decided' && (model.options.length || model.claims.length || model.reviews.length) && !model.decision)
    model.warnings.push('state the authorised scope in decision:; decided does not mean every open question is resolved');
  return model;
}
