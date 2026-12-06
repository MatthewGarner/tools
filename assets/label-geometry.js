/* Shared geometry for the pure label placers (energy/frequency/labels.js, energy/cycles/labels.js).
   A label box is {x0, x1, y0, y1} around a text baseline; `pad` is the clearance kept around it. */
export const boxOf = (x, y, w, size) => ({x0: x, x1: x + w, y0: y - size * 0.8, y1: y + size * 0.2});
export const hit = (a, b, pad = 3) => a.x0 < b.x1 + pad && b.x0 < a.x1 + pad && a.y0 < b.y1 + pad && b.y0 < a.y1 + pad;

/* does segment a-b touch the box grown by pad (Liang-Barsky) */
export function segHits(a, b, box, pad){
  let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1];
  for(const [p, q] of [[-dx, a[0] - (box.x0 - pad)], [dx, box.x1 + pad - a[0]], [-dy, a[1] - (box.y0 - pad)], [dy, box.y1 + pad - a[1]]]){
    if(p === 0){ if(q < 0) return false; }
    else { const r = q / p; if(p < 0){ if(r > t1) return false; if(r > t0) t0 = r; } else { if(r < t0) return false; if(r < t1) t1 = r; } }
  }
  return true;
}
