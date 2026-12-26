/* Round 2, shown as the move it is: every answer starts where round 1 left it and slides to its new place.
   Answers are paired by order (lowest with lowest), never by person, so the reveal cannot show who changed their mind.
   Where the room put names on its ranges, each named bar starts from that person's own first range.
   A question whose answers cannot be paired that way simply lands. */
import {moves, along, num} from '../assets/change.js';

const HOLD = 350, SLIDE = 800;   // long enough to read round 1's places before they go
const dots = panel => [...panel.querySelectorAll('circle')];
const bars = panel => [...panel.querySelectorAll('line[stroke-opacity]')];
const dashed = panel => panel.querySelector('line[stroke-dasharray]');
const nameOf = bar => bar.previousElementSibling?.tagName === 'text' && bar.previousElementSibling.getAttribute('text-anchor') === 'end'
  ? bar.previousElementSibling.textContent : '';

function ranges(before, after, m){
  const was = bars(before), now = bars(after), round1 = dashed(after);
  if(was.length !== now.length || !round1) return;
  const names = was.map(nameOf), from = now.map((bar, i) => nameOf(bar) ? names.indexOf(nameOf(bar)) : i);
  if(from.includes(-1) || new Set(from).size !== from.length) return;
  /* the two drawings can have different scales; round 1's whole span is drawn in both, so it converts one to the other */
  const lo = Math.min(...was.map(b => num(b, 'x1'))), hi = Math.max(...was.map(b => num(b, 'x2')));
  if(!(hi > lo)) return;
  const x = v => num(round1, 'x1') + (v - lo) / (hi - lo) * (num(round1, 'x2') - num(round1, 'x1'));
  now.forEach((bar, i) => {
    const old = was[from[i]];
    for(const end of ['x1', 'x2']) m.number(bar, end, x(num(old, end)), HOLD, SLIDE);
    m.number(bar.nextElementSibling, 'cx', x(num(old.nextElementSibling, 'cx')), HOLD, SLIDE);
  });
  /* what the room comes to is said once the answers have arrived */
  const answers = new Set(now.map(bar => bar.nextElementSibling));
  const late = [...after.querySelectorAll('rect, text[font-weight="600"], line[stroke-width="5"]:not([stroke-opacity])'), ...dots(after).filter(dot => !answers.has(dot))];
  for(const el of late) m.add(t => { el.style.opacity = along(t, HOLD + SLIDE - 100, 240); }, () => { el.style.opacity = ''; });
}
function chances(before, after, m){
  const was = dots(before), now = dots(after);
  if(was.length !== now.length) return;
  now.forEach((dot, i) => { for(const c of ['cx', 'cy']) m.number(dot, c, num(was[i], c), HOLD, SLIDE); });
  const [line, wasLine] = [after, before].map(panel => panel.querySelector('line'));
  for(const end of ['x1', 'x2']) m.number(line, end, num(wasLine, end), HOLD, SLIDE);
  const [label, wasLabel] = [after, before].map(panel => panel.querySelector('text'));
  m.number(label, 'x', num(wasLabel, 'x'), HOLD, SLIDE);
}

/* `round1` is the first round drawn at the same width; `svg` is the round 2 drawing already in the page */
export function convergeParts(model, round1, svg){
  const old = document.createElement('template');
  old.innerHTML = round1;
  const panels = root => new Map([...root.querySelectorAll('[data-gauge-question-index]')].map(mark => {
    let el = mark;
    while(el && el.tagName !== 'g') el = el.nextElementSibling;
    return [+mark.dataset.gaugeQuestionIndex, el];
  }));
  const was = panels(old.content);
  return [...panels(svg)].flatMap(([i, panel]) => {
    const type = model.questions[i]?.type, before = was.get(i), m = moves();
    if(!before || !panel || !dashed(panel)) return [];
    if(type === 'range') ranges(before, panel, m); else if(type === 'prob') chances(before, panel, m);
    return m.part(panel, HOLD + SLIDE + 140);
  });
}
