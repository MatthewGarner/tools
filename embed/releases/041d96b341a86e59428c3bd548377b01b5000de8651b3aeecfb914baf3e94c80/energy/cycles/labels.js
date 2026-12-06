/* Pure label placement for the asset-life card, shared by the live canvas and the SVG export (one renderer, so one rule).
   A label takes the nearest spot to the one it prefers that touches no stroked line, no fixed box (caption, year
   labels), no label placed before it, and stays inside the frame it is given. `frame` = {x0, x1, y0, y1};
   `segs` = [[[x, y], [x, y]], ...]; `boxes` = fixed obstacles; `labels` = [{id, text, x, y, anchor, size}] in priority order;
   `measure(text, size)` = width in px. Returns {id: {x, y, ok}} with x the anchor x. Where no clear spot exists the
   preferred one is returned with ok:false, so a caller (and its test) can see the failure rather than hide it. */
import {boxOf, hit, segHits} from '../../assets/label-geometry.js';

const PAD = 3;
const OFFSETS = (() => {
  const out = [];
  for(let dx = -160; dx <= 160; dx += 4) for(let dy = -81; dy <= 81; dy += 3) out.push([dx, dy, dx * dx + dy * dy]);
  return out.sort((a, b) => a[2] - b[2]);
})();

export function placeLabels({frame, segs = [], boxes = [], labels, measure}){
  const taken = [...boxes], out = {};
  for(const L of labels){
    const w = measure(L.text, L.size);
    const left = (x) => L.anchor === 'middle' ? x - w / 2 : L.anchor === 'end' ? x - w : x;
    let spot = null;
    for(const [dx, dy] of OFFSETS){
      const x = L.x + dx, y = L.y + dy, b = boxOf(left(x), y, w, L.size);
      if(b.x0 < frame.x0 || b.x1 > frame.x1 || b.y0 < frame.y0 || b.y1 > frame.y1) continue;
      if(taken.some(o => hit(b, o, PAD))) continue;
      if(segs.some(([p, q]) => segHits(p, q, b, PAD))) continue;
      spot = {x, y, ok: true, box: b};
      break;
    }
    if(!spot) spot = {x: L.x, y: L.y, ok: false, box: boxOf(left(L.x), L.y, w, L.size)};
    taken.push(spot.box);
    out[L.id] = {x: spot.x, y: spot.y, ok: spot.ok};
  }
  return out;
}
