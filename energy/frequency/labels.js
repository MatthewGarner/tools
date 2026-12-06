/* Pure label placement for the frequency trace, shared by the canvas and SVG painters (one rule, two renderers).
   The nadir and RoCoF labels used to sit at a fixed offset from their marker, so they landed on the 48.8 Hz line,
   the 49 Hz gridline or the trace itself. Here each takes the nearest spot to its preferred one that touches no
   line, no part of the trace or ghost, no marker and no other label, and stays inside the plot.
   `project` = {x(time), y(Hz)}, `frame` = {x0, x1, y0, y1}, `measure(text)` = text width in px, `size` = font px. */
const PAD = 3;                      // clearance kept around every label box
const OFFSETS = (() => {            // candidate shifts from the preferred spot, nearest first
  const out = [];
  for(let dx = -300; dx <= 300; dx += 6) for(let dy = -160; dy <= 160; dy += 4) out.push([dx, dy, dx * dx + dy * dy]);
  return out.sort((a, b) => a[2] - b[2]);
})();

const boxOf = (x, y, w, size) => ({x0: x, x1: x + w, y0: y - size * 0.8, y1: y + size * 0.2});
const hit = (a, b, pad = PAD) => a.x0 < b.x1 + pad && b.x0 < a.x1 + pad && a.y0 < b.y1 + pad && b.y0 < a.y1 + pad;

function segHits(a, b, box, pad){   // does segment a-b touch the box grown by pad (Liang-Barsky)
  let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1];
  for(const [p, q] of [[-dx, a[0] - (box.x0 - pad)], [dx, box.x1 + pad - a[0]], [-dy, a[1] - (box.y0 - pad)], [dy, box.y1 + pad - a[1]]]){
    if(p === 0){ if(q < 0) return false; }
    else { const r = q / p; if(p < 0){ if(r > t1) return false; if(r > t0) t0 = r; } else { if(r < t0) return false; if(r < t1) t1 = r; } }
  }
  return true;
}

const cache = new WeakMap();
export function placeTraceLabels(scene, frame, project, measure, size){
  const key = [frame.x0, frame.x1, frame.y0, frame.y1, size].join(',');
  let byKey = cache.get(scene);
  if(!byKey) cache.set(scene, byKey = new Map());
  if(byKey.has(key)) return byKey.get(key);

  const {x: sx, y: sy} = project, {x0, x1, y0, y1} = frame, F = scene.frequency;
  const pts = p => p.map(q => [sx(q.time), sy(q.frequency)]);
  const segs = [];
  const poly = points => { for(let i = 1; i < points.length; i++) segs.push([points[i - 1], points[i]]); };
  poly(pts(scene.trace.points));
  if(scene.ghost) poly(pts(scene.ghost.points));
  if(scene.rocof) segs.push([[sx(scene.rocof.from.time), sy(scene.rocof.from.frequency)], [sx(scene.rocof.to.time), sy(scene.rocof.to.frequency)]]);
  for(const f of [...F.gridTicks.map(t => t.frequency), F.nominalBand.frequency, F.limit && F.limit.frequency, F.threshold.frequency])
    if(f != null) segs.push([[x0, sy(f)], [x1, sy(f)]]);
  const boxes = [];
  const right = (text, f) => boxes.push(boxOf(x1 - measure(text), sy(f) - 6, measure(text), size));   // the right-aligned line labels
  right(F.nominalBand.label, F.nominalBand.frequency);
  if(F.limit) right(F.limit.label, F.limit.frequency);
  right(F.threshold.label, F.threshold.frequency);
  const nx = sx(scene.nadir.time), ny = sy(scene.nadir.frequency);
  boxes.push({x0: nx - 4, x1: nx + 4, y0: ny - 4, y1: ny + 4});   // the nadir marker

  const place = (text, px, py) => {
    const w = measure(text);
    for(const [dx, dy] of OFFSETS){
      const x = px + dx, y = py + dy, b = boxOf(x, y, w, size);
      if(b.x0 < x0 + 2 || b.x1 > x1 - 2 || b.y0 < y0 + 2 || b.y1 > y1 - 2) continue;
      if(boxes.some(o => hit(b, o))) continue;
      if(segs.some(([p, q]) => segHits(p, q, b, PAD))) continue;
      boxes.push(b);
      return {x, y};
    }
    boxes.push(boxOf(px, py, w, size));
    return {x: px, y: py};
  };
  /* the ghost's own label is placed first (it names a line, so it keeps nearest to it), then the nadir and RoCoF around it */
  const out = {};
  if(scene.ghost) out.ghost = place(scene.ghost.label, sx(scene.ghost.nadir.time) - measure(scene.ghost.label) / 2, sy(scene.ghost.nadir.frequency) - 10);
  out.nadir = place(scene.nadir.label, nx - measure(scene.nadir.label) / 2, ny + size + 7);
  if(scene.rocof) out.rocof = place(scene.rocof.label, sx(scene.rocof.to.time) + 8, sy(scene.rocof.to.frequency) + 4);
  byKey.set(key, out);
  return out;
}
