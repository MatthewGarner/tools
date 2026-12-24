/* The dots-through-a-gate picture. layoutFlow is pure (node-tested); makeDriver is
   the thin canvas animator (eyeballed + browser-suite covered). Built n-stage from
   day one so #105 (survivorship: many gates) rides it — v1 uses a single stage:
   pass = alarm (top group), fail = quiet (bottom group). */

const HEAD = 54;   // room above each group for its HTML heading (app.js places #bins there)

/* dots: [{real, score, ...}]; stages: [{split: dot => pass?}]; geom: {w, pitch}.
   n stages → n+1 terminal bins: bin 0 = passed every stage (top), bin k = first failed at
   stage k (stacked below). Every dot takes the same square of paper in every group, so the
   groups compare by area as well as by count. `h` does not depend on how the dots fall:
   the picture keeps its height while a slider moves. */
export function layoutFlow(dots, stages, {w, pitch}){
  const nBins = stages.length + 1;
  const assigned = dots.map((d, i) => {
    const pass = stages.map(stage => !!stage.split(d));
    return {i, real: !!d.real, pass, bin: pass.indexOf(false) + 1};
  });
  const cols = Math.max(1, Math.floor(w / pitch)), step = w / cols;
  const bins = [], positions = new Array(dots.length);
  let y = 0;
  for(let b = 0; b < nBins; b++){
    // real dots first, so each group's composition reads at a glance
    const members = assigned.filter(a => a.bin === b).sort((x, z) => x.real === z.real ? x.i - z.i : x.real ? -1 : 1);
    bins.push({y, count: members.length});
    members.forEach((m, k) => {
      const x1 = (k % cols + .5) * step, y1 = y + HEAD + (Math.floor(k / cols) + .5) * pitch;
      // start on the left edge at the dot's target row → a left→right fill wave
      positions[m.i] = {i: m.i, x0: 0, y0: y1, x1, y1, real: m.real, pass: m.pass, bin: b};
    });
    y += HEAD + Math.ceil(members.length / cols) * pitch;
  }
  return {positions, bins, w, h: nBins * HEAD + (Math.ceil(dots.length / cols) + nBins - 1) * pitch};
}

/* Thin canvas driver — node never touches this. draw() interpolates each dot from
   its start slot to its terminal slot with a left-to-right stagger wave; progress=1
   is the settled final frame (the reduced-motion path). Filled = real, ring = benign. */
export function makeDriver(canvas, {dpr = (globalThis.devicePixelRatio || 1)} = {}){
  const ctx = canvas.getContext('2d');
  const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  function draw(layout, colors, progress){
    const {width: W, height: H} = canvas;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W / dpr, H / dpr);
    const r = layout.dotR || 3;
    for(const p of layout.positions){
      if(!p) continue;
      // per-dot stagger keyed to horizontal target so the wave reads left→right
      const span = 0.55;
      const start = (1 - span) * (p.x1 / layout.w);
      const local = ease(Math.max(0, Math.min(1, (progress - start) / span)));
      const x = p.x0 + (p.x1 - p.x0) * local;
      const y = p.y0 + (p.y1 - p.y0) * local;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 2 * Math.PI);
      if(p.real){ ctx.fillStyle = colors.real; ctx.fill(); }
      // a benign case that set off the alarm is what the page is about: it is drawn in ink
      else { ctx.lineWidth = (p.pass[0] ? 1.75 : 1.25) * Math.min(1, r / 4); ctx.strokeStyle = p.pass[0] ? colors.falseAlarm : colors.benign; ctx.stroke(); }
    }
  }
  return {draw};
}
