import {sceneFace} from '../../assets/instrument-scene.js';
/* The instrument: one trip, two panels on one time axis. Above, the frequency over the 30 seconds
   after the trip, against the 49.2 Hz limit and the 48.8 Hz line where demand starts to be cut.
   Below, what covers the lost power at each moment, stacked: inertia covers the initial loss and turns negative
   when the grid spins back up. One moment joins the two, and the key under the panels reads it.
   Time is drawn as its square root, so the first seconds, where the batteries act, are wide.
   Pure: the page paints the scene on a canvas each frame; exports serialise the same scene. */
import {PARTS, NAMES, SHORT, T_END, STEP, SHED_HZ, LIMIT_HZ, F0, sample, battGW} from './grid.js';
import {fmtHz, LOM_ROCOF, LIMIT_SOURCE_SHORT} from './engine.js';
export {paintCanvas, toSVG} from '../../assets/instrument-scene.js';

export const hz = fmtHz;
export const gw = v => { const a = Math.abs(v); return (v < -.005 ? '−' : '') + (a < .005 ? '0' : a.toFixed(a < 9.95 ? 2 : 1)); };
export const sec = t => (t < 9.95 ? (Math.round(t * 10) / 10).toFixed(1) : Math.round(t)) + ' s';
export const TU = t => Math.sqrt(Math.max(0, t) / T_END), UT = u => T_END * u * u;
export const atLowest = (R, t) => sample(t) === sample(R.nadir.t);

/* The hues, one per kind of response; the three battery services share one in three shades.
   Validated adjacent in stack order, in both themes. Text never wears them. */
export function palette(dark){
  return dark ? {damp: '#338ced', gov: '#d28e05', batt: '#00a888', ufls: '#eb6263', gfm: '#9887ef', sync: '#e24d8b'}
    : {damp: '#257de0', gov: '#e0a100', batt: '#00a396', ufls: '#e0453f', gfm: '#6a4ce2', sync: '#d0609a'};
}
const HUE = {sync: 'sync', gfm: 'gfm', dc: 'batt', dm: 'batt', dr: 'batt', gov: 'gov', damp: 'damp', ufls: 'ufls'};
const SHADE = {dc: .95, dm: .62, dr: .38};
export const shade = k => SHADE[k] ?? .85;
export const hueOf = (P, k) => P[HUE[k]];

/* The scales are fixed for an input set, so nothing rescales while the trip plays. */
export function scales(R){
  let fmax = F0, up = R.p.trip, dn = 0;
  for(let i = 0; i < R.n; i++){
    fmax = Math.max(fmax, R.f[i]);
    let a = 0, b = 0; for(const k of PARTS){ const v = R.parts[k][i]; if(v > 0) a += v; else b += v; }
    up = Math.max(up, a); dn = Math.min(dn, b);
  }
  const st = up <= 1.2 ? .25 : up <= 2.6 ? .5 : 1;
  return {fhi: Math.max(50.2, Math.ceil((fmax + .05) * 10) / 10), flo: Math.min(48.6, Math.floor((R.nadir.f - .06) * 10) / 10),
    phi: Math.ceil(up * 1.06 / st) * st, plo: dn < -.02 ? -Math.ceil(-dn * 1.06 / st) * st : 0, trip: R.p.trip};
}
/* What the picture shows at rest: the frequency and every part, and the moment. */
export function restingView(R, t = R.nadir.t){
  return {...scales(R), t, f: Float64Array.from(R.f), parts: Object.fromEntries(PARTS.map(k => [k, Float64Array.from(R.parts[k])]))};
}
/* Read the same step as the URL and the transcript. Interpolation would invent a partial demand cut. */
export const at = (arr, t) => arr[sample(t)];

/* Across: the same for every height, so the page maps a pointer to a moment with it. */
export function across(width){ const narrow = width < 560, l = narrow ? 44 : 56, r = narrow ? 10 : 24; return {narrow, l, r, w: width - l - r}; }
export const timeAtX = (width, x) => { const g = across(width); return UT(Math.max(0, Math.min(1, (x - g.l) / g.w))); };

/* the key under the panels: one entry per part present, in rows that depend only on which parts
   are present (each value has a fixed slot), so the panels never jump while the moment moves */
function keyLayout(R, width, g, tw){
  const fs = 12.5, slot = tw('−0.00', fs, 600), items = R.present.slice().reverse().map(k => {
    const name = g.narrow ? SHORT[k] : NAMES[k]; return {k, name, w: 15 + tw(name, fs) + 5 + slot};
  });
  const rows = []; let row = [], x = 0;
  for(const it of items){ if(row.length && x + it.w > width - 4){ rows.push(row); row = []; x = 0; } row.push(it); x += it.w + (g.narrow ? 12 : 18); }
  if(row.length) rows.push(row);
  return {rows, fs, slot};
}

/* Build the scene. view: restingView's shape (or the page's gliding copy of it).
   C: {ink, muted, bg, line, hair, accent, accentInk}; P: palette(); measure(text, font). */
export function scene(R, view, {width, height, C, P, measure, live = false, font = 'sans-serif', numberFont = font}){
  const face = sceneFace(font, numberFont);
  const items = [], fontOf = (s, size, weight) => `${weight} ${size}px ${face(s)}`, tw = (s, size = 13, weight = 400) => measure(s, fontOf(s, size, weight));
  const ax = across(width), {narrow, l, w} = ax, n = view.f.length;
  const key = keyLayout(R, width, ax, tw), keyH = key.rows.length * 19;
  const top = narrow ? 30 : 34, bottom = (narrow ? 38 : 44) + keyH, gap = narrow ? 18 : 26, ih = height - top - bottom, hf = Math.round((ih - gap) * .56);
  const f0 = top, f1 = top + hf, p0 = f1 + gap, p1 = height - bottom;
  const X = t => l + w * TU(t), xi = i => X(i * STEP);
  /* the samples drawn: about one every 2 px (late seconds are dense in the stretched time) */
  const keep = [], nadir = sample(R.nadir.t), cuts = view.parts.ufls;
  for(let i = 0, lx = -Infinity; i < n; i++){
    if(i === n - 1 || i === nadir || cuts[i] !== cuts[i - 1] || cuts[i] !== cuts[i + 1] || xi(i) - lx >= 2){
      keep.push(i); lx = xi(i);
    }
  }
  const yf = v => f0 + (f1 - f0) * (view.fhi - v) / (view.fhi - view.flo), yp = v => p0 + (p1 - p0) * (view.phi - v) / (view.phi - view.plo);
  const f2 = v => v.toFixed(1);   // a tenth of a pixel is finer than any screen shows
  const text = (s, tx, ty, {size = 12, weight = 400, fill = C.muted, align = 'left', halo = false} = {}) => {
    const tw0 = tw(s, size, weight), x0 = align === 'right' ? tx - tw0 : align === 'center' ? tx - tw0 / 2 : tx;
    if(x0 < 2) tx += 2 - x0; else if(x0 + tw0 > width - 2) tx -= x0 + tw0 - width + 2;
    items.push({k: 'text', family: face(s), s, x: tx, y: ty, size, weight, fill, align, w: tw0, halo: halo ? C.bg : null});
  };
  const boxOf = t => { const x0 = t.align === 'right' ? t.x - t.w : t.align === 'center' ? t.x - t.w / 2 : t.x; return [x0, t.y - t.size * .8, x0 + t.w, t.y + t.size * .25]; };
  const line = (x1, y1, x2, y2, stroke, lw = 1, dash = null, alpha = 1) => items.push({k: 'line', x1, y1, x2, y2, stroke, w: lw, dash, alpha});
  const path = pts => pts.map(([a, b], i) => `${i ? 'L' : 'M'}${f2(a)} ${f2(b)}`).join('');

  /* the shared seconds, as gridlines through both panels */
  const TICKS = narrow ? [0, 1, 2, 5, 10, 20, 30] : [0, .5, 1, 2, 5, 10, 20, 30];
  for(const t of TICKS){ const x = Math.round(X(t)) + .5; line(x, f0, x, f1, C.hair); line(x, p0, x, p1, C.hair); }

  /* above: the frequency */
  items.push({k: 'rect', x: l, y: yf(SHED_HZ), w, h: f1 - yf(SHED_HZ), fill: P.ufls, alpha: .07});
  for(let v = Math.ceil(view.flo * 2) / 2; v <= view.fhi + 1e-6; v += .5){
    const y = Math.round(yf(v)) + .5; line(l, y, l + w, y, v === F0 ? C.line : C.hair);
    if(y < f1 - 12) text(v.toFixed(1), l - 6, y + 4, {align: 'right'});
  }
  const level = (v, dash, stroke, label, fill) => { const y = Math.round(yf(v)) + .5; line(l, y, l + w, y, stroke, 1, dash, .8); text(label, l + w - 2, y - 5, {align: 'right', fill, halo: true}); };
  level(LIMIT_HZ, [1.5, 3], C.ink, narrow ? '49.2 limit' : `49.2 Hz ${LIMIT_SOURCE_SHORT} limit`, C.ink);
  level(SHED_HZ, [3, 4], P.ufls, narrow ? '48.8 demand cut' : '48.8 Hz: demand starts to be cut', C.ink);
  text('Hz', 2, f0 - 14, {size: 12.5});
  const curve = path(keep.map(i => [xi(i), yf(Math.max(view.flo - .2, view.f[i]))]));
  items.push({k: 'path', d: curve, stroke: C.accent, w: 2.5});

  /* below: what covers the lost power, stacked from zero; below zero, spinning the grid back up */
  const pst = [.25, .5, 1, 2, 4].find(s => (p1 - p0) * s / (view.phi - view.plo) >= 18) ?? 4;
  for(let v = Math.ceil(view.plo / pst - 1e-9) * pst; v <= view.phi + 1e-6; v += pst){
    const y = Math.round(yp(v)) + .5; line(l, y, l + w, y, Math.abs(v) < 1e-9 ? C.line : C.hair);
    text(Math.abs(v) < 1e-9 ? '0' : v.toLocaleString('en-GB', {minimumFractionDigits: pst < 1 ? (pst < .5 ? 2 : 1) : 0}).replace('-', '−'), l - 6, y + 4, {align: 'right'});
  }
  text('GW', 2, p0 - 8, {size: 12.5});
  const pos = new Float64Array(n), neg = new Float64Array(n), bands = {};
  for(const k of PARTS){
    const a = view.parts[k], lo = new Float64Array(n), hi = new Float64Array(n);
    let any = false;
    for(let i = 0; i < n; i++){ const v = a[i]; if(Math.abs(v) > 1e-4) any = true; if(v >= 0){ lo[i] = pos[i]; hi[i] = pos[i] + v; pos[i] = hi[i]; } else { hi[i] = neg[i]; lo[i] = neg[i] + v; neg[i] = lo[i]; } }
    bands[k] = {lo, hi};
    if(!any) continue;
    const yc = v => Math.max(p0 - 1, Math.min(p1 + 1, yp(v)));
    items.push({k: 'path', d: path([...keep.map(i => [xi(i), yc(hi[i])]), ...keep.slice().reverse().map(i => [xi(i), yc(lo[i])])]) + 'Z', fill: hueOf(P, k), alpha: shade(k)});
    /* a hairline of the surface along the band's outer edge, so neighbours never merge */
    let d = '', pen = false, prev = -1;
    for(const i of keep){
      if(Math.abs(a[i]) < 1e-4){ pen = false; continue; }
      const ng = a[i] < 0, pt = `${f2(xi(i))} ${f2(yc(ng ? lo[i] : hi[i]))}`;
      d += (pen && ng === (a[prev] < 0) ? 'L' : 'M') + pt; pen = true; prev = i;
    }
    if(d) items.push({k: 'path', d, stroke: C.bg, w: 1});
  }
  const lossY = Math.round(yp(view.trip)) + .5;
  { const y = lossY; line(l, y, l + w, y, C.ink, 1.25, [5, 3]); text(`${gw(view.trip)} GW lost`, l + w - 2, y - 5, {align: 'right', weight: 600, fill: C.ink, halo: true}); }

  /* the seconds, and the key */
  for(const t of TICKS) text(t === 0 ? '0' : String(t), X(t), p1 + 15, {align: 'center'});
  text(narrow ? 'seconds after the trip' : 'Seconds after the trip (the first seconds drawn wider)', l, p1 + 32, {size: 12.5});
  const t = view.t, v = k => at(view.parts[k], t);
  key.rows.forEach((row, ri) => {
    let x = 2; const y = p1 + (narrow ? 38 : 44) + 12 + ri * 19;
    for(const it of row){
      items.push({k: 'rect', x, y: y - 9.5, w: 10, h: 10, fill: hueOf(P, it.k), alpha: shade(it.k)});
      const back = v(it.k) < -.005;
      text(it.name, x + 15, y, {size: key.fs, fill: C.muted});
      text(gw(v(it.k)), x + 15 + tw(it.name, key.fs) + 5, y, {size: key.fs, weight: 600, fill: back ? C.muted : C.ink});
      x += it.w + (narrow ? 12 : 18);
    }
  });

  /* the moment: one line through both panels */
  const x = X(t), fv = at(view.f, t), low = atLowest(R, t);
  line(Math.round(x) + .5, f0 - 12, Math.round(x) + .5, p1 + 3, C.ink, 1);
  text(low && !live ? `${sec(t)}, the lowest point` : sec(R.t[sample(t)]), x, f0 - 18, {align: x > l + w - 70 ? 'right' : x < l + 70 ? 'left' : 'center', fill: C.ink, weight: 600, size: 13});

  /* names on the bands, where each is thickest, if the name fits and clears every label */
  const taken = () => items.filter(i => i.k === 'text').map(boxOf);
  const hits = (b, list) => list.some(o => b[0] < o[2] + 3 && b[2] > o[0] - 3 && b[1] < o[3] + 2 && b[3] > o[1] - 2);
  for(const k of PARTS){
    const b = bands[k], thick = i => yp(b.lo[i]) - yp(b.hi[i]);
    let best = -1, bi = 0; for(let i = 0; i < n; i += 2){ const th = thick(i); if(th > best){ best = th; bi = i; } }
    if(best < 15) continue;
    const s = narrow ? SHORT[k] : NAMES[k], sw = tw(s, 12, 600);
    let i0 = bi, i1 = bi; while(i0 > 0 && thick(i0 - 1) >= 14) i0--; while(i1 < n - 1 && thick(i1 + 1) >= 14) i1++;
    if(xi(i1) - xi(i0) < sw + 8) continue;
    const cx = Math.max(xi(i0) + sw / 2 + 4, Math.min(xi(i1) - sw / 2 - 4, xi(bi))), ci = Math.round(UT((cx - l) / w) / STEP);
    if(Math.abs(cx - x) < sw / 2 + 6) continue;
    // Keep the whole word inside the band even on a slope, and clear of the dashed loss line.
    let top = yp(b.hi[ci]), bottom = yp(b.lo[ci]);
    for(let i = i0; i <= i1; i++) if(Math.abs(xi(i) - cx) <= sw / 2){
      top = Math.max(top, yp(b.hi[i])); bottom = Math.min(bottom, yp(b.lo[i]));
    }
    const cy = [(top + bottom) / 2 + 4, lossY - 5, lossY + 12].find(y =>
      y - 11 >= top && y + 4 <= bottom && (y <= lossY - 5 || y >= lossY + 12)
        && !hits([cx - sw / 2, y - 10, cx + sw / 2, y + 3], taken()));
    if(cy !== undefined) text(s, cx, cy, {align: 'center', weight: 600, fill: inkOn(hueOf(P, k), shade(k), C)});
  }

  /* the frequency now, beside its point, clear of the levels and the curve */
  const yv = yf(fv), lab = hz(fv) + ' Hz', lw = tw(lab, 15, 600), lines = [yf(LIMIT_HZ), yf(SHED_HZ), yf(F0)];
  const curveIn = (a, b, t0, t1) => { for(let i = 0; i < n; i++){ const cx = xi(i); if(cx < a - 2 || cx > b + 2) continue; const cy = yf(view.f[i]); if(cy > t0 - 3 && cy < t1 + 3) return true; } return false; };
  let spot = null; const placed = taken();
  for(const right of [x + 10 + lw < l + w - 4, !(x + 10 + lw < l + w - 4)]) if(!spot) for(const dy of [-10, 19, -26, 34, -42, 50]){
    const yy = Math.min(f1 - 4, Math.max(f0 + 14, yv + dy)), a = right ? x + 10 : x - 10 - lw;
    if(a < l || a + lw > l + w || !lines.every(L => yy < L - 2 || yy - 13 > L + 2) || curveIn(a, a + lw, yy - 13, yy + 2) || hits([a, yy - 12, a + lw, yy + 3], placed)) continue;
    spot = {yy, right}; break;
  }
  if(spot) text(lab, spot.right ? x + 10 : x - 10, spot.yy, {align: spot.right ? 'left' : 'right', size: 15, weight: 600, fill: C.accentInk, halo: true});
  if(!low){
    const xn = X(R.nadir.t), yn = yf(R.nadir.f), s = `lowest ${hz(R.nadir.f)}`, sw = tw(s, 12);
    items.push({k: 'dot', cx: xn, cy: yn, r: 3, fill: C.ink, ring: C.ink, rw: 1});
    const b = [xn - sw / 2, yn + 6, xn + sw / 2, yn + 20];
    if(!hits(b, taken()) && yn + 18 < f1 && Math.abs(xn - x) > sw / 2 + 4) text(s, xn, yn + 16, {align: 'center', fill: C.ink, halo: true});
  }
  items.push({k: 'dot', cx: x, cy: yv, r: 5, fill: C.accent, ring: C.bg});
  return {width, height, font, items};
}

/* the text token that reads best on a band: ink or the surface, whichever contrasts more with the
   band's colour laid over the surface at its shade */
const rgb = s => /^#[0-9a-f]{6}$/i.test(s) ? [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)) : null;
const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
export function inkOn(hex, alpha, C){
  const h = rgb(hex), bg = rgb(C.bg), ink = rgb(C.ink);
  if(!h || !bg || !ink) return C.ink;
  const mix = h.map((v, i) => v * alpha + bg[i] * (1 - alpha));
  return contrast(mix, ink) >= contrast(mix, bg) ? C.ink : C.bg;
}

/* One plain sentence of what the picture says at moment t. */
export function summary(R, t = R.nadir.t){
  const i = sample(t), low = atLowest(R, t);
  const parts = R.present.slice().reverse().map(k => [k, R.parts[k][i]]);   // top of the stack first, as the key reads
  const cover = parts.filter(([, v]) => v > .005).map(([k, v]) => `${NAMES[k]} ${gw(v)}`), back = parts.filter(([, v]) => v < -.005).reduce((a, [, v]) => a - v, 0);
  return `At ${sec(R.t[i])} the grid is at ${hz(R.f[i])} Hz${low ? ', its lowest' : ''}. Of the ${gw(R.p.trip)} GW lost: ${cover.join(', ')} GW.`
    + (back > .005 ? ` ${gw(back)} GW of that is spinning the grid back up.` : '');
}
/* the outcome of the whole trip, in one sentence */
export function outcome(R){
  const cut = R.shed > 0 ? ` ${Math.round(R.shed * 100)}% of demand is cut.` : R.nadir.f >= LIMIT_HZ ? ` It stays above the ${LIMIT_HZ} Hz limit.` : ` It falls below the ${LIMIT_HZ} Hz limit without cutting demand.`;
  return `Losing ${gw(R.p.trip)} GW, the grid falls at ${hz(R.rocof)} Hz/s to ${hz(R.nadir.f)} Hz at ${sec(R.nadir.t)}.${cut}`;
}
/* The assumptions an export carries, one line each. */
export function receipt(R, sceneLabel){
  const p = R.p, svc = [['Containment', p.dc], ['Moderation', p.dm], ['Regulation', p.dr]].filter(([, v]) => v > 0);
  return [
    `${sceneLabel}: ${p.sync} GVA·s of spinning inertia${R.gfm > 0 ? ` and ${R.gfm} GVA·s grid-forming = ${R.E} GVA·s effective inertia` : ''}; ${gw(p.trip)} GW lost; 30 GW of demand.`,
    svc.length ? `Battery services: ${svc.map(([n, v]) => `${n} ${v.toFixed(1)} GW`).join(', ')}.` : 'No battery services.',
    ...(p.gfm ? [`Grid-forming basis: ${battGW(p)} GW${p.dc + p.dm + p.dr < 1 ? ' minimum' : ''}.${p.gfm > R.gfm ? ` Requested ${p.gfm} GVA·s, capped at ${R.gfm} GVA·s.` : ''}`] : []),
    'Shed load stays off for the 30 seconds shown. Damping uses the demand from before the shedding.',
    ...(R.rocof > LOM_ROCOF ? [rateWarning] : []),
  ];
}
export const rateWarning = `The initial fall exceeds ${LOM_ROCOF} Hz/s. The model excludes further trips from loss-of-mains protection.`;
/* The trip as a Markdown table, for pasting. */
export function markdown(R, t, sceneLabel){
  const moments = [[0, 'The trip'], [.5, '0.5 s'], [R.nadir.t, `Lowest point, ${sec(R.nadir.t)}`], [10, '10 s'], [30, '30 s']];
  const ks = R.present.slice().reverse(), head = `| Moment | Hz | ${ks.map(k => NAMES[k]).join(' | ')} |\n|---|---|${ks.map(() => '---').join('|')}|`;
  const rows = moments.map(([s, n]) => { const i = sample(s); return `| ${n} | ${hz(R.f[i])} | ${ks.map(k => gw(R.parts[k][i])).join(' | ')} |`; });
  return `**Frequency & inertia**: ${outcome(R)} ${summary(R, t)}\n\nGW of the ${gw(R.p.trip)} GW lost, covered by each:\n\n${head}\n${rows.join('\n')}\n\n${receipt(R, sceneLabel).join('\n')}`;
}
