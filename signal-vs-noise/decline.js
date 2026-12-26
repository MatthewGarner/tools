/* The verdict's one gesture: the whole chart is there from the first frame, with the real decline in the grey of the other
   lines, and it is then drawn once in its own colour. The drawing is left exactly as the renderer made it. */
const DRAW = 900;
let frame = 0;
const easeInOut = k => k < .5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2;

export function drawDecline(stage, person){
  cancelAnimationFrame(frame);
  if(matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden) return;
  const lines = [...stage.querySelectorAll('polyline')], line = lines[person], other = lines.find(l => l !== line);
  if(!line || !other) return;
  const colour = line.getAttribute('stroke'), grey = other.getAttribute('stroke');
  const dots = [...stage.querySelectorAll('circle')].filter(dot => dot.getAttribute('fill') === colour);
  const points = [...line.points], reach = [0];
  for(let i = 1; i < points.length; i++) reach.push(reach[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
  const length = reach.at(-1), under = other.cloneNode();
  under.setAttribute('points', line.getAttribute('points'));
  line.before(under);
  line.style.strokeDasharray = length;
  const show = k => {
    line.style.strokeDashoffset = length * (1 - k);
    dots.forEach((dot, i) => { dot.style.fill = k > 0 && reach[i] <= length * k + .5 ? '' : grey; });
  };
  const settle = () => { under.remove(); line.removeAttribute('style'); dots.forEach(dot => dot.removeAttribute('style')); };
  const start = performance.now();
  const tick = now => {
    const k = Math.min(1, Math.max(0, now - start) / DRAW);
    if(k === 1) return settle();
    show(easeInOut(k));
    frame = requestAnimationFrame(tick);
  };
  show(0);
  frame = requestAnimationFrame(tick);
}
