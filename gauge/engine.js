/* Divergence stats, headlines, verdict, markdown summary. Pure. */
import {quantile} from '../assets/series.js';
import {resolveVerdict} from '../assets/verdict-core.js';
import {displayTitle} from './parse.js';

export const RATIO_DIVERGENT = 3;   // pooled spread ÷ median individual width
export const WIDTH_UNEVEN = 3;      // widest range ÷ narrowest: at this, one person is far less sure than another
export const SPLIT_GAP = 25;        // percentage points
export const AGREE_SPREAD = 20;     // percentage points

const pct = v => Math.round(v) + '%';
const mean = xs => xs.reduce((s, v) => s + v, 0) / xs.length;
const mdLiteral = value => String(value ?? '').replace(/([\\`*_[\]<>])/g, '\\$1');

/* One range for a group: the median low end to the median high end. Unlike the lowest low to the
   highest high, it does not widen just because more people answered. */
const pooledEnds = pairs => [0, 1].map(k => quantile(pairs.map(v => v[k]).sort((a, b) => a - b), 0.5));

export function rangeStats(answers){
  const n = answers.length;
  if(n === 0) return {kind: 'empty', n, headline: 'No responses yet.', discuss: false};
  const rows = answers.map(a => ({...a, mid: (a.low + a.high) / 2}))
    .sort((a, b) => a.mid - b.mid || a.low - b.low);
  const lows = rows.map(r => r.low), highs = rows.map(r => r.high);
  const pooled = {lo: Math.min(...lows), hi: Math.max(...highs)};   // everything anyone said: the chart's extent
  const middle = pooledEnds(answers.map(a => [a.low, a.high]));      // one range for the group
  const ovLo = Math.max(...lows), ovHi = Math.min(...highs);
  const overlap = ovLo <= ovHi ? {lo: ovLo, hi: ovHi} : null;
  if(n === 1) return {kind: 'single', n, rows, pooled, middle, overlap,
    headline: 'One response. Nothing to compare yet.', discuss: false};
  const widths = rows.map(r => r.high - r.low).sort((a, b) => a - b);
  const medianWidth = quantile(widths, 0.5);
  const ratio = medianWidth > 0 ? (pooled.hi - pooled.lo) / medianWidth : Infinity;
  const uneven = widths[n - 1] > 0 && widths[n - 1] >= WIDTH_UNEVEN * widths[0];
  let kind, headline;
  if(overlap && uneven){ kind = 'moderate'; headline = 'All ranges overlap, but some are much wider than others.'; }
  else if(overlap){ kind = 'agreement'; headline = 'All ranges overlap. The group agrees.'; }
  else if(ratio >= RATIO_DIVERGENT){ kind = 'divergent'; headline = 'The ranges differ by more than the width of a typical range.'; }
  else { kind = 'moderate'; headline = 'The ranges are close but do not all overlap.'; }
  return {kind, n, rows, pooled, middle, overlap, medianWidth, ratio, headline, discuss: kind !== 'agreement'};
}

export function probStats(answers){
  const n = answers.length;
  if(n === 0) return {kind: 'empty', n, headline: 'No responses yet.', discuss: false};
  const rows = [...answers].sort((a, b) => a.value - b.value);
  const values = rows.map(r => r.value);
  const median = quantile(values, 0.5);
  if(n === 1) return {kind: 'single', n, rows, median,
    headline: 'One response. Nothing to compare yet.', discuss: false};
  const spread = values[n - 1] - values[0];
  let gap = 0, gapAt = 0;
  for(let i = 1; i < n; i++){
    if(values[i] - values[i - 1] > gap){ gap = values[i] - values[i - 1]; gapAt = i; }
  }
  let kind, headline, camps = null;
  if(n >= 4 && gap >= SPLIT_GAP && gap >= spread / 2){
    kind = 'split';
    const lo = values.slice(0, gapAt), hi = values.slice(gapAt);
    camps = {lo: {n: lo.length, center: mean(lo)}, hi: {n: hi.length, center: mean(hi)}};
    const share = lo.length === hi.length ? ['half', 'half']
      : lo.length > hi.length ? ['most', 'a few'] : ['a few', 'most'];
    headline = 'The group splits: ' + share[0] + ' near ' + pct(camps.lo.center) +
      ', ' + share[1] + ' near ' + pct(camps.hi.center) + '.';
  } else if(spread <= AGREE_SPREAD){
    kind = 'agreement';
    headline = 'The group agrees. All responses are within ' + pct(spread) + ' of each other. Median ' + pct(median) + '.';
  } else {
    kind = 'spread';
    headline = 'Responses run from ' + pct(values[0]) + ' to ' + pct(values[n - 1]) + '. Median ' + pct(median) + '.';
  }
  return {kind, n, rows, median, spread, gap, camps, headline, discuss: kind !== 'agreement'};
}

/* Confidence auction: everyone splits 100 chips across the options. Read two ways —
   STATED = first-choice show of hands (each person's top pile is one vote; an exact
   top-pile tie abstains); CONVICTION = where the chips actually pile up. When they
   disagree, "the room says A but bets on B". A tie has no leader: `stated` or `conviction`
   is then -1, and the headline names the tie. */
const leaders = xs => { const top = Math.max(...xs); return top > 0 ? xs.flatMap((v, i) => top - v <= 1e-9 * top ? [i] : []) : []; };
export function chipsStats(answers, options){
  const n = answers.length;
  if(n === 0) return {kind: 'empty', n, headline: 'No responses yet.', discuss: false};
  const rows = answers.map(r => {
    const sum = r.alloc.reduce((s, v) => s + v, 0);
    const alloc = sum > 0 && sum !== 100 ? r.alloc.map(v => v * 100 / sum) : r.alloc;
    return {...r, alloc};
  });
  const perOption = options.map((option, j) => ({option, total: 0, votes: 0, allocs: rows.map(r => r.alloc[j])}));
  let abstentions = 0;
  for(const r of rows){
    r.alloc.forEach((v, j) => { perOption[j].total += v; });
    const top = Math.max(...r.alloc);
    const tops = r.alloc.filter(v => v === top).length;
    if(tops > 1) abstentions++;
    else perOption[r.alloc.indexOf(top)].votes++;
  }
  const grand = perOption.reduce((s, o) => s + o.total, 0) || 1;
  perOption.forEach(o => { o.share = o.total / grand * 100; });
  if(n === 1) return {kind: 'single', n, rows, perOption, abstentions,
    headline: 'One response. Nothing to compare yet.', discuss: false};
  const first = leaders(perOption.map(o => o.votes)), most = leaders(perOption.map(o => o.total));
  const stated = first.length === 1 ? first[0] : -1, conviction = most.length === 1 ? most[0] : -1;
  const tops = rows.map(r => Math.max(...r.alloc)).sort((x, y) => x - y);
  const hedging = quantile(tops, 0.5) < 50;
  const pct = v => Math.round(v) + '%';
  let kind, headline;
  /* headlines stay a concise quotable line — the panel below carries the numbers
     (votes, share, per-person dots), so repeating them here just overflows. */
  if(stated < 0 || conviction < 0){
    kind = 'tied';
    const tie = at => (at.length > 3 ? at.length + ' options' : andList(at.map(j => options[j]))) + ' tie';
    headline = first.length > 1 && first.join() === most.join() ? tie(first) + ' on first choices and on chips.'
      : (stated >= 0 ? options[stated] + ' has most first choices' : first.length ? tie(first) + ' on first choices' : 'Nobody has a single first choice') + '. ' +
        (conviction >= 0 ? options[conviction] + ' has most chips.' : tie(most) + ' on chips.');
  } else if(stated !== conviction){
    kind = 'divergent';
    headline = options[stated] + ' has most first choices. ' + options[conviction] + ' has most chips.';
  } else if(perOption[conviction].share < 40){
    kind = 'weak';
    headline = options[conviction] + ' leads on first choices and on chips, but has only ' +
      pct(perOption[conviction].share) + ' of the chips.';
  } else {
    kind = 'settled';
    headline = options[conviction] + ' leads on both: ' + perOption[stated].votes + ' of ' + n +
      ' first choices and ' + pct(perOption[conviction].share) + ' of the chips.';
  }
  if(hedging) headline += ' The median person put fewer than 50 chips on their top option.';
  return {kind, n, rows, perOption, stated, conviction, abstentions, hedging,
    headline, discuss: kind !== 'settled'};
}


/* ---- rank: an order, not a number ----
   Each answer is `ranks[i]` = the place (1 = first) a participant gave option i, a
   permutation of 1..k. Pooled order = ascending mean place; a tie on mean is settled by
   the head-to-head majority (wins counted inside the tied group, so a three-way cycle
   falls through to source order rather than depending on sort internals).
   W is Kendall's coefficient of concordance for complete rankings without ties:
   W = 12·S / (m²·(k³ − k)), S = Σ (place total − mean place total)². 0.7 is the
   conventional "strong agreement" reading of W in Delphi ranking studies
   (Schmidt 1997, "Managing Delphi surveys using nonparametric statistical techniques");
   it is a convention, not a significance test. */
export const RANK_ALIGNED_W = 0.7;
const RANK_FIRST_SHARE = 2 / 3;      // share of the room that must agree on first place
const RANK_PAIR_AGREE = 2 / 3;       // an adjacent pair is contested below this share

export const ordinal = n => {
  const t = n % 100, u = n % 10;
  return n + (t >= 11 && t <= 13 ? 'th' : u === 1 ? 'st' : u === 2 ? 'nd' : u === 3 ? 'rd' : 'th');
};
const andList = xs => xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1];

/* the pooled order as plain lines, one option per line: pastes straight into Rank's
   "Do two orders agree?" box */
export const orderLines = (s, camp = null) => (camp == null ? s.order : s.camps[camp].order).map(j => s.perOption[j].option).join('\n');

export function isRanking(v, k){
  if(!Array.isArray(v) || v.length !== k) return false;
  const seen = new Set();
  for(const x of v){
    if(!Number.isInteger(x) || x < 1 || x > k || seen.has(x)) return false;
    seen.add(x);
  }
  return true;
}

/* Kendall's W over complete rankings; null below two participants or two options */
export function kendallW(rankings, k){
  const m = rankings.length;
  if(m < 2 || k < 2) return null;
  const totals = Array.from({length: k}, (_, j) => rankings.reduce((s, r) => s + r[j], 0));
  const mid = m * (k + 1) / 2;
  const S = totals.reduce((s, t) => s + (t - mid) * (t - mid), 0);
  return 12 * S / (m * m * (k * k * k - k));
}

function rankOrder(rankings, k){
  const m = rankings.length;
  const totals = Array.from({length: k}, (_, j) => rankings.reduce((s, r) => s + r[j], 0));
  const beats = (a, b) => rankings.reduce((s, r) => s + (r[a] < r[b] ? 1 : 0), 0);
  const order = [];
  const idx = totals.map((_, j) => j).sort((a, b) => totals[a] - totals[b] || a - b);
  for(let i = 0; i < k;){
    let e = i;
    while(e < k && totals[idx[e]] === totals[idx[i]]) e++;
    const group = idx.slice(i, e);
    const wins = new Map(group.map(a => [a, group.reduce((s, b) => s + (a !== b && beats(a, b) > beats(b, a) ? 1 : 0), 0)]));
    group.sort((a, b) => wins.get(b) - wins.get(a) || a - b);
    order.push(...group);
    i = e;
  }
  return {order, totals, beats, m};
}


/* ---- two camps ----
   A room that is split down the middle has a low W and no agreed order, but it is not
   "no pattern": it is two groups who each agree with themselves. This DESCRIBES the
   answers given, it is not a significance test and it does not say the room is "really"
   two populations. Distance between two respondents = Kendall tau distance (the number of
   option pairs they order differently). Seeds are the most distant pair (ties: earliest in
   response order); everyone goes to the nearer seed (tie: the first camp); then each camp's
   pooled order is recomputed and everyone moves to the camp whose pooled order is nearer
   (tie: stay put), up to RANK_CAMP_PASSES times. Deterministic. */
export const RANK_CAMP_MIN_N = 5;          // below this a split is two or three people disagreeing
export const RANK_CAMP_MAX_ROOM_W = 0.5;   // the room as a whole must NOT already agree
export const RANK_CAMP_MIN_SIZE = 2;       // a camp of one is an outlier, not a camp
export const RANK_CAMP_MIN_W = 0.7;        // inside each camp: the same convention line as RANK_ALIGNED_W
const RANK_CAMP_PASSES = 5;

const tauDistance = (r, s) => {
  let d = 0;
  for(let a = 0; a < r.length; a++) for(let b = a + 1; b < r.length; b++)
    if((r[a] - r[b]) * (s[a] - s[b]) < 0) d++;
  return d;
};
const placesOf = order => { const p = []; order.forEach((opt, i) => { p[opt] = i + 1; }); return p; };

export function rankCamps(rankings, k){
  const m = rankings.length;
  if(m < RANK_CAMP_MIN_N) return null;
  let best = -1, si = 0, sj = 1;
  for(let i = 0; i < m; i++) for(let j = i + 1; j < m; j++){
    const d = tauDistance(rankings[i], rankings[j]);
    if(d > best){ best = d; si = i; sj = j; }
  }
  let side = rankings.map(r => tauDistance(r, rankings[sj]) < tauDistance(r, rankings[si]) ? 1 : 0);
  const orders = () => [0, 1].map(c => {
    const mine = rankings.filter((_, i) => side[i] === c);
    return mine.length ? rankOrder(mine, k).order : null;
  });
  for(let pass = 0; pass < RANK_CAMP_PASSES; pass++){
    const o = orders();
    if(!o[0] || !o[1]) return null;
    const pl = o.map(placesOf);
    const next = rankings.map((r, i) => {
      const d0 = tauDistance(r, pl[0]), d1 = tauDistance(r, pl[1]);
      return d1 < d0 ? 1 : d0 < d1 ? 0 : side[i];
    });
    if(next.every((c, i) => c === side[i])) break;
    side = next;
  }
  const camps = [0, 1].map(c => {
    const members = side.map((x, i) => x === c ? i : -1).filter(i => i >= 0);
    return {members, size: members.length};
  });
  if(camps.some(c => c.size < RANK_CAMP_MIN_SIZE)) return null;
  for(const c of camps){
    const mine = c.members.map(i => rankings[i]);
    c.w = kendallW(mine, k);
    if(c.w < RANK_CAMP_MIN_W) return null;
    const pooled = rankOrder(mine, k);
    c.order = pooled.order;
    c.totals = pooled.totals;
  }
  camps.sort((a, b) => b.size - a.size || a.members[0] - b.members[0]);
  return camps;
}

const WORDS = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const sizeWord = n => n < 10 ? WORDS[n] : String(n);
const capital = t => t[0].toUpperCase() + t.slice(1);

export function rankStats(answers, options){
  const n = answers.length, k = options.length;
  if(n === 0) return {kind: 'empty', n, headline: 'No responses yet.', discuss: false};
  const rows = answers.map(a => ({...a, ranks: a.ranks}));
  const rankings = rows.map(r => r.ranks);
  const {order, totals, beats} = rankOrder(rankings, k);
  const perOption = options.map((option, j) => {
    const counts = Array.from({length: k}, () => 0);
    for(const r of rankings) counts[r[j] - 1]++;
    return {option, index: j, total: totals[j], mean: totals[j] / n, counts, first: counts[0]};
  });
  const names = idxs => idxs.map(j => options[j]);
  const base = {n, rows, perOption, order, W: null, firstShare: null, contested: [], brackets: [], camps: [], levelTop: [order[0]], levelBottom: [order[k - 1]]};
  const orderText = r => names(r.map((_, i) => r.indexOf(i + 1))).join(', ');   // option labels by place
  if(n === 1) return {...base, kind: 'single', discuss: false,
    headline: 'One response. The order is ' + names(order).join(', then ') + '.'};
  if(n === 2){
    const same = rankings[0].every((v, j) => v === rankings[1][j]);
    return {...base, kind: 'few', discuss: !same,
      headline: same ? 'Both responses give the same order: ' + names(order).join(', then ') + '.'
        : 'The two orders differ. Response 1: ' + orderText(rankings[0]) + '. Response 2: ' + orderText(rankings[1]) + '.'};
  }
  const W = kendallW(rankings, k);
  const head = order[0];
  const firstShare = perOption[head].first / n;
  /* "level" = the same mean place. The head-to-head still orders them (and a cycle
     falls to source order), but a headline must not crown one of them first/last */
  const level = (a, b) => totals[a] === totals[b];
  const levelTop = [head];
  for(let i = 1; i < k && level(head, order[i]); i++) levelTop.push(order[i]);
  const tail = order[k - 1], levelBottom = [tail];
  for(let i = k - 2; i >= 0 && level(tail, order[i]); i--) levelBottom.unshift(order[i]);
  const contested = [];
  for(let i = 0; i + 1 < k; i++){
    const a = order[i], b = order[i + 1];
    const agree = beats(a, b), against = beats(b, a);
    if(agree < RANK_PAIR_AGREE * n) contested.push({at: i, a, b, agree, against});
  }
  const tag = g => g.length > 1 ? andList(names(g)) + ' (tied)' : options[g[0]];
  /* A bracket says "these two neighbours are split". Where more than two neighbours are
     split the order as a whole is not agreed, and the headline says so instead. */
  const brackets = contested.length > 2 ? [] : contested;
  const camps = W < RANK_CAMP_MAX_ROOM_W ? rankCamps(rankings, k) : null;
  let kind, headline;
  if(camps){
    kind = 'camps';
    /* each camp's own top two; a tie at its top, or a tie across the second place, is
       said as it is rather than crowned */
    const top = c => {
      const tied = [c.order[0]];
      for(let i = 1; i < k && c.totals[c.order[i]] === c.totals[c.order[0]]; i++) tied.push(c.order[i]);
      if(tied.length > 1) return andList(names(tied)) + ' (tied)';
      if(k >= 3 && c.totals[c.order[1]] === c.totals[c.order[2]]) return options[c.order[0]];
      return k < 2 ? options[c.order[0]] : options[c.order[0]] + ' and ' + options[c.order[1]];
    };
    const [a, b] = camps;
    headline = 'The group splits ' + a.size + ' to ' + b.size + '. ' + capital(sizeWord(a.size)) + ' put ' + top(a) +
      ' first. ' + capital(sizeWord(b.size)) + ' put ' + top(b) + ' first.';
  } else if(W >= RANK_ALIGNED_W){
    kind = 'aligned';
    headline = 'Strong agreement on the order: ' + tag(levelTop) + ' first, ' + tag(levelBottom) + ' last.';
  } else if(firstShare >= RANK_FIRST_SHARE && levelTop.length === 1){
    kind = 'firstonly';
    headline = 'The group agrees on ' + options[head] + ' first. The order after that is not agreed.';
  } else {
    kind = 'open';
    headline = levelTop.length > 1
      ? 'No agreed order: ' + andList(names(levelTop)) + ' are level at the top.'
      : 'No agreed order: ' + options[head] + ' leads with ' + perOption[head].first + ' of ' + n + ' first places.';
  }
  const campOut = (camps || []).map(c => ({size: c.size, order: c.order, w: c.w, members: c.members}));
  return {...base, kind, W, firstShare, contested, brackets, camps: campOut, levelTop, levelBottom, headline, discuss: kind !== 'aligned'};
}

export function sessionStats(model, responses){
  return model.questions.map((q, i) => {
    const answers = [];
    for(const r of responses){
      const v = r.values[i];
      if(v == null) continue;
      if(q.type === 'range' && Array.isArray(v)) answers.push({low: v[0], high: v[1], name: r.name});
      else if(q.type === 'prob' && typeof v === 'number') answers.push({value: v, name: r.name});
      else if(q.type === 'chips' && Array.isArray(v) && v.length === q.options.length) answers.push({alloc: v, name: r.name});
      else if(q.type === 'rank' && isRanking(v, q.options.length)) answers.push({ranks: v, name: r.name});
    }
    const s = q.type === 'range' ? rangeStats(answers)
      : q.type === 'rank' ? rankStats(answers, q.options)
      : q.type === 'chips' ? chipsStats(answers, q.options)
      : probStats(answers);
    return {...s, question: q};
  });
}

/* The session verdict as {line, fig}: `fig` is the ONE load-bearing run the Swiss
   6b block inks in brand red, and always appears verbatim in `line`. Two branches
   have no number to quote, so the claim itself is the figure. `verdict()` stays
   the plain string — markdown, the exported SVG and every existing caller read it. */
export function verdictOf(stats){
  const scored = stats.map((s, i) => ({s, i})).filter(x => x.s.kind !== 'empty' && x.s.kind !== 'single');
  if(scored.length < 2) return {line: '', fig: ''};
  const discuss = scored.filter(x => x.s.discuss);
  if(!discuss.length) return {line: 'Broad agreement on all ' + scored.length + ' questions.',
    fig: 'all ' + scored.length + ' questions'};
  if(discuss.length === scored.length) return {
    line: 'No consensus on any question. Discuss every question.', fig: 'No consensus'};
  const refs = discuss.map(x => '#' + (x.i + 1));
  const list = refs.length === 1 ? refs[0] : refs.slice(0, -1).join(', ') + ' and ' + refs[refs.length - 1];
  const fig = (scored.length - discuss.length) + ' of ' + scored.length;
  return {line: 'Broad agreement on ' + fig + ' questions. Discuss ' + list + '.', fig};
}
export function verdict(stats){ return verdictOf(stats).line; }

/* Console copy that depends on a count. A session of only rankings gathers orders, not
   estimates, so the counter says "responses"; any probability or range question keeps
   "estimates". */
export const countNoun = (model, n) => (model.questions.some(q => q.type === 'prob' || q.type === 'range') ? 'estimate' : 'response') + (n === 1 ? '' : 's');
export const discussionLine = n => n + ' question' + (n === 1 ? ' needs' : 's need') + ' discussion';
export const receiptTitle = n => 'Text summary · ' + n + ' question' + (n === 1 ? '' : 's');

/* Facilitator response-counter copy. Pure so it can be unit-tested; the console
   just prints the string. In round 2 the denominator is the whole final room
   (finalCount = union of both rounds), never the round-1 count — a newcomer who
   skipped round 1 must never read as "2 of 1". */
export function countLabel(round, data){
  if(round === 2){
    const revised = data.count2 || 0;
    if(revised === 0) return 'Round 2 is open. No revised responses yet.';
    const total = data.finalCount != null ? data.finalCount : Math.max(data.count || 0, revised);
    const carried = Math.max(0, total - revised);
    const head = revised + ' of ' + total + ' revised.';
    return carried === 0 ? head + ' Everyone has revised.'
      : head + ' The other ' + carried + (carried === 1 ? ' keeps' : ' keep') + ' the round 1 response.';
  }
  const n = data.count || 0;
  if(n === 0) return 'No responses yet.';
  return n + (n === 1 ? ' person has' : ' people have') + ' responded';
}

/* ---- Delphi round 2 (pure) ---- */

/* Classic Delphi carry-forward: a participant's final answer is their round-2
   value where given, else their round-1 value. Identity = server-issued `who`. */
export function mergeFinal(r1, r2){
  const map = new Map();
  for(const e of r1) map.set(e.who, {who: e.who, ...(e.name ? {name: e.name} : {}), values: [...e.values]});
  for(const e of r2){
    const prev = map.get(e.who);
    if(!prev){
      map.set(e.who, {who: e.who, ...(e.name ? {name: e.name} : {}), values: [...e.values]});
      continue;
    }
    e.values.forEach((v, i) => { if(v != null) prev.values[i] = v; });
    if(e.name) prev.name = e.name;
  }
  return [...map.values()];
}

const NARROWED = 25, WIDENED = -10;   // convergence % thresholds for the headline


/* Rank in Delphi: the disagreement is 1 − W, so "narrowed" reads exactly as it does for
   spreads: how much of the round-1 disagreement the second round removed. Chips are
   excluded because a chip split has no pooled value to compare (everyone's budget is
   their own conviction scale); a ranking is on one shared scale, so W is comparable. */
function rankDelphi(q, i, a1, af, n2){
  const valid = vs => vs.filter(v => isRanking(v, q.options.length));
  const r1 = valid(a1), rf = valid(af), n = rf.length;
  const out = {question: q, n, n2, spread1: 0, spread2: 0, convergencePct: 0, W1: null, W2: null};
  if(n === 0) return {...out, headline: 'No responses in either round.'};
  if(n === 1) return {...out, headline: 'One response. Nothing to compare.'};
  const stat = rankStats(rf.map(ranks => ({ranks})), q.options);
  const pooledText = 'Pooled order ' + stat.order.map(j => q.options[j]).join(', ');
  if(n < 3 || r1.length < 3){
    const W2 = n >= 3 ? stat.W : null;
    return {...out, W2, pooledText, headline: n < 3
      ? 'Fewer than 3 responses. ' + pooledText + '. Agreement is not measured.'
      : 'Round 1 had fewer than 3 responses, so the rounds cannot be compared. ' + pooledText +
        '. Agreement W ' + W2.toFixed(2) + '.'};
  }
  const W1 = kendallW(r1, q.options.length), W2 = stat.W;
  const spread1 = 1 - W1, spread2 = 1 - W2;
  const convergencePct = spread1 > 1e-9 ? (1 - spread2 / spread1) * 100 : 0;
  const w = 'Agreement W ' + W1.toFixed(2) + ' to ' + W2.toFixed(2);
  let headline;
  if(spread1 <= 1e-9 && spread2 > 1e-9) headline = 'Agreement fell after discussion. W 1.00 to ' + W2.toFixed(2) + '. ' + pooledText + '.';
  else if(spread1 <= 1e-9) headline = 'The group agreed on the order in round 1 and still agrees. ' + pooledText + '.';
  else if(convergencePct >= NARROWED) headline = 'Round 2 narrowed the disagreement by ' + Math.round(convergencePct) + '%. ' + w + '. ' + pooledText + '.';
  else if(convergencePct <= WIDENED) headline = 'Agreement fell after discussion. ' + w.replace('Agreement ', '') + '. ' + pooledText + '.';
  else headline = 'Round 2 changed little. The group still disagrees. ' + w + '. ' + pooledText + '.';
  return {...out, spread1, spread2, convergencePct, W1, W2, pooledText, headline};
}

export function delphiStats(model, r1, r2){
  const fin = mergeFinal(r1, r2);
  return model.questions.map((q, i) => {
    const pick = entries => entries.map(e => e.values[i]).filter(v => v != null);
    if(q.type === 'chips') return {question: q, n: pick(fin).length, n2: pick(r2).length,
      excluded: true, convergencePct: 0, headline: 'Chips cannot be pooled. Compare the two reveals.'};
    if(q.type === 'rank') return rankDelphi(q, i, pick(r1), pick(fin), pick(r2).length);
    const a1 = pick(r1), af = pick(fin);
    const n = af.length;
    let spread1 = 0, spread2 = 0, pooled = null, pooledRange = null, pooledMid = null;
    if(q.type === 'prob'){
      const spreadOf = vs => vs.length > 1 ? Math.max(...vs) - Math.min(...vs) : 0;
      spread1 = spreadOf(a1);
      spread2 = spreadOf(af);
      if(n) pooled = quantile([...af].sort((a, b) => a - b), 0.5);
    } else {
      const spreadOf = vs => vs.length ? Math.max(...vs.map(v => v[1])) - Math.min(...vs.map(v => v[0])) : 0;
      spread1 = spreadOf(a1);
      spread2 = spreadOf(af);
      if(n){
        const med = xs => quantile([...xs].sort((a, b) => a - b), 0.5);
        pooledRange = pooledEnds(af);
        pooledMid = med(af.map(v => (v[0] + v[1]) / 2));
      }
    }
    const convergencePct = spread1 > 0 ? (1 - spread2 / spread1) * 100 : 0;
    const u = q.unit ? ' ' + q.unit : '';
    const pooledText = q.type === 'prob'
      ? (pooled === null ? '' : 'Pooled median ' + Math.round(pooled) + '%')
      : (pooledRange === null ? '' : 'Pooled range ' + fmtN(pooledRange[0]) + '–' + fmtN(pooledRange[1]) + u);
    let headline;
    if(n === 0) headline = 'No responses in either round.';
    else if(n === 1) headline = 'One response. Nothing to compare.';
    else if(spread1 === 0 && spread2 > 0)
      headline = 'The spread widened after discussion.' + (pooledText ? ' ' + pooledText + '.' : '');
    else if(spread1 === 0)
      headline = 'The group agreed in round 1 and still agrees.' + (pooledText ? ' ' + pooledText + '.' : '');
    else if(convergencePct >= NARROWED)
      headline = 'Round 2 narrowed the spread by ' + Math.round(convergencePct) + '%.' + (pooledText ? ' ' + pooledText + '.' : '');
    else if(convergencePct <= WIDENED)
      headline = 'The spread widened after discussion.' + (pooledText ? ' ' + pooledText + '.' : '');
    else
      headline = 'Round 2 changed little. The group still disagrees.' + (pooledText ? ' ' + pooledText + '.' : '');
    return {question: q, n, n2: pick(r2).length, spread1, spread2, convergencePct,
      pooled, pooledRange, pooledMid, pooledText, headline};
  });
}

const fmtN = v => Number.isFinite(Math.round(v * 10) / 10) ? Math.round(v * 10) / 10 : v;

export function delphiVerdictOf(dstats){
  const active = dstats.filter(d => d.n > 0 && d.spread1 > 0 && !d.excluded);
  /* agreed exactly in round 1, so its change has no percentage */
  const parted = dstats.filter(d => d.n > 1 && d.spread1 <= 1e-9 && d.spread2 > 1e-9).length;
  if(!active.length) return parted ? {line: 'Round 2 widened the spreads.', fig: 'widened'} : {line: '', fig: ''};
  const but = !parted ? '' : (parted === 1 ? ' One question that agreed in round 1 no longer does.' : ' ' + parted + ' questions that agreed in round 1 no longer do.');
  const meanConv = active.reduce((a, d) => a + d.convergencePct, 0) / active.length;
  if(meanConv >= NARROWED){
    const fig = Math.round(meanConv) + '%';
    return {line: parted ? 'Where round 1 disagreed, the spreads narrowed by ' + fig + ' on average.' + but
      : 'Round 2 converged. The spreads narrowed by ' + fig + ' on average.', fig};
  }
  if(meanConv <= WIDENED) return {
    line: 'Round 2 widened the spreads.' + but, fig: 'widened'};
  return {line: 'Round 2 changed little. The disagreement remains.' + but,
    fig: 'changed little'};
}
export function delphiVerdict(dstats){ return delphiVerdictOf(dstats).line; }

export function markdownSummary(model, stats, delphi){
  const out = ['# ' + mdLiteral(displayTitle(model)), ''];
  /* `verdict:` reaches the markdown too — this one summary feeds THREE separate
     copy-as-markdown buttons (composer, participant, facilitator Delphi), so a
     bypass here leaks the tool's line into every doc the room pastes it into. */
  const v = resolveVerdict(model.verdict, {line: verdict(stats), fig: ''}).line;
  if(v) out.push('**' + v + '**', '');
  stats.forEach((s, i) => {
    const q = s.question;
    out.push('## ' + (i + 1) + '. ' + mdLiteral(q.text), '', mdLiteral(s.headline), '');
    if(s.kind === 'empty' || s.kind === 'single'){ out.push('- ' + s.n + ' response(s)', ''); return; }
    if(q.type === 'prob'){
      out.push('- ' + s.n + ' responses · median ' + pct(s.median) +
        ' · spread ' + pct(s.rows[0].value) + '–' + pct(s.rows[s.n - 1].value));
      if(s.camps) out.push('- clusters: ' + s.camps.lo.n + ' near ' + pct(s.camps.lo.center) +
        ', ' + s.camps.hi.n + ' near ' + pct(s.camps.hi.center));
    } else if(q.type === 'rank'){
      out.push('- ' + s.n + ' responses' + (s.W == null ? '' : ' · agreement W ' + s.W.toFixed(2) + ' (0 = none, 1 = identical orders)'), '');
      out.push('| Option | Mean place | First places | Places given |', '| --- | --- | --- | --- |');
      for(const j of s.order){
        const o = s.perOption[j];
        out.push('| ' + mdLiteral(o.option) + ' | ' + o.mean.toFixed(1) + ' | ' + o.first + ' of ' + s.n + ' | ' + o.counts.join(', ') + ' |');
      }
      out.push('', 'Places given counts the people who put the option 1st, 2nd and so on.');
      if(s.camps.length){
        out.push('');
        for(const c of s.camps) out.push('- ' + c.size + ' people: ' + c.order.map(j => mdLiteral(s.perOption[j].option)).join(', '));
      } else if(s.brackets.length) out.push('');
      for(const c of s.brackets)
        out.push('- split between ' + mdLiteral(s.perOption[c.a].option) + ' and ' + mdLiteral(s.perOption[c.b].option) + ': ' + c.agree + '–' + c.against);
    } else if(q.type === 'chips'){
      for(const o of s.perOption)
        out.push('- ' + mdLiteral(o.option) + ': ' + Math.round(o.share) + '% of chips · ' +
          o.votes + ' first choice' + (o.votes === 1 ? '' : 's'));
      if(s.abstentions) out.push('- ' + s.abstentions + ' gave equal chips to their top options');
    } else {
      const u = q.unit ? ' ' + mdLiteral(q.unit) : '';
      out.push('- ' + s.n + ' responses · pooled ' + s.pooled.lo + '–' + s.pooled.hi + u +
        ' · median range width ' + s.medianWidth + u);
      out.push(s.overlap ? '- overlap of all ranges: ' + s.overlap.lo + '–' + s.overlap.hi + u
        : '- no value is inside every range');
    }
    out.push('');
  });
  if(delphi){
    out.push('## Round 2 (Delphi)', '');
    /* the tool's Delphi line only when the author hasn't spoken: an authored
       verdict: already leads this doc (doubling it re-attributes the author's
       words), and off means off everywhere — the same resolveVerdict contract
       as the session line above */
    const dv = model.verdict == null ? delphiVerdict(delphi) : '';
    if(dv) out.push('**' + dv + '**', '');
    delphi.forEach((d, i) => {
      out.push('- **' + (i + 1) + '. ' + mdLiteral(d.question.text) + '**: ' + mdLiteral(d.headline) +
        (d.n2 < d.n ? ' (' + (d.n - d.n2) + ' of ' + d.n + ' carried forward from round 1)' : ''));
    });
    out.push('');
  }
  return out.join('\n').trim() + '\n';
}

export function sampleMarkdownSummary(model, stats){
  const lines = markdownSummary(model, stats).trimEnd().split('\n');
  lines.splice(1, 0, '', '_Sample data: 8 example respondents with a fixed seed. Not participant data._');
  return lines.join('\n') + '\n';
}
