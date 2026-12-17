/* The instrument: the hour's offers (left) and the day's prices (right) on one shared price
   axis, joined by the price line from where demand meets the offers to that hour. Pure:
   frames and scenes are plain data. The page paints a scene on a canvas every frame
   (paintCanvas); exports and article views serialise the same scene to SVG (toSVG), so
   live and exported pictures cannot drift apart. */
import {SHORTAGE, weatherAt, stackWith, setter, label} from './day.js';
/* The family hues (carried over from the earlier stack chart, validated in both themes); thermal is the gas ramp, then CCS and hydrogen. */
const MERIT_PALETTE = {
  light: {wind: '#3a6db0', solar: '#d49a0e', nuclear: '#6a4a9c', biomass: '#85941f', storage: '#00909a', imports: '#c0679f', other: '#a08f78',
    thermal: ['#aaa3b2', '#918a9a', '#787181', '#605a69', '#4a4453', '#a39e94', '#2ba4c8']},
  dark: {wind: '#6a98e0', solar: '#c38f22', nuclear: '#9a7fd8', biomass: '#9a9a32', storage: '#1fb0a8', imports: '#d47cb6', other: '#8a7b66',
    thermal: ['#7a7386', '#8f889b', '#a49eb0', '#bab4c5', '#d0cbd9', '#8e897d', '#3fb0d6']},
};

export const SAMPLES = 180;                       // columns the offer curve is drawn with
const fmt = (v, d = 0) => (+v).toLocaleString('en-GB', {maximumFractionDigits: d, minimumFractionDigits: d});
export const gbp = v => (v < 0 ? '−£' : '£') + fmt(Math.abs(Math.round(v)));
export const gw = v => fmt(v, Math.abs(v) < 10 ? 1 : 0) + ' GW';
export const hr = h => String(((Math.round(h) % 24) + 24) % 24).padStart(2, '0') + ':00';
export const priceText = v => v >= SHORTAGE ? '£1,000+' : gbp(v);

/* Colours for every offer family, from the suite's validated merit palette; demand response
   is this page's own muted slate. */
export function palette(dark){
  const m = MERIT_PALETTE[dark ? 'dark' : 'light'], t = m.thermal;
  return {...m, g0: t[0], g1: t[1], g2: t[2], g3: t[3], g4: t[4], ccs: t[5], h2: t[6], dsr: dark ? '#8fa7b2' : '#6d8793', storageInk: dark ? '#4cc3bb' : '#00747c'};
}

/* The day's fixed scales: the price axis and the GW axis never rescale while the hour moves. */
const UP = [60, 100, 150, 200, 250, 400, 600, 1000];
export function scales(day){
  const vis = [...day.prices, ...day.rawPrices].filter(v => v < SHORTAGE - 1);
  const top = Math.max(50, ...vis) * 1.12, low = Math.min(0, ...vis);
  return {hi: UP.find(x => x >= top) ?? 1000, lo: low >= 0 ? 0 : low >= -50 ? -50 : -100,
    xm: Math.max(40, Math.ceil(Math.max(...day.raw, ...day.net) * 1.18 / 10) * 10)};
}

const lerp = (a, b, f) => a + (b - a) * f;
/* What the picture shows at continuous time t, with the offer curve sampled on a GW axis of xm. */
export function frameAt(day, t, xm = scales(day).xm){
  const p = day.p, h0 = Math.max(0, Math.min(23, Math.floor(t))), h1 = Math.min(23, h0 + 1), f = Math.max(0, Math.min(1, t - h0));
  const w = weatherAt(t, p), stack = stackWith(w.wind, w.sun, p, day.firm);
  const demand = lerp(day.net[h0], day.net[h1], f), raw = lerp(day.raw[h0], day.raw[h1], f), set = setter(stack, demand);
  const curve = new Float64Array(SAMPLES), fam = new Array(SAMPLES), name = new Array(SAMPLES);
  for(let k = 0, i = 0, c = 0; k < SAMPLES; k++){
    const x = (k + .5) / SAMPLES * xm;
    while(i < stack.offers.length && c + stack.offers[i].cap < x){ c += stack.offers[i].cap; i++; }
    const o = stack.offers[i];
    curve[k] = o ? o.cost : NaN; fam[k] = o ? o.family : null; name[k] = o ? o.name : '';
  }
  return {t, demand, raw, set, price: set.cost, curve, fam, name};
}

/* The resting picture: what an export, an article or a reduced-motion reader sees. */
export function restingView(day, t){
  const s = scales(day), frame = frameAt(day, t, s.xm);
  return {...s, t, frame, curve: frame.curve,
    bars: day.prices.map(v => Math.min(v, SHORTAGE)), ghost: day.rawPrices.map(v => Math.min(v, SHORTAGE))};
}

/* Plot geometry for a width and height. The page maps a pointer to an hour with it. */
export function geometry(width, height){
  const narrow = width < 560, l = narrow ? 36 : 48, r = narrow ? 40 : 58, top = 62, bottom = 54, gap = narrow ? 16 : 30;
  const sw = (width - l - r - gap) * (narrow ? .42 : .44), dx0 = l + sw + gap, dw = width - r - dx0;
  return {narrow, l, r, top, bottom, gap, sw, dx0, dw, bw: dw / 24, ih: height - top - bottom, width, height};
}
export const hourAtX = (g, x) => Math.max(0, Math.min(23, (x - g.dx0) / g.bw - .5));

/* Build the scene. view: {hi, lo, xm, t, curve, bars, ghost, frame} (the gliding display values,
   or restingView's). C: {ink, muted, bg, line, hair, accent, accentInk}; P: palette(); measure(text, font). */
export function scene(day, view, {width, height, C, P, measure, font = 'sans-serif'}){
  const g = geometry(width, height), {l, top, sw, dx0, dw, bw, ih} = g, {hi, lo, xm, frame} = view, items = [];
  const y = v => top + ih * (hi - Math.max(lo, Math.min(hi, v))) / (hi - lo), z = y(0), base = top + ih;
  const fontOf = (size, weight) => `${weight} ${size}px ${font}`;
  const text = (s, x, yy, {size = 13, weight = 400, fill = C.muted, align = 'left', halo = false} = {}) => {
    const w = measure(s, fontOf(size, weight)), x0 = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
    if(x0 < 2) x += 2 - x0; else if(x0 + w > width - 2) x -= x0 + w - width + 2;   // never past the picture's edge
    items.push({k: 'text', s, x, y: yy, size, weight, fill, align, halo: halo ? C.bg : null});
  };
  const line = (x1, y1, x2, y2, stroke, w = 1, dash = null, alpha = 1) => items.push({k: 'line', x1, y1, x2, y2, stroke, w, dash, alpha});

  /* the shared price grid, labelled once on the left, with its unit */
  const step = hi - lo <= 110 ? 25 : hi - lo <= 260 ? 50 : hi - lo <= 450 ? 100 : 200;
  for(let v = Math.ceil(lo / step) * step; v <= hi + 1e-6; v += step){
    const yy = Math.round(y(v)) + .5;
    line(l, yy, l + sw, yy, v === 0 ? C.line : C.hair); line(dx0, yy, dx0 + dw, yy, v === 0 ? C.line : C.hair);
    text(gbp(v), l - 6, yy + 4, {align: 'right'});
  }
  text('£/MWh', 2, top - 44);

  /* the offers, one filled outline per run of a family; what demand does not reach is pale */
  const cw = sw / SAMPLES, D = frame.demand, xs = v => l + Math.min(v, xm) / xm * sw, xd = xs(D);
  const used = k => (k + .5) / SAMPLES * xm <= D;
  for(let k0 = 0; k0 < SAMPLES;){
    if(Number.isNaN(view.curve[k0])){ k0++; continue; }
    let k1 = k0; while(k1 + 1 < SAMPLES && !Number.isNaN(view.curve[k1 + 1]) && frame.fam[k1 + 1] === frame.fam[k0] && used(k1 + 1) === used(k0)) k1++;
    let d = `M${(l + k0 * cw).toFixed(2)} ${z.toFixed(2)}`;
    for(let k = k0; k <= k1; k++){
      const yy = y(view.curve[k]), yt = Math.abs(yy - z) < 1.5 ? z - (yy <= z ? 1.5 : -1.5) : yy;
      d += `V${yt.toFixed(2)}H${(l + (k + 1) * cw).toFixed(2)}`;
    }
    items.push({k: 'path', d: d + `V${z.toFixed(2)}Z`, fill: P[frame.fam[k0]] ?? C.muted, alpha: used(k0) ? 1 : .22});
    k0 = k1 + 1;
  }
  /* each family's band under the stack, named where its name fits */
  let lastEnd = -Infinity; const named = new Set();
  for(let k0 = 0; k0 < SAMPLES;){
    const n = frame.name[k0]; if(!n){ k0++; continue; }
    let k1 = k0; while(k1 + 1 < SAMPLES && frame.name[k1 + 1] === n) k1++;
    const x0 = l + k0 * cw, x1 = l + (k1 + 1) * cw;
    items.push({k: 'rect', x: x0, y: base + 5, w: Math.max(1, x1 - x0 - 1), h: 4, fill: P[frame.fam[k0]] ?? C.muted, alpha: used(k0) ? 1 : .3});
    if(x1 - x0 >= measure(n, fontOf(13, 400)) + 6 && x0 >= lastEnd && !named.has(n)){ named.add(n); text(n, (x0 + x1) / 2, base + 25, {align: 'center'}); lastEnd = x1; }
    k0 = k1 + 1;
  }
  const axisGW = fmt(xm) + ' GW', room = sw - measure(axisGW, fontOf(13, 400)) - 14;
  const cap = ['Offers this hour, cheapest first', 'Offers, cheapest first', 'Cheapest first'].find(c => measure(c, fontOf(13, 400)) <= room);
  if(cap) text(cap, l, base + 44);
  text(axisGW, l + sw, base + 44, {align: 'right'});

  /* grid batteries move demand: the band between the day's demand and what plants must meet */
  const xr = xs(frame.raw), shifted = Math.abs(xr - xd) > 1.5;
  if(shifted){
    items.push({k: 'rect', x: Math.min(xr, xd), y: top - 4, w: Math.abs(xr - xd), h: base - top + 4, fill: P.storage, alpha: .16});
    line(xr, top - 4, xr, base, P.storage, 1.25, [2, 3]);
  }
  line(xd, top - 4, xd, base, C.ink, 1.5, [5, 4]);
  const right = xd > l + sw * .55, ax = right ? Math.max(xd, xr) : Math.min(xd, xr), al = right ? 'right' : 'left';
  const head = shifted ? gw(D) + ' from plants' : 'Demand ' + gw(D);
  text(head, ax, top - 30, {align: al, fill: C.ink, weight: 600});
  const headEnd = right ? ax : ax + measure(head, fontOf(13, 600));   // the hour's label keeps clear of this one
  if(shifted){ const fl = frame.raw - D; text(`${gw(Math.abs(fl))} ${fl > 0 ? 'from' : 'into'} batteries`, ax, top - 14, {align: al, fill: P.storageInk ?? P.storage, weight: 600}); }

  /* the day: one bar per hour on the same price axis, coloured by the offer that set it */
  const xh = h => dx0 + h * bw, r = Math.min(2.5, bw / 5);
  for(let h = 0; h < 24; h++){
    const v = view.bars[h], yy = y(v);
    items.push({k: 'bar', x: xh(h) + 1.2, y: Math.min(yy, z), w: Math.max(1, bw - 2.4), h: Math.max(1.5, Math.abs(z - yy)), r, up: v >= 0,
      fill: day.set[h].name === 'Shortage' ? C.ink : (P[day.set[h].family] ?? C.muted)});
  }
  /* the day without the grid's batteries, dashed */
  if(day.p.fleet > 0){
    let d = '';
    for(let h = 0; h < 24; h++){ const yy = y(view.ghost[h]).toFixed(2); d += `${h ? 'L' : 'M'}${xh(h).toFixed(2)} ${yy}L${xh(h + 1).toFixed(2)} ${yy}`; }
    items.push({k: 'path', d, stroke: C.ink, w: 1.25, dash: [3, 3], alpha: .55});
  }
  /* your battery: its buy and sell hours outlined, and the gap it keeps */
  const you = day.you;
  if(you.buy.length){
    const mark = (hours, name) => {
      const groups = [];
      for(const h of hours){ const last = groups.at(-1); if(last && (h - last.at(-1) <= 4 || (h - last.at(-1)) * bw < 44)) last.push(h); else groups.push([h]); }
      for(const grp of groups){
        for(const h of grp){ const yy = y(view.bars[h]), t0 = Math.min(yy, z); items.push({k: 'rect', x: xh(h) + .8, y: t0 - .8, w: bw - 1.6, h: Math.max(2.5, Math.abs(z - yy) + 1.6), stroke: C.accent, sw: 1.6}); }
        text(name, (xh(grp[0]) + xh(grp.at(-1) + 1)) / 2, base + 17, {align: 'center', fill: C.accentInk, weight: 600});
      }
    };
    mark(you.buy, 'Buy'); mark(you.sell, 'Sell');
    const yb = y(you.buyAt), ys = y(you.sellAt), bx = dx0 + dw + 12;
    items.push({k: 'path', d: `M${bx - 4} ${yb.toFixed(2)}H${bx}V${ys.toFixed(2)}H${bx - 4}`, stroke: C.accent, w: 2});
    text(gbp(you.sellAt - you.buyAt), bx + 5, (yb + ys) / 2 + 4, {fill: C.accentInk, weight: 600});
    text('gap', bx + 5, (yb + ys) / 2 + 19);
  }
  for(const h of [0, 6, 12, 18]) text(g.narrow ? hr(h).slice(0, 2) : hr(h), h ? xh(h) + bw / 2 : xh(0), base + 44, {align: h ? 'center' : 'left'});

  /* the link: this hour's price carried from the offers to the day */
  const xt = dx0 + (view.t + .5) * bw, yp = y(frame.price);
  line(xd, yp, xt, yp, C.accent, 1.5, null, .9);
  line(xt + .5, top - 24, xt + .5, base + 4, C.ink, 1);
  const ha = xt > dx0 + dw - 30 ? 'right' : xt < dx0 + 30 ? 'left' : 'center', hw = measure(hr(view.t), fontOf(13, 600));
  const hx0 = ha === 'right' ? xt - hw : ha === 'center' ? xt - hw / 2 : xt;
  if(hx0 < headEnd + 8) text(hr(view.t), headEnd + 8, top - 30, {align: 'left', fill: C.ink, weight: 600});
  else text(hr(view.t), xt, top - 30, {align: ha, fill: C.ink, weight: 600});
  for(const cx of [xd, xt]) items.push({k: 'dot', cx, cy: yp, r: 5, fill: C.accent, ring: C.bg});
  /* the price and its setter sit beside the demand line, on the side with room, never over the price axis */
  const pw = Math.max(measure(priceText(frame.price), fontOf(16, 600)), measure(label(frame.set), fontOf(13, 400)));
  const left = xd > l + sw * .38 && xd - 10 - pw >= l + 4, lx = left ? xd - 10 : xd + 10, la = left ? 'right' : 'left';
  text(priceText(frame.price), lx, yp - 24, {align: la, fill: C.accentInk, weight: 600, size: 16, halo: true});
  text(label(frame.set), lx, yp - 8, {align: la, fill: C.ink, halo: true});
  return {width, height, font, items};
}

/* Paint a scene on a 2D canvas context (already scaled for the device's pixel ratio). */
export function paintCanvas(ctx, sc){
  ctx.clearRect(0, 0, sc.width, sc.height);
  for(const it of sc.items){
    ctx.globalAlpha = it.alpha ?? 1;
    if(it.k === 'line'){ ctx.strokeStyle = it.stroke; ctx.lineWidth = it.w; ctx.setLineDash(it.dash ?? []); ctx.beginPath(); ctx.moveTo(it.x1, it.y1); ctx.lineTo(it.x2, it.y2); ctx.stroke(); }
    else if(it.k === 'path'){ const p = new Path2D(it.d); if(it.fill){ ctx.fillStyle = it.fill; ctx.fill(p); } if(it.stroke){ ctx.strokeStyle = it.stroke; ctx.lineWidth = it.w; ctx.setLineDash(it.dash ?? []); ctx.stroke(p); } }
    else if(it.k === 'rect'){ if(it.fill){ ctx.fillStyle = it.fill; ctx.fillRect(it.x, it.y, it.w, it.h); } if(it.stroke){ ctx.setLineDash([]); ctx.strokeStyle = it.stroke; ctx.lineWidth = it.sw; ctx.strokeRect(it.x, it.y, it.w, it.h); } }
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
function barPath({x, y, w, h, r, up}){
  const f = n => n.toFixed(2);
  return up
    ? `M${f(x)} ${f(y + h)}V${f(y + r)}Q${f(x)} ${f(y)} ${f(x + r)} ${f(y)}H${f(x + w - r)}Q${f(x + w)} ${f(y)} ${f(x + w)} ${f(y + r)}V${f(y + h)}Z`
    : `M${f(x)} ${f(y)}V${f(y + h - r)}Q${f(x)} ${f(y + h)} ${f(x + r)} ${f(y + h)}H${f(x + w - r)}Q${f(x + w)} ${f(y + h)} ${f(x + w)} ${f(y + h - r)}V${f(y)}Z`;
}

const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const n2 = v => (Math.round(v * 100) / 100).toString();
/* The same scene as an SVG document. */
export function toSVG(sc, {title = 'Merit order', bg = null} = {}){
  const a = it => it.alpha != null && it.alpha !== 1 ? ` opacity="${n2(it.alpha)}"` : '';
  const dash = it => it.dash ? ` stroke-dasharray="${it.dash.join(' ')}"` : '';
  let out = `<svg xmlns="http://www.w3.org/2000/svg" width="${sc.width}" height="${sc.height}" viewBox="0 0 ${sc.width} ${sc.height}" font-family="${esc(sc.font)}" role="img"><title>${esc(title)}</title>`;
  if(bg) out += `<rect width="100%" height="100%" fill="${bg}"/>`;
  for(const it of sc.items){
    if(it.k === 'line') out += `<line x1="${n2(it.x1)}" y1="${n2(it.y1)}" x2="${n2(it.x2)}" y2="${n2(it.y2)}" stroke="${it.stroke}" stroke-width="${it.w}"${dash(it)}${a(it)}/>`;
    else if(it.k === 'path') out += `<path d="${it.d}" fill="${it.fill ?? 'none'}"${it.stroke ? ` stroke="${it.stroke}" stroke-width="${it.w}"` : ''}${dash(it)}${a(it)}/>`;
    else if(it.k === 'rect') out += `<rect x="${n2(it.x)}" y="${n2(it.y)}" width="${n2(it.w)}" height="${n2(it.h)}" fill="${it.fill ?? 'none'}"${it.stroke ? ` stroke="${it.stroke}" stroke-width="${it.sw}"` : ''}${a(it)}/>`;
    else if(it.k === 'bar') out += `<path d="${barPath(it)}" fill="${it.fill}"/>`;
    else if(it.k === 'dot') out += `<circle cx="${n2(it.cx)}" cy="${n2(it.cy)}" r="${it.r}" fill="${it.fill}" stroke="${it.ring}" stroke-width="2"/>`;
    else if(it.k === 'text') out += `<text x="${n2(it.x)}" y="${n2(it.y)}" font-size="${it.size}"${it.weight !== 400 ? ` font-weight="${it.weight}"` : ''}${it.align !== 'left' ? ` text-anchor="${it.align === 'right' ? 'end' : 'middle'}"` : ''}${it.halo ? ` stroke="${it.halo}" stroke-width="4" stroke-linejoin="round" paint-order="stroke"` : ''} fill="${it.fill}">${esc(it.s)}</text>`;
  }
  return out + '</svg>';
}

/* One plain sentence of what the picture says at hour t. */
export function summary(day, t){
  const h = Math.max(0, Math.min(23, Math.round(t))), you = day.you, p = day.p;
  const first = `At ${hr(h)} ${label(day.set[h])} sets the price at ${priceText(day.prices[h])}/MWh.`;
  if(!you.buy.length) return `${first} Prices barely move today, so your ${fmt(p.myMW)} MW battery earns nothing.`;
  return `${first} Your ${fmt(p.myMW)} MW, ${p.myH}-hour battery buys at ${gbp(you.buyAt)} and sells at ${gbp(you.sellAt)}, earning ${gbp(you.earn)} today (${gbp(you.perMW)} per MW).`;
}

/* The assumptions an export carries, one line each. */
export function receipt(day, sceneLabel){
  const p = day.p, g = v => fmt(v, v < 10 && v % 1 ? 1 : 0);
  const firm = [['nuclear', 'nuclear'], ['biomass', 'biomass'], ['ccs', 'gas with CCS'], ['h2', 'hydrogen'], ['dsr', 'demand response']]
    .filter(([k]) => p[k] > 0).map(([k, n]) => `${n} ${g(p[k])} GW`);
  return [
    `${sceneLabel}: demand ×${fmt(p.dem, 2)} with the evening peak ×${fmt(p.swing, 2)}, wind ×${fmt(p.wind, 2)}, sun ×${fmt(p.sun, 1)} over ${fmt(p.light, 1)} hours of daylight; gas ${fmt(p.gas)}p/therm, carbon £${fmt(p.carbon)}/t; wind offers at ${gbp(p.windBid)}/MWh.`,
    `Plants: wind ${g(p.windCap)} GW, solar ${g(p.solarCap)} GW, ${firm.join(', ')}${firm.length ? ', ' : ''}imports ${g(p.imp)} GW at £${p.impLo}–${p.impHi}, CCGT ${g(p.ccgt)} GW at ${p.ccLo}–${p.ccHi}%, OCGT ${g(p.ocgt)} GW at ${p.ocLo}–${p.ocHi}%.`,
    `Grid batteries ${g(p.fleet)} GW for ${p.fleetH} h. Your battery ${fmt(p.myMW)} MW for ${p.myH} h at ${p.myRTE}% round trip.`,
  ];
}

/* The day as a Markdown table, for pasting. */
export function markdown(day, t, sceneLabel){
  const rows = day.prices.map((v, h) => {
    const act = day.you.buy.includes(h) ? 'buy' : day.you.sell.includes(h) ? 'sell' : '';
    const fl = day.discharge[h] - day.charge[h];
    return `| ${hr(h)} | ${priceText(v)} | ${label(day.set[h])} | ${gw(day.raw[h])} | ${Math.abs(fl) > .05 ? (fl > 0 ? '−' : '+') + gw(Math.abs(fl)) : ''} | ${act} |`;
  });
  return `**Merit order**: ${summary(day, t)}\n\n| Hour | Price/MWh | Set by | Demand | Grid batteries | Your battery |\n|---|---|---|---|---|---|\n${rows.join('\n')}\n\n${receipt(day, sceneLabel).join('\n')}`;
}
