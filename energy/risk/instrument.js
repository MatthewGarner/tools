import {sceneFace} from '../../assets/instrument-scene.js';
/* The instrument: a contract against the merchant year, on one shared £k/MW axis.
   Left, the payoff: for each merchant year (across), what the contract pays (up); merchant alone is
   the diagonal, and the gap between them is coloured by who gains. A ribbon beneath says how likely
   each merchant year is. Right, every year from worst to best: merchant and the contract, the gaps
   coloured the same way, so their areas are the averages. A year's rank joins the two: its
   merchant revenue on the left, its place on the right, what the contract pays carried across.
   Pure: the page paints the scene on a canvas each frame; exports serialise the same scene. */
import {KINDS} from './deal.js';
export {paintCanvas, toSVG} from '../../assets/instrument-scene.js';

export const BINS = 200, XS = 160;              // ranks drawn on the right; merchant years on the left
export const R0 = .01, R1 = .99;                 // the ranks a reader can reach
const fmt = (v, d = 0) => (+v).toLocaleString('en-GB', {maximumFractionDigits: d, minimumFractionDigits: d});
/* £k with one decimal under £10k, so small averages keep their size */
export const k$ = v => { const a = Math.abs(v), d = a < 9.95 && Math.round(a * 10) % 10 ? 1 : 0; return (v <= -.05 ? '−£' : '£') + fmt(a, d) + 'k'; };
export const signed = v => Math.abs(v) < .05 ? '£0k' : (v > 0 ? '+' : '') + k$(v);
export const pct = v => v > 0 && v < .005 ? 'under 1%' : Math.round(v * 100) + '%';
const ord = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
/* a year by its rank: 'the 10th worst year in 100' */
export function rankName(r){
  const q = Math.max(1, Math.min(99, Math.round(r * 100)));
  if(q >= 45 && q <= 55) return 'a typical year';
  if(q < 45) return q === 1 ? 'the worst year in 100' : `the ${ord(q)} worst year in 100`;
  return q === 99 ? 'the best year in 100' : `the ${ord(100 - q)} best year in 100`;
}

/* The series hues: storage teal for what the contract adds, the nuclear violet for what it takes,
   the suite's idle grey for the merchant years; validated in both themes. Text never wears them. */
export function palette(dark){
  return dark ? {gain: '#1fb0a8', lose: '#9a7fd8', idle: '#7a7386'} : {gain: '#00909a', lose: '#6a4a9c', idle: '#aaa3b2'};
}

/* The axis is fixed for an input set, so nothing rescales while the years play. Up: the 97th year
   in 100, what any contract shown pays, and debt service. Across (left): the 1st to 199th year in
   200, on round steps. */
const UP = [40, 60, 80, 100, 120, 150, 200, 250, 300, 400];
export const niceStep = span => span <= 40 ? 5 : span <= 80 ? 10 : span <= 160 ? 20 : span <= 400 ? 50 : 100;
export function scales(R){
  const q97 = R.M.q(.97), q03 = R.M.q(.03), pays = [R, R.pin].filter(Boolean).flatMap(x => [x.pay(q97), x.pay(q03)]);
  const top = Math.max(q97, ...pays, R.p.debt * 1.08), low = Math.min(q03, ...pays);
  const hi = UP.find(x => x >= top * 1.06) ?? 400, lo = low >= 0 ? 0 : -Math.ceil(-low / 20) * 20;
  const a = R.M.q(.005), b = R.M.q(.995), s = niceStep(b - a);
  let xlo = Math.max(lo, Math.floor(a / s) * s), xhi = Math.min(hi, Math.ceil(b / s) * s);
  if(xhi - xlo < 10) xhi = xlo + 10;
  return {hi, lo, xlo, xhi};
}
export const rankOf = j => (j + .5) / BINS;
/* What the picture shows: merchant and the contract at each rank, the payoff across the merchant
   years shown, and the same for a pinned contract. */
export function restingView(R, t = .1){
  const s = scales(R), mer = new Float64Array(BINS), con = new Float64Array(BINS), pay = new Float64Array(XS);
  const gcon = R.pin ? new Float64Array(BINS) : null, gpay = R.pin ? new Float64Array(XS) : null;
  for(let j = 0; j < BINS; j++){ const m = R.M.q(rankOf(j)); mer[j] = m; con[j] = R.pay(m); if(gcon) gcon[j] = R.pin.pay(m); }
  for(let i = 0; i < XS; i++){ const x = s.xlo + (s.xhi - s.xlo) * i / (XS - 1); pay[i] = R.pay(x); if(gpay) gpay[i] = R.pin.pay(x); }
  return {...s, t, mer, con, pay, gcon, gpay};
}
/* the displayed curves read at any rank */
export function atRank(arr, r){ const f = Math.max(0, Math.min(BINS - 1, r * BINS - .5)), i = Math.floor(f), g = f - i; return arr[i] * (1 - g) + arr[Math.min(BINS - 1, i + 1)] * g; }

/* Plot geometry for a width and height. The page maps a pointer to a rank with it. */
export function geometry(width, height){
  const narrow = width < 560, l = narrow ? 46 : 50, r = narrow ? 10 : 22, top = narrow ? 46 : 52, bottom = narrow ? 74 : 80, gap = narrow ? 20 : 40;
  const sw = (width - l - r - gap) * (narrow ? .47 : .46), dx0 = l + sw + gap, dw = width - r - dx0;
  return {narrow, l, r, top, bottom, gap, sw, dx0, dw, ih: height - top - bottom, width, height};
}
/* a pointer's rank: across the right panel directly; on the left, the rank of the merchant year
   under it */
export function rankAtX(g, x, view){
  if(x >= g.dx0 - g.gap / 2) return Math.max(R0, Math.min(R1, (x - g.dx0) / g.dw));
  const v = view.xlo + (view.xhi - view.xlo) * (x - g.l) / g.sw, m = view.mer;
  if(v <= m[0]) return R0;
  if(v >= m[BINS - 1]) return R1;
  let a = 0, b = BINS - 1;
  while(b - a > 1){ const c = (a + b) >> 1; if(m[c] < v) a = c; else b = c; }
  return Math.max(R0, Math.min(R1, rankOf(a) + (v - m[a]) / ((m[b] - m[a]) || 1) / BINS));
}

/* Build the scene. view: restingView's shape (or the page's gliding copy of it).
   C: {ink, muted, bg, line, hair, accent, accentInk}; P: palette(); measure(text, font). */
export function scene(R, view, {width, height, C, P, measure, font = 'sans-serif', numberFont = font}){
  const face = sceneFace(font, numberFont);
  const g = geometry(width, height), {l, top, sw, dx0, dw, ih, narrow} = g, {hi, lo, xlo, xhi} = view, items = [];
  const base = top + ih, clampY = v => Math.max(lo, Math.min(hi, v));
  const y = v => top + ih * (hi - clampY(v)) / (hi - lo), x = v => l + sw * (v - xlo) / (xhi - xlo), z = y(Math.max(lo, 0));
  const xs = i => xlo + (xhi - xlo) * i / (XS - 1), cw = dw / BINS, X = j => dx0 + (j + .5) * cw;
  const fontOf = (s, size, weight) => `${weight} ${size}px ${face(s)}`;
  const tw = (s, size = 13, weight = 400) => measure(s, fontOf(s, size, weight));
  const f2 = n => n.toFixed(2);
  const text = (s, tx, ty, {size = 13, weight = 400, fill = C.muted, align = 'left', halo = false} = {}) => {
    const w = tw(s, size, weight), x0 = align === 'right' ? tx - w : align === 'center' ? tx - w / 2 : tx;
    if(x0 < 2) tx += 2 - x0; else if(x0 + w > width - 2) tx -= x0 + w - width + 2;   // never past the picture's edge
    items.push({k: 'text', family: face(s), s, x: tx, y: ty, size, weight, fill, align, w, halo: halo ? C.bg : null});
  };
  const line = (x1, y1, x2, y2, stroke, w = 1, dash = null, alpha = 1) => items.push({k: 'line', x1, y1, x2, y2, stroke, w, dash, alpha});
  const rect = (rx, ry, w, h, fill, alpha = 1) => items.push({k: 'rect', x: rx, y: ry, w, h, fill, alpha});
  const polyline = pts => pts.map(([a, b], i) => `${i ? 'L' : 'M'}${f2(a)} ${f2(b)}`).join('');
  const boxOf = t => { const x0 = t.align === 'right' ? t.x - t.w : t.align === 'center' ? t.x - t.w / 2 : t.x; return [x0, t.y - t.size * .8, x0 + t.w, t.y + t.size * .25]; };

  /* the shared £ grid, labelled once on the left; the left panel's merchant scale beneath it */
  const step = niceStep(hi - lo) < 10 ? 10 : niceStep(hi - lo), xstep = niceStep(xhi - xlo);
  for(let v = Math.ceil(lo / step) * step; v <= hi + 1e-6; v += step){
    const yy = Math.round(y(v)) + .5;
    line(l, yy, l + sw, yy, v === 0 ? C.line : C.hair); line(dx0, yy, dx0 + dw, yy, v === 0 ? C.line : C.hair);
    text(k$(v), l - 6, yy + 4, {align: 'right'});
  }
  for(let v = Math.ceil(xlo / xstep) * xstep; v <= xhi + 1e-6; v += xstep){ const xx = Math.round(x(v)) + .5; line(xx, top, xx, base, C.hair); }
  text('£ per MW a year', 2, top - 34);

  /* left: what the contract pays for each merchant year, against merchant alone */
  for(let i = 0; i < XS - 1; i++){
    const a = xs(i), b = xs(i + 1), pa = view.pay[i], pb = view.pay[i + 1];
    if(Math.abs(pa - a) < .01 && Math.abs(pb - b) < .01) continue;
    items.push({k: 'path', d: polyline([[x(a), y(a)], [x(b), y(b)], [x(b), y(pb)], [x(a), y(pa)]]) + 'Z', fill: (pa + pb) / 2 > (a + b) / 2 ? P.gain : P.lose, alpha: .22});
  }
  items.push({k: 'path', d: polyline([[x(xlo), y(xlo)], [x(xhi), y(xhi)]]), stroke: C.ink, w: 1.25, dash: [4, 3], alpha: .55});
  const payLine = polyline(Array.from({length: XS}, (_, i) => [x(xs(i)), y(view.pay[i])]));
  /* how likely each merchant year is, under its scale */
  {
    const rb = base + 21, rh = narrow ? 12 : 16, d = Array.from({length: XS}, (_, i) => R.M.pdf(xs(i))), mx = Math.max(...d) || 1;
    items.push({k: 'path', d: polyline([[x(xlo), rb + rh], ...d.map((v, i) => [x(xs(i)), rb + rh - rh * v / mx]), [x(xhi), rb + rh]]) + 'Z', fill: P.idle, alpha: .8});
  }

  /* right: every year, worst first; merchant's area, then the gaps */
  items.push({k: 'path', d: polyline([[dx0, z], [dx0, y(view.mer[0])], ...Array.from({length: BINS}, (_, j) => [X(j), y(view.mer[j])]), [dx0 + dw, y(view.mer[BINS - 1])], [dx0 + dw, z]]) + 'Z', fill: P.idle, alpha: .16});
  for(let j0 = 0; j0 < BINS - 1;){
    /* runs of one sign, each one closed path */
    const up = j => (view.con[j] + view.con[j + 1]) / 2 > (view.mer[j] + view.mer[j + 1]) / 2, same = j => Math.abs(view.con[j] - view.mer[j]) < .01 && Math.abs(view.con[j + 1] - view.mer[j + 1]) < .01;
    let j1 = j0; while(j1 + 1 < BINS - 1 && up(j1 + 1) === up(j0)) j1++;
    if(!(same(j0) && same(j1))){
      const xa = j => j === 0 ? dx0 : j === BINS - 1 ? dx0 + dw : X(j), idx = Array.from({length: j1 - j0 + 2}, (_, k) => j0 + k);
      items.push({k: 'path', d: polyline([...idx.map(j => [xa(j), y(view.mer[j])]), ...idx.reverse().map(j => [xa(j), y(view.con[j])])]) + 'Z', fill: up(j0) ? P.gain : P.lose, alpha: .45});
    }
    j0 = j1 + 1;
  }
  items.push({k: 'path', d: polyline(Array.from({length: BINS}, (_, j) => [X(j), y(view.mer[j])])), stroke: C.ink, w: 1.25, dash: [4, 3], alpha: .55});
  /* a pinned contract, as a ghost in both panels */
  if(view.gcon){
    const gl = polyline(Array.from({length: XS}, (_, i) => [x(xs(i)), y(view.gpay[i])])), gr = polyline(Array.from({length: BINS}, (_, j) => [X(j), y(view.gcon[j])]));
    items.push({k: 'path', d: gl, stroke: C.ink, w: 2, alpha: .4}, {k: 'path', d: gr, stroke: C.ink, w: 2, alpha: .4});
  }
  /* the contract itself, over all of it */
  const conLine = polyline(Array.from({length: BINS}, (_, j) => [X(j), y(view.con[j])]));
  items.push({k: 'path', d: payLine, stroke: C.accent, w: 2.5}, {k: 'path', d: conLine, stroke: C.accent, w: 2.5});

  /* scales and keys under the panels */
  const rNow = view.t, mNow = atRank(view.mer, rNow), cNow = atRank(view.con, rNow), xm = x(Math.max(xlo, Math.min(xhi, mNow)));
  const mLabel = k$(mNow), mHalf = tw(mLabel, 12, 600) / 2;
  for(let v = Math.ceil(xlo / xstep) * xstep, i = 0; v <= xhi + 1e-6; v += xstep, i++){
    if(narrow && i % 2) continue;
    const s = k$(v); if(Math.abs(x(v) - xm) < tw(s, 12) / 2 + mHalf + 10) continue;
    text(s, x(v), base + 15, {align: 'center', size: 12});
  }
  text(narrow ? 'Merchant in the year' : 'Merchant revenue in the year, and how likely', l, base + 51, {size: 12.5});
  text('worst', dx0, base + 15, {size: 12}); text('typical', dx0 + dw / 2, base + 15, {size: 12, align: 'center'}); text('best', dx0 + dw, base + 15, {size: 12, align: 'right'});
  if(!narrow) text('Every year, worst first', dx0, base + 33, {size: 12.5});
  {
    const a = `gained ${k$(R.gain)}`, b = `given up ${k$(R.lose)}`, fs = 12.5, wa = tw(a, fs, 600), wb = tw(b, fs, 600), tot = 17 + wa + 14 + 17 + wb;
    const stack = dw < tot, x0 = stack ? dx0 : dx0 + dw - tot, x1 = stack ? dx0 : x0 + 17 + wa + 14, y0 = stack ? base + 36 : base + 52, y1 = stack ? base + 53 : base + 52;
    rect(x0, y0 - 9, 12, 9, P.gain, .6); text(a, x0 + 17, y0, {size: fs, weight: 600, fill: C.ink});
    rect(x1, y1 - 9, 12, 9, P.lose, .6); text(b, x1 + 17, y1, {size: fs, weight: 600, fill: C.ink});
    if(!narrow) text('a year, on average', dx0 + dw, base + 70, {size: 12, align: 'right'});
  }
  /* debt service: one level across both panels */
  if(R.p.debt > lo && R.p.debt < hi){
    const yy = Math.round(y(R.p.debt)) + .5;
    line(l, yy, l + sw, yy, C.ink, 1, [1.5, 3], .7); line(dx0, yy, dx0 + dw, yy, C.ink, 1, [1.5, 3], .7);
    text(`${narrow ? 'debt' : 'debt service'} ${k$(R.p.debt)}`, dx0 + dw - 2, yy - 5, {size: 12, fill: C.ink, halo: true});
  }
  /* names on the left panel: merchant along the diagonal, the contract at its kink */
  { const mv = xlo + (xhi - xlo) * .86; text('merchant alone', x(mv) - 8, y(mv) - 8, {size: 12.5, align: 'right', halo: true}); }
  {
    const p = R.p, kind = p.kind, b0 = R.bind;
    const often = b0 === null ? '' : `${kind === 'toll' ? 'beats merchant' : 'pays'} ${b0 < .005 ? 'almost never' : Math.round(b0 * 100) + '% of years'}`;
    const lab = kind === 'floor' ? `floor ${k$(p.F)}` : kind === 'toll' ? `toll ${k$(p.T)}` : `cover below ${k$(p.A)}`;
    const lv = kind === 'floor' ? p.F - p.ffee : kind === 'toll' ? p.T - p.tfee : p.A - p.prem;
    const lx = kind === 'toll' ? xlo + (xhi - xlo) * .04 : Math.max(xlo, Math.min(kind === 'floor' ? p.F : p.A, xhi));
    const yy = Math.max(top + 12, Math.min(base - 6, y(lv) - 9)), two = !narrow && often, w = Math.max(tw(lab, 12.5, 600), two ? tw(often, 12) : 0);
    const al = kind === 'toll' ? 'left' : 'right', ax = kind === 'toll' ? x(lx) : Math.max(l + 4 + w, Math.min(x(lx) - 8, l + sw));
    text(lab, ax, yy, {size: 12.5, weight: 600, fill: C.ink, align: al, halo: true});
    if(two) text(often, ax, yy - 15, {size: 12, align: al, halo: true});
  }

  /* the year: its merchant revenue on the left, its rank on the right, what the contract pays across */
  const xp = dx0 + dw * rNow, ym = y(mNow), yc = y(cNow);
  line(xm + .5, base + 2, xm + .5, Math.min(ym, yc), C.ink, 1, [4, 3]);
  line(xp + .5, top - 16, xp + .5, base + 2, C.ink, 1);
  const rn = rankName(rNow);
  text(rn, xp, top - 22, {align: xp > dx0 + dw - 60 ? 'right' : xp < dx0 + 60 ? 'left' : 'center', fill: C.ink, weight: 600});
  line(xm, yc, xp, yc, C.accent, 1.5, null, .9);
  for(const cx of [xm, xp]) items.push({k: 'dot', cx, cy: ym, r: 4.5, fill: C.bg, ring: C.ink, rw: 1.75});
  for(const cx of [xm, xp]) items.push({k: 'dot', cx, cy: yc, r: 5, fill: C.accent, ring: C.bg});
  text(mLabel, xm, base + 15, {align: 'center', size: 12, weight: 600, fill: C.ink, halo: true});

  /* the pinned contract's name, on its ghost line where the two lines are furthest apart, clear of the year */
  if(view.gcon){
    let best = -1, bj = Math.round(BINS * .7);
    for(const f of [.7, .3, .85, .15, .55]){
      const j = Math.round(BINS * f), gap = Math.abs(y(view.gcon[j]) - y(view.con[j]));
      if(Math.abs(X(j) - xp) > 46 && gap > best){ best = gap; bj = j; }
    }
    const above = view.gcon[bj] >= view.con[bj];
    text('pinned', X(bj), y(view.gcon[bj]) + (above ? -8 : 17), {size: 12, weight: 600, align: 'center', halo: true});
  }
  /* the year's labels: the first spot beside its points clear of every label and every line */
  const obstacles = items.filter(i => i.k === 'text').map(boxOf);
  const curveHit = (x0, x1, t0, t1) => {
    for(let j = 0; j < BINS; j++){ const cx = X(j); if(cx < x0 - 3 || cx > x1 + 3) continue; for(const v of [view.mer[j], view.con[j]]){ const yy = y(v); if(yy > t0 - 3 && yy < t1 + 3) return true; } }
    if(x0 < l + sw && x1 > l) for(let i = 0; i < XS; i++){ const cx = x(xs(i)); if(cx < x0 - 3 || cx > x1 + 3) continue; for(const v of [xs(i), view.pay[i]]){ const yy = y(v); if(yy > t0 - 3 && yy < t1 + 3) return true; } }
    return (x0 < xp + 3 && x1 > xp - 3) || (x0 < xm + 3 && x1 > xm - 3);
  };
  const hits = b => obstacles.some(o => b[0] < o[2] + 3 && b[2] > o[0] - 3 && b[1] < o[3] + 2 && b[3] > o[1] - 2);
  const place = (lines, anchors) => {
    const w = Math.max(...lines.map(([s, size, wt]) => tw(s, size, wt))), h = lines.length * 16;
    for(const [ax, ay, al, above] of anchors){
      const x0 = al === 'left' ? ax : ax - w, t0 = above ? ay - h - 4 : ay + 6, b = [x0, t0, x0 + w, t0 + h];
      if(x0 < l || x0 + w > width - 2 || t0 < top - 4 || t0 + h > base) continue;
      if(hits(b) || curveHit(b[0], b[2], b[1], b[3])) continue;
      lines.forEach(([s, size, wt, fill], i) => text(s, ax, t0 + 13 + i * 16, {align: al, size, weight: wt, fill, halo: true}));
      obstacles.push(b); return true;
    }
    return false;
  };
  const near = yy => [[xp + 10, yy, 'left', true], [xp - 10, yy, 'right', true], [xp + 10, yy, 'left', false], [xp - 10, yy, 'right', false],
    [xm + 10, yy, 'left', true], [xm - 10, yy, 'right', true], [xm + 10, yy, 'left', false], [xm - 10, yy, 'right', false]];
  if(!place([[k$(cNow), 16, 600, C.accentInk], ['you get', narrow ? 12 : 13, 400, C.ink]], near(yc)))
    text(k$(cNow), xp + 8, Math.max(top + 12, yc - 10), {fill: C.accentInk, weight: 600, size: 16, halo: true});
  if(Math.abs(ym - yc) > 3) place([[`merchant ${mLabel}`, 12.5, 400, C.muted]], near(ym).map(a => [a[0], a[1], a[2], ym < yc ? a[3] : !a[3]]).slice(0, 6));
  return {width, height, font, items};
}

/* One plain sentence of what the picture says for the year at rank r. */
export function summary(R, r){
  const m = R.M.q(r), c = R.pay(m), kind = KINDS[R.p.kind].toLowerCase(), cost = R.cost;
  const debt = R.p.debt > 0 ? ` Below ${k$(R.p.debt)} of debt service: ${pct(R.shortM)} of years merchant, ${pct(R.shortC)} with it.` : '';
  return `In ${rankName(r)} the market pays ${k$(m)} per MW and the ${kind} pays ${k$(c)}. On average it ${cost >= 0 ? 'costs' : 'adds'} ${k$(Math.abs(cost))} a year: ${[R.upside >= .05 ? `${k$(R.upside)} of upside given up` : '', R.fee ? `${k$(R.fee)} in ${R.p.kind === 'insure' ? 'premium' : 'fees'}` : ''].filter(Boolean).join(' and ') || 'nothing given up'}, for ${k$(R.protection)} of protection.${debt}`;
}
/* the contract's terms in a few words */
export function terms(p){
  if(p.kind === 'toll') return `a toll of ${k$(p.T)}${p.tfee ? `, fee ${k$(p.tfee)}` : ''}`;
  if(p.kind === 'insure') return `insurance paying below ${k$(p.A)}, at most ${k$(p.L)}, premium ${k$(p.prem)}`;
  return `a floor of ${k$(p.F)} keeping ${p.keep}% above it${p.ffee ? `, fee ${k$(p.ffee)}` : ''}`;
}
/* The assumptions an export carries, one line each. */
export function receipt(R, sceneLabel){
  const p = R.p;
  return [
    `${sceneLabel}: merchant revenue £${fmt(p.lo)}k–${fmt(p.hi)}k per MW a year in 9 years of 10 (lognormal); ${p.debt ? `debt service ${k$(p.debt)} a year` : 'no debt service'}.`,
    `Contract: ${terms(p)}.${R.pin ? ` Pinned to compare: ${terms(R.pin.p)}.` : ''}`,
  ];
}
/* The years as a Markdown table, for pasting. */
export function markdown(R, r, sceneLabel){
  const rows = [[.1, 'Bad (10th worst in 100)'], [.5, 'Typical'], [.9, 'Good (10th best in 100)']].map(([q, n]) => {
    const m = R.M.q(q); return `| ${n} | ${k$(m)} | ${k$(R.pay(m))}${R.pin ? ` | ${k$(R.pin.pay(m))}` : ''} |`;
  });
  const avg = `| Average | ${k$(R.meanM)} | ${k$(R.meanC)}${R.pin ? ` | ${k$(R.pin.meanC)}` : ''} |`;
  return `**Risk transfer**: ${summary(R, r)}\n\n| Year | Merchant | Contract${R.pin ? ' | Pinned' : ''} |\n|---|---|---${R.pin ? '|---' : ''}|\n${rows.join('\n')}\n${avg}\n\n${receipt(R, sceneLabel).join('\n')}`;
}
