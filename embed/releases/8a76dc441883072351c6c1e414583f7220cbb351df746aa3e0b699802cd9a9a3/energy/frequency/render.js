// energy/frequency/render.js
/* Pure SVG painter: canonical trace scene → deck-ready frequency trace.
   renderTrace() remains a compatibility wrapper for a simulate() result.
   XML discipline: txt()/esc() for content; hand-built tags single-quoted,
   numbers only. Root <svg> carries double-quoted integer width/height so the
   PNG export path (svgToCanvas) can read them. */
import {txt, esc, wrapText} from '../../assets/svg.js';
import {verdict, effectiveInertia, fmtHz} from './engine.js';
import {buildTraceScene} from './scene.js';
import {placeTraceLabels} from './labels.js';

const FONT = "'Helvetica Neue',Helvetica,'Segoe UI',Roboto,sans-serif";   // Swiss Phase 4
const r2 = n => Math.round(n * 100) / 100;
const FALLBACK_COLORS = {bg: '#f7f8f6', ink: '#111', muted: '#666', accent: '#C05621', err: '#b00'};
export const TRACE_SVG_FRAME = {width: 1200, height: 520, x0: 64, x1: 1176, y0: 56, y1: 424};

export function projectTraceScene(scene, frame = TRACE_SVG_FRAME){
  const {x0, x1, y0, y1} = frame;
  return {
    x: time => x0 + ((time - scene.time.start) / (scene.time.end - scene.time.start)) * (x1 - x0),
    y: frequency => y1 - ((frequency - scene.frequency.min) /
      (scene.frequency.max - scene.frequency.min)) * (y1 - y0),
  };
}

export function renderTraceScene(scene, ctx = {}, {ariaLabel = 'Frequency trace', footer = ''} = {}){
  const C = {...FALLBACK_COLORS, ...(ctx.colors || {})};
  const {width: W, height: H0, x0, x1, y0, y1} = TRACE_SVG_FRAME;
  // the verdict is the footer: wrap it to the trace width, growing the canvas a line per wrap
  const FOOTER_LINE = 18, FOOTER_FONT = '14px sans-serif';
  const footerRows = footer ? wrapText(footer, FOOTER_FONT, x1 - x0, ctx.measure || (s => s.length * 7)) : [];
  const H = H0 + Math.max(0, footerRows.length - 1) * FOOTER_LINE;
  const {x: sx, y: sy} = projectTraceScene(scene);
  const {nominalBand, threshold, gridTicks} = scene.frequency;
  const P = [];

  /* pure display (export path — the live view is a canvas, already labelled
     in index.html) — no data-edit targets here, so role="img" is safe */
  P.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${FONT}" role="img" aria-label="${esc(ariaLabel)}">`);
  P.push(`<rect width='${W}' height='${H}' fill='${C.bg}'/>`);

  // All teaching marks originate in the scene: SVG owns only this frame.
  const line = (f, col, dash, opacity = 1) =>
    `<line x1='${x0}' y1='${r2(sy(f))}' x2='${x1}' y2='${r2(sy(f))}' stroke='${col}' stroke-width='1' opacity='${opacity}'` +
    (dash ? ` stroke-dasharray='${dash}'` : '') + `/>`;
  P.push(`<rect x='${x0}' y='${r2(sy(nominalBand.high))}' width='${x1 - x0}' height='${r2(sy(nominalBand.low) - sy(nominalBand.high))}' fill='${C.accent}' opacity='0.06'/>`);
  // sub-48.8 Hz load-shedding zone — the danger floor, washed red so a dip into it reads at a glance
  P.push(`<rect x='${x0}' y='${r2(sy(threshold.frequency))}' width='${x1 - x0}' height='${r2(y1 - sy(threshold.frequency))}' fill='${C.err}' opacity='0.09'/>`);
  for(const tick of gridTicks){
    P.push(line(tick.frequency, C.muted, '', tick.frequency === nominalBand.frequency ? 1 : 0.3));
    P.push(txt(x0 - 8, sy(tick.frequency) + 4, String(tick.frequency), 12, C.muted, {anchor: 'end'}));
  }
  P.push(txt(x1, sy(nominalBand.frequency) - 6, nominalBand.label, 12, C.muted, {anchor: 'end'}));
  // the 49.2 Hz limit: quieter than the shedding line (muted, dotted, fainter)
  const {limit} = scene.frequency;
  if(limit){
    P.push(line(limit.frequency, C.muted, '2 4', 0.7));
    P.push(`<g opacity='0.8'>${txt(x1, sy(limit.frequency) - 6, limit.label, 12, C.muted, {anchor: 'end'})}</g>`);
  }
  P.push(line(threshold.frequency, C.err, '5 4'));
  P.push(txt(x1, sy(threshold.frequency) - 6, threshold.label, 12, C.err, {anchor: 'end'}));

  // ghost: no-battery counterfactual, drawn behind the main trace
  if(scene.ghost){
    const gpts = scene.ghost.points.map(point => `${r2(sx(point.time))},${r2(sy(point.frequency))}`).join(' ');
    P.push(`<polyline points='${gpts}' fill='none' stroke='${C.muted}' stroke-width='2' stroke-dasharray='6 4' opacity='0.55'/>`);
    P.push(txt(sx(scene.ghost.nadir.time), sy(scene.ghost.nadir.frequency) - 10, scene.ghost.label, 12, C.muted, {anchor: 'middle'}));
  }

  // the frequency trace
  const pts = scene.trace.points.map(point => `${r2(sx(point.time))},${r2(sy(point.frequency))}`).join(' ');
  P.push(`<polyline points='${pts}' fill='none' stroke='${C.accent}' stroke-width='2.5'/>`);

  // nadir marker
  P.push(`<circle cx='${r2(sx(scene.nadir.time))}' cy='${r2(sy(scene.nadir.frequency))}' r='4' fill='${C.ink}'/>`);
  const measure = ctx.measure ? s => ctx.measure(s, '12px sans-serif') : s => s.length * 7;
  const spot = placeTraceLabels(scene, {x0, x1, y0, y1}, {x: sx, y: sy}, measure, 12);   // clear of every line, the trace and each other
  P.push(txt(spot.nadir.x, spot.nadir.y, scene.nadir.label, 12, C.ink));

  // RoCoF: the initial fall rate, as a dashed tangent peeling off the trace at t=0
  if(scene.rocof){
    P.push(`<line x1='${r2(sx(scene.rocof.from.time))}' y1='${r2(sy(scene.rocof.from.frequency))}' x2='${r2(sx(scene.rocof.to.time))}' y2='${r2(sy(scene.rocof.to.frequency))}' stroke='${C.ink}' stroke-width='1.5' stroke-dasharray='4 3'/>`);
    P.push(txt(spot.rocof.x, spot.rocof.y, scene.rocof.label, 12, C.ink));
  }

  // axes labels
  P.push(txt(x0, y1 + 22, scene.axes.start.label, 12, C.muted));
  P.push(txt(x1, y1 + 22, scene.axes.end.label, 12, C.muted, {anchor: 'end'}));

  footerRows.forEach((row, i) => P.push(txt(x0, H0 - 30 + i * FOOTER_LINE, row, 14, C.ink)));
  P.push('</svg>');
  return P.join('');
}

// Compatibility entry point for callers that hold an engine result rather than
// a prepared display scene. App code uses renderTraceScene directly.
export function renderTrace(result, params, ctx){
  const copy = verdict(result, params);
  return renderTraceScene(buildTraceScene(result, params), ctx, {ariaLabel: copy, footer: copy});
}

export function assumptionLines(p){
  const effective = effectiveInertia(p.eSync, p.eGfm ?? 0, p.battMW ?? 0);
  /* the grid-forming basis is floored at 1 GW (grid-forming plant need not sit in a response service) */
  const floored = (p.drMw || 0) + (p.dmMw || 0) + (p.dcMw || 0) < p.battMW - 1e-9;
  const basis = floored ? `grid-forming basis: ${p.battMW} GW minimum` : `grid-forming capacity basis ${p.battMW} GW`;
  return [
    `${p.eSync} GVA·s synchronous + ${effective-p.eSync} GVA·s effective grid-forming = ${effective} GVA·s effective inertia (${p.eGfm || 0} requested).`,
    `Trip ${p.trip} GW · load ${p.load} GW · battery response: DR ${p.drMw || 0}, DM ${p.dmMw || 0}, DC ${p.dcMw || 0} GW · ${basis}.`,
    'Load that is shed stays off for the 30 seconds shown, and damping uses demand as it was before shedding.',
  ];
}
export function toMarkdown(result, p, link = 'https://energy.matthewgarner.me/frequency/'){
  return `**Frequency & inertia** — ${verdict(result, p)}\n\n` +
    `RoCoF ${fmtHz(result.rocof)} Hz/s · nadir ${fmtHz(result.nadir.f)} Hz ` +
    `· settle ${fmtHz(result.settle)} Hz\n\n` + assumptionLines(p).join('\n\n') + `\n\nIllustrative single-area model; no network constraints.\n\n[Open this model](${link})`;
}
