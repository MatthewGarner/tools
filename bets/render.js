/* Pure model + sim → Allocation Field. Wide is a shared exposure ledger;
   narrow is a menu-first register. Compare data is precomputed in app.js. */
import {averageStake} from '../assets/averages.js';
import {esc, tint, editTarget, btnAttrs} from '../assets/svg.js';
import {SANS, SERIF, MONO_FONT, FIG, txt, useFace} from './face.js';
import {paintCtx} from './paint.js';
import {betKey, comparisonHeadline, sameUnit} from './diff.js';
import {heading, outcomeSection, factsLine, mc} from './outcome.js';
import {boardPlan, conditionReadings, measuredLines} from './layout.js';
import {NSIM_TEXT, averageText, evv, amount, lossText, p50Alt, rangeText, oddsText, stakeOf, payoffOf, stakeRaw, payoffRaw, oddsOf, auditText} from './format.js';

const WIDE = 1240, SNUG = 1152;
/* the ledger's width in a pane: a pane a little short of 1240 gets a board that fits it, any other the whole one (a small pane pans) */
export const boardWidth = room => room >= SNUG && room < WIDE ? Math.floor(room) : WIDE;
const r2 = n => Math.round(n * 100) / 100;
const recOf = (sim, b) => sim.bets.get(b.srcLine) || {ev: {p10: 0, p50: 0, p90: 0}, audits: [], scoreable: false};
const lossAlt = pf => lossText(pf) + ' lose money, ' + p50Alt(pf) + (averageText(pf) ? ', ' + averageText(pf).toLowerCase() : '');
const menuFacts = b => ' data-name-raw="' + esc(b.name) + '" data-stake-raw="' + esc(stakeRaw(b)) +
  '" data-odds-raw="' + esc(oddsOf(b)) + '" data-payoff-raw="' + esc(payoffRaw(b)) + '"';

export function renderBoard(model, sim, ctx = {}){
  ctx = paintCtx(model, ctx);
  ctx = useFace(ctx, model);
  return (ctx.compact || !!ctx.width && ctx.width < 520) ? renderNarrow(model, sim, ctx) : renderWide(model, sim, ctx);
}

/* shared inputs both layouts need */
function prep(model, sim){
  const flat = [];
  for(const g of model.groups) for(const b of g.bets) flat.push(b);
  const scoreable = flat.filter(b => recOf(sim, b).scoreable !== false);
  const flagged = scoreable.filter(b => recOf(sim, b).audits.length).length;
  const totalStake = scoreable.reduce((t, b) => t + averageStake(b), 0);
  let elo = 0, ehi = 1;
  for(const b of scoreable){ if(recOf(sim, b).pending) continue; const e = recOf(sim, b).ev; elo = Math.min(elo, e.p10); ehi = Math.max(ehi, e.p90); }
  const epad = (ehi - elo) * 0.05 || 1;
  return {flat, scoreable, flagged, totalStake, elo: elo - epad, ehi: ehi + epad, pf: sim.portfolio, conc: sim.concentration};
}

/* killed bets grouped by the lane they lived in at snapshot time (case-
   insensitive on the group name) — so a ghost row lands "in its lane" when
   that lane still exists, and callers can still find the leftovers whose
   whole lane is gone (a group renamed or deleted entirely) to render as a
   trailing ghost lane rather than silently dropping them. */
function killedByGroup(compare){
  const map = new Map();
  if(!compare) return map;
  for(const b of compare.killed){
    const gname = (b.group || '').trim();
    const k = gname.toLowerCase();
    if(!map.has(k)) map.set(k, {name: gname, bets: []});
    map.get(k).bets.push(b);
  }
  return map;
}

/* Audits remain urgent through wording and one semantic colour—not badges. */
function stampRow(parts, audits, xRight, cy, c, size = 12){
  audits.forEach((audit, i) => parts.push(mc(txt(xRight, cy + i * 16, auditText(audit), size, c.err,
    {weight: 600, anchor: 'end'}))));
}

/* compare markers (NEW/KILLED): a small tinted, ruled tag — quieter than the
   rotated audit stamp (those shame a bet; these just report the diff).
   x is an edge; anchor 'start' reads left-to-right from it (used right after
   a name), 'end' reads right-to-left (used where audit stamps live). */
function pill(x, y, label, color, anchor = 'start'){
  const w = label.length * 6.0 + 16;
  const left = anchor === 'end' ? x - w : x;
  return '<rect x="' + r2(left) + '" y="' + r2(y - 10) + '" width="' + r2(w) + '" height="15" rx="0" fill="' +
    color + '" fill-opacity="0.1" stroke="' + color + '" stroke-width="1"/>' +
    txt(left + w / 2, y + 3.5, label, 12, color, {weight: 700, anchor: 'middle', tracking: '0.05em'});
}

/* ---------------- WIDE: the ledger ---------------- */
function renderWide(model, sim, ctx){
  const c = ctx.colors, measure = ctx.measure || ((s) => String(s).length * 7);
  const compare = ctx.compare || null, edit = !!ctx.edit;
  const {flat, flagged, totalStake, elo, ehi, pf, conc} = prep(model, sim);
  const conditions = conditionReadings(sim, ctx.conditionNames);
  conditions.pending = !!sim.pendingAll;
  const plan = boardPlan(model, sim, {measure});
  /* Name, quote, exposure and audit annotation each own a non-overlapping
     region. Long names wrap inside nameEnd; the shared range is the visual
     anchor, not a miniature chart inside every row. */
  const C = {left: 32, id: 32, name: 74, nameEnd: 322,
    stake: 410, odds: 500, payoff: 596,
    p10: 690, p50: 764, p90: 838, bar0: 866, bar1: 1030,
    audit1: 1208, right: 1208};
  /* a snugger board gives up its side margins first (32 down to 16), then some of the range column; words keep their size */
  const W = boardWidth(ctx.room), side = Math.min(16, Math.floor((WIDE - W) / 2)), squeeze = WIDE - W - 2 * side;
  for(const k in C) C[k] -= side + (C[k] >= 1000 ? squeeze : 0);
  const ex = v => C.bar0 + (v - elo) / (ehi - elo || 1) * (C.bar1 - C.bar0);
  const parts = [], body = [];

  const lead = heading({model, conditions, concentration: conc, facts: factsLine({totalStake, flagged, unit: model.unit}), x: C.left, width: C.right - C.left,
    top: 36, c, measure, titleSize: 20, size: 42});
  parts.push(lead.svg);
  let y = lead.y;
  if(compare){
    for(const line of measuredLines(comparisonHeadline(compare, model), '600 13px ' + SANS, 820, measure)){
      parts.push(txt(C.left, y + 6, line, 13, c.accentInk, {weight: 600})); y += 18;
    }
  }
  const outcome = outcomeSection({conditions, x0: C.left, x1: C.right, y: y + 4, c, measure, previous: sameUnit(compare, model) && compare?.prevSim?.portfolio});
  parts.push(outcome.svg);

  // column heads
  const colHeadY = outcome.y + 34;
  for(const [s, x, a] of [['Bet', C.left, 'start'], ['Stake', C.stake, 'end'], ['Odds', C.odds, 'end'],
    ['Payoff', C.payoff, 'end'], ['EV P10', C.p10, 'end'], ['EV P50', C.p50, 'end'], ['EV P90', C.p90, 'end'],
    ['P10 to P90', C.bar0, 'start'], ['Audit note', C.audit1 - (edit ? 30 : 0), 'end']])
    body.push(txt(x, colHeadY, s, 12, c.muted, {weight: 600, anchor: a}));
  body.push('<line x1="' + C.left + '" y1="' + (colHeadY + 10) + '" x2="' + C.right + '" y2="' + (colHeadY + 10) + '" stroke="' + c.ink + '" stroke-opacity="0.8"/>');

  const killedMap = killedByGroup(compare), usedKilledKeys = new Set();
  /* a ghost row for a killed bet: same column rhythm as a live row so it
     scans in place, but muted/dashed/struck and un-editable — its srcLine
     points into the SNAPSHOT source, not this editor, so no edit hooks. */
  function pushGhostRow(b){
    const lines = measuredLines(b.name, '600 13px ' + SANS, C.nameEnd - C.name, measure);
    const rowH = Math.max(42, 16 + lines.length * 16);
    body.push('<rect x="' + C.left + '" y="' + y + '" width="' + (C.right - C.left) + '" height="' + rowH +
      '" fill="' + c.muted + '" fill-opacity="0.035" stroke="' + c.border + '" stroke-width="1" stroke-dasharray="4 3"/>');
    lines.forEach((line, i) => body.push(txt(C.name, y + 20 + i * 16, line, 13, c.muted, {weight: 600, strike: true})));
    body.push(txt(C.stake, y + 22, stakeOf(b), 12, c.muted, {mono: true, anchor: 'end'}));
    body.push(txt(C.odds, y + 22, oddsOf(b), 12, c.muted, {mono: true, anchor: 'end'}));
    body.push(txt(C.payoff, y + 22, payoffOf(b), 12, c.muted, {mono: true, anchor: 'end'}));
    body.push(pill(C.audit1 - 8, y + 18, 'KILLED', c.muted, 'end'));
    y += rowH;
    body.push('<line x1="' + C.left + '" y1="' + y + '" x2="' + C.right + '" y2="' + y + '" stroke="' + c.border + '" stroke-width="0.75" stroke-dasharray="2 2"/>');
  }

  y = colHeadY + 14;
  for(const g of model.groups){
    /* a long group heading wraps before the stake column and pushes the rows down */
    const headLines = measuredLines(g.name, '650 14px ' + SANS, C.nameEnd - C.left, measure);
    headLines.forEach((ln, i) => body.push(txt(C.left, y + 20 + i * 17, ln, 14, c.accentInk, {weight: 650})));
    if(plan.mode === 'board') body.push(txt(C.stake, y + 20, amount(g.bets.reduce((t, b) => t + averageStake(b), 0)), 12, c.muted, {mono: true, anchor: 'end'}));
    y += 30 + (headLines.length - 1) * 17;
    for(const b of g.bets){
      const rec = recOf(sim, b), e = rec.ev;
      const row = plan.byLine.get(b.srcLine);
      const bk = compare && betKey(b);
      const isNew = !!(compare && compare.newKeys.has(bk));
      const mvRaw = compare && compare.movedFields.get(bk);
      const mv = mvRaw && Object.keys(mvRaw).length ? mvRaw : null;
      const rowH = Math.max(row.height, mv ? 58 : 0);
      /* the row's own hit rect paints FIRST (behind the stake/odds/payoff/kill
         sub-targets that follow) so a click on one of THOSE still lands on
         its own data-edit target — this rect only catches the gaps. Painting
         it last (topmost) would swallow every click in the row, including
         ones meant for the smaller cells (roadmap's cardmenu row is the
         proven precedent for this ordering). */
      body.push('<g data-row="bet" data-field-item="' + row.id + '" data-id="' + row.id + '">');
      body.push(txt(C.id, y + row.nameTop, row.id, 12, c.muted, {mono: true}));
      const nameY = y + row.nameTop;
      const nameTxt = row.nameLines.map((line, i) => txt(C.name, nameY + i * 16, line, 13, c.ink, {weight: 600})).join('');
      if(edit) body.push(editTarget(nameTxt,
        {x: C.name - 6, y: y + (plan.mode === 'ledger' ? 17 : 5), w: C.nameEnd - C.name + 8,
          h: Math.max(28, row.nameLines.length * 16 + 8), bg: c.bg},
        {kind: 'name', line: b.srcLine, raw: b.name, label: 'Rename: ' + b.name}));
      else body.push(nameTxt);
      if(isNew){
        // hug the first name line's end (mirrors the narrow card), clamped so a short
        // name doesn't strand the pill and a wrapped long name doesn't collide with it
        const nameW = measure(row.nameLines[0], '600 13px ' + SANS);
        body.push(pill(Math.min(C.name + nameW + 8, C.nameEnd - 40), y + 14, 'NEW', c.accentInk));
      }
      cell(body, C.stake, y + 4, stakeOf(b), e, c, {kind: 'stake', line: b.srcLine, raw: stakeRaw(b)}, mv && mv.stake ? c.accentInk : null, edit);
      cell(body, C.odds, y + 4, oddsOf(b), e, c, {kind: 'odds', line: b.srcLine, raw: oddsOf(b)}, mv && mv.odds ? c.accentInk : null, edit);
      cell(body, C.payoff, y + 4, payoffOf(b), e, c, {kind: 'payoff', line: b.srcLine, raw: payoffRaw(b)}, mv && mv.payoff ? c.accentInk : null, edit);
      if(rec.scoreable === false){
        body.push(txt(C.p50, y + 23, 'Not scored', 12, c.err, {mono: true, anchor: 'end', weight: 700}));
        body.push(txt((C.bar0 + C.bar1) / 2, y + 23, 'Correct invalid or missing terms', 12, c.muted, {anchor: 'middle'}));
      } else if(rec.pending){
        for(const x of [C.p10, C.p50, C.p90]) body.push(mc(txt(x, y + 23, '…', 12, c.muted, {mono: true, anchor: 'end'})));
      } else {
      body.push(mc(txt(C.p10, y + 23, evv(e, e.p10), 12, e.p10 < 0 ? c.err : c.muted, {mono: true, anchor: 'end'})));
      body.push(mc(txt(C.p50, y + 23, evv(e, e.p50), 12, e.p50 < 0 ? c.err : c.ink, {mono: true, anchor: 'end', weight: 700})));
      body.push(mc(txt(C.p90, y + 23, evv(e, e.p90), 12, e.p90 < 0 ? c.err : c.muted, {mono: true, anchor: 'end'})));
      // one shared exposure scale: P10–P90 is a rule, P50 its precise notch
      const neg = e.p50 < 0;
      body.push('<line x1="' + C.bar0 + '" y1="' + (y + 18.5) + '" x2="' + C.bar1 + '" y2="' + (y + 18.5) + '" stroke="' + c.border + '" stroke-width="1"/>');
      body.push('<line data-exposure-range="" data-mc="" x1="' + r2(ex(e.p10)) + '" y1="' + (y + 18.5) + '" x2="' + r2(ex(e.p90)) + '" y2="' + (y + 18.5) + '" stroke="' + (neg ? c.err : c.accent) + '" stroke-width="4" stroke-opacity="0.7"/>');
      body.push('<line x1="' + r2(ex(0)) + '" y1="' + (y + 12) + '" x2="' + r2(ex(0)) + '" y2="' + (y + 25) + '" stroke="' + c.muted + '" stroke-width="1" stroke-dasharray="2 2"/>');
      body.push('<line data-exposure-median="" data-mc="" x1="' + r2(ex(e.p50)) + '" y1="' + (y + 12) + '" x2="' + r2(ex(e.p50)) + '" y2="' + (y + 25) + '" stroke="' + c.ink + '" stroke-width="1.5"/>');
      }
      // sub-line: kill "fold if" on the left (editable), moved values on the right
      if(b.kill){
        const killY = nameY + row.nameLines.length * 16 + 5;
        const inner = row.killLines.map((line, i) => txt(C.name, killY + i * 14, line, 12, c.muted)).join('');
        if(edit) body.push(editTarget(inner, {x: C.name - 4, y: r2(killY - 12), w: C.nameEnd - C.name + 6,
          h: row.killLines.length * 14 + 7, bg: c.bg},
          {kind: 'kill', line: b.kill.srcLine, raw: b.kill.text + (b.kill.by ? ' by ' + b.kill.by : '')}));
        else body.push(inner);
      }
      if(mv){
        const wy = y + 43;
        if(mv.stake) body.push(txt(C.stake, wy, 'was ' + rangeText(mv.stake), 12, c.muted, {mono: true, anchor: 'end'}));
        if(mv.odds) body.push(txt(C.odds, wy, 'was ' + oddsText(mv.odds), 12, c.muted, {mono: true, anchor: 'end'}));
        if(mv.payoff) body.push(txt(C.payoff, wy, 'was ' + rangeText(mv.payoff), 12, c.muted, {mono: true, anchor: 'end'}));
      }
      if(rec.scoreable !== false) stampRow(body, rec.audits, C.audit1 - (edit ? 30 : 0), y + 23, c);   // clear of the row's ⋯
      if(edit) body.push('<g data-edit="cardmenu" data-line="' + b.srcLine + '" data-menu=""' + menuFacts(b) + btnAttrs('More options: ' + b.name) + '>' +
        '<rect data-hit="" x="' + (C.right - 44) + '" y="' + y + '" width="44" height="44" fill="transparent"/>' +
        txt(C.right - 14, y + 27, '⋯', 14, c.muted, {weight: 700, anchor: 'middle'}) + '</g>');
      body.push('</g>');
      y += rowH;
      body.push('<line x1="' + C.left + '" y1="' + y + '" x2="' + C.right + '" y2="' + y + '" stroke="' + c.border + '" stroke-width="0.75"/>');
    }
    const gk = g.name.trim().toLowerCase();
    if(killedMap.has(gk)){
      usedKilledKeys.add(gk);
      for(const kb of killedMap.get(gk).bets) pushGhostRow(kb);
    }
    y += 10;
  }
  for(const [gk, glane] of killedMap){
    if(usedKilledKeys.has(gk)) continue;
    body.push(txt(C.left, y + 17, glane.name || 'Removed', 14, c.muted, {weight: 650}));
    body.push(txt(C.right, y + 17, glane.bets.length + ' killed', 12, c.muted, {mono: true, anchor: 'end'}));
    y += 25;
    for(const kb of glane.bets) pushGhostRow(kb);
    y += 6;
  }

  // portfolio total
  y -= 10;
  body.push('<line x1="' + C.left + '" y1="' + y + '" x2="' + C.right + '" y2="' + y + '" stroke="' + c.ink + '" stroke-opacity="0.8"/>');
  body.push(txt(C.left, y + 24, 'Total', 14, c.ink, {weight: 650}));
  body.push(txt(C.stake, y + 24, amount(totalStake), 13, c.ink, {mono: true, anchor: 'end', weight: 700}));
  if(flagged) body.push(mc(txt(C.right - (edit ? 30 : 0), y + 24, flagged + ' of ' + flat.length + ' flagged', 12, c.err, {weight: 600, anchor: 'end'})));
  const panelBot = y + 38;
  parts.push(...body);
  parts.push(txt(C.left, panelBot + 22, 'EV is expected value. Ranges run from P10 to P90 across ' + NSIM_TEXT + ' runs.', 12, c.muted));

  const H = panelBot + 40;
  const stress = conditions.stress.result;
  return svgShell(W, H, c, parts.join(''), false,
    model.title || 'Bets board',
    conditions.baseline.label + ': ' + (pf ? lossAlt(pf) : 'not available') + '. ' +
    conditions.stress.label + ': ' + (stress ? lossAlt(stress) : 'not available') + '.');
}

/* a right-aligned editable numeric cell (stake/odds/payoff); `tone` overrides
   the value's fill (compare mode: accent when this field moved since the
   snapshot) — omit/null for the default ink. */
function cell(body, x, y, str, e, c, hooks, tone, edit){
  const inner = txt(x, y + 19, str, 12, tone || c.ink, {mono: true, anchor: 'end'});
  if(edit) body.push(editTarget(inner, {x: r2(x - 64), y: r2(y + 2), w: 68, h: 26, bg: c.bg}, hooks));
  else body.push(inner);
}

/* ---------------- NARROW: continuous position register ---------------- */
function renderNarrow(model, sim, ctx){
  const c = ctx.colors, measure = ctx.measure || ((s) => String(s).length * 7);
  const compare = ctx.compare || null, edit = !!ctx.edit, coarse = !!ctx.coarse;
  const W = Math.max(300, Math.round(ctx.width)), pad = 16, inner = W - pad * 2;
  /* a full-width dashed ＋ capsule (edit only) — timeline/roadmap's narrow add
     idiom: the whole 44px band is the hit rect (coarse-pointer floor), the
     visible dashed capsule sits inset within it. */
  const addCapsule = (label, aria, kind, line, top) => editTarget(
    '<rect x="' + pad + '" y="' + r2(top + 4) + '" width="' + inner + '" height="36" rx="0" fill="none" stroke="' +
      c.border + '" stroke-dasharray="3 4"/>' +
    txt(pad + inner / 2, top + 26, label, 12.5, c.muted, {anchor: 'middle', weight: 600}),
    {x: pad, y: r2(top), w: inner, h: 44, bg: c.bg},
    {kind, line, raw: '', label: aria});
  const {flat, flagged, totalStake, elo, ehi, pf, conc} = prep(model, sim);
  const conditions = conditionReadings(sim, ctx.conditionNames);
  conditions.pending = !!sim.pendingAll;
  const plan = boardPlan(model, sim, {measure, nameWidth: inner, killWidth: inner});
  const ex = (v, x0, w) => x0 + (v - elo) / (ehi - elo || 1) * w;
  const parts = [];
  const lead = heading({model, conditions, concentration: conc, facts: factsLine({totalStake, flagged, unit: model.unit}), x: pad, width: inner, top: 30, narrow: true, c, measure, titleSize: 18, size: 28});
  parts.push(lead.svg);
  let y = lead.y;
  if(compare){
    // wrapped: the label can carry a title, easily wider than a phone card
    for(const ln of measuredLines(comparisonHeadline(compare, model), '600 13px ' + SANS, inner, measure)){
      parts.push(txt(pad, y + 6, ln, 13, c.accentInk, {weight: 600})); y += 18;
    }
  }
  const outcome = outcomeSection({conditions, x0: pad, x1: W - pad, y: y + 6, narrow: true, c, measure, previous: sameUnit(compare, model) && compare?.prevSim?.portfolio});
  parts.push(outcome.svg);
  y = outcome.y + 14;

  const killedMap = killedByGroup(compare), usedKilledKeys = new Set();
  /* a ghost register row for a killed bet — retained but un-editable. */
  function pushGhostCard(b){
    const top = y;
    y += 8;
    const card = [];
    card.push(txt(pad, y + 14, b.name, 15, c.muted, {weight: 600, strike: true})); y += 34;
    card.push(txt(pad, y, 'Stake ' + stakeOf(b) + ' · odds ' + oddsOf(b) + ' · payoff ' + payoffOf(b), 12, c.muted));
    y += 18;
    const cardH = y - top + 8;
    parts.push('<line x1="' + pad + '" y1="' + top + '" x2="' + (W - pad) + '" y2="' + top + '" stroke="' + c.border + '" stroke-dasharray="4 3"/>');
    parts.push(...card);
    parts.push(pill(pad + inner - 8, top + 16, 'KILLED', c.muted, 'end'));
    y = top + cardH + 10;
  }

  for(const g of model.groups){
    const headLines = measuredLines(g.name, '650 15px ' + SANS, inner, measure);
    headLines.forEach((line, i) => parts.push(txt(pad, y + 16 + i * 18, line, 15, c.accentInk, {weight: 650})));
    y += 28 + (headLines.length - 1) * 18;
    for(const b of g.bets){
      const rec = recOf(sim, b), e = rec.ev, top = y;
      const bk = compare && betKey(b);
      const isNew = !!(compare && compare.newKeys.has(bk));
      const mvRaw = compare && compare.movedFields.get(bk);
      const mv = mvRaw && Object.keys(mvRaw).length ? mvRaw : null;
      /* buffered content keeps the menu hit plane under precise field targets. */
      const card = [];
      y += 8;
      /* the rename target (edit only): the menu's Rename… row routes here, and a
         fine tap on the name opens it directly. Painted before the value cells,
         so their own hit boxes win the small overlap band below the name. */
      const nameLines = measuredLines(b.name, '600 15px ' + SANS, inner - 44, measure);
      const nameTxt = nameLines.map((line, i) => txt(pad, y + 14 + i * 18, line, 15, c.ink, {weight: 600})).join('');
      if(edit && !coarse) card.push(editTarget(nameTxt,
        {x: pad - 4, y: r2(y - 4), w: inner - 40, h: Math.max(28, nameLines.length * 18 + 8), bg: c.bg},
        {kind: 'name', line: b.srcLine, raw: b.name, label: 'Rename: ' + b.name}));
      else card.push(nameTxt);
      if(isNew){
        const nameW = measure(b.name, '600 15px ' + SANS);
        card.push(pill(Math.min(pad + nameW + 8, pad + inner - 84), y + 9, 'NEW', c.accentInk));
      }
      y += 37 + (nameLines.length - 1) * 18;
      // stake / odds / payoff, editable
      ncell(card, pad, y, 'Stake', stakeOf(b), c, {kind: 'stake', line: b.srcLine, raw: stakeRaw(b)}, mv && mv.stake ? c.accentInk : null, edit && !coarse);
      ncell(card, pad + inner / 3, y, 'Odds', oddsOf(b), c, {kind: 'odds', line: b.srcLine, raw: oddsOf(b)}, mv && mv.odds ? c.accentInk : null, edit && !coarse);
      ncell(card, pad + inner * 2 / 3, y, 'Payoff', payoffOf(b), c, {kind: 'payoff', line: b.srcLine, raw: payoffRaw(b)}, mv && mv.payoff ? c.accentInk : null, edit && !coarse);
      y += 38;
      if(mv){
        const was = [mv.stake && ('stake was ' + rangeText(mv.stake)), mv.odds && ('odds was ' + oddsText(mv.odds)),
          mv.payoff && ('payoff was ' + rangeText(mv.payoff))].filter(Boolean).join(' · ');
        card.push(txt(pad, y, was, 12, c.muted)); y += 14;
      }
      // shared-scale exposure rule + P10/P50/P90
      const bx = pad, bw = inner, neg = e.p50 < 0;
      if(rec.scoreable === false){
        card.push(txt(bx, y + 8, 'Not scored', 12, c.err, {mono: true, weight: 700}));
        card.push(txt(bx, y + 24, 'Correct invalid or missing terms', 12, c.muted));
        y += 36;
      } else if(rec.pending){
        card.push(mc(txt(bx, y + 20, 'EV …', 12, c.muted, {mono: true})));
        y += 36;
      } else {
      card.push('<line x1="' + bx + '" y1="' + (y + 4) + '" x2="' + (bx + bw) + '" y2="' + (y + 4) + '" stroke="' + c.border + '"/>');
      if(elo < 0) card.push('<line x1="' + r2(ex(0, bx, bw)) + '" y1="' + (y - 3) + '" x2="' + r2(ex(0, bx, bw)) + '" y2="' + (y + 11) + '" stroke="' + c.muted + '" stroke-width="1" stroke-dasharray="2 2"/>');
      card.push('<line data-exposure-range="" data-mc="" x1="' + r2(ex(e.p10, bx, bw)) + '" y1="' + (y + 4) + '" x2="' + r2(ex(e.p90, bx, bw)) + '" y2="' + (y + 4) + '" stroke="' + (neg ? c.err : c.accent) + '" stroke-width="4" stroke-opacity="0.7"/>');
      card.push('<line data-exposure-median="" data-mc="" x1="' + r2(ex(e.p50, bx, bw)) + '" y1="' + (y - 3) + '" x2="' + r2(ex(e.p50, bx, bw)) + '" y2="' + (y + 11) + '" stroke="' + c.ink + '" stroke-width="1.5"/>');
      y += 27;
      card.push(mc(txt(pad, y, 'EV ' + evv(e, e.p50) + ', from ' + evv(e, e.p10) + ' to ' + evv(e, e.p90), 13, neg ? c.err : c.ink)));
      y += 16;
      }
      if(b.kill){
        const killLines = measuredLines('Fold if ' + b.kill.text + (b.kill.by ? ', by ' + b.kill.by : ''), '12px ' + SANS, inner, measure);
        const kinner = killLines.map((line, i) => txt(pad, y + 8 + i * 14, line, 12, c.muted)).join('');
        if(edit && !coarse) card.push(editTarget(kinner, {x: pad, y: r2(y - 4), w: r2(inner), h: killLines.length * 14 + 8, bg: c.bg},
          {kind: 'kill', line: b.kill.srcLine, raw: b.kill.text + (b.kill.by ? ' by ' + b.kill.by : '')}));
        else card.push(kinner);
        y += killLines.length * 14 + 2;
      }
      if(rec.scoreable !== false && rec.audits.length)
        for(const line of measuredLines(rec.audits.map(auditText).join(' · '), '600 13px ' + SANS, inner, measure)){ y += 14; card.push(mc(txt(pad, y, line, 13, c.err, {weight: 600}))); y += 4; }
      y += 10;
      const cardH = y - top;
      parts.push('<g data-row="bet">');
      parts.push('<line x1="' + pad + '" y1="' + top + '" x2="' + (W - pad) + '" y2="' + top + '" stroke="' + c.border + '" stroke-width="1"/>');
      parts.push(...card);
      const menuX = coarse ? pad : pad + inner - 44, menuW = coarse ? inner : 44, menuH = coarse ? Math.max(44, cardH) : 44;
      if(edit) parts.push('<g data-edit="cardmenu" data-line="' + b.srcLine + '" data-menu=""' + menuFacts(b) + btnAttrs('More options: ' + b.name) + '>' +
        '<rect data-hit="" x="' + menuX + '" y="' + top + '" width="' + menuW + '" height="' + menuH + '" fill="transparent"/>' +
        txt(pad + inner - 18, top + 27, '⋯', 15, c.muted, {weight: 700, anchor: 'middle'}) + '</g>');
      parts.push('</g>');
      y += 10;
    }
    const gk = g.name.trim().toLowerCase();
    if(killedMap.has(gk)){
      usedKilledKeys.add(gk);
      for(const kb of killedMap.get(gk).bets) pushGhostCard(kb);
    }
    /* the group's ＋ Add bet capsule closes its block (timeline's lane idiom);
       data-line carries the GROUP's srcLine so the app can target the insert */
    if(edit){ parts.push(addCapsule('＋ Add bet', 'Add bet to ' + g.name, 'addbet', g.srcLine, y)); y += 52; }
    y += 4;
  }
  for(const [gk, glane] of killedMap){
    if(usedKilledKeys.has(gk)) continue;
    parts.push(txt(pad, y + 16, (glane.name || 'Removed') + ' · gone', 15, c.muted, {weight: 650}));
    y += 28;
    for(const kb of glane.bets) pushGhostCard(kb);
    y += 4;
  }
  if(edit){ parts.push(addCapsule('＋ Add group', 'Add group', 'addgroup', -1, y)); y += 56; }
  for(const line of measuredLines('EV is expected value. Ranges run from P10 to P90 across ' + NSIM_TEXT + ' runs.', '12px ' + SANS, inner, measure)){ parts.push(txt(pad, y + 12, line, 12, c.muted)); y += 16; }
  parts.push('<rect data-narrow="" width="0" height="0" fill="none"/>');
  const stress = conditions.stress.result;
  return svgShell(W, y + 20, c, parts.join(''), true,
    model.title || 'Bets board',
    conditions.baseline.label + ': ' + (pf ? lossAlt(pf) : 'not available') + '. ' +
      conditions.stress.label + ': ' + (stress ? lossAlt(stress) : 'not available') + '.');
}

function ncell(parts, x, y, label, val, c, hooks, tone, direct = true){
  const inner = txt(x, y, label, 12, c.muted) + txt(x, y + 17, val, 14, tone || c.ink, {mono: true});
  if(direct) parts.push(editTarget(inner, {x: r2(x - 2), y: r2(y - 12), w: 96, h: 34, bg: c.bg}, hooks));
  else parts.push(inner);
}

function svgShell(W, H, c, inner, narrow, title = 'Bets board', desc = 'A portfolio of explicit bets with uncertainty ranges and audit exceptions.'){
  H = Math.ceil(H);
  return '<svg data-bets-surface="allocation-field" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H +
    '" font-family="' + SANS + '"' + FIG + ' role="img" aria-labelledby="bets-title bets-desc"><title id="bets-title">' + esc(title) +
    '</title><desc id="bets-desc">' + esc(desc) + '</desc><rect width="' + W + '" height="' + H + '" fill="' + c.bg + '"/>' + inner + '</svg>';
}
