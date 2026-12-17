/* The instrument: this year's chances to cycle (left) and the battery's life (right) on one
   shared £/MWh axis, joined by the cycle's price. Left, every chance in the year, best first:
   those that beat the price are taken. Right, each year's price, split into the part wear sets
   and the part the warranty adds, with a typical day's spread and the capacity left beneath.
   Pure: the page paints a scene on a canvas every frame (paintCanvas); exports and embeds
   serialise the same scene to SVG (toSVG), so live and exported pictures cannot drift apart. */
import {yearAt, DAYS} from './life.js';

export const BINS = 200;                          // columns the chances are drawn with
const fmt = (v, d = 0) => (+v).toLocaleString('en-GB', {maximumFractionDigits: d, minimumFractionDigits: d});
export const gbp = v => (v < -.5 ? '−£' : '£') + fmt(Math.abs(Math.round(v)));
export const money = v => {
  const a = Math.abs(v), s = v < 0 ? '−£' : '£';
  return a >= 1e6 ? s + fmt(a / 1e6, a >= 1e8 ? 0 : 1) + 'M' : a >= 1e3 ? s + fmt(a / 1e3) + 'k' : s + fmt(a);
};
export const count = v => fmt(Math.round(v));

/* The series hues: the suite's merit palette (storage teal, the biomass olive for wear, the
   nuclear violet for the warranty), validated in both themes. Text never wears them. */
export function palette(dark){
  return dark ? {cycle: '#1fb0a8', wear: '#9a9a32', warr: '#9a7fd8', idle: '#7a7386'}
    : {cycle: '#00909a', wear: '#85941f', warr: '#6a4a9c', idle: '#aaa3b2'};
}

/* The price axis is fixed for an input set, so nothing rescales while the years play. It fits
   the best 2% of chances and every year's price; the very best days run off the top. */
const UP = [40, 60, 80, 100, 120, 150, 200, 250, 300, 400];
export function scales(R){
  const B = R.B, i = Math.min(B.n - 1, Math.ceil(B.n * .02)), top = Math.max(...R.Y.map(r => Math.max(r.g * B.v[i] - R.k, r.tau, r.median)));
  const low = Math.min(...R.Y.map(r => r.g * B.v[B.n - 1] - R.k));
  return {hi: UP.find(x => x >= top * 1.1) ?? 400, lo: low < -1 ? -20 : 0};
}

/* What the picture shows at continuous year t (0-based): the year's chances sampled into BINS. */
export function frameAt(R, t){
  const s = yearAt(R, t), B = R.B, curve = new Float64Array(BINS), two = new Array(BINS);
  for(let j = 0; j < BINS; j++){ const i = Math.min(B.n - 1, Math.floor((j + .5) / BINS * B.n)); curve[j] = s.g * B.v[i] - R.k; two[j] = B.two[i]; }
  return {...s, t, curve, two};
}
/* The resting picture: what an export, an embed or a reduced-motion reader sees. */
export function restingView(R, t){
  const f = frameAt(R, t);
  return {...scales(R), ...f, n: R.B.n, bars: R.Y.map(r => r.tau), wearBars: R.Y.map(r => Math.min(r.tWear, r.tau)), caps: R.Y.map(r => r.soh)};
}

/* Plot geometry for a width, height and life. The page maps a pointer to a year with it. */
export function geometry(width, height, years){
  const narrow = width < 560, l = narrow ? 36 : 48, r = narrow ? 12 : 22, top = 54, bottom = narrow ? 86 : 92, gap = narrow ? 18 : 34;
  const sw = (width - l - r - gap) * (narrow ? .46 : .48), dx0 = l + sw + gap, dw = width - r - dx0;
  return {narrow, l, r, top, bottom, gap, sw, dx0, dw, bw: dw / years, ih: height - top - bottom, width, height};
}
export const yearAtX = (g, x, years) => Math.max(0, Math.min(years - 1, (x - g.dx0) / g.bw - .5));

/* Build the scene. view: restingView's shape (or the page's gliding copy of it).
   C: {ink, muted, bg, line, hair, accent, accentInk}; P: palette(); measure(text, font). */
export function scene(R, view, {width, height, C, P, measure, font = 'sans-serif'}){
  const H = R.Y.length, g = geometry(width, height, H), {l, top, sw, dx0, dw, bw, ih, narrow} = g, {hi, lo} = view, items = [];
  const y = v => top + ih * (hi - Math.max(lo, Math.min(hi, v))) / (hi - lo), z = y(0), base = top + ih;
  const fontOf = (size, weight) => `${weight} ${size}px ${font}`;
  const tw = (s, size = 13, weight = 400) => measure(s, fontOf(size, weight));
  const text = (s, x, yy, {size = 13, weight = 400, fill = C.muted, align = 'left', halo = false} = {}) => {
    const w = tw(s, size, weight), x0 = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
    if(x0 < 2) x += 2 - x0; else if(x0 + w > width - 2) x -= x0 + w - width + 2;   // never past the picture's edge
    items.push({k: 'text', s, x, y: yy, size, weight, fill, align, w, halo: halo ? C.bg : null});
  };
  const line = (x1, y1, x2, y2, stroke, w = 1, dash = null, alpha = 1) => items.push({k: 'line', x1, y1, x2, y2, stroke, w, dash, alpha});
  const rect = (x, yy, w, h, fill, alpha = 1) => items.push({k: 'rect', x, y: yy, w, h, fill, alpha});

  /* the shared price grid, labelled once on the left, with its unit */
  const step = hi - lo <= 60 ? 10 : hi - lo <= 130 ? 25 : hi - lo <= 260 ? 50 : 100;
  for(let v = Math.ceil(lo / step) * step; v <= hi + 1e-6; v += step){
    const yy = Math.round(y(v)) + .5;
    line(l, yy, l + sw, yy, v === 0 ? C.line : C.hair); line(dx0, yy, dx0 + dw, yy, v === 0 ? C.line : C.hair);
    text(gbp(v), l - 6, yy + 4, {align: 'right'});
  }
  text('£/MWh', 2, top - 40);

  /* this year: every chance to cycle, best first; what the price takes is coloured (the strip
     beneath says which are first cycles and which second, so the curve itself stays calm) */
  const n = view.n, cw = sw / BINS, xc = l + Math.min(1, view.c / n) * sw, taken = j => (j + .5) / BINS * n <= view.c;
  for(let j0 = 0; j0 < BINS;){
    let j1 = j0; while(j1 + 1 < BINS && taken(j1 + 1) === taken(j0)) j1++;
    let d = `M${(l + j0 * cw).toFixed(2)} ${z.toFixed(2)}`;
    for(let j = j0; j <= j1; j++){ const yy = y(view.curve[j]), yt = Math.abs(yy - z) < 1.5 ? z - (yy <= z ? 1.5 : -1.5) : yy; d += `V${yt.toFixed(2)}H${(l + (j + 1) * cw).toFixed(2)}`; }
    items.push({k: 'path', d: d + `V${z.toFixed(2)}Z`, fill: taken(j0) ? P.cycle : P.idle, alpha: taken(j0) ? 1 : .35});
    j0 = j1 + 1;
  }
  /* under it, which chances are a day's first cycle and which its second, where its key fits */
  const seconds = view.two.some(Boolean), keyA = "a day's first cycle", keyB = 'its second', kx = l + 17 + tw(keyA, 12.5) + 14;
  const keyed = seconds && kx + 17 + tw(keyB, 12.5) <= l + sw;
  if(keyed){
    for(let j0 = 0; j0 < BINS;){
      let j1 = j0; while(j1 + 1 < BINS && view.two[j1 + 1] === view.two[j0]) j1++;
      rect(l + j0 * cw, base + 5, (j1 - j0 + 1) * cw, 4, P.cycle, view.two[j0] ? .35 : .95);
      j0 = j1 + 1;
    }
    rect(l, base + 35, 12, 8, P.cycle, .95); text(keyA, l + 17, base + 43, {size: 12.5});
    rect(kx, base + 35, 12, 8, P.cycle, .4); text(keyB, kx + 17, base + 43, {size: 12.5});
  }
  const total = seconds ? count(n) + ' chances' : DAYS + ' days', room = sw - tw(total) - 14;
  const cap = (seconds ? ['Every chance to cycle, best first', 'Chances, best first', 'Best first'] : ['Every day, best first', 'Best first']).find(c => tw(c) <= room);
  if(cap) text(cap, l, base + 25);
  text(total, l + sw, base + 25, {align: 'right'});

  /* the cut: how many cycles this year, and which limit sets it */
  line(xc, top - 4, xc, base, C.ink, 1.5, [5, 4]);
  const ca = xc > l + sw * .5 ? 'right' : 'left', cx = xc + (ca === 'right' ? -6 : 6);
  text(`${count(view.c)} cycles`, cx, top - 24, {align: ca, fill: C.ink, weight: 600});
  const why = view.warr ? 'the warranty allows' : 'worth the wear', ww = tw(why, 12.5) + 14;
  const wx = Math.max(2, Math.min(width - 2 - ww, ca === 'right' ? cx - ww : cx));
  rect(wx, top - 17, 9, 9, view.warr ? P.warr : P.wear);
  text(why, wx + 14, top - 9, {size: 12.5, fill: C.ink});

  /* the life: each year's price, the part wear sets and the part the warranty adds */
  const xy = i => dx0 + i * bw, bwid = Math.max(2, bw - Math.min(4, bw * .22)), rad = Math.min(2.5, bwid / 4);
  for(let i = 0; i < H; i++){
    const tot = view.bars[i], wr = Math.min(view.wearBars[i], tot), x = xy(i) + (bw - bwid) / 2, warrOn = tot > wr + .05;
    items.push({k: 'bar', x, y: y(wr), w: bwid, h: Math.max(1.2, z - y(wr)), r: warrOn ? 0 : rad, fill: P.wear});
    if(warrOn) items.push({k: 'bar', x, y: y(tot), w: bwid, h: Math.max(1, y(wr) - y(tot)), r: rad, fill: P.warr});
  }
  /* a typical day's spread, less the round-trip loss: the scale a cycle's price is read against */
  let md = '';
  R.Y.forEach((r, i) => { const yy = y(r.median).toFixed(2); md += `${i ? 'L' : 'M'}${xy(i).toFixed(2)} ${yy}L${xy(i + 1).toFixed(2)} ${yy}`; });
  items.push({k: 'path', d: md, stroke: C.ink, w: 1.25, dash: [3, 3], alpha: .55});
  /* its label sits above the line or below it, wherever the last bars leave room */
  const ym = y(R.Y.at(-1).median), typ = 'a typical day', tlw = tw(typ, 12.5);
  const barsUnder = yy => { for(let i = 0; i < H; i++) if(xy(i + 1) >= dx0 + dw - tlw - 2 && y(view.bars[i]) < yy + 2) return true; return false; };
  text(typ, dx0 + dw, barsUnder(ym - 6) && ym + 17 < base - 2 ? ym + 17 : ym - 6, {align: 'right', size: 12.5, halo: true});
  /* years along the bottom, and the key */
  const marks = H <= 12 ? [1, 4, 8, H] : [1, 5, 10, 15, 20, 25].filter(v => v <= H);
  if(marks.at(-1) !== H) marks.push(H);
  let lastEnd = -Infinity;
  for(const v of [...new Set(marks)]){
    const s = String(v), cx0 = xy(v - 1) + bw / 2, w = tw(s);
    if(cx0 - w / 2 > lastEnd + 6 || v === H){ text(s, cx0, base + 25, {align: 'center'}); lastEnd = cx0 + w / 2; }
  }
  rect(dx0, base + 35, 9, 9, P.wear); text('wear', dx0 + 13, base + 43, {size: 12.5});
  const wx2 = dx0 + 13 + tw('wear', 12.5) + 12;
  rect(wx2, base + 35, 9, 9, P.warr); text('warranty', wx2 + 13, base + 43, {size: 12.5});
  const keyEnd = wx2 + 13 + tw('warranty', 12.5);
  if(R.unused >= 50){
    const u = [`${count(Math.round(R.unused / 10) * 10)} cycles of warranty unused`, `${count(Math.round(R.unused / 10) * 10)} unused`].find(s => dx0 + dw - tw(s, 12.5) > keyEnd + 12);
    if(u) text(u, dx0 + dw, base + 43, {align: 'right', size: 12.5});
  }

  /* capacity left, year by year; a top-up shows as a mark under its year */
  const cy = base + 52, chh = narrow ? 18 : 22;
  for(let i = 0; i < H; i++){
    const s = Math.max(0, Math.min(1, view.caps[i])), x = xy(i) + (bw - bwid) / 2;
    rect(x, cy, bwid, chh, C.hair); rect(x, cy + chh * (1 - s), bwid, chh * s, P.cycle, .75);
  }
  if(R.p.augAt){ const x = xy(R.p.augAt - 1) + bw / 2, yb = cy + chh + 3; items.push({k: 'path', d: `M${(x - 5).toFixed(2)} ${(yb + 6).toFixed(2)}H${(x + 5).toFixed(2)}L${x.toFixed(2)} ${yb.toFixed(2)}Z`, fill: C.accent}); }
  const yi = Math.max(0, Math.min(H - 1, Math.round(view.t)));
  text('Capacity', dx0 - 10, cy + 8, {align: 'right', size: 12.5, weight: 600, fill: C.ink});
  text(`${Math.round(view.caps[yi] * 100)}% in year ${yi + 1}`, dx0 - 10, cy + 23, {align: 'right', size: 12.5});

  /* the link: this year's price carried across, from the chances it cuts to its year */
  const xt = xy(view.t) + bw / 2, yp = y(view.tau);
  line(l, yp, xt, yp, C.accent, 1.5, null, .9);
  line(xt + .5, top - 18, xt + .5, cy + chh + 1, C.ink, 1);
  const ya = xt > dx0 + dw - 34 ? 'right' : xt < dx0 + 34 ? 'left' : 'center';
  text('Year ' + (yi + 1), xt, top - 24, {align: ya, fill: C.ink, weight: 600});
  for(const cx1 of [xc, xt]) items.push({k: 'dot', cx: cx1, cy: yp, r: 5, fill: C.accent, ring: C.bg});
  /* the price: the first spot beside a point that is clear of every label and of the marks it
     describes; failing that, the first clear of every label (its halo keeps it legible) */
  /* (a phone keeps just the number: the hero above names it) */
  const pv = gbp(view.tau), pl = narrow ? '' : "a cycle's price", lw = Math.max(tw(pv, 16, 600), pl ? tw(pl) : 0);
  const boxes = items.filter(i => i.k === 'text').map(t => { const x0 = t.align === 'right' ? t.x - t.w : t.align === 'center' ? t.x - t.w / 2 : t.x; return [x0, x0 + t.w, t.y - t.size * .8, t.y + t.size * .25]; });
  const fits = (x0, y0, y1) => x0 >= 2 && x0 + lw <= width - 2 && y0 >= 0 && y1 <= height && !(x0 < l + sw && x0 + lw > l + sw) && (x0 + lw < xc - 4 || x0 > xc + 4)
    && boxes.every(([a, b, c, d]) => b < x0 - 3 || a > x0 + lw + 3 || d < y0 - 2 || c > y1 + 2);
  const bare = (x0, y0, y1) => {
    for(let j = 0; j < BINS; j++){ const bx = l + (j + .5) * cw; if(bx >= x0 - 2 && bx <= x0 + lw + 2 && y(view.curve[j]) < y1 + 2 && z > y0) return false; }
    for(let i = 0; i < H; i++) if(xy(i + 1) >= x0 - 2 && xy(i) <= x0 + lw + 2 && y(view.bars[i]) < y1 + 2) return false;
    return true;
  };
  const spots = [];
  for(const below of [false, true]) for(const [x, a] of [[xc + 10, 'left'], [xc - 10, 'right'], [xt + 10, 'left'], [xt - 10, 'right'], [l + sw - 4, 'right'], [l + 6, 'left']])
    spots.push({x, a, x0: a === 'left' ? x : x - lw, ya: below ? yp + 22 : pl ? yp - 24 : yp - 9, yb: below ? (pl ? yp + 38 : yp + 22) : yp - 8});
  const ok = sp => fits(sp.x0, sp.ya - 13, sp.yb + 4);
  const spot = spots.find(sp => ok(sp) && bare(sp.x0, sp.ya - 13, sp.yb + 4)) ?? spots.find(ok) ?? spots[0];
  text(pv, spot.x, spot.ya, {align: spot.a, fill: C.accentInk, weight: 600, size: 16, halo: true});
  if(pl) text(pl, spot.x, spot.yb, {align: spot.a, fill: C.ink, halo: true});
  return {width, height, font, items};
}

/* Paint a scene on a 2D canvas context (already scaled for the device's pixel ratio). */
export function paintCanvas(ctx, sc){
  ctx.clearRect(0, 0, sc.width, sc.height);
  for(const it of sc.items){
    ctx.globalAlpha = it.alpha ?? 1;
    if(it.k === 'line'){ ctx.strokeStyle = it.stroke; ctx.lineWidth = it.w; ctx.setLineDash(it.dash ?? []); ctx.beginPath(); ctx.moveTo(it.x1, it.y1); ctx.lineTo(it.x2, it.y2); ctx.stroke(); }
    else if(it.k === 'path'){ const p = new Path2D(it.d); if(it.fill){ ctx.fillStyle = it.fill; ctx.fill(p); } if(it.stroke){ ctx.strokeStyle = it.stroke; ctx.lineWidth = it.w; ctx.setLineDash(it.dash ?? []); ctx.stroke(p); } }
    else if(it.k === 'rect'){ ctx.fillStyle = it.fill; ctx.fillRect(it.x, it.y, it.w, it.h); }
    else if(it.k === 'bar'){ ctx.fillStyle = it.fill; ctx.fill(new Path2D(barPath(it))); }
    else if(it.k === 'dot'){ ctx.setLineDash([]); ctx.beginPath(); ctx.arc(it.cx, it.cy, it.r, 0, 7); ctx.fillStyle = it.fill; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = it.ring; ctx.stroke(); }
    else if(it.k === 'text'){
      ctx.font = `${it.weight} ${it.size}px ${sc.font}`; ctx.textAlign = it.align; ctx.textBaseline = 'alphabetic';
      if(it.halo){ ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = it.halo; ctx.setLineDash([]); ctx.strokeText(it.s, it.x, it.y); }
      ctx.fillStyle = it.fill; ctx.fillText(it.s, it.x, it.y);
    }
  }
  ctx.globalAlpha = 1; ctx.setLineDash([]);
}
function barPath({x, y, w, h, r}){
  const f = n => n.toFixed(2);
  return r ? `M${f(x)} ${f(y + h)}V${f(y + r)}Q${f(x)} ${f(y)} ${f(x + r)} ${f(y)}H${f(x + w - r)}Q${f(x + w)} ${f(y)} ${f(x + w)} ${f(y + r)}V${f(y + h)}Z`
    : `M${f(x)} ${f(y)}H${f(x + w)}V${f(y + h)}H${f(x)}Z`;
}

const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const n2 = v => (Math.round(v * 100) / 100).toString();
/* The same scene as an SVG document. */
export function toSVG(sc, {title = 'Cycles', bg = null} = {}){
  const a = it => it.alpha != null && it.alpha !== 1 ? ` opacity="${n2(it.alpha)}"` : '';
  const dash = it => it.dash ? ` stroke-dasharray="${it.dash.join(' ')}"` : '';
  let out = `<svg xmlns="http://www.w3.org/2000/svg" width="${sc.width}" height="${sc.height}" viewBox="0 0 ${sc.width} ${sc.height}" font-family="${esc(sc.font)}" role="img"><title>${esc(title)}</title>`;
  if(bg) out += `<rect width="100%" height="100%" fill="${bg}"/>`;
  for(const it of sc.items){
    if(it.k === 'line') out += `<line x1="${n2(it.x1)}" y1="${n2(it.y1)}" x2="${n2(it.x2)}" y2="${n2(it.y2)}" stroke="${it.stroke}" stroke-width="${it.w}"${dash(it)}${a(it)}/>`;
    else if(it.k === 'path') out += `<path d="${it.d}" fill="${it.fill ?? 'none'}"${it.stroke ? ` stroke="${it.stroke}" stroke-width="${it.w}"` : ''}${dash(it)}${a(it)}/>`;
    else if(it.k === 'rect') out += `<rect x="${n2(it.x)}" y="${n2(it.y)}" width="${n2(it.w)}" height="${n2(it.h)}" fill="${it.fill}"${a(it)}/>`;
    else if(it.k === 'bar') out += `<path d="${barPath(it)}" fill="${it.fill}"/>`;
    else if(it.k === 'dot') out += `<circle cx="${n2(it.cx)}" cy="${n2(it.cy)}" r="${it.r}" fill="${it.fill}" stroke="${it.ring}" stroke-width="2"/>`;
    else if(it.k === 'text') out += `<text x="${n2(it.x)}" y="${n2(it.y)}" font-size="${it.size}"${it.weight !== 400 ? ` font-weight="${it.weight}"` : ''}${it.align !== 'left' ? ` text-anchor="${it.align === 'right' ? 'end' : 'middle'}"` : ''}${it.halo ? ` stroke="${it.halo}" stroke-width="4" stroke-linejoin="round" paint-order="stroke"` : ''} fill="${it.fill}">${esc(it.s)}</text>`;
  }
  return out + '</svg>';
}

/* One plain sentence of what the picture says in year t (0-based). */
export function summary(R, t){
  const i = Math.max(0, Math.min(R.Y.length - 1, Math.round(t))), r = R.Y[i];
  const set = r.warr ? 'the warranty' : 'wear';
  const days = Math.round(r.days) < Math.round(r.c) ? ` on ${count(r.days)} days` : '';
  return `In year ${i + 1} a cycle's price is ${gbp(r.tau)}/MWh, set by ${set}. The battery cycles ${count(r.c)} times${days}, earns ${money(r.rev)} and keeps ${Math.round(r.soh * 100)}% of its capacity. Over ${R.p.years} years it is worth ${money(R.npv)} today.`;
}

/* The assumptions an export carries, one line each. */
export function receipt(R, sceneLabel){
  const p = R.p;
  return [
    `${sceneLabel}: spreads £${fmt(p.lo)}–${fmt(p.hi)}/MWh on 90% of days, ${p.second ? `a second cycle worth ${p.second}% of the first` : 'one cycle a day'}, charging at £${fmt(p.charge)}/MWh, spreads changing ${p.drift > 0 ? '+' : p.drift < 0 ? '−' : ''}${fmt(Math.abs(p.drift), 1)}% a year.`,
    `Battery ${fmt(p.mwh)} MWh at ${p.rte}% round trip, wearing ${fmt(p.fade, 4)}% of its capacity a cycle and ${fmt(p.cal, 1)}% a year; ${p.augAt ? `topped up in year ${p.augAt} at £${fmt(p.aug)}/kWh` : 'never topped up'}.`,
    `Warranty ${fmt(p.budget)} cycles over ${p.years} years; money discounted at ${fmt(p.disc, 1)}% a year.`,
  ];
}

/* The life as a Markdown table, for pasting. */
export function markdown(R, t, sceneLabel){
  const rows = R.Y.map(r => `| ${r.year} | ${gbp(r.tau)} | ${r.warr ? 'warranty' : 'wear'} | ${count(r.c)} | ${count(r.days)} | ${money(r.rev)} | ${Math.round(r.soh * 100)}% | ${r.augCost ? money(r.augCost) : ''} |`);
  return `**Cycles**: ${summary(R, t)}\n\n| Year | A cycle's price | Set by | Cycles | Days | Earned | Capacity | Top-up |\n|---|---|---|---|---|---|---|---|\n${rows.join('\n')}\n\n${receipt(R, sceneLabel).join('\n')}`;
}
