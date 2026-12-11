/* Pure renderer: {generators, demand} → dispatch() result → a GB supply-stack SVG.
   x = cumulative capacity (GW offered, cheapest-first — result.sorted's order);
   y = price (£/MWh), fixed £0 line, negative region below it. XML discipline:
   txt()/esc() for content; hand-built tags single-quoted, numbers/tokens only.
   Root <svg> carries double-quoted integer width/height so the PNG export path
   (svgToCanvas) can read them.

   Colour language: each block is filled by its FUEL FAMILY hue (ctx.palette); the gas
   fleet is one hue in 5 tonal steps; storage is one hue + a diagonal hatch +
   data-storage marker. Dispatched = solid fill, else dimmed. A translucent accent
   overlay marks a dispatched block bidding below the clearing price (for storage,
   the arbitrage spread). Marginal block + clearing line = accent; a negative price
   = err tint below £0 + worded label. */
import {esc, tint, wrapText} from '../../assets/svg.js';
import {SANS, FIG, txt, useFace} from './face.js';
import {clearOfLine} from '../../assets/label-geometry.js';
import {dispatch} from './engine.js';
import {storageBid} from './stack.js';

const r2 = n => Math.round(n * 100) / 100;
export const fmtGW = v => (Math.round(v * 10) / 10).toString().replace(/\.0$/, '');
const fmtPrice = v => Math.round(v).toString();
/* THE money formatter: a negative amount is −£30 (U+2212 before the currency symbol), never £-30.
   Rounds to `dp` places; a figure that rounds to zero carries no sign. */
export const fmtMoney = (v, dp = 0) => {
  const f = 10 ** dp, x = Math.round(v * f) / f;
  return (x < 0 ? '−' : '') + '£' + Math.abs(x);
};
/* Rent is (£/MWh) x GW, which is £k an hour (1 GW = 1,000 MW) — printed as that, never as a bare "£/h". */
export const fmtRent = v => v > 0 && v < 0.5 ? '<£1k/h' : `£${Math.round(v).toLocaleString('en-GB')}k/h`;
/* A shortfall under 0.1 GW reads in MW, so a real gap never prints as "0 GW". */
export const fmtShort = v => v < 0.1 ? `${Math.max(1, Math.round(v * 1000))} MW` : `${fmtGW(v)} GW`;
const SHORT_EPS = 5e-4;   // GW: below half a MW the shortfall is float residue, not a gap
const isShort = result => result.unmet >= SHORT_EPS;
export const isPriced = result => !isShort(result);   // false when demand is unmet: no price clears, so no rent
const LOW_WIND = 0.2;      // availability below which "the wind has dropped" is true

/* The aria-live one-liner under the controls. */
export function outcomeLine(result, state){
  if(isShort(result)){
    return `No price clears · last offer ${result.marginalName} at ${fmtMoney(result.clearingPrice)}/MWh · ${fmtShort(result.unmet)} unmet`;
  }
  return `Clears ${fmtMoney(result.clearingPrice)}/MWh · ${result.marginalName || 'no marginal plant'} · demand ${fmtGW(state.demand)} GW`;
}

/* The import assumption, in plain words, from the live stack's imports block. A figure the reader has
   hand-edited (adv pins capacity and/or bid) is marked "(edited)" instead of passing for the world's own
   assumption. '' when there is no imports block. */
export function importLine(generators, installed, adv){
  const g = generators.find(x => x.family === 'imports');
  if(!g) return '';
  const row = Array.isArray(adv?.[g.name]) ? adv[g.name] : [null, null];
  const capEdited = row[0] != null, bidEdited = row[1] != null;
  const inst = installed != null ? ` of ${fmtGW(installed)} GW installed` : '';
  const cap = capEdited ? `${fmtGW(g.capacity)} GW offered (edited)${installed != null ? `, ${fmtGW(installed)} GW installed` : ''}`
                        : `${fmtGW(g.capacity)} GW${inst} offered`;
  const price = bidEdited ? `at ${fmtMoney(g.cost)}/MWh (edited)` : `at an assumed neighbour price of ${fmtMoney(g.cost)}/MWh`;
  return `Imports: ${cap}, ${price}.`;
}

/* The receipt printed under an export: scenario line, the import assumption (which replaces the generic
   imports block line), then one line per other offered block. */
export function receiptLines(state, {worldLabel, gas, carbon, importsInstalled, adv}){
  const imp = importLine(state.generators, importsInstalled, adv);
  return [`${worldLabel} · demand ${fmtGW(state.demand)} GW · gas ${gas} p/th · carbon £${carbon}/t.`,
    ...(imp ? [imp] : []),
    ...state.generators.filter(g => !(imp && g.family === 'imports')).map(g => `${g.name}: ${Math.round(g.capacity * 100) / 100} GW offered at ${fmtMoney(g.cost, 2)}/MWh.`)];
}

/* The plant callout's arithmetic line. `installed` (GW, or null) is given for wind and solar. */
export function calloutMath(gen, pp, installed, priced = true){
  const isVre = gen.family === 'wind' || gen.family === 'solar';
  const availClause = (isVre && installed != null)
    ? `${fmtGW(gen.capacity)} GW available now (of ${fmtGW(installed)} GW installed): `
    : `${fmtGW(gen.capacity)} GW at ${fmtMoney(gen.cost)}/MWh: `;
  return availClause +
    `${fmtGW(pp.dispatchedMW)} GW dispatched, ${fmtGW(pp.strandedMW)} GW not dispatched, ${priced ? `rent ${fmtRent(pp.rent)}` : 'no price clears'}`;
}

/* Fuel-family palette — validated with the dataviz validate_palette.js against the
   card surface both themes (light #FFFFFF worst-adjacent ΔE 12.9; dark #1B242C ΔE
   11.4, floor band — legitimate given in-place labels + 2px gaps + storage hatch).
   `thermal` is a 5-step tonal ramp (cheap→dirty) for the gas efficiency staircase. */
/* thermal ramp: 5 gas efficiency steps (cheap→dirty) + 2 Phase-2 net-zero blocks —
   gas-CCS (index 5, a greyed "abated" red) and hydrogen (index 6, a deep distinct
   red). CCS/H₂ colour is by TYPE (THERMAL_ORDER index), not cost, and their dot/
   cross-hatch textures + own labels carry the real distinction (≤8 chart hues). */
export const MERIT_PALETTE = {
  light: {
    wind:'#2a78d6', solar:'#eda100', nuclear:'#4a3aa7', biomass:'#008300',
    storage:'#1baf7a', imports:'#e87ba4', other:'#eb6834',
    thermal:['#f4a3a2', '#ec7675', '#e34948', '#bf3636', '#932a2d', '#b5766a', '#722a4e'],
  },
  dark: {
    wind:'#3987e5', solar:'#c98500', nuclear:'#9085e9', biomass:'#008300',
    storage:'#199e70', imports:'#d55181', other:'#d95926',
    thermal:['#f2a6a6', '#ec8585', '#e66767', '#d24f4f', '#b93c3c', '#cf9a8c', '#c46a8e'],
  },
};
export const THERMAL_ORDER = ['CCGT 60%', 'CCGT 54%', 'CCGT 49%', 'OCGT 42%', 'OCGT 36%', 'Gas-CCS', 'Hydrogen'];
const FAM_LABEL = {thermal: 'Gas', storage: 'Storage'};   // multi-block runs; single blocks use their own name

/* thermal blocks step through the tonal ramp by band; everything else takes its
   family hue. NOTE for Phase 2: CCS/H₂ tonal thermal steps must set `thermal:true`
   AND get a THERMAL_ORDER entry, else palette.thermal (an array) would stringify. */
function famColour(g, palette){
  if(g.thermal){ const i = THERMAL_ORDER.indexOf(g.name); return palette.thermal[i >= 0 ? i : palette.thermal.length - 1]; }
  return palette[g.family] || '#888888';
}

/* One quotable line (+ clauses) built from a dispatch() result. Shared by the
   SVG verdict and toMarkdown so the two never drift. */
/* The verdict AND its one key figure (Swiss 6c): the clearing price — the whole
   point of the stack. It is the first £ figure the headline clause quotes, so
   assets/verdict.js's first-occurrence split can only land on it; a stack with
   no marginal plant sets no price, and quotes no figure. */
export function buildVerdictParts(result, state){
  return {line: buildVerdict(result, state),
    fig: result.marginalName && !isShort(result) ? `${fmtMoney(result.clearingPrice)}/MWh` : ''};
}

export function buildVerdict(result, state){
  const cp = result.clearingPrice;
  const parts = [];
  if(result.marginalName && isShort(result)){
    const offered = result.sorted.reduce((t, g) => t + g.capacity, 0);
    parts.push(`No price clears: ${fmtGW(state.demand)} GW of demand is more than the ${fmtGW(offered)} GW offered. ` +
      `The last offer is ${result.marginalName} at ${fmtMoney(cp)}/MWh, and ${fmtShort(result.unmet)} goes unmet.`);
  } else if(result.marginalName){
    parts.push(`${fmtGW(state.demand)} GW of demand clears at ${fmtMoney(cp)}/MWh. ` +
      `${result.marginalName} is the marginal plant and sets the price.`);
  } else {
    parts.push('No demand to clear. Nothing dispatches, and no plant sets a price.');
  }
  /* storage's offer is not a market observation: say where this model's figure comes from */
  const marginal = result.sorted.find(g => g.name === result.marginalName);
  if(marginal?.storage && !isShort(result)){
    const b = marginal.basis;   // a bid that no longer equals charging cost ÷ efficiency has been hand-edited
    if(b && marginal.cost !== Math.round(storageBid(b.chargePrice, b.rte))) parts.push(`Its offer is the ${fmtMoney(marginal.cost)}/MWh you edited.`);
    else if(b) parts.push(`Its offer is this model's assumed ${fmtMoney(b.chargePrice)} charging cost ÷ ${Math.round(b.rte * 100)}% round-trip efficiency.`);
  }
  if(result.marginalName === 'Hydrogen' || result.marginalName === 'Gas-CCS'){
    parts.push(state.wind != null && state.wind < LOW_WIND
      ? 'The wind has dropped and gas is scarce. Hydrogen or gas-CCS, the firm low-carbon backup of a net-zero grid, sets the price instead of cheap gas.'
      : `Demand is above the capacity of the cheaper plant. ${result.marginalName} is the firm low-carbon backup of a net-zero grid.`);
  }
  if(cp < 0) parts.push('The market is paying to generate. The price is negative until the must-run block clears.');
  const priced = !isShort(result);   // no price clears when demand is unmet, so there is no rent either
  const storageRent = !priced ? 0 : result.sorted.filter(g => g.storage)
    .reduce((s, g) => s + result.perPlant[g.name].rent, 0);
  if(storageRent > 0){
    parts.push('The model dispatches storage ahead of gas. The shaded rent on it is the arbitrage spread that it earns, not a fuel margin.');
  }
  const mustRunStranded = result.sorted.filter(g => g.mustRun)
    .reduce((s, g) => s + result.perPlant[g.name].strandedMW, 0);
  if(mustRunStranded > 0){
    parts.push(`${fmtShort(mustRunStranded)} generate anyway. The model does not show the curtailment or export of this output.`);
  }
  if(priced && result.totalRent > 0){
    parts.push('Shaded plants earn above running cost on every MW they dispatch. The merit order redistributes this rent, not the price itself.');
  }
  return parts.join(' ');
}

export function renderStack(state, ctx, opts = {}){
  useFace(ctx);
  const C = ctx.colors;
  const P8 = ctx.palette;
  const result = dispatch(state.generators, state.demand);
  const cp = result.clearingPrice;

  const NARROW = 520;
  const isNarrow = !!(ctx.width && ctx.width < NARROW);
  const W = ctx.width ?? 1200;
  const x0 = isNarrow ? 44 : 116, x1 = W - 32;
  const tx = opts.textEdge ?? x0;   // text blocks (title, legend, trade note) start here; the plot stays at x0. An export sets it to the page's own text edge.
  const y0 = 64, chartH = 320, y1 = y0 + chartH;

  const costs = result.sorted.map(g => g.cost);
  const pMin = Math.min(-50, ...costs);
  const pMax = Math.max(300, ...costs);
  const totalOffered = result.sorted.reduce((s, g) => s + g.capacity, 0);
  const maxX = Math.max(totalOffered, state.demand, 1) * 1.04;

  const sx = gw => x0 + (Math.max(0, gw) / maxX) * (x1 - x0);
  const sy = price => y1 - ((price - pMin) / (pMax - pMin)) * (y1 - y0);

  const P = [];

  // --- plant stack ---
  const stackRows = [];
  const runs = [];   // {family, name, x0gw, x1gw} contiguous same-family runs, for labels
  let before = 0, negEndX = x0;   // negEndX: right edge of the last bar that hangs below £0
  for(const g of result.sorted){
    const pp = result.perPlant[g.name];
    const xA = sx(before), xB = sx(before + pp.dispatchedMW), xC = sx(before + g.capacity);
    if(g.cost < 0) negEndX = Math.max(negEndX, xC);
    const yTop = Math.min(sy(g.cost), sy(0)), yBot = Math.max(sy(g.cost), sy(0));
    const h = Math.max(0, yBot - yTop);
    const isMarginal = result.marginalName === g.name;
    const fill = famColour(g, P8);

    if(g.capacity > 0){
      // texture marks the non-plain-fuel blocks: storage hatch, CCS dots, hydrogen cross-hatch
      const texId = g.storage ? 'mo-hatch' : g.family === 'ccs' ? 'mo-dots' : g.family === 'hydrogen' ? 'mo-cross' : null;
      const texAttr = g.storage ? " data-storage='1'" : g.family === 'ccs' ? " data-tex='ccs'" : g.family === 'hydrogen' ? " data-tex='h2'" : '';
      const plantLabel = `${g.name}: ${fmtMoney(g.cost)}/MWh, ${fmtGW(pp.dispatchedMW)} GW dispatched`;
      const rows = [`<g data-plant='${esc(g.name)}'${texAttr} tabindex='0' role='button' aria-label='${esc(plantLabel)}'>`];
      if(pp.dispatchedMW > 0){
        rows.push(`<rect x='${r2(xA)}' y='${r2(yTop)}' width='${r2(xB - xA)}' height='${r2(h)}' fill='${fill}'` +
          (isMarginal ? ` stroke='${C.accent}' stroke-width='2'` : '') + `/>`);
        if(texId){   // pattern overlay: not a plain fuelled plant
          rows.push(`<rect x='${r2(xA)}' y='${r2(yTop)}' width='${r2(xB - xA)}' height='${r2(h)}' fill='url(#${texId})'/>`);
        }
      }
      if(pp.strandedMW > 0){
        rows.push(`<rect x='${r2(xB)}' y='${r2(yTop)}' width='${r2(xC - xB)}' height='${r2(h)}' fill='${fill}' opacity='0.3'/>`);
      }
      if(!isShort(result) && pp.dispatchedMW > 0 && g.cost < cp){
        const ryA = sy(cp), ryB = sy(g.cost);
        rows.push(`<rect class='rent' x='${r2(xA)}' y='${r2(Math.min(ryA, ryB))}' width='${r2(xB - xA)}' ` +
          `height='${r2(Math.abs(ryB - ryA))}' fill='${tint(C.accent)}'/>`);
      }
      if(isMarginal){
        const midX = (xA + xB) / 2;
        // the marginal block's top sits ON the clearing line, so lift the badge clear of the
        // clearing-price label (which rides just above that line) to avoid a top-right collision
        const labelY = (yTop - 26 >= y0) ? yTop - 26 : yTop + 14;
        if(isNarrow){
          // narrow drops the per-run axis labels, so name the marginal plant here (it follows the
          // demand drag); x-clamp to the plot so a left-edge marginal (e.g. negative-price wind)
          // can't clip off-canvas
          const halfW = ctx.measure(g.name, '700 11px ' + SANS) / 2;
          const lx = clearOfLine(Math.max(x0 + halfW, Math.min(x1 - halfW, midX)), halfW * 2, sx(state.demand), x0, x1);   // and off the dotted demand line
          rows.push(txt(lx, labelY, g.name, 11, C.accent, {weight: 700, anchor: 'middle'}));
        } else {
          // when demand is unmet no price clears, so the last plant is the last offer, not the price-setter
          const badge = isShort(result) ? 'LAST OFFER' : 'MARGINAL · sets the price';
          const bx = clearOfLine(midX, ctx.measure(badge, '700 11px ' + SANS), sx(state.demand), x0, x1);   // off the dotted demand line
          rows.push(txt(bx, labelY, badge, 11, C.accent, {weight: 700, anchor: 'middle', halo: C.card}));
        }
      }
      rows.push('</g>');
      stackRows.push(rows.join(''));
    }

    // group into runs for the axis labels (skip zero-width blocks)
    if(g.capacity > 0){
      const last = runs[runs.length - 1];
      if(last && last.family === g.family){ last.x1gw = before + g.capacity; last.count++; last.name = g.name; }
      else runs.push({family: g.family, name: g.name, x0gw: before, x1gw: before + g.capacity, count: 1});
    }
    before += g.capacity;
  }

  /* narrow: the caption row drops to clear rotated fuel labels that could reach it */
  const cw = t => ctx.measure(t, '11px ' + SANS) + 6, cw1 = cw(`${fmtGW(totalOffered)} GW offered`), cw0 = cw('0 GW');
  const reach = isNarrow ? Math.max(0, ...runs.filter(run => sx(run.x1gw) - sx(run.x0gw) >= 22).map(run => {
    const lw = ctx.measure(run.count > 1 ? (FAM_LABEL[run.family] || run.name) : run.name, '600 10.5px ' + SANS), mid = (sx(run.x0gw) + sx(run.x1gw)) / 2;
    return mid - lw * 0.82 < x0 + cw0 || mid > x1 - cw1 ? lw * 0.57 + 40 : 0;
  })) : 0;
  const tickY = y1 + Math.max(44, reach);
  const showLegend = !isShort(result) && result.totalRent > 0;
  const legendY = tickY + 26;
  const verdictTopBase = (showLegend ? legendY : tickY) + 34;
  const showVerdict = !!opts.forExport;
  const verdictText = buildVerdict(result, state);
  const vLines = wrapText(verdictText, '15px ' + SANS, x1 - tx, ctx.measure);
  const vBlockH = vLines.length * 22 - 6;   // the block ends on the last line's baseline; 24 of foot follow
  const H = Math.round((showVerdict ? verdictTopBase + vBlockH : verdictTopBase) + 24);

  P.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${SANS}"${FIG}>`);
  P.push(`<defs>` +
    `<pattern id='mo-hatch' width='6' height='6' patternUnits='userSpaceOnUse' patternTransform='rotate(45)'>` +
    `<line x1='0' y1='0' x2='0' y2='6' stroke='${C.card}' stroke-width='1.6' opacity='0.55'/></pattern>` +
    `<pattern id='mo-dots' width='6' height='6' patternUnits='userSpaceOnUse'>` +
    `<circle cx='3' cy='3' r='1.15' fill='${C.card}' opacity='0.6'/></pattern>` +
    `<pattern id='mo-cross' width='7' height='7' patternUnits='userSpaceOnUse'>` +
    `<path d='M0 0 L7 7 M7 0 L0 7' stroke='${C.card}' stroke-width='1' opacity='0.5'/></pattern>` +
    `</defs>`);
  P.push(`<rect width='${W}' height='${H}' fill='${C.bg}'/>`);
  P.push(txt(tx, 34, isNarrow ? 'MERIT ORDER: £/MWh' : 'MERIT ORDER: £/MWh vs cumulative GW offered', 11.5, C.muted, {weight: 700, tracking: '.08em'}));

  // chart card
  /* narrow: the frame's left edge stands left of the widest £ label */
  const yEnd = isNarrow ? x0 - 4 : x0 - 10;
  const fx = isNarrow ? Math.max(3, Math.min(x0 - 16, yEnd - 5 - Math.max(ctx.measure('£0', '12px ' + SANS), ctx.measure(fmtMoney(pMax), '11px ' + SANS), ctx.measure(fmtMoney(pMin), '11px ' + SANS)))) : x0 - 16;
  P.push(`<rect x='${fx}' y='${y0 - 16}' width='${isNarrow ? x1 + 16 - fx : x1 - x0 + 32}' height='${chartH + 32}' rx='0' fill='${C.card}' stroke='${C.border}'/>`);

  // negative-price warning band: backdrop, before the bars
  if(cp < 0){
    P.push(`<rect class='negative-band' x='${r2(x0)}' y='${r2(sy(0))}' width='${r2(x1 - x0)}' height='${r2(y1 - sy(0))}' fill='${tint(C.err)}'/>`);
  }

  P.push(...stackRows);

  // £0 line
  P.push(`<line class='zero-line' x1='${r2(x0)}' y1='${r2(sy(0))}' x2='${r2(x1)}' y2='${r2(sy(0))}' stroke='${C.border}' stroke-width='1.5'/>`);
  P.push(txt(yEnd, sy(0) + 4, '£0', 12, C.muted, {anchor: 'end'}));
  P.push(txt(yEnd, y0 + 4, `${fmtMoney(pMax)}`, 11, C.muted, {anchor: 'end'}));
  P.push(txt(yEnd, y1 + 4, `${fmtMoney(pMin)}`, 11, C.muted, {anchor: 'end'}));

  // family-run labels under the axis (in-place identity — never colour-only)
  // opts.labelCollide === 'drop' (opt-in; intraday's stack) suppresses colliding desktop labels,
  // keeping the wider run's; absent, every run is labelled (merit-order's own fixtures stay pinned).
  let labelRuns = runs;
  if(!isNarrow && opts.labelCollide === 'drop'){
    const kept = [];
    for(const run of runs){
      const label = run.count > 1 ? (FAM_LABEL[run.family] || run.name) : run.name;
      const midX = (sx(run.x0gw) + sx(run.x1gw)) / 2;
      const halfLabelW = ctx.measure(label, '600 12px ' + SANS) / 2;
      const cand = {run, runW: sx(run.x1gw) - sx(run.x0gw), left: midX - halfLabelW, right: midX + halfLabelW};
      const prev = kept[kept.length - 1];
      if(prev && cand.left < prev.right + 7){
        if(cand.runW > prev.runW) kept[kept.length - 1] = cand;   // wider run keeps its label
        continue;   // the narrower of the colliding pair is dropped either way
      }
      kept.push(cand);
    }
    labelRuns = kept.map(k => k.run);
  }
  for(const run of labelRuns){
    const label = run.count > 1 ? (FAM_LABEL[run.family] || run.name) : run.name;
    const midX = (sx(run.x0gw) + sx(run.x1gw)) / 2;
    if(isNarrow){   // rotate so fuel labels don't overlap in a narrow stack
      const runW = sx(run.x1gw) - sx(run.x0gw);
      if(runW < 22){ continue; }   // drop the thin sliver labels (they collide even rotated); keep the wide ones — the marginal is named above its bar, tap any block to identify it
      P.push(`<g transform='rotate(-35 ${r2(midX)} ${y1 + 26})'>` +
        txt(midX, y1 + 26, label, 10.5, C.muted, {anchor: 'end', weight: 600}) + '</g>');
    } else
      P.push(txt(midX, y1 + 22, label, 12, C.muted, {anchor: 'middle', weight: 600}));
  }

  // clearing-price line
  const clearCol = cp < 0 ? C.err : C.accent;
  P.push(`<line class='clearing-line' x1='${r2(x0)}' y1='${r2(sy(cp))}' x2='${r2(x1)}' y2='${r2(sy(cp))}' ` +
    `stroke='${clearCol}' stroke-width='2' stroke-dasharray='6 4'/>`);
  const clearLabel = isShort(result)
    ? (isNarrow ? `last offer ${fmtMoney(cp)}/MWh` : `no price clears: last offer ${fmtMoney(cp)}/MWh`)
    : isNarrow
    ? `${fmtMoney(cp)}/MWh` + (cp < 0 ? ', paying' : '')
    : (cp < 0 ? `paying to generate: ${fmtMoney(cp)}/MWh clears` : `clears at ${fmtMoney(cp)}/MWh`);
  /* narrow, negative price: the line sits inside the bars that hang below £0, so the label starts at the left only when
     those bars leave room; otherwise it ends at the right edge, past them (shortened if it still would not fit) */
  let clearX = isNarrow ? x0 : x1, clearAnchor = isNarrow ? 'start' : 'end', clearText = clearLabel;
  if(isNarrow && cp < 0 && !isShort(result)){
    const w = t => ctx.measure(t, '700 12.5px ' + SANS);
    clearX = x1; clearAnchor = 'end';
    if(x1 - w(clearText) < negEndX + 6) clearText = `${fmtMoney(cp)}/MWh`;
  }
  P.push(txt(clearX, sy(cp) - 8, clearText, 12.5, clearCol, {anchor: clearAnchor, weight: 700}));

  // demand line — opts.demandLabel (opt-in, intraday) replaces the annotation
  // verbatim: its storage fleet nets demand through charge/discharge, so the
  // default `demand X GW` would quote a number the sliders no longer show.
  // Absent ⇒ today's label, byte-identical (golden-pinned).
  P.push(`<line class='demand-line' x1='${r2(sx(state.demand))}' y1='${r2(y0)}' x2='${r2(sx(state.demand))}' y2='${r2(y1)}' ` +
    `stroke='${C.ink}' stroke-width='1.5' stroke-dasharray='4 3'/>`);
  P.push(txt(sx(state.demand), y0 - 4, opts.demandLabel ?? `demand ${fmtGW(state.demand)} GW`, 12, C.ink, {anchor: 'middle', weight: 600}));

  // capacity axis ticks
  P.push(txt(x0, tickY, '0 GW', 11, C.muted));
  P.push(txt(x1, tickY, `${fmtGW(totalOffered)} GW offered`, 11, C.muted, {anchor: 'end'}));

  // rent legend — opts.legendStorageNote:false (opt-in, intraday) drops the
  // storage clause: its hourStack excludes every storage row, so the clause
  // describes a block that can't exist there. Absent/true ⇒ today's text,
  // byte-identical (golden-pinned). Narrow already omits the clause.
  if(showLegend){
    P.push(`<rect x='${tx}' y='${legendY - 11}' width='14' height='14' fill='${tint(C.accent)}' stroke='${C.accent}'/>`);
    P.push(txt(tx + 20, legendY, (isNarrow || opts.legendStorageNote === false)
      ? 'shaded = earns above running cost'
      : 'shaded = earns above running cost (storage: the arbitrage spread)', 11.5, C.muted));
  }

  // narrow drops the thin sliver labels — point at the tap callout for identifying them
  if(isNarrow){
    P.push(txt(x0, (showLegend ? legendY : tickY) + 22, 'Tap a band to name it.', 11, C.muted));
  }

  // verdict — export-only (HTML #verdict carries it on screen)
  if(showVerdict){
    const vy = (showLegend ? legendY : tickY) + 30;
    P.push(`<rect x='${tx - 16}' y='${r2(vy)}' width='4' height='${vLines.length * 22 + 8}' fill='${C.accent}'/>`);
    P.push(txt(tx, vy - 4, 'TRADE', 11.5, C.muted, {weight: 700, tracking: '.08em'}));
    vLines.forEach((l, i) => P.push(txt(tx, vy + 20 + i * 22, l, 15, C.ink)));
  }

  P.push('</svg>');
  return P.join('');
}

export function toMarkdown(state, result){
  const verdictText = buildVerdict(result, state);
  const lines = ['| Plant | Cost £/MWh | Dispatched GW | Not dispatched (GW) | Rent |', '|---|---|---|---|---|'];
  for(const g of result.sorted){
    if(g.capacity <= 0) continue;
    const pp = result.perPlant[g.name];
    lines.push(`| ${g.name} | ${fmtPrice(g.cost).replace('-', '−')} | ${fmtGW(pp.dispatchedMW)} | ${fmtGW(pp.strandedMW)} | ${isShort(result) ? 'no price clears' : fmtRent(pp.rent)} |`);
  }
  return `**Merit order**: ${verdictText}\n\n` + lines.join('\n') +
    (isShort(result)
      ? `\n\nNo price clears · demand ${fmtGW(state.demand)} GW · last offer ${result.marginalName} at ${fmtMoney(result.clearingPrice)}/MWh · ${fmtShort(result.unmet)} unmet`
      : `\n\nClears at ${fmtMoney(result.clearingPrice)}/MWh · demand ${fmtGW(state.demand)} GW` +
        (result.marginalName ? ` · marginal ${result.marginalName}` : '')) +
    `\n\nenergy.matthewgarner.me/merit-order`;
}
