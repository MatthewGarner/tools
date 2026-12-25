/* Fixed 16:9 portfolio-summary render for Copy PNG. It is intentionally a
   deterministic selection, not a compressed claim that all bets are shown. */
import {averageStake} from '../assets/averages.js';
import {esc} from '../assets/svg.js';
import {SANS, SERIF, FIG, txt, useFace} from './face.js';
import {heading, outcomeSection, factsLine} from './outcome.js';
import {paintCtx} from './paint.js';
import {conditionReadings, measuredLines, sourceBets} from './layout.js';
import {omittedMaterialExceptions, presentationSelection} from './presentation-selection.js';
import {NSIM_TEXT, evv, amount, lossText, p50Alt, stakeOf, payoffOf, oddsOf, auditText, concentrationLine} from './format.js';

const W = 1920, H = 1080;
const MORE_LINE = 26;
const TABLE_LIMIT_Y = 826;   // the table fills the plate down to here; the portfolio's outcome ranges, then the footer, sit below
const OUTCOME_Y = 850;
const reading = value => value ? {
  loss: lossText(value) + ' lose money',
  median: p50Alt(value),
} : {loss: 'Not available', median: 'Add a scoreable bet'};

function compactIds(records){
  const nums = records.map(item => item.record.sourceOrder).sort((a, b) => a - b);
  const spans = [];
  for(let i = 0; i < nums.length;){
    let j = i;
    while(j + 1 < nums.length && nums[j + 1] === nums[j] + 1) j++;
    const id = n => 'B' + String(n).padStart(2, '0');
    spans.push(i === j ? id(nums[i]) : id(nums[i]) + '–' + id(nums[j]));
    i = j + 1;
  }
  return spans.join(', ');
}

const REASONS = {'NO KILL': 'no kill criterion', 'P50 LOSS': 'loses at P50'};
function exceptionCopy(exceptions){
  if(!exceptions.length) return 'None of the bets left out is flagged.';
  return 'Flagged but not shown: ' + ['NO KILL', 'P50 LOSS'].map(reason => {
    const matches = exceptions.filter(item => item.reasons.includes(reason));
    return matches.length ? REASONS[reason] + ' ' + compactIds(matches) : null;
  }).filter(Boolean).join(' · ');
}

/* two bets can share a name, so a slide names a concentrated one by its number as well */
const withIds = (concentration, records) => concentration && {...concentration, all: (concentration.all || [concentration]).map(item => {
  const found = records.find(record => record.rec.scoreable !== false && record.b.srcLine === item.srcLine);
  return found ? {...item, name: found.id + ' ' + item.name} : item;
})};
const unscoredCopy = selection => selection.unscored.length
  ? 'Not scored: ' + selection.unscored.map(record => record.id + ' ' + record.b.name).join(', ')
  : '';

/* The plate's left header is a physical reading area, not an ellipsis. Keep
   authored titles whole while they fit; an exceptional title earns a clear
   refusal rather than silently becoming an inaccurate crop. */
function presentationTitle(text, measure){
  const width = 940;
  for(const size of [42, 38, 34, 30, 26, 22]){
    const lines = measuredLines(text, '400 ' + size + 'px ' + SERIF, width, measure);
    if(lines.length <= 2) return {lines, size, leading: Math.round(size * 1.1), refused: false};
  }
  const lines = measuredLines(text, '400 22px ' + SERIF, width, measure);
  return lines.length <= 3 ? {lines, size: 22, leading: 25, refused: false} : {lines, refused: true};
}

function titleLine(x, y, line, size, c){
  return '<text data-bets-title-line="" x="' + x + '" y="' + y +
    '" font-family="' + SERIF + '" font-size="' + size +
    '" font-weight="400" fill="' + c.ink + '">' + esc(line) + '</text>';
}

function titleRefusal(title, c){
  return '<svg data-bets-surface="allocation-field-presentation" data-bets-title-refusal="" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" width="1920" height="1080" font-family="' +
    SANS + '"' + FIG + ' role="img" aria-labelledby="bets-presentation-title bets-presentation-desc"><title id="bets-presentation-title">' +
    esc(title) + '</title><desc id="bets-presentation-desc">The authored title is too long for a legible 16 by 9 allocation field.</desc>' +
    '<rect width="1920" height="1080" fill="' + c.bg + '"/><line x1="96" y1="162" x2="1824" y2="162" stroke="' + c.ink + '" stroke-width="2"/>' +
    titleLine(96, 116, 'This title is too long for a slide', 42, c) +
    txt(96, 210, 'Shorten the title, then copy the PNG again.', 18, c.muted) +
    txt(96, 1040, 'The full title is kept in the SVG’s metadata.', 14, c.muted) +
    '</svg>';
}

function densityRefusal(title, c){
  return '<svg data-bets-surface="allocation-field-presentation" data-bets-density-refusal="" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" width="1920" height="1080" font-family="' +
    SANS + '"' + FIG + ' role="img" aria-labelledby="bets-presentation-title bets-presentation-desc"><title id="bets-presentation-title">' +
    esc(title) + '</title><desc id="bets-presentation-desc">The selected positions are too wordy for a legible 16 by 9 allocation field.</desc>' +
    '<rect width="1920" height="1080" fill="' + c.bg + '"/><line x1="96" y1="162" x2="1824" y2="162" stroke="' + c.ink + '" stroke-width="2"/>' +
    titleLine(96, 116, 'These bets are too wordy for a slide', 42, c) +
    txt(96, 210, 'Shorten the bet names or kill text, then copy the PNG again.', 18, c.muted) +
    txt(96, 1040, 'Download SVG has every bet in full.', 14, c.muted) +
    '</svg>';
}

function rowPlan(record, C, measure){
  const b = record.b;
  const names = measuredLines(b.name, '600 20px ' + SANS, C.nameEnd - C.name, measure);
  const killText = b.kill && ('Fold if ' + b.kill.text + (b.kill.by ? ', by ' + b.kill.by : ''));
  const kills = killText ? measuredLines(killText, '15px ' + SANS, C.nameEnd - C.name, measure) : [];
  /* the audit note lives in the column between the range bar and the right edge: it wraps there and ends at the edge */
  const audits = (record.rec.audits.length ? record.rec.audits.map(auditText) : ['—']).flatMap(a => measuredLines(a, '600 14px ' + SANS, C.right - C.audit0, measure));
  const height = Math.max(48, 20 + names.length * 23 + kills.length * 19, 18 + audits.length * 18);
  return {names, kills, audits, height};
}

function bodyEnd(records, C, startY, measure){
  let y = startY, group = null;
  for(const record of records){
    if(record.group.name !== group){
      if(group !== null) y += 14;
      group = record.group.name;
      y += 28;
    }
    y += rowPlan(record, C, measure).height;
  }
  return y;
}

/* A fixed plate has a lower portfolio field. Admission is source-honest: it
   stops at the first ranked position that would displace that evidence, then
   names the remainder in the existing full-SVG handoff. */
function admittedSelection(selection, C, startY, measure){
  const fill = limit => {
    const taken = [];
    for(const record of selection.selected){
      const next = taken.concat(record).sort((a, b) => a.sourceOrder - b.sourceOrder);
      if(bodyEnd(next, C, startY, measure) <= limit) taken.push(record);
      else break;
    }
    return taken;
  };
  let selected = fill(TABLE_LIMIT_Y);
  if(selected.length < selection.selected.length) selected = fill(TABLE_LIMIT_Y - MORE_LINE);   // room for the "+N more" line
  const omitted = selection.selected.length - selected.length;
  return {...selection, selected, remainder: selection.remainder + omitted, refused: selection.selected.length > 0 && selected.length === 0};
}

/* The disclosure strip is measured before row admission. It is part of the
   plate's factual header, so malformed source gets its own vertical room
   rather than colliding with a right-aligned annotation. */
function receiptPlan(selection, sim, measure, authored){
  const font = '600 14px ' + SANS, width = 1728;
  const exceptions = omittedMaterialExceptions(selection);
  const rows = [];
  if(selection.remainder || selection.unscored.length) rows.push(
    {key: 'exceptions', tone: exceptions.length ? 'err' : 'muted',
      lines: measuredLines(exceptionCopy(exceptions), font, width, measure)});
  /* the tool's own answer carries the concentration line; an authored one replaces it, and a slide still says so */
  if(authored && sim.concentration) rows.push({key: 'concentration', tone: 'err', lines: measuredLines(concentrationLine(withIds(sim.concentration, selection.records)), font, width, measure)});
  if(selection.unscored.length) rows.push({key: 'unscored', tone: 'err',
    lines: measuredLines(unscoredCopy(selection), font, width, measure)});
  return {exceptions, rows, height: rows.reduce((sum, row) => sum + row.lines.length * 18, 0)};
}

export function renderBetsPresentation(model, sim, ctx = {}){
  ctx = paintCtx(model, ctx);
  ctx = useFace({...ctx, intent: 'presentation'}, model);
  const c = ctx.colors, measure = ctx.measure || (s => String(s).length * 14);
  const authoredTitle = model.title || 'Bets board';
  const title = presentationTitle(authoredTitle, measure);
  if(title.refused) return titleRefusal(authoredTitle, c);
  const conditions = conditionReadings(sim, ctx.conditionNames);
  const C = {left: 96, id: 96, name: 160, nameEnd: 650, stake: 790, odds: 920, payoff: 1060,
    p10: 1210, p50: 1320, p90: 1430, range0: 1478, range1: 1640, audit0: 1660, right: 1824};
  /* the answer leads the plate; a title with no answer under it keeps its own large size */
  const concentration = withIds(sim.concentration, sourceBets(model, sim));
  const counted = sourceBets(model, sim).filter(record => record.rec.scoreable !== false), totalStake = counted.reduce((n, record) => n + averageStake(record.b), 0);
  const lead = heading({model, conditions, concentration, facts: factsLine({totalStake, flagged: counted.filter(record => record.rec.audits.length).length, unit: model.unit}),
    x: 96, width: W - 192, top: 84, c, measure, titleSize: 28, size: 50, noteSize: 16, scale: 2});
  const ruleY = Math.max(142, Math.ceil(lead.y) - 6);
  /* every ranked bet is a candidate: the plate is filled by measurement, and only what does not fit is left out (and said) */
  const initial = presentationSelection(model, sim, Infinity);
  let selection = initial, receipts, headY;
  /* Selection and exceptions inform one another: when a row cannot be
     admitted, its audit joins the receipt. Iterate to a stable measured
     header instead of clipping either fact. */
  for(let pass = 0; pass < 4; pass++){
    receipts = receiptPlan(selection, sim, measure, model.verdict != null);
    headY = ruleY + (selection.remainder || selection.unscored.length ? 70 : 30) + receipts.height;
    const next = admittedSelection(initial, C, headY + 30, measure);
    const same = next.selected.length === selection.selected.length &&
      next.selected.every((record, index) => record.b.srcLine === selection.selected[index]?.b.srcLine);
    selection = next;
    if(same) break;
  }
  receipts = receiptPlan(selection, sim, measure, model.verdict != null);
  headY = ruleY + (selection.remainder || selection.unscored.length ? 70 : 30) + receipts.height;
  selection = admittedSelection(initial, C, headY + 30, measure);
  /* A receipt can be the whole source truth when every position is malformed.
     It still consumes the plate's table field; refuse before its measured
     header crosses into the lower outcome field instead of exporting crop. */
  if(selection.refused || headY + 14 > TABLE_LIMIT_Y) return densityRefusal(authoredTitle, c);
  const displayed = selection.selected.slice().sort((a, b) => a.sourceOrder - b.sourceOrder);
  receipts = receiptPlan(selection, sim, measure, model.verdict != null);
  const exceptions = receipts.exceptions;
  let elo = 0, ehi = 1;
  for(const record of displayed){ elo = Math.min(elo, record.rec.ev.p10); ehi = Math.max(ehi, record.rec.ev.p90); }
  const epad = (ehi - elo) * 0.07 || 1;
  elo -= epad; ehi += epad;
  const ex = v => C.range0 + (v - elo) / (ehi - elo || 1) * (C.range1 - C.range0);
  const parts = ['<rect width="1920" height="1080" fill="' + c.bg + '"/>'];

  parts.push(lead.svg);
  const partial = selection.remainder || selection.unscored.length;
  if(partial){
    parts.push(txt(96, ruleY + 20, displayed.length + ' of ' + selection.records.length + ' bets shown, ' + selection.rule, 15, c.muted));
  }
  let receiptY = ruleY + (partial ? 42 : 14);
  for(const row of receipts.rows){
    const tone = row.tone === 'err' ? c.err : c.muted;
    row.lines.forEach((line, index) => {
      const attr = row.key === 'unscored' ? ' data-bets-unscored-line=""' : '';
      parts.push('<text' + attr + ' x="96" y="' + (receiptY + index * 18) +
        '" font-size="14" font-weight="600" fill="' + tone + '">' + esc(line) + '</text>');
    });
    receiptY += row.lines.length * 18;
  }

  for(const [label, x, anchor] of [['Bet', C.left, 'start'], ['Stake', C.stake, 'end'], ['Odds', C.odds, 'end'],
    ['Payoff', C.payoff, 'end'], ['EV P10', C.p10, 'end'], ['EV P50', C.p50, 'end'], ['EV P90', C.p90, 'end']])
    parts.push(txt(x, headY, label, 15, c.muted, {weight: 600, anchor}));
  parts.push(txt(C.range0, headY, 'P10 to P90', 15, c.muted, {weight: 600}));
  parts.push(txt(C.right, headY, 'Audit note', 15, c.muted, {weight: 600, anchor: 'end'}));
  parts.push('<line x1="96" y1="' + (headY + 14) + '" x2="1824" y2="' + (headY + 14) + '" stroke="' + c.ink + '" stroke-width="1.5"/>');

  /* a short plan spreads over the plate instead of leaving a band of empty paper under its table */
  const natural = bodyEnd(displayed, C, headY + 30, measure);
  const rowPad = Math.max(0, Math.min(64, Math.floor((TABLE_LIMIT_Y - (selection.remainder ? MORE_LINE : 0) - natural) / Math.max(1, displayed.length))));
  let y = headY + 30, group = null;
  for(const record of displayed){
    if(record.group.name !== group){
      if(group !== null) y += 14;
      group = record.group.name;
      const groupRows = displayed.filter(item => item.group.name === group);
      parts.push(txt(C.left, y + 14, group, 18, c.accentInk, {weight: 650}));
      parts.push(txt(C.stake, y + 14, amount(groupRows.reduce((n, item) => n + averageStake(item.b), 0)), 16, c.muted, {mono: true, anchor: 'end'}));
      y += 28;
    }
    const b = record.b, e = record.rec.ev;
    const {names, kills, audits, height: planned} = rowPlan(record, C, measure);
    const rowH = planned + rowPad;
    const ry = y + rowPad / 2;   // the row's content sits in the middle of its band
    parts.push('<g data-row="bet" data-id="' + record.id + '">');
    parts.push(txt(C.id, ry + 21, record.id, 14, c.muted, {mono: true}));
    names.forEach((line, i) => parts.push(txt(C.name, ry + 21 + i * 23, line, 20, c.ink, {weight: 600})));
    kills.forEach((line, i) => parts.push(txt(C.name, ry + 23 + names.length * 23 + i * 19, line, 15, c.muted)));
    for(const [x, value] of [[C.stake, stakeOf(b)], [C.odds, oddsOf(b)], [C.payoff, payoffOf(b)]])
      parts.push(txt(x, ry + 21, value, 17, c.ink, {mono: true, anchor: 'end'}));
    for(const [x, value] of [[C.p10, e.p10], [C.p50, e.p50], [C.p90, e.p90]])
      parts.push(txt(x, ry + 21, evv(e, value), 17, value < 0 ? c.err : (x === C.p50 ? c.ink : c.muted), {mono: true, anchor: 'end', weight: x === C.p50 ? 700 : 400}));
    parts.push('<line x1="' + C.range0 + '" y1="' + (ry + 18) + '" x2="' + C.range1 + '" y2="' + (ry + 18) + '" stroke="' + c.border + '"/>');
    parts.push('<line data-exposure-range="" x1="' + ex(e.p10) + '" y1="' + (ry + 18) + '" x2="' + ex(e.p90) + '" y2="' + (ry + 18) + '" stroke="' + (e.p50 < 0 ? c.err : c.accent) + '" stroke-width="5" stroke-opacity="0.72"/>');
    parts.push('<line data-exposure-median="" x1="' + ex(e.p50) + '" y1="' + (ry + 10) + '" x2="' + ex(e.p50) + '" y2="' + (ry + 26) + '" stroke="' + c.ink + '" stroke-width="2"/>');
    audits.forEach((audit, i) => parts.push(txt(C.right, ry + 21 + i * 18, audit, 14, record.rec.audits.length ? c.err : c.muted,
      {weight: 600, anchor: 'end'})));
    parts.push('</g>');
    y += rowH;
    parts.push('<line x1="96" y1="' + y + '" x2="1824" y2="' + y + '" stroke="' + c.border + '"/>');
  }

  if(selection.remainder) parts.push(txt(96, y + 22, '+' + selection.remainder + ' more ' + (selection.remainder === 1 ? 'bet' : 'bets') +
    ' not shown here. Download SVG has them all.', 14, c.accentInk, {weight: 600}));
  /* the two outcome ranges sit at the foot of the plate, so a short plan has no empty band under them */
  parts.push(outcomeSection({conditions, x0: 96, x1: W - 96, y: Math.max(y + (selection.remainder ? MORE_LINE : 0) + 24, OUTCOME_Y), c, measure, k: 1.3}).svg);
  parts.push(txt(96, 1050, 'EV is expected value. Ranges run from P10 to P90 across ' + NSIM_TEXT + ' runs.', 14, c.muted));
  const baseline = reading(conditions.baseline.result), stress = reading(conditions.stress.result);
  const svgTitle = esc(authoredTitle + ': allocation field');
  const desc = esc(conditions.baseline.label + ': ' + baseline.loss + ', ' + baseline.median + '. ' +
    conditions.stress.label + ': ' + stress.loss + ', ' + stress.median + '. ' +
    (exceptions.length ? exceptions.length + ' material exceptions are outside the presentation selection.' : 'No material exceptions are omitted.'));
  return '<svg data-bets-surface="allocation-field-presentation" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" width="1920" height="1080" font-family="' +
    SANS + '"' + FIG + ' role="img" aria-labelledby="bets-presentation-title bets-presentation-desc"><title id="bets-presentation-title">' +
    svgTitle + '</title><desc id="bets-presentation-desc">' + desc + '</desc>' + parts.join('').replaceAll(' data-mc=""', '') + '</svg>';
}
