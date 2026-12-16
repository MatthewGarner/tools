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

/* Fuel palette (redesign, 2026-12): colour by carbon. Fuels without combustion emissions keep a hue; the gas
   fleet is smoke, a grey ramp from the efficient band (light) to the dirty peakers (dark), and ember is left for
   money alone (the price line and the rent wash). Hydro and waste/CHP share a warm neutral. Validated with the
   dataviz validate_palette.js on the house paper, in stack adjacency order (wind, solar, nuclear, storage,
   biomass, imports): light #faf8f2 worst adjacent ΔE 15+ normal, CVD pass, solar and hydrogen under 3:1 and
   carried by in-place labels; dark #24212c all checks pass. */
/* thermal ramp: 5 gas efficiency steps (cheap→dirty), then gas-CCS (index 5, a warm grey under a dot texture)
   and hydrogen (index 6, its own clean hue under a cross-hatch). CCS/H₂ colour is by TYPE (THERMAL_ORDER
   index), not cost; their textures and labels carry the distinction. */
export const MERIT_PALETTE = {
  light: {
    wind:'#3a6db0', solar:'#d49a0e', nuclear:'#6a4a9c', biomass:'#85941f',
    storage:'#00909a', imports:'#c0679f', other:'#a08f78',
    thermal:['#aaa3b2', '#918a9a', '#787181', '#605a69', '#4a4453', '#a39e94', '#2ba4c8'],
  },
  dark: {
    wind:'#6a98e0', solar:'#c38f22', nuclear:'#9a7fd8', biomass:'#9a9a32',
    storage:'#1fb0a8', imports:'#d47cb6', other:'#8a7b66',
    thermal:['#7a7386', '#8f889b', '#a49eb0', '#bab4c5', '#d0cbd9', '#8e897d', '#3fb0d6'],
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

export function buildVerdict(result, state){ return verdictSentences(result, state).join(' '); }

/* The live page sets the first sentence group as the lead and the rest as quieter notes; exports and Markdown keep
   the joined paragraph (buildVerdict), so the two never drift. */
export function verdictSentences(result, state){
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
  return parts;
}

/* The price axis fits the offers: the top is the next round step above the dearest offer (and above the clearing
   price, which an edit can push past it), the foot is £0 unless an offer bids below zero. The app holds a top
   during a live drag (opts.priceTop) so the axis can grow mid-gesture but never shrinks under the pointer. */
export function priceStep(span){ return span <= 120 ? 20 : span <= 300 ? 50 : span <= 600 ? 100 : 200; }
export function priceDomain(result, priceTop){
  const offers = result.sorted.filter(g => g.capacity > 0).map(g => g.cost);
  const hi = Math.max(60, result.clearingPrice, ...offers) * 1.04;
  const lo = Math.min(0, result.clearingPrice, ...offers);
  const fine = priceStep(hi - lo) / 2;   // the ceiling rounds to half a grid step, so a £312 peaker gets £350, not £400
  const top = Math.max(Math.ceil(hi / fine) * fine, priceTop || 0);
  const foot = lo < 0 ? -Math.ceil((-lo * 1.12) / fine) * fine : 0;
  return {top, foot, step: priceStep(top - foot)};
}

export function renderStack(state, ctx, opts = {}){
  useFace(ctx);
  const C = ctx.colors;
  const P8 = ctx.palette;
  const result = dispatch(state.generators, state.demand);
  const cp = result.clearingPrice;
  const short = isShort(result);

  const NARROW = 520;
  const isNarrow = !!(ctx.width && ctx.width < NARROW);
  const W = ctx.width ?? 1200;
  const x0 = isNarrow ? 44 : 116, x1 = W - (isNarrow ? 14 : 32);   // x0 is shared with Intraday's price-shape plot
  const tx = opts.textEdge ?? x0;   // text blocks (legend, verdict) start here; the plot stays at x0. An export sets it to the page's own text edge.
  const handle = !!opts.handle;     // Merit order's own demand tag (the drag handle); Intraday labels demand instead
  const y0 = handle ? 52 : 40, chartH = opts.plotHeight ?? 320, y1 = y0 + chartH;

  const {top: pMax, foot: pMin, step} = priceDomain(result, opts.priceTop);
  const totalOffered = result.sorted.reduce((s, g) => s + g.capacity, 0);
  const maxX = Math.max(totalOffered, state.demand, 1) * 1.04;

  const sx = gw => x0 + (Math.max(0, gw) / maxX) * (x1 - x0);
  const sy = price => y1 - ((price - pMin) / (pMax - pMin)) * (y1 - y0);
  const zeroY = sy(0), demandX = sx(state.demand);
  const priced = !!result.marginalName && !short;
  const darkPaper = /^#[0-9a-f]{6}$/i.test(C.bg) && parseInt(C.bg.slice(1, 3), 16) < 128;
  /* the wash is the accent at low opacity, in any colour format (a palette may hand over #08c); weaker on dark paper,
     where ember at the light strength turns brown */
  const washFill = `fill='${C.accent}' fill-opacity='${darkPaper ? 0.13 : 0.18}'`;

  // --- plant blocks, the rent wash and the axis-label runs ---
  const blocks = [], rent = [], runs = [];
  let before = 0, marginalBox = null;
  for(const g of result.sorted){
    const pp = result.perPlant[g.name];
    if(g.capacity > 0){
      const xA = sx(before), xB = sx(before + pp.dispatchedMW), xC = sx(before + g.capacity);
      const inset = xC - xA > 4 ? 0.75 : 0;   // a hairline of paper between neighbouring blocks
      const flat = Math.abs(sy(g.cost) - zeroY) < 3;   // a £0 offer is flat: a 3px strip on the floor keeps its colour visible
      const yTop = flat ? zeroY - 3 : Math.min(sy(g.cost), zeroY), h = flat ? 3 : Math.abs(sy(g.cost) - zeroY);
      const fill = famColour(g, P8);
      const texId = g.storage ? 'mo-hatch' : g.family === 'ccs' ? 'mo-dots' : g.family === 'hydrogen' ? 'mo-cross' : null;
      const texAttr = g.storage ? " data-storage='1'" : g.family === 'ccs' ? " data-tex='ccs'" : g.family === 'hydrogen' ? " data-tex='h2'" : '';
      const label = `${g.name}: ${fmtMoney(g.cost)}/MWh, ${fmtGW(pp.dispatchedMW)} GW dispatched`;
      const row = [`<g data-plant='${esc(g.name)}'${texAttr} tabindex='0' role='button' aria-label='${esc(label)}'>`];
      if(pp.dispatchedMW > 0){
        const a = xA + inset, b = pp.strandedMW > 0 ? xB : xC - inset;
        row.push(`<rect x='${r2(a)}' y='${r2(yTop)}' width='${r2(Math.max(0.5, b - a))}' height='${r2(h)}' fill='${fill}'/>`);
        if(texId) row.push(`<rect x='${r2(a)}' y='${r2(yTop)}' width='${r2(Math.max(0.5, b - a))}' height='${r2(h)}' fill='url(#${texId})'/>`);
        if(result.marginalName === g.name && b - a > 3)   // the price-setter: an inset ember edge
          row.push(`<rect class='marginal' x='${r2(a + 1)}' y='${r2(yTop + 1)}' width='${r2(b - a - 2)}' height='${r2(Math.max(0.5, h - 2))}' fill='none' stroke='${cp < 0 && !short ? C.err : C.accent}' stroke-width='2'/>`);
        if(result.marginalName === g.name) marginalBox = {a, b, yTop, h, name: g.name};
      }
      if(pp.strandedMW > 0){   // offered, not needed: an outline, so the paid stack reads solid against it
        const a = pp.dispatchedMW > 0 ? xB : xA + inset, b = xC - inset;
        row.push(`<rect class='idle' x='${r2(a + 0.5)}' y='${r2(yTop + 0.5)}' width='${r2(Math.max(0.5, b - a - 1))}' height='${r2(Math.max(0.5, h - 1))}' ` +
          `fill='${fill}' fill-opacity='0.14' stroke='${fill}' stroke-opacity='0.75' stroke-width='1'/>`);
      }
      row.push('</g>');
      blocks.push(row.join(''));
      if(priced && pp.dispatchedMW > 0) rent.push({xA, xB, y: g.cost >= cp ? sy(cp) : g.cost >= 0 ? yTop : cp >= 0 ? zeroY : sy(g.cost)});   // down to the block's drawn top
      const last = runs[runs.length - 1];
      if(last && last.family === g.family){ last.x1gw = before + g.capacity; last.count++; last.name = g.name; }
      else runs.push({family: g.family, name: g.name, x0gw: before, x1gw: before + g.capacity, count: 1});
    }
    before += g.capacity;
  }

  /* narrow: the caption row drops to clear rotated fuel labels that could reach it */
  const cw = t => ctx.measure(t, '12px ' + SANS) + 6, cw1 = cw(`${fmtGW(totalOffered)} GW offered`), cw0 = cw('0 GW');
  const runLabel = run => run.count > 1 ? (FAM_LABEL[run.family] || run.name) : run.name;
  const reach = isNarrow ? Math.max(0, ...runs.filter(run => sx(run.x1gw) - sx(run.x0gw) >= 22).map(run => {
    const lw = ctx.measure(runLabel(run), '600 11px ' + SANS), mid = (sx(run.x0gw) + sx(run.x1gw)) / 2;
    return mid - lw * 0.82 - 8 < x0 + cw0 || mid + 8 > x1 - cw1 ? lw * 0.57 + 40 : 0;   // 8px: a rotated glyph's top leans past its end
  })) : 0;
  const tickY = y1 + Math.max(isNarrow ? 46 : (opts.labelCollide === 'stagger' ? 62 : 48), reach);
  const showLegend = priced && result.totalRent > 0;
  const legendY = tickY + 30;
  const showVerdict = !!opts.forExport;
  const verdictText = buildVerdict(result, state);
  const vLines = wrapText(verdictText, '15px ' + SANS, Math.min(x1, W - 32) - tx, ctx.measure);   // text keeps the old 32px margin; only the plot widened
  const vBlockH = vLines.length * 22 - 6;   // the block ends on the last line's baseline; 24 of foot follow
  const verdictTopBase = (showLegend ? legendY : tickY) + 34;
  const H = Math.round((showVerdict ? verdictTopBase + vBlockH : verdictTopBase) + 24);

  const P = [];
  P.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${SANS}"${FIG}>`);
  P.push(`<defs>` +
    `<pattern id='mo-hatch' width='6' height='6' patternUnits='userSpaceOnUse' patternTransform='rotate(45)'>` +
    `<line x1='0' y1='0' x2='0' y2='6' stroke='${C.bg}' stroke-width='1.6' opacity='0.55'/></pattern>` +
    `<pattern id='mo-dots' width='6' height='6' patternUnits='userSpaceOnUse'>` +
    `<circle cx='3' cy='3' r='1.15' fill='${C.bg}' opacity='0.6'/></pattern>` +
    `<pattern id='mo-cross' width='7' height='7' patternUnits='userSpaceOnUse'>` +
    `<path d='M0 0 L7 7 M7 0 L0 7' stroke='${C.bg}' stroke-width='1' opacity='0.5'/></pattern>` +
    `</defs>`);
  P.push(`<rect width='${W}' height='${H}' fill='${C.bg}'/>`);

  // price grid: recessive hairlines at round steps, labelled at the left; the unit heads the axis
  const yEnd = x0 - 10;
  P.push(isNarrow ? txt(2, y0 - (handle ? 32 : 18), '£/MWh', 12, C.muted) : txt(yEnd, y0 - (handle ? 32 : 18), '£/MWh', 12, C.muted, {anchor: 'end'}));
  for(let v = pMin; v <= pMax + 1e-9; v += step){
    const y = sy(v);
    if(Math.abs(v) > 1e-9) P.push(`<line x1='${r2(x0)}' y1='${r2(y)}' x2='${r2(x1)}' y2='${r2(y)}' stroke='${C.border}' stroke-width='1' opacity='0.6'/>`);
    if(!priced || Math.abs(y - sy(cp)) > 16) P.push(txt(yEnd, y + 4, fmtMoney(v), 12, C.muted, {anchor: 'end'}));   // the price tag covers its neighbour
  }

  // negative-price warning band: backdrop, before the bars
  if(cp < 0 && !short){
    P.push(`<rect class='negative-band' x='${r2(x0)}' y='${r2(zeroY)}' width='${r2(x1 - x0)}' height='${r2(y1 - zeroY)}' fill='${tint(C.err)}'/>`);
  }

  P.push(`<g class='stack' data-zero='${r2(zeroY)}' data-plot='${r2(x0)} ${r2(y0)} ${r2(x1)} ${r2(y1)}'>`, ...blocks, '</g>');   // the plot box, for geometry checks
  /* the wash is one shape: down from the price level to each running block's top, so it reads as one pool, not a fence */
  if(rent.length && rent.some(r => Math.abs(r.y - sy(cp)) > 0.5)){
    const py = r2(sy(cp)), pts = [`M${r2(rent[0].xA)} ${py}`, `L${r2(rent[rent.length - 1].xB)} ${py}`];
    for(let i = rent.length - 1; i >= 0; i--) pts.push(`L${r2(rent[i].xB)} ${r2(rent[i].y)}`, `L${r2(rent[i].xA)} ${r2(rent[i].y)}`);
    P.push(`<g class='rent-wash' data-flip='rent'><path class='rent' d='${pts.join(' ')} Z' ${washFill}/></g>`);
  }

  // £0: the floor of the stack
  P.push(`<line class='zero-line' x1='${r2(x0)}' y1='${r2(zeroY)}' x2='${r2(x1)}' y2='${r2(zeroY)}' stroke='${C.muted}' stroke-width='1'/>`);
  if(pMin < 0 && (!priced || Math.abs(zeroY - sy(cp)) > 16)) P.push(txt(yEnd, zeroY + 4, '£0', 12, C.muted, {anchor: 'end'}));

  // fuel runs under the floor (in-place identity — never colour-only)
  // opts.labelCollide === 'drop' (opt-in) suppresses colliding desktop labels, keeping the wider run's
  let labelRuns = runs.map(run => ({...run, row: 0}));
  if(!isNarrow && opts.labelCollide === 'stagger'){   // a colliding label drops to a second row before it is dropped
    const rows = [[], []]; labelRuns = [];
    for(const run of runs){
      const midX = (sx(run.x0gw) + sx(run.x1gw)) / 2, half = ctx.measure(runLabel(run), '600 12px ' + SANS) / 2;
      const box = {left: midX - half, right: midX + half};
      const row = rows.findIndex(r => !r.length || box.left > r[r.length - 1].right + 8);
      if(row < 0) continue;
      rows[row].push(box); labelRuns.push({...run, row});
    }
  } else if(!isNarrow && opts.labelCollide === 'drop'){
    const kept = [];
    for(const run of runs){
      const midX = (sx(run.x0gw) + sx(run.x1gw)) / 2;
      const halfLabelW = ctx.measure(runLabel(run), '600 12px ' + SANS) / 2;
      const cand = {run, runW: sx(run.x1gw) - sx(run.x0gw), left: midX - halfLabelW, right: midX + halfLabelW};
      const prev = kept[kept.length - 1];
      if(prev && cand.left < prev.right + 7){
        if(cand.runW > prev.runW) kept[kept.length - 1] = cand;
        continue;
      }
      kept.push(cand);
    }
    labelRuns = kept.map(k => ({...k.run, row: 0}));
  }
  const floorY = Math.max(zeroY, y1);
  for(const run of labelRuns){
    const label = runLabel(run);
    const midX = (sx(run.x0gw) + sx(run.x1gw)) / 2;
    if(isNarrow){   // rotate so fuel labels don't overlap in a narrow stack
      if(sx(run.x1gw) - sx(run.x0gw) < 22) continue;   // thin slivers: tap a block to name it
      P.push(`<g transform='rotate(-35 ${r2(midX)} ${r2(floorY + 26)})'>` +
        txt(midX, floorY + 26, label, 11, C.muted, {anchor: 'end', weight: 600}) + '</g>');
    } else
      P.push(txt(midX, floorY + 22 + run.row * 16, label, 12, C.muted, {anchor: 'middle', weight: 600}));
  }

  // the clearing price: a level drawn from the axis to the demand line, and no further — only running plant is paid it
  if(result.marginalName){
    const py = sy(cp), col = cp < 0 && !short ? C.err : C.accent;
    const tagText = fmtMoney(cp), tagFont = '700 14px ' + SANS;
    const tagW = Math.ceil(ctx.measure(tagText, tagFont)) + 14, tagX = x0 - tagW - 2;
    const lineEnd = Math.max(x0 + 1, demandX);
    P.push(`<g class='price' data-flip='price'>` +
      `<line class='clearing-line' x1='${r2(x0)}' y1='${r2(py)}' x2='${r2(lineEnd)}' y2='${r2(py)}' stroke='${col}' stroke-width='2.5'` +
      (short ? ` stroke-dasharray='6 4'` : '') + `/>` +
      `<rect class='price-tag' x='${r2(tagX)}' y='${r2(py - 12)}' width='${tagW}' height='24' fill='${col}'/>` +
      txt(tagX + tagW / 2, py + 5, tagText, 14, C.bg, {anchor: 'middle', weight: 700}) +
      `</g>`);

    /* one label on the level, naming the plant and the state: above the line, ending at the demand line; below it
       when the price is negative (the negative band is clear there, the block above it is not) */
    const name = marginalBox ? marginalBox.name : result.marginalName;
    const say = short ? (isNarrow ? 'last offer' : `${name}: last offer, no price clears`)
      : cp < 0 ? (isNarrow ? `${name}, paying` : `${name} sets the price: paying to generate`)
      : (isNarrow ? name : `${name} sets the price`);
    const w = ctx.measure(say, '700 12px ' + SANS);
    const y = cp < 0 && !short ? py + 19 : py - 9;
    const right = demandX - 8, fitsLeft = right - w >= x0 + 8;
    P.push(`<g class='marginal-label'>` + txt(fitsLeft ? right : Math.min(demandX + 8, x1 - w), y, say, 12, col, {anchor: fitsLeft ? 'end' : 'start', weight: 700, halo: C.bg}) + '</g>');
  }

  // demand: a line from the top of the plot to the floor, with Merit order's own tag as its handle
  const dTop = handle ? y0 - 8 : y0;
  P.push(`<g class='demand' data-flip='demand'>` +
    `<line class='demand-line' x1='${r2(demandX)}' y1='${r2(dTop)}' x2='${r2(demandX)}' y2='${r2(floorY)}' stroke='${C.ink}' stroke-width='1.5'/>`);
  if(handle){
    const t = `${fmtGW(state.demand)} GW`, tw = Math.ceil(ctx.measure(t, '700 13px ' + SANS)) + 40;
    const hx = Math.max(2, Math.min(W - tw - 2, demandX - tw / 2)), hy = y0 - 36;
    const chev = (cx, d) => `<path d='M${r2(cx + 2.5 * d)} ${hy + 8} L${r2(cx - 2.5 * d)} ${hy + 14} L${r2(cx + 2.5 * d)} ${hy + 20}' fill='none' stroke='${C.bg}' stroke-width='1.6'/>`;
    P.push(`<rect class='demand-tag' x='${r2(hx)}' y='${hy}' width='${tw}' height='28' fill='${C.ink}'/>` +
      chev(hx + 11, 1) + chev(hx + tw - 11, -1) +
      txt(hx + tw / 2, hy + 19, t, 13, C.bg, {anchor: 'middle', weight: 700}));
  } else {
    P.push(txt(demandX, y0 - 8, opts.demandLabel ?? `demand ${fmtGW(state.demand)} GW`, 12, C.ink, {anchor: 'middle', weight: 600}));
  }
  P.push('</g>');

  // capacity axis ends
  P.push(txt(x0, tickY, '0 GW', 12, C.muted));
  P.push(txt(x1, tickY, `${fmtGW(totalOffered)} GW offered`, 12, C.muted, {anchor: 'end'}));

  if(showLegend){
    P.push(`<rect x='${tx}' y='${legendY - 11}' width='14' height='14' ${washFill}/>`);
    P.push(txt(tx + 22, legendY, isNarrow ? 'Earned above running cost'   // the tile's name; the long form overflows a 320 phone
      : opts.legendStorageNote === false ? 'What each plant earns above running cost'
      : 'What each plant earns above running cost (for storage, the arbitrage spread)', 12, C.muted));
  }
  if(isNarrow && !opts.forExport) P.push(txt(x0, (showLegend ? legendY : tickY) + 22, 'Tap a block to name it.', 12, C.muted));   // a picture cannot be tapped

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
