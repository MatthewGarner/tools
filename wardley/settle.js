/* A changed stage, shown as the move it is: the part goes sideways to its new stage, then the map settles around it.
   Reads and writes the drawn SVG only, so the source, exports and other hosts never see it. In the phone ledger the dot
   slides along its line. Positions are read as drawn, so a second change carries on from wherever the first had got to. */
import {motionStill} from '../assets/motion.js';

const ACROSS = 320, SETTLE = 240, OVERLAP = 30;
const easeOut = k => 1 - (1 - k) ** 3, easeInOut = k => k < .5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2;
const numbers = text => (text || '').match(/-?[\d.]+/g)?.map(Number) || [];
const shift = el => { const [x = 0, y = 0] = numbers(el?.getAttribute('transform')); return [x, y]; };

/* every moving thing as key → {el, at, put}: `at` its place now, `put` how to draw it at another */
function places(host){
  const out = new Map();
  for(const node of host.querySelectorAll('[data-strategic-node]')){
    const pin = node.querySelector('circle'), group = node.closest('[data-strategic-edit-pair]') || node;
    const home = [+pin.getAttribute('cx'), +pin.getAttribute('cy')], a = shift(group), b = group === node ? [0, 0] : shift(node);
    out.set('part ' + node.dataset.strategicNode, {at: [home[0] + a[0] + b[0], home[1] + a[1] + b[1]], home,
      put: p => p ? group.setAttribute('transform', 'translate(' + (p[0] - home[0]) + ' ' + (p[1] - home[1]) + ')') : group.removeAttribute('transform')});
  }
  for(const edge of host.querySelectorAll('path.edge[data-from]')){
    const d = edge.getAttribute('d'), at = numbers(d);
    out.set('line ' + edge.dataset.from + ' ' + edge.dataset.to, {at, home: at,
      put: p => edge.setAttribute('d', p ? 'M ' + p[0] + ' ' + p[1] + ' L ' + p[2] + ' ' + p[3] : d)});
  }
  for(const dot of host.querySelectorAll('[data-strategic-row] [data-dot]')){
    const cx = dot.getAttribute('cx'), y = 0;
    out.set('dot ' + dot.closest('[data-strategic-row]').dataset.strategicRow, {at: [+cx, y], home: [+cx, y],
      put: p => dot.setAttribute('cx', p ? p[0] : cx)});
  }
  return out;
}

export function mountSettle(host){
  let frame = 0, moving = [];
  const finish = () => { cancelAnimationFrame(frame); for(const m of moving) m.put(null); moving = []; };
  const capture = () => new Map([...places(host)].map(([key, place]) => [key, place.at]));
  function play(was){
    cancelAnimationFrame(frame); moving = [];
    if(!was || motionStill()) return;
    const far = axis => m => m.from.some((v, i) => i % 2 === axis && Math.abs(v - m.home[i]) >= .5);
    for(const [key, place] of places(host)) if(was.has(key)) moving.push({...place, from: was.get(key)});
    const across = moving.some(far(0)), down = moving.some(far(1));
    moving = moving.filter(m => far(0)(m) || far(1)(m));
    if(!moving.length) return;
    const wait = across ? ACROSS - OVERLAP : 0, total = down ? wait + SETTLE : ACROSS, start = performance.now();
    const draw = t => {
      const x = easeInOut(Math.min(1, t / ACROSS)), y = easeOut(Math.min(1, Math.max(0, t - wait) / SETTLE));
      for(const m of moving) m.put(m.home.map((v, i) => m.from[i] + (v - m.from[i]) * (i % 2 ? y : x)));
    };
    const tick = now => {
      const t = Math.max(0, now - start);
      if(t >= total) return finish();
      draw(t);
      frame = requestAnimationFrame(tick);
    };
    draw(0);
    frame = requestAnimationFrame(tick);
  }
  return {capture, play, finish};
}
