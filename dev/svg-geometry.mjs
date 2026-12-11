/* Geometry of a rendered SVG string for layout tests: text boxes, line segments and rects.
   Text width comes from the caller's measure(text, size, weight); boxes run from the cap
   height above the baseline to the descender below it. */
const attr = (s, n) => { const m = s.match(new RegExp('(?:^|\\s)' + n + '="([^"]*)"')); return m ? m[1] : null; };
const plain = s => s.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&quot;/g, '"');

export function svgTexts(svg, measure){
  const out = [];
  for(const m of svg.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/g)){
    const a = m[1], text = plain(m[2]);
    const x = +attr(a, 'x'), y = +attr(a, 'y'), size = +(attr(a, 'font-size') || 16);
    const w = measure(text, size, attr(a, 'font-weight') || 400);
    const anchor = attr(a, 'text-anchor') || 'start';
    const x0 = anchor === 'end' ? x - w : anchor === 'middle' ? x - w / 2 : x;
    out.push({text, x0, x1: x0 + w, y0: y - size * 0.75, y1: y + size * 0.22, size, halo: /paint-order/.test(a), at: m.index});
  }
  return out;
}

export function svgRects(svg){
  return [...svg.matchAll(/<rect\b([^>]*)\/?>/g)].map(m => ({x: +attr(m[1], 'x') || 0, y: +attr(m[1], 'y') || 0,
    w: +attr(m[1], 'width'), h: +attr(m[1], 'height'), a: m[1]}));
}

/* every straight piece of a line, polyline or vertical/horizontal rule, as [[x1,y1],[x2,y2]] */
export function svgSegments(svg){
  const segs = [];
  for(const m of svg.matchAll(/<line\b([^>]*)\/?>/g)) segs.push({seg: [[+attr(m[1], 'x1'), +attr(m[1], 'y1')], [+attr(m[1], 'x2'), +attr(m[1], 'y2')]], a: m[1], at: m.index});
  for(const m of svg.matchAll(/<polyline\b([^>]*)\/?>/g)){
    const pts = attr(m[1], 'points').trim().split(/\s+/).map(p => p.split(',').map(Number));
    for(let i = 1; i < pts.length; i++) segs.push({seg: [pts[i - 1], pts[i]], a: m[1], at: m.index});
  }
  return segs;
}

/* does a segment come within `gap` of a box (the box grown by gap; Liang-Barsky) */
export function segNearBox([a, b], box, gap = 0){
  let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1];
  for(const [p, q] of [[-dx, a[0] - (box.x0 - gap)], [dx, box.x1 + gap - a[0]], [-dy, a[1] - (box.y0 - gap)], [dy, box.y1 + gap - a[1]]]){
    if(p === 0){ if(q < 0) return false; }
    else { const r = q / p; if(p < 0){ if(r > t1) return false; if(r > t0) t0 = r; } else { if(r < t0) return false; if(r < t1) t1 = r; } }
  }
  return true;
}

export const boxesNear = (a, b, gap = 0) => a.x0 < b.x1 + gap && b.x0 < a.x1 + gap && a.y0 < b.y1 + gap && b.y0 < a.y1 + gap;
