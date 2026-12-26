/* The same items, filed another way: each one travels from its place in one view to its place in the other, and what
   only the new view has comes in around them. */
import {moves, along} from '../assets/change.js';

const SLIDE = 520, FADE = 260;
const title = el => el.querySelector('[data-edit="label"]');
/* by line and name, so a line that now holds something else is not taken for the same item */
const node = el => el.dataset.line + ' ' + title(el).dataset.raw;
const items = svg => [...svg.children].filter(el => el.matches('[data-causal-node], [data-readiness-node]') && title(el));

/* item → where its title is, against the preview's corner */
export function filed(preview){
  const svg = preview.querySelector('svg'), box = preview.getBoundingClientRect(), out = new Map();
  if(svg) for(const el of items(svg)){ const r = title(el).getBoundingClientRect(); out.set(node(el), {x: r.left - box.left, y: r.top - box.top}); }
  return out;
}
export function refileParts(preview, was){
  const svg = preview.querySelector('svg');
  if(!svg || !was.size) return [];
  const now = filed(preview), scale = svg.getScreenCTM().a, m = moves(), here = items(svg), travels = new Set();
  for(const el of here){
    const from = was.get(node(el)), to = now.get(node(el));
    if(!from || Math.hypot(from.x - to.x, from.y - to.y) > innerHeight) continue;
    travels.add(el);
    m.shift(el, (from.x - to.x) / scale, (from.y - to.y) / scale, 0, SLIDE);
  }
  if(!travels.size) return [];
  /* the paper, title and date are in both views; the rest arrives as the items land */
  for(const el of [...svg.children].slice(3)) if(!travels.has(el)){
    const style = el.getAttribute('style');
    m.add(t => { el.style.opacity = along(t, SLIDE * .55, FADE); }, () => style === null ? el.removeAttribute('style') : el.setAttribute('style', style));
  }
  return m.part(preview, SLIDE + FADE);
}
