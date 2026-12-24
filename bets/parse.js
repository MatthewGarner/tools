import {readVerdict} from '../assets/verdict-core.js';
import {figureType} from '../assets/typography.js';
import {SCHEME_NAMES as PALETTE_NAMES} from '../assets/palette-names.js';
/* Bets DSL → model. Grammar (2-space indents, `//` comments):
     title:/unit:/palette:/accent:/paper:/ink:/verdict:   config, before the first group
     Group name                       indent 0 (not a config key)
       Bet name: stake N, odds N-N%, payoff N-N    indent 2
         kill: free text [by YYYY-MM-DD]           indent 4
   Point values parse as [v, v]; ranges accept -, – or " to "; amounts accept k, M and B. Soft, line-numbered
   warnings only (never throws); srcLine on every group/bet/kill. Invalid
   numeric ranges stay unscored instead of being silently reordered/clamped.
   Every bet also receives a group-qualified occurrenceKey for snapshot diffs:
   visible duplicate names remain distinct without pretending the DSL has a
   durable authored id. */

import {fmtBig as fmt} from '../assets/big-number.js';

const CONFIG = new Set(['title', 'unit', 'palette', 'accent', 'paper', 'ink', 'verdict']);
const BET_SHAPE = /^[^:]+:\s*(?:stake|odds|payoff)\s/i;   // "Name: stake …": a bet line, wherever it is indented
/* One number reader for stake, payoff and odds. The loose pattern only finds
   the shape ("30-50", "30 to 50%", "120", "2k-5k"); readNumber then insists
   each end is a real number: digits with at most one decimal point, and commas
   only as thousands separators in groups of three. */
const RANGE = /^(-?[\d.,]+)\s*([kmb]?)\s*(%?)\s*(?:(?:[-–]|(?<=\s)to\s)\s*(-?[\d.,]+)\s*([kmb]?)\s*(%?))?$/i;
const SCALE = {k: 1e3, m: 1e6, b: 1e9};
/* what one of the board's own units is worth, so "2k" on a £k board is 2 and "2M" is 2,000 */
export function unitScale(unit){
  const m = String(unit).match(/^\s*(?:[£$€]|gbp\b|usd\b|eur\b)?\s*(?:(k|m|b)n?|(thousands?|000s?)|(millions?))(?![a-z])/i);
  return !m ? 1 : m[1] ? SCALE[m[1].toLowerCase()] : m[2] ? 1e3 : 1e6;
}
const PLAIN_NUMBER = /^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d*)?$|^\.\d+$/;

export function readNumber(token){
  const text = String(token ?? '').trim(), negative = text.startsWith('-'), body = negative ? text.slice(1) : text;
  if(!PLAIN_NUMBER.test(body)) return null;
  const value = Number(body.replace(/,/g, ''));
  return Number.isFinite(value) ? (negative ? -value : value) : null;
}

/* {lo, hi, isRange, percent, text} or null. `text` is the authored wording of the
   value (ends joined by an en dash, no % sign) so surfaces can show it as written; an amount
   written with k, M or B is shown in the board's unit. A letter on the second number alone
   covers both while that still reads low to high: "500-2k" is 500 to 2,000. */
export function readRange(raw, unit = ''){
  const m = String(raw ?? '').trim().match(RANGE);
  if(!m) return null;
  const isRange = m[4] !== undefined, percent = !!(m[3] || m[6]);
  const a = readNumber(m[1]), b = isRange ? readNumber(m[4]) : a;
  if(a === null || b === null || percent && (m[2] || m[5]) || isRange && m[3] && !m[6]) return null;
  if(!m[2] && !m[5]) return {lo: a, hi: b, isRange, percent, text: isRange ? m[1] + '–' + m[4] : m[1]};
  const own = unitScale(unit), sized = (n, s) => s ? Number((n * SCALE[s.toLowerCase()] / own).toPrecision(15)) : n;
  const lo = sized(a, m[2] || (a <= b ? m[5] : '')), hi = isRange ? sized(b, m[5]) : lo;
  return {lo, hi, isRange, percent, text: isRange ? lo + '–' + hi : String(lo)};
}

/* attribute separator: a comma, unless it sits between two digits (a thousands
   separator, or a malformed number that is reported rather than split in two) */
function splitAttrs(text){
  const out = [];
  let cur = '';
  for(let i = 0; i < text.length; i++){
    const ch = text[i];
    if(ch === ',' && !(/\d/.test(text[i - 1] || '') && /\d/.test(text[i + 1] || ''))){ out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

export function parse(text){
  const model = {...figureType(text), title: '', unit: '', palette: '', accent: '', paper: '', ink: '', groups: [], warnings: []};
  const warn = (line, msg) => model.warnings.push({line, msg});
  const lines = String(text ?? '').split('\n');
  let seenGroup = false, curGroup = null, curBet = null;

  lines.forEach((raw, i) => {
    const srcLine = i + 1;
    const noComment = raw.replace(/^[ \t]+/, pad => pad.replace(/\t/g, '  ')).replace(/(^|\s+)\/\/.*$/, '');   // a tab indents as two spaces   // a // is a comment only at the start of a line or after whitespace: https://… survives
    if(!noComment.trim()) return;                       // blank or comment-only
    const indent = noComment.match(/^ */)[0].length;
    const body = noComment.trim();

    if(indent >= 4){                                    // kill child
      const m = body.match(/^kill:\s*(.*)$/i);
      if(!m){ warn(srcLine, 'Indented line is not a `kill:`. Ignored.'); return; }
      if(!curBet){ warn(srcLine, '`kill:` has no bet above it. Ignored.'); return; }
      curBet.kill = parseKill(m[1], srcLine, warn);
      return;
    }

    if(indent >= 2){                                    // bet
      if(!curGroup){                                    // bet before any group → implicit "Bets"
        warn(srcLine, 'Bet before any group. Put it under a group heading; filed under "Bets".');
        curGroup = {name: 'Bets', srcLine, bets: []};
        model.groups.push(curGroup);
        seenGroup = true;
      }
      curBet = parseBet(body, srcLine, warn, model.unit);
      curGroup.bets.push(curBet);
      return;
    }

    /* A bet written at indent 0 ("Name: stake …") is a bet, not a group named after the whole line: it goes into an
       implicit "Bets" group, as a bet before any group does. */
    if(BET_SHAPE.test(body)){
      warn(srcLine, 'Bet at the left margin. Indent it under a group heading; filed under "Bets".');
      if(!(curGroup && curGroup.implicit)){
        curGroup = {name: 'Bets', srcLine, bets: [], implicit: true};
        model.groups.push(curGroup);
      }
      seenGroup = true;
      curBet = parseBet(body, srcLine, warn, model.unit);
      curGroup.bets.push(curBet);
      return;
    }

    // indent 0 — config key or group heading
    const cfg = body.match(/^([A-Za-z][\w-]*)\s*:\s*(.*)$/);
    if(cfg && CONFIG.has(cfg[1].toLowerCase())){
      if(seenGroup){ warn(srcLine, 'Config key after the first group is ignored. Put `' + cfg[1] + ':` at the top.'); return; }
      const key = cfg[1].toLowerCase(), val = cfg[2].trim();
      /* a palette is one of the eight schemes; a colour is a 6-digit hex (assets/schemes.js reads them) */
      if(key === 'palette' && val && !PALETTE_NAMES.includes(val.toLowerCase())) warn(srcLine, 'Unknown palette `' + val + '`. Options: ' + PALETTE_NAMES.join(', ') + '.');
      else if(['accent', 'paper', 'ink'].includes(key) && val && !/^#[0-9a-f]{6}$/i.test(val)) warn(srcLine, '`' + key + ':` wants a 6-digit hex like ' + {accent: '#C05621', paper: '#FAF8F2', ink: '#1D1A22'}[key] + '.');
      else if(key === 'verdict') readVerdict(model, val);
      else model[key] = key === 'palette' ? val.toLowerCase() : val;
      return;
    }
    if(cfg && !seenGroup){                              // known-shape config line, unknown key
      warn(srcLine, 'Unknown config key `' + cfg[1] + '`. Ignored.');
      return;
    }
    // otherwise: a group heading (strip a trailing colon if present)
    const name = body.replace(/:\s*$/, '');
    const prior = model.groups.find(g => !g.implicit && identityPart(g.name) === identityPart(name));
    const twiceRunning = !!prior && curGroup === prior && !prior.bets.length;
    if(prior) warn(srcLine, 'Duplicate group "' + name + '". Already on line ' + prior.srcLine + '; ' +
      (twiceRunning ? 'its bets are read under that heading.' : 'it is kept as a second group with the same heading.'));
    if(twiceRunning){ curBet = null; return; }   // the same heading twice running is one group
    curGroup = {name, srcLine, bets: []};
    curBet = null;
    seenGroup = true;
    model.groups.push(curGroup);
  });

  warnDuplicateBets(model, warn);
  model.warnings.sort((a, b) => a.line - b.line);   // stable: the order within a line is kept
  assignOccurrenceKeys(model);
  return model;
}

/* Two bets with one name under one group heading are counted twice and cannot be told apart in a snapshot
   comparison. Both stay in the model; the second is named so the author can rename or delete it. */
function warnDuplicateBets(model, warn){
  const first = new Map();
  for(const group of model.groups) for(const bet of group.bets){
    const key = identityPart(group.name) + '\u0000' + identityPart(bet.name);
    if(first.has(key)) warn(bet.srcLine, 'Duplicate bet "' + bet.name + '". Already on line ' + first.get(key) + '; both are counted in the total stake. Rename one if they are different bets.');
    else first.set(key, bet.srcLine);
  }
}

function parseBet(body, srcLine, warn, unit){
  const bet = {name: '', stake: null, odds: null, payoff: null, kill: null, srcLine, authored: {}};
  const colon = body.indexOf(':');
  if(colon < 0){ bet.name = body; warn(srcLine, 'Bet has no `: stake …, odds …, payoff …`. Name only.'); return bet; }
  bet.name = body.slice(0, colon).trim();
  const attrs = splitAttrs(body.slice(colon + 1));
  const seen = new Set(), invalid = new Set();
  for(const a of attrs){
    const mm = a.trim().match(/^(stake|odds|payoff)\s+(.+)$/i);
    if(!mm){ if(a.trim()) warn(srcLine, 'Unrecognised attribute `' + a.trim() + '`. Expected stake/odds/payoff.'); continue; }
    const key = mm[1].toLowerCase(), raw = mm[2].trim(), read = readRange(raw, unit), val = read && [read.lo, read.hi];
    if(seen.has(key)){
      invalid.add(key);
      bet[key] = null;
      warn(srcLine, capitalize(key) + ' is declared more than once. This bet is excluded from the runs.');
      continue;
    }
    seen.add(key);
    if(!val){
      invalid.add(key);
      warn(srcLine, 'Could not read a valid ' + key + ' range from `' + raw +
        '` (write a number like 400 or 2.5k, or a range like 400-900; commas only as thousands separators). This bet is excluded from the runs.');
      continue;
    }
    if(val[0] > val[1]){
      invalid.add(key);
      warn(srcLine, capitalize(key) + ' range must run low to high. This bet is excluded from the runs.');
      continue;
    }
    if((key === 'stake' || key === 'payoff') && val[0] < 0){
      invalid.add(key);
      warn(srcLine, capitalize(key) + ' cannot be negative. This bet is excluded from the runs.');
      continue;
    }
    if(key === 'odds' && (val[0] < 0 || val[1] > 100)){
      invalid.add(key);
      warn(srcLine, 'Odds must stay within 0–100%. This bet is excluded from the runs.');
      continue;
    }
    if(key !== 'odds' && val[1] >= 1e15)
      warn(srcLine, capitalize(key) + ' ' + fmt(val[1]) + ' is past 999T, so it is drawn in powers of ten. Check the number of zeros.');
    if(key !== 'odds' && read.percent) warn(srcLine, 'A % sign on ' + key + ' is ignored. ' + key + ' is an amount. Only odds take a %.');
    if(key === 'odds' && !read.percent && val[1] <= 1 && val[1] > 0)
      warn(srcLine, 'Odds `' + raw + '` were read as ' + val[0] + '%' + (read.isRange ? '–' + val[1] + '%' : '') +
        '. Write ' + scaled(val[0]) + (read.isRange ? '-' + scaled(val[1]) : '') + '% for ' + scaled(val[0]) +
        (read.isRange ? ' to ' + scaled(val[1]) : '') + ' percent.');
    if(!invalid.has(key)){ bet[key] = val; bet.authored[key] = read.text; }
  }
  for(const k of ['stake', 'odds', 'payoff']) if(!seen.has(k)) warn(srcLine, 'Bet `' + bet.name + '` is missing ' + k + '.');
  return bet;
}

const capitalize = s => s.charAt(0).toUpperCase() + s.slice(1);
const scaled = v => String(Math.round(v * 1e6) / 1e4);   // 0.3 -> "30"

function realDate(iso){
  const [y, mo, d] = iso.split('-').map(Number), t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}

function parseKill(s, srcLine, warn){
  const text = s.trim();
  const m = text.match(/^(.*?)\s+by\s+(\d{4}-\d{2}-\d{2})$/);   // an ISO-shaped date is a `by`
  if(m && !realDate(m[2])) warn(srcLine, 'Kill date ' + m[2] + ' is not a real calendar date. Check the day and month.');
  return m ? {text: m[1].trim(), by: m[2], srcLine} : {text, by: null, srcLine};
}

const identityPart = value => String(value ?? '').toLowerCase().replace(/\s+/g, ' ').trim();

/* No authored IDs are introduced by this hardening pass. Instead, identity is
   the visible group occurrence + visible bet occurrence inside that group.
   Adding an unrelated line therefore does not retag existing bets, while two
   identically named bets can never overwrite one another in a Map. */
function assignOccurrenceKeys(model){
  const groupSeen = new Map();
  for(const group of model.groups){
    const groupName = identityPart(group.name);
    const groupOccurrence = (groupSeen.get(groupName) || 0) + 1;
    groupSeen.set(groupName, groupOccurrence);
    const betSeen = new Map();
    for(const bet of group.bets){
      const betName = identityPart(bet.name);
      const betOccurrence = (betSeen.get(betName) || 0) + 1;
      betSeen.set(betName, betOccurrence);
      bet.occurrenceKey = JSON.stringify([groupName, groupOccurrence, betName, betOccurrence]);
    }
  }
}
