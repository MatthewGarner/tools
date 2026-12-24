/* Print: the current view's artefact alone, light, landscape. On beforeprint it is laid out for the sheet: shrunk onto one
   sheet if that keeps 70% of its size, else cut between rows; later sheets repeat the header, the last never holds only the
   legend. The holder replaces the page in print; afterprint removes it. */
import {stripEmbeddedFonts} from './chapter-fonts.js';

/* A4 landscape body (277 x 190mm) is 0.686 of its width; a sheet is at most this much of the artefact's width tall. */
export const PAGE_RATIO = .68;
const SHRINK_LIMIT = .7;

/* Room for the lane heading a sheet repeats where its lane continues. */
const continuation = (headings, start) => {
  const prev = headings.filter(h => h.top < start - .5).at(-1);
  return !prev || !prev.name || headings.some(h => Math.abs(h.top - start) < 1) ? 0 : prev.height;
};

const TRAIL = 12;

/* Where a sheet from `start` stops when the next begins at `cut`: just under its last row. */
export function sliceEnd(boxes, start, cut){
  const bottoms = boxes.filter(b => b.bottom <= cut + .5 && b.bottom > start + .5).map(b => b.bottom);
  if(!bottoms.length) return cut;
  const last = Math.max(...bottoms);
  // the next row or lane heading starts at `cut` and its 1-unit top rule straddles it: stop a unit short, but never inside a row that abuts it
  return Math.min(boxes.some(b => Math.abs(b.top - cut) < .5) ? Math.max(cut - 1, last) : cut, last + TRAIL);
}

/* Where each later sheet starts: at the top of its first row (or lane heading), crossing no row, so a sheet shows nothing of a
   row that is not on it. A sheet closes only when the next row would not fit; later sheets lose room to the header and any
   repeated lane heading. The last sheet keeps `minRows` rows. */
export function cutPoints(boxes, total, pageHeight, headerH = 0, minRows = 2, headings = []){
  const tops = [...new Set(boxes.map(b => b.top))].sort((a, b) => a - b);
  const crosses = y => boxes.some(b => b.top < y - .5 && b.bottom > y + .5);
  const roomAt = start => start > 0 ? pageHeight - headerH - continuation(headings, start) : pageHeight;
  const after = c => boxes.filter(b => b.top >= c - .5).length;
  const fits = (start, y) => sliceEnd(boxes, start, y) - start <= roomAt(start) + .01;
  const cuts = [];
  let start = 0;
  while(total - start > roomAt(start) + .5){
    const room = roomAt(start);
    const valid = tops.filter(y => y > start + .5 && !crosses(y) && fits(start, y));
    // only a row taller than a sheet is cut
    const cut = valid.length ? Math.max(...valid) : start + room;
    cuts.push(cut); start = cut;
  }
  // not the legend alone on the last sheet
  if(cuts.length){
    while(after(cuts.at(-1)) < minRows){
      const prev = cuts.length > 1 ? cuts.at(-2) : 0;
      const earlier = tops.filter(y => y > prev + .5 && y < cuts.at(-1) - .5 && after(y) >= minRows && !crosses(y) && fits(prev, y) && total - y <= roomAt(y) + .5);
      if(!earlier.length) break;
      cuts[cuts.length - 1] = Math.max(...earlier);
    }
  }
  return cuts;
}

export function plan(vw, vh, boxes, band, headings = [], shrinkLimit = SHRINK_LIMIT){
  const pageH = vw * PAGE_RATIO;
  if(vh <= pageH + .5) return {mode: 'one', scale: 1, slices: [[0, vh]]};
  const fit = pageH / vh;
  if(fit >= shrinkLimit) return {mode: 'one', scale: fit, slices: [[0, vh]]};
  const headerH = band ? band[1] - band[0] : 0;
  const cuts = cutPoints(boxes, vh, pageH, headerH, 2, headings);
  const starts = [0, ...cuts];
  return {mode: 'slices', scale: 1, headerH, slices: starts.map((s, i) => [s, i < cuts.length ? sliceEnd(boxes, s, cuts[i]) : vh])};
}

/* Run `fn` with the page in its light theme, then put the theme back: the printed artefact is always light, and a renderer
   that reads its colours from the page (themeColors/isDark) needs the light ones for that one synchronous call. */
export function lightTheme(fn){
  const root = document.documentElement, had = root.hasAttribute('data-theme'), prev = root.getAttribute('data-theme');
  root.setAttribute('data-theme', 'light');
  try{ return fn(); }
  finally{ if(had) root.setAttribute('data-theme', prev); else root.removeAttribute('data-theme'); }
}

/* `fitOne` (a value or a function of the moment): a diagram (a tree, a plan) is one picture, not rows: it is shrunk onto one sheet, however tall, never cut. */
export function printPages(svgText, doc = document, {fitOne = false, shrinkLimit} = {}){
  const holder = doc.createElement('div');
  holder.style.cssText = 'position:absolute;left:-99999px;top:0;width:1000px';
  // print CSS hides other body children and a hidden SVG measures zero: keep this holder displayed
  holder.style.setProperty('display', 'block', 'important');
  holder.innerHTML = svgText;
  doc.body.appendChild(holder);
  const root = holder.querySelector('svg');
  const [, , vw, vh] = root.getAttribute('viewBox').split(/\s+/).map(Number);
  const band = (root.getAttribute('data-header-band') || '').split(/\s+/).map(Number);
  const hasBand = band.length === 2 && band.every(Number.isFinite);
  const boxes = [...root.querySelectorAll('[data-key],[data-field-item],[data-print-unit]')].map(g => { const b = g.getBBox(); return {top: b.y, bottom: b.y + b.height}; });
  // a heading above its rows is tied to the first; one beside them (left rail) only marks the lane's start
  const headings = [...root.querySelectorAll('[data-lane-heading]')].map(h => {
    const b = h.getBBox(), laneTop = parseFloat(h.getAttribute('data-lane-top'));
    return {top: Number.isFinite(laneTop) ? laneTop : b.y, bboxTop: b.y, height: b.height, name: h.getAttribute('data-lane-heading'), node: h, above: !boxes.some(r => r.top < b.y + b.height - 1 && r.bottom > b.y + 1)};
  });
  for(const h of headings.filter(x => x.above)){
    const next = boxes.filter(r => r.top >= h.bboxTop + h.height - 1).sort((x, y) => x.top - y.top)[0];
    if(next) boxes.push({top: h.top, bottom: next.bottom});
  }
  const layout = fitOne ? {mode: 'one', scale: Math.min(1, vw * PAGE_RATIO / vh), slices: [[0, vh]]}
    : plan(vw, vh, boxes, hasBand ? band : null, headings, shrinkLimit);
  const body = root.innerHTML, ns = 'http://www.w3.org/2000/svg';
  const pages = layout.slices.map(([y0, y1], i) => {
    const page = root.cloneNode(true);
    ['width', 'height'].forEach(a => page.removeAttribute(a));
    if(layout.mode === 'one'){
      page.setAttribute('style', `display:block;margin:0 auto;width:${Math.round(layout.scale * 100)}%;height:auto`);
      return page;
    }
    const h = i > 0 ? layout.headerH || 0 : 0, contH = i > 0 ? continuation(headings, y0) : 0;
    if(!h && !contH){
      page.setAttribute('viewBox', `0 ${y0} ${vw} ${y1 - y0}`);
      page.setAttribute('style', 'display:block;width:100%;height:auto');
      return page;
    }
    // later sheet: repeated header, the lane heading where it continues, then its own slice
    const wrap = doc.createElementNS(ns, 'svg');
    wrap.setAttribute('viewBox', `0 0 ${vw} ${h + contH + y1 - y0}`);
    wrap.setAttribute('style', 'display:block;width:100%;height:auto');
    for(const [y, sy, sh] of [...(h ? [[0, band[0], h]] : []), [h + contH, y0, y1 - y0]]){
      const inner = doc.createElementNS(ns, 'svg');
      for(const [k, v] of [['x', 0], ['y', y], ['width', vw], ['height', sh], ['viewBox', `0 ${sy} ${vw} ${sh}`], ['overflow', 'hidden']]) inner.setAttribute(k, v);
      inner.innerHTML = body;
      wrap.appendChild(inner);
    }
    if(contH){
      const prev = headings.filter(x => x.top < y0 - .5).at(-1), g = prev.node.cloneNode(true);
      g.setAttribute('data-continued', prev.name);
      g.removeAttribute('data-lane-heading');
      g.setAttribute('transform', `translate(0 ${h - prev.bboxTop})`);
      // paper behind the strip, edge to edge (the root's first rect is the paper)
      const paper = root.querySelector('rect').cloneNode();
      for(const [k, v] of [['x', 0], ['y', h], ['width', vw], ['height', contH]]) paper.setAttribute(k, v);
      wrap.appendChild(paper);
      const t = [...g.querySelectorAll('text')].at(-1);
      if(t) t.textContent += ' (continued)';
      wrap.appendChild(g);
    }
    return wrap;
  });
  holder.remove();
  return pages;
}

/* `shrinkLimit`: the least scale that still prints as one sheet; below it, cut between rows at full width. */
export function wirePrintArtefact({getSvg, fitOne = false, shrinkLimit}){
  let holder = null;
  addEventListener('beforeprint', () => {
    holder?.remove(); holder = null;   // a second beforeprint (some browsers send two) must not print the artefact twice
    const svg = getSvg();
    if(!svg) return;
    holder = document.createElement('div');
    holder.id = 'print-artefact';
    // the page's own CSS already carries the faces; a data: font inside the page would be refused by its CSP
    // several pictures (a summary, then the detail) each start a sheet of their own
    for(const page of [svg].flat().flatMap(one => printPages(stripEmbeddedFonts(one), document, {fitOne: typeof fitOne === 'function' ? fitOne() : fitOne, shrinkLimit}))){
      const sheet = document.createElement('div');
      sheet.className = 'print-page';
      sheet.appendChild(page);
      holder.appendChild(sheet);
    }
    document.body.appendChild(holder);
  });
  addEventListener('afterprint', () => { holder?.remove(); holder = null; });
}
