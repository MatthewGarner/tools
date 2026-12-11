/* Pure renderer: runDay() result → the price-shape SVG. x = hour 0..23,
   y = £/MWh. The flat (achieved) price line is drawn as SEGMENTS coloured by
   the marginal unit's fuel-family hue (the same colour language as the stack
   card above) — so the line itself teaches which plant sets each hour's price;
   the raw shape rides behind it as a muted dashed ghost. A muted night wash
   sits outside sunrise..sunset and a solar wash inside, both driven by
   p.sunrise/p.sunset so the season presets move them. Changeover verticals are
   short top ticks with staggered labels; the scrub cursor is an ink dashed
   line, distinct from everything. Charge/discharge bars in a strip under the
   axis, storage hue (tinted fill, never colour-alone: bars carry ▲/▼ direction
   via position); at fleet 0 the strip band is dropped and the canvas shrinks.
   Under the strip, the STATE-OF-CHARGE lane: the bars are per-hour FLOWS, soc is
   their integral — the stock — so it gets its own lane on its own GWh scale,
   scaled to the tank's CAPACITY (a fleet that only fills to 43% draws a ribbon at
   43%; scaling to the day's own peak would flatter it). Never overlaid on the
   price plot: £/MWh and GWh don't share an axis, and a "full" line inside that
   plot reads as a price. Narrow (<520px): 12-hourly axis labels + short strip and
   soc captions. Changeover labels flip to end-anchor near the right edge at ANY
   width (h23 changeovers sit ON it).

   House anatomy: an in-plane letterspaced title (both screen + export, merit-
   order's exact style). forExport additionally gets a page bg + chart-card
   rect, an export date top-right, labelled as such (only when ctx.today is a string — pure/deterministic
   otherwise), a metrics line, and the verdict wrapped to the plot width in its
   own band below the strip — the root height grows to hold it. The plot-left
   constant matches renderStack's (116 wide / 44 narrow) so the two cards' plots
   share edges.

   XML discipline: all text goes through txt() (it escapes internally — never
   esc() it again); hand-built tags single-quoted, numbers/tokens only; empty-
   string data-* attributes (never bare). Root <svg> carries double-quoted
   integer width/height so the PNG export path (svgToCanvas) can read them; the
   rest of the root attrs — including font-family, matching roadmap/map/tree's
   convention — stay single-quoted. Text metrics come from ctx.measure (app-
   common's canvas measure); the char-width fallback keeps the module pure in
   node. opts.upTo (hour index): the flat segments and raw ghost truncate to
   hours ≤ upTo and changeover labels ahead of it are suppressed — "the price
   shape draws itself" during Play; the storage strip stays full (it reads as
   planned/kept, not as unrevealed future) and forExport never passes upTo. */
import {wrapText, esc} from '../../assets/svg.js';
import {SANS, FIG, txt, useFace} from './face.js';
import {clearOfLine} from '../../assets/label-geometry.js';
import {THERMAL_ORDER} from '../merit-order/diagram.js';   // shared fuel-family colour order (was a local copy)

const r1 = n => Math.round(n * 10) / 10;
const fallbackMeasure = (t, font) => parseFloat(font) * 0.55 * t.length;

/* Marginal-name → colour, mirroring merit-order's famColour: gas efficiency
   bands step through the thermal tonal ramp (cheap→dirty); everything else
   takes its fuel-family hue. The name is all render-day carries from the engine
   (day.js is unchanged), so the family map is local; an unknown name falls back
   to a neutral grey (never leaks the raw string into a colour attribute). */
const NAME_FAMILY = {
  'Wind': 'wind', 'Solar': 'solar', 'Hydro': 'other', 'Nuclear': 'nuclear',
  'Waste/CHP': 'other', 'Biomass': 'biomass', 'Imports': 'imports',
  'BESS': 'storage', 'Pumped storage': 'storage',
};
function segColour(name, palette){
  const ti = THERMAL_ORDER.indexOf(name);
  if(ti >= 0) return palette.thermal[Math.min(ti, palette.thermal.length - 1)];
  const fam = NAME_FAMILY[name];
  return (fam && palette[fam]) || '#888888';
}

/* The line AND its one key figure, together, so the two can never drift (Swiss
   6c). `fig` must appear verbatim in `line` — assets/verdict.js splits on the
   FIRST occurrence, which is why the storage branch quotes the compound
   "£3 of the £117" rather than a bare "£3": a small per-MW number is a prefix
   of an earlier £ figure in the same sentence often enough to matter (perMW 1
   would have inked the "£1" inside "£117"). Claude Design file 43 inks exactly
   this pair — "£5,900 of £8,140" — so the compound is the mockup's own shape. */
export function buildDayVerdictParts(result, p){
  const {raw, flat, sched, achievedMargin, plannedMargin, dischargedGWh, droppedGWh} = result;
  const at = h => String(h).padStart(2, '0') + ':00';
  const req = (a, b) => Math.round(a) === Math.round(b);
  // plateau: report "from hh:00" when the extreme extends over a run of equal-
  // priced hours (a flat-topped peak/trough), else the single hour "at hh:00"
  const extremeAt = (prices, hour) => {
    let s = hour; while(s > 0 && req(prices[s - 1], prices[hour])) s--;
    let e = hour; while(e < 23 && req(prices[e + 1], prices[hour])) e++;
    return e > s ? `from ${at(s)}` : `at ${at(hour)}`;
  };

  // name the price-SETTER, collapsing the gas efficiency bands (CCGT/OCGT) to
  // "gas" — the fuel family, not the specific plant; other units read as-is
  const setter = name => /^(CCGT|OCGT)/.test(name) ? 'Gas' : name;
  if(p.fleetGW <= 0){
    const {prices, hours, troughHour, peakHour} = raw;
    const top = setter(hours[peakHour].marginal), bottom = setter(hours[troughHour].marginal);
    const peak = `the £${Math.round(prices[peakHour])} peak ${extremeAt(prices, peakHour)}`;
    const floor = `the £${Math.round(prices[troughHour])} floor ${extremeAt(prices, troughHour)}`;
    return {fig: `£${Math.round(raw.spread)}`,
      line: `The day's spread is £${Math.round(raw.spread)}` +
        (top === bottom ? `. ${top} sets both ends of the day: ${peak} and ${floor}.` : `. ${top} sets ${peak}. ${bottom} sets ${floor}.`)};
  }
  // empty book: a fleet that finds nothing worth trading (spread too thin to
  // cover the round-trip loss) — distinct from a fleet that trades and flattens
  if(dischargedGWh <= 0.05 && droppedGWh > 0.05){
    // the plan traded on the raw day and none of it survives: the fleet's own price move is what closes the spread
    return {fig: `£${Math.round(raw.spread)}`,
      line: `${r1(p.fleetGW)} GW of storage plans to trade on the day's £${Math.round(raw.spread)} spread, but its own trading closes the spread. No trade still pays after the fleet has moved the price.`};
  }
  if(dischargedGWh <= 0.05){
    return {fig: `£${Math.round(raw.spread)}`,
      line: `${r1(p.fleetGW)} GW of storage has no trade that pays. The day's spread (£${Math.round(raw.spread)}) is thinner than the round-trip loss.`};
  }
  const perMW = Math.round(achievedMargin / p.fleetGW);
  const perMWPlanned = Math.round(plannedMargin / p.fleetGW);
  // verb honesty: only claim "flattens X → Y" when the spread actually drops by
  // a whole pound; a small fleet that trades without moving the peak/trough
  // "leaves the day's spread at X"
  const Xr = Math.round(raw.spread), Yr = Math.round(flat.spread);
  /* "leaves the spread at £X" reads as a contradiction beside a margin that falls with fleet size, so say
     what is true of the hours: the extremes the spread is made of stay put, the hours the fleet trades
     (the only ones whose net demand it changes) move. Said only when both are so. */
  const top = a => Math.round(Math.max(...a)), bottom = a => Math.round(Math.min(...a));
  const extremesStay = top(flat.prices) === top(raw.prices) && bottom(flat.prices) === bottom(raw.prices);
  const tradedMove = flat.hours.some((x, h) => (sched.charge[h] > 0.01 || sched.discharge[h] > 0.01) &&
    Math.abs(flat.prices[h] - raw.prices[h]) >= 0.5);
  const verb = (Xr - Yr >= 1)
    ? `flattens the day's spread from £${Xr} to £${Yr}`
    : `leaves the day's spread at £${Xr}` +
      (extremesStay && tradedMove ? ' (the highest and lowest hourly prices stay, and the hours that it trades move)' : '');
  /* Tank, not dropped-GWh: a bare "6.9 GWh" has no denominator; "43% of the tank"
     carries its own scale and is the number the SoC lane draws. From PEAK SoC/cap —
     the lane's own number — so line and ribbon can never disagree. "The day it MADE"
     stays true even when max−min doesn't move (6 GW × 1 h remakes the mid-day prices
     without shifting the spread). Gated on droppedGWh (only when the back-off really
     cut the plan) and ≤95% (a marginal trim is not a lesson). */
  const cap = p.fleetGW * p.fleetH;
  const pct = cap > 0 ? Math.round(100 * Math.max(...sched.soc) / cap) : 0;
  const tank = (droppedGWh > 0.05 && pct <= 95)
    ? ` The prices that the fleet makes pay for only ${pct}% of its energy capacity.`
    : '';
  /* "Even with perfect foresight" amplifies rather than hedges — it knows the whole
     day and STILL keeps £3 of £117 — and stamps the scope on a line built to travel:
     the kept figure is a ceiling (no degradation, no forecast error) and exports
     quote it without the about copy attached. */
  return {fig: `£${perMW} of the £${perMWPlanned}`,
    line: `${r1(p.fleetGW)} GW × ${r1(p.fleetH)} h of storage ${verb}. Even with perfect foresight and one cycle a day it keeps £${perMW} of the £${perMWPlanned} per MW per day that it planned on the raw shape.${tank}`};
}

/* The export's limitation line: the scope of the "perfect foresight" the verdict quotes. */
export const DAY_LIMITATION = 'The day shape and the GB fleet are illustrative and fixed. The fleet has perfect foresight and one cycle a day. The model has no network constraints. The export date is not the date of the day shown.';

/* The plain line — every existing consumer (the export SVG, the markdown, the
   aria-label) wants only this. */
export function buildDayVerdict(result, p){
  return buildDayVerdictParts(result, p).line;
}

/* The live outcome line. With no fleet the day has one spread, so only the raw one is quoted. */
export function outcomeLine(result, p){
  const raw = `Illustrative day · raw spread £${Math.round(result.raw.spread)}`;
  return (p.fleetGW > 0 ? `${raw} → with fleet £${Math.round(result.flat.spread)}/MWh` : `${raw}/MWh`);
}

/* The inputs behind a day, as the receipt and the Markdown both state them. */
export const assumptionLines = p => [
  `Demand trough ${p.trough} / peak ${p.peak} GW · solar peak ${p.solarPeak} GW, sunrise ${p.sunrise}:00 / sunset ${p.sunset}:00 · wind ${Math.round(p.wind*100)}%.`,
  `Gas ${p.gas} p/th · carbon £${p.carbon}/t · fleet ${p.fleetGW} GW × ${p.fleetH} h · round-trip efficiency ${Math.round(p.rte*100)}%.`,
];

export function renderDay(result, p, ctx, opts = {}){
  useFace(ctx);
  const {width, colors} = ctx;
  const measure = ctx.measure || fallbackMeasure;
  const isNarrow = width < 520;
  const storageHue = ctx.palette.storage;
  const solarHue = ctx.palette.solar;
  const gridCol = colors.grid || colors.border || colors.muted;   // themeColors() omits grid on screen
  const {raw, flat, sched} = result;
  const hasFleet = p.fleetGW > 0 && result.dischargedGWh > 0;
  const upTo = opts.upTo;   // draw-as-you-play: truncate the drawn shape to hours ≤ upTo
  const at = h => String(h).padStart(2, '0') + ':00';

  const PLOT_L = isNarrow ? 44 : 116;                   // S1: share renderStack's plot-left
  const M = {l: PLOT_L, r: 32, t: opts.forExport ? 54 : 34};   // top holds the title (+ metrics on export)
  const plotH = 304;                                    // fixed: fleet / no-fleet share the price-shape proportions
  const plotW = width - M.l - M.r;
  const plotBottom = M.t + plotH;
  /* The strip shows FLOWS (charge/discharge per hour); soc is their integral —
     the STOCK. It gets its own lane on its own GWh scale, never overlaid on the
     price plot: £/MWh and GWh don't share an axis, and a "full" line drawn inside
     the price plot reads as a price (it landed on ~£34 when we tried it). */
  const hasSoc = hasFleet && result.sched && result.sched.soc;
  const socLaneH = 40;
  // content-driven bottom: the strip band only when a fleet trades, else a bare
  // x-axis — so the fleet-0 canvas shrinks instead of reserving an empty strip
  // soc lane: 22 gap + 40 lane + 14 caption + 4 under it
  const belowBand = (hasFleet ? 82 : 22) + (hasSoc ? socLaneH + 30 : 0);
  const baseH = plotBottom + belowBand;

  const dataMaxP = Math.max(...raw.prices, ...flat.prices, 10);
  const minP = Math.min(0, ...raw.prices, ...flat.prices);
  const step = dataMaxP > 150 ? 50 : 25;
  // headroom: pad the domain up to the next gridline so a LABELLED line always
  // sits at/above the data max (an unpadded domain let the true peak float above
  // the topmost label with no reference line)
  const maxP = Math.ceil(dataMaxP / step) * step;
  const x = h => M.l + (h / 23) * plotW;
  const y = v => M.t + plotH - ((v - minP) / (maxP - minP)) * plotH;

  // export verdict: wrapped to the plot width, its own band below the strip
  // caption (or the x labels when no strip) — the canvas grows to hold it
  const vLines = opts.forExport ? wrapText(buildDayVerdict(result, p), '12px ' + SANS, plotW, measure) : [];
  /* Hangs off the BOTTOM OF THE CANVAS, never a hand-copied offset: it used to be
     `plotBottom + (hasFleet ? 79 : 16)`, which stopped tracking the canvas the moment
     the SoC lane grew it — the verdict printed over the ribbon in every export. From
     baseH it can't drift when the next lane lands. (−3/−6 reproduce the old offsets.) */
  const bandBottom = baseH - (hasFleet ? 3 : 6);   // last drawn baseline: strip/soc caption, or x-labels
  const vy0 = bandBottom + 24, vLineH = 18;
  const H = opts.forExport ? Math.max(baseH, Math.round(vy0 + (vLines.length - 1) * vLineH + 12)) : baseH;

  /* pure display — no data-edit targets here, so a role="img" summary is
     safe (it never hides interactive descendants); the same text is also
     mirrored as HTML next to this chart (#verdict, app.js) */
  const parts = [`<svg width="${width}" height="${H}" viewBox='0 0 ${width} ${H}' xmlns='http://www.w3.org/2000/svg' font-family='${SANS}'${FIG} data-tool='intraday' role="img" aria-label="${esc(buildDayVerdict(result, p))}">`];

  // export chrome: page bg + chart card so the PNG stands alone in a deck
  if(opts.forExport){
    parts.push(`<rect x='0' y='0' width='${width}' height='${H}' fill='${colors.bg || colors.card}'/>`);
    const cardTop = M.t - 12, cardBottom = plotBottom + 8;
    parts.push(`<rect x='${r1(M.l - 16)}' y='${cardTop}' width='${r1(plotW + 32)}' height='${cardBottom - cardTop}' rx='0' fill='${colors.card}' stroke='${colors.border || colors.grid || colors.card}'/>`);
  }

  // house anatomy: in-plane letterspaced title (both screen + export)
  parts.push(txt(M.l, 20, isNarrow ? 'INTRADAY PRICE: £/MWh' : 'INTRADAY PRICE: £/MWh across 24 h',
    11.5, colors.muted, {weight: 700, tracking: '.08em'}));
  if(opts.forExport){
    if(typeof ctx.today === 'string')
      parts.push(txt(width - M.r, 20, 'Exported ' + ctx.today, 11, colors.muted, {anchor: 'end'}));
    const fleetTerm = p.fleetGW > 0 ? ` · fleet ${r1(p.fleetGW)} GW` : '';
    const metrics = isNarrow
      ? `spread £${Math.round(raw.spread)}${fleetTerm}`
      : `spread £${Math.round(raw.spread)} · trough ${at(raw.troughHour)} · peak ${at(raw.peakHour)}${fleetTerm}`;
    parts.push(txt(M.l, 38, metrics, 11, colors.muted));
  }

  // teaching surface: night wash outside sunrise..sunset, solar wash inside —
  // both from already-validated palette values (muted / MERIT_PALETTE.solar) at
  // low alpha on the card surface, so no new hue is introduced
  if(p.sunset > p.sunrise){
    const clamp = v => Math.max(M.l, Math.min(width - M.r, v));
    const xr = clamp(x(p.sunrise)), xs = clamp(x(p.sunset));
    const nightFill = colors.muted + '12', solarFill = solarHue + '1F';
    if(xr > M.l) parts.push(`<rect x='${r1(M.l)}' y='${r1(M.t)}' width='${r1(xr - M.l)}' height='${r1(plotH)}' fill='${nightFill}'/>`);
    if(xs < width - M.r) parts.push(`<rect x='${r1(xs)}' y='${r1(M.t)}' width='${r1(width - M.r - xs)}' height='${r1(plotH)}' fill='${nightFill}'/>`);
    parts.push(`<rect x='${r1(xr)}' y='${r1(M.t)}' width='${r1(xs - xr)}' height='${r1(plotH)}' fill='${solarFill}'/>`);
    const labelY = M.t + plotH - 8;
    if(xr - M.l > measure('NIGHT', '9px ' + SANS) + 12)
      parts.push(`<g opacity='0.6'>` + txt(M.l + 6, labelY, 'NIGHT', 9, colors.muted, {weight: 600, tracking: '.12em'}) + `</g>`);
    const solarLabel = isNarrow ? 'SOLAR' : 'SOLAR WINDOW';
    const sw = measure(solarLabel, '9px ' + SANS);
    if(xs - xr > sw + 12)   // the caption steps off the scrub cursor to the side with room
      parts.push(`<g opacity='0.6'>` + txt(clearOfLine((xr + xs) / 2, sw + solarLabel.length * 1.1 + 3, opts.cursor == null ? -1e9 : x(opts.cursor), xr, xs), labelY, solarLabel, 9, solarHue, {weight: 600, tracking: '.12em', anchor: 'middle'}) + `</g>`);
  }

  // y grid + labels (maxP is already padded to a step multiple, so the loop's
  // last iteration always lands a labelled line at/above the data peak)
  for(let v = Math.ceil(minP / step) * step; v <= maxP; v += step){
    parts.push(`<line x1='${M.l}' y1='${r1(y(v))}' x2='${width - M.r}' y2='${r1(y(v))}' stroke='${gridCol}' stroke-width='1'/>`);
    parts.push(txt(M.l - 8, y(v) + 4, `£${v}`, 11, colors.muted, {anchor: 'end'}));
  }
  // x labels every 6 h (12 h narrow)
  for(let h = 0; h <= 23; h += isNarrow ? 12 : 6)
    parts.push(txt(x(h), plotBottom + 16, `${String(h).padStart(2, '0')}:00`, 11, colors.muted, {anchor: 'middle'}));

  // raw shape: muted dashed ghost behind the coloured line (fleet only)
  if(hasFleet){
    const pts = upTo != null ? raw.prices.slice(0, upTo + 1) : raw.prices;
    parts.push(`<polyline data-raw-shape='' points='` +
      pts.map((v, h) => `${r1(x(h))},${r1(y(v))}`).join(' ') +
      `' fill='none' stroke='${colors.muted}' stroke-width='2' stroke-dasharray='5 4' opacity='0.55'/>`);
  }

  // flat (achieved) price line: one segment per hour-step, hued by that hour's
  // marginal fuel family (segColour, mirroring merit-order). Segments share
  // endpoints (round caps) so they read as one continuous line; the colour
  // changes exactly at a changeover tick. At fleet 0 flat === raw, so the
  // coloured line IS the lesson.
  const flatSegs = [];
  const lastSeg = upTo != null ? Math.min(upTo, 23) : 23;
  for(let h = 0; h < lastSeg; h++){
    const col = segColour(flat.hours[h].marginal, ctx.palette);
    flatSegs.push(`<line x1='${r1(x(h))}' y1='${r1(y(flat.prices[h]))}' x2='${r1(x(h + 1))}' y2='${r1(y(flat.prices[h + 1]))}' stroke='${col}' stroke-width='2.5' stroke-linecap='round'/>`);
  }
  parts.push(`<g data-flat-shape=''>` + flatSegs.join('') + `</g>`);

  // changeover ticks: short marks at the top of the plot where the incoming
  // marginal unit takes the price. Labels that would run off the canvas (h23
  // sits ON the right plot edge) anchor end — so a fixed tick-to-tick distance
  // can't tell crowding on its own: the last label often flips to end-anchor and
  // grows LEFTWARD, back over its neighbour. At narrow widths, measure each
  // label's real left/right extent (anchor-aware) and drop it if that box would
  // land within ~6px of the last one actually drawn — the tick always stays
  // (it's the honest signal). At non-narrow widths there's headroom to keep
  // every label: a colliding label drops to a second row (+12px) instead of
  // being dropped — two independent "last extent drawn" trackers, one per row.
  const TICK = 12;
  let lastLabelR = -Infinity;
  const rowR = [-Infinity, -Infinity];
  for(const c of flat.changeovers){
    const cx = x(c.h);
    parts.push(`<line x1='${r1(cx)}' y1='${M.t}' x2='${r1(cx)}' y2='${M.t + TICK}' stroke='${colors.accent}' stroke-width='1.5' opacity='0.7'/>`);
    if(upTo != null && c.h > upTo) continue;   // draw-as-you-play: no label ahead of the cursor
    const w = measure(c.to, '10px ' + SANS);
    const overflows = cx + 3 + w > width - (isNarrow ? 4 : 2);
    const labelL = overflows ? cx - 3 - w : cx + 3;
    let ly = M.t + 10;
    /* first row, beside its own tick: right of it, else left of it (anchor end), when that side is clear of every other tick and of the last label */
    const crossed = (l, r) => flat.changeovers.some(o => o !== c && x(o.h) > l - 3 && x(o.h) < r + 3);
    const side = isNarrow && [cx + 3, cx - 3 - w].find(l => l >= 4 && l + w <= width - 4 && !crossed(l, l + w) && l >= lastLabelR + 6);
    if(side !== undefined && side !== false){
      lastLabelR = side + w;
      parts.push(side < cx ? txt(cx - 3, ly, c.to, 10, colors.accent, {anchor: 'end'}) : txt(cx + 3, ly, c.to, 10, colors.accent));
      continue;
    }
    if(isNarrow){
      if(labelL < lastLabelR + 6) continue;
      lastLabelR = labelL + w;
      if(flat.changeovers.some(o => o !== c && x(o.h) > labelL - 3 && x(o.h) < labelL + w + 3)) ly += 12;   // a tick runs through it: second row, below the ticks
    } else {
      const row = labelL >= rowR[0] + 6 ? 0 : 1;
      rowR[row] = labelL + w;
      ly += row * 12;
    }
    parts.push(overflows ? txt(cx - 3, ly, c.to, 10, colors.accent, {anchor: 'end'}) : txt(cx + 3, ly, c.to, 10, colors.accent));
  }

  // storage strip: charge below the strip midline, discharge above; abandoned
  // (back-off-dropped) volumes as dashed unfilled ghosts stacked directly on
  // top of the kept bars. Strip is 40px tall and every non-zero bar gets a
  // MIN_BAR_H floor so a real-but-tiny kept/dropped volume never disappears.
  // Ghosts anchor off the (possibly floored) kept height, not the raw scaled
  // value, so kept+ghost always stack flush with no gap or overlap.
  if(hasFleet){
    const stripY = plotBottom + 28, stripH = 40, mid = stripY + stripH / 2;
    const barW = plotW / 24 * 0.7;
    const MIN_BAR_H = 2;
    const planSched = result.planSched;
    const barScale = (stripH / 2) / Math.max(...planSched.charge, ...planSched.discharge, 0.1);
    const barH = v => v > 0.01 ? Math.max(MIN_BAR_H, v * barScale) : 0;
    for(let h = 0; h < 24; h++){
      const dDis = planSched.discharge[h] - sched.discharge[h];
      const dChg = planSched.charge[h] - sched.charge[h];
      const keptDisH = barH(sched.discharge[h]), keptChgH = barH(sched.charge[h]);
      if(dDis > 0.01)
        parts.push(`<rect data-dropped='' x='${r1(x(h) - barW / 2)}' y='${r1(mid - keptDisH - barH(dDis))}' width='${r1(barW)}' height='${r1(barH(dDis))}' fill='none' stroke='${storageHue}' stroke-width='1' stroke-dasharray='3 2' opacity='0.55'/>`);
      if(dChg > 0.01)
        parts.push(`<rect data-dropped='' x='${r1(x(h) - barW / 2)}' y='${r1(mid + keptChgH)}' width='${r1(barW)}' height='${r1(barH(dChg))}' fill='none' stroke='${storageHue}' stroke-width='1' stroke-dasharray='3 2' opacity='0.55'/>`);
      if(keptDisH > 0)
        parts.push(`<rect data-discharge='' x='${r1(x(h) - barW / 2)}' y='${r1(mid - keptDisH)}' width='${r1(barW)}' height='${r1(keptDisH)}' fill='${storageHue}'/>`);
      if(keptChgH > 0)
        parts.push(`<rect data-charge='' x='${r1(x(h) - barW / 2)}' y='${r1(mid)}' width='${r1(barW)}' height='${r1(keptChgH)}' fill='${storageHue}' opacity='0.45'/>`);
    }
    parts.push(txt(M.l, stripY + stripH + 11,
      isNarrow ? 'dashed = dropped' : 'discharge ↑ / charge ↓ · dashed = planned, then dropped',
      10, colors.muted));

    /* ---- state of charge: the tank, on its own scale ----
       Scaled to CAPACITY, not to the day's own peak — so a fleet that only ever
       fills to 43% draws a ribbon that sits at 43%. That's the fact worth having:
       on most days the shape offers one profitable cycle, so the asset charges
       overnight, idles through the middle of the day and empties into the peak,
       never touching the top of its tank. Scaling to the peak would flatter it. */
    if(hasSoc){
      const soc = result.sched.soc;                       // 25 points: level at each hour boundary
      const cap = Math.max(p.fleetGW * p.fleetH, 0.001);  // GWh the fleet can hold
      const peak = Math.max(...soc);
      const bY = stripY + stripH + 22, bH = socLaneH;
      const yS = v => bY + bH - (Math.max(0, Math.min(v, cap)) / cap) * bH;
      parts.push(`<rect x='${r1(M.l)}' y='${r1(bY)}' width='${r1(plotW)}' height='${r1(bH)}' fill='${storageHue}' opacity='0.07'/>`);
      /* the level after each hour's trading, so a charge bar above lifts the
         ribbon in the same column — the bars are visibly this line's slope */
      const pts = [`${r1(M.l)},${r1(yS(soc[0]))}`];
      for(let h = 0; h < 24; h++) pts.push(`${r1(x(h))},${r1(yS(soc[h + 1]))}`);
      parts.push(`<path data-soc='' d='M${r1(M.l)},${r1(bY + bH)} L${pts.join(' L')} L${r1(x(23))},${r1(bY + bH)} Z' fill='${storageHue}' opacity='0.34'/>`);
      parts.push(`<polyline data-soc-line='' points='${pts.join(' ')}' fill='none' stroke='${storageHue}' stroke-width='2'/>`);
      parts.push(`<line x1='${r1(M.l)}' y1='${r1(bY)}' x2='${r1(M.l + plotW)}' y2='${r1(bY)}' stroke='${storageHue}' stroke-width='1' stroke-dasharray='2 3' opacity='0.55'/>`);
      parts.push(txt(M.l - 8, bY + 4, 'full', 9.5, colors.muted, {anchor: 'end'}));
      parts.push(txt(M.l - 8, bY + bH + 3, 'empty', 9.5, colors.muted, {anchor: 'end'}));
      /* the fact the ribbon exists to make: how much of the tank the day actually
         used. Wide: its own end-anchored line above the lane. Narrow: folded into
         the caption — as its own line it collided with the strip's caption. */
      const peakH = soc.indexOf(peak);
      const pct = Math.round(peak / cap * 100);
      parts.push(`<circle cx='${r1(x(Math.min(peakH, 23)))}' cy='${r1(yS(peak))}' r='2.5' fill='${storageHue}'/>`);
      if(!isNarrow)
        parts.push(txt(M.l + plotW, bY - 5,
          `peak ${r1(peak)} of ${r1(cap)} GWh (${pct}% of capacity)`, 10, colors.muted, {anchor: 'end'}));
      parts.push(txt(M.l, bY + bH + 14,
        isNarrow ? `state of charge: peak ${pct}% of capacity`
                 : 'state of charge',
        10, colors.muted));
    }
  }

  // scrub cursor: ink, dashed — distinct from the coloured line, the muted ghost
  // and the accent changeover ticks
  if(opts.cursor != null){
    parts.push(`<line data-cursor='${opts.cursor}' x1='${r1(x(opts.cursor))}' y1='${M.t}' x2='${r1(x(opts.cursor))}' y2='${r1(M.t + plotH)}' stroke='${colors.ink}' stroke-width='1.5' stroke-dasharray='2 3'/>`);
  }
  if(opts.forExport)
    parts.push(`<g data-verdict=''>` +
      vLines.map((l, i) => txt(M.l, vy0 + i * vLineH, l, 12, colors.ink)).join('') + `</g>`);

  parts.push('</svg>');
  return parts.join('');
}
