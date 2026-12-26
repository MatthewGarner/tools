/* A moved item goes across the map to its new place, and takes its zone's colour on the way. Items are matched by
   label and measured from the map's own corner, so a longer headline above does not count as a move. */
import {moves, num} from '../assets/change.js';

const GLIDE = 460;

/* label → {mark, words, x, y …}: words are the item's label, or its number where the map numbers its items */
function read(svg, items){
  const plane = svg.querySelector('[data-plane]'), out = new Map(), px = num(plane, 'x'), py = num(plane, 'y');
  const put = (item, mark, words, numbered) => {
    if(!item || !mark || !words.length) return;
    const same = item.label.trim().toLowerCase();
    let key = same, nth = 1;
    while(out.has(key)) key = same + '\t' + nth++;
    /* read as drawn, so a second change carries on from wherever the first had got to */
    const place = el => {
      const [, dx = 0, dy = 0] = /translate\((\S+) (\S+)\)/.exec(el.getAttribute('transform') || '') || [];
      return {x: num(el, 'x') + +dx - px, y: num(el, 'y') + +dy - py};
    };
    out.set(key, {mark, words, numbered, at: place(mark), said: place(words[0]), anchor: words[0].getAttribute('text-anchor')});
  };
  const numbers = [...svg.children].filter(el => el.tagName === 'text' && el.getAttribute('pointer-events') === 'none' && /^\d+$/.test(el.textContent));
  const loose = [...svg.children].filter(el => el.tagName === 'rect' && /rotate/.test(el.getAttribute('transform') || ''));
  numbers.forEach((text, i) => put(items[+text.textContent - 1], loose[i], [text], true));
  for(const card of svg.querySelectorAll('g[data-geometry]'))
    put(items.find(item => item.srcLine === +card.dataset.line), [...card.children].find(el => /rotate/.test(el.getAttribute('transform') || '')), [...card.querySelectorAll('text, [data-hit]')].sort((a, b) => (b.tagName === 'text') - (a.tagName === 'text')), false);
  return {plane, out};
}

/* `placed` is the source line of an item just dropped by hand: it is already where the hand left it */
export function glideParts(before, beforeItems, after, afterItems, placed){
  if(!before.querySelector('[data-plane]') || !after.querySelector('[data-plane]')) return [];
  const was = read(before, beforeItems).out, {plane, out} = read(after, afterItems), m = moves();
  const dropped = afterItems.find(item => item.srcLine === placed)?.label.trim().toLowerCase();
  for(const [key, now] of out){
    const old = was.get(key);
    if(!old || key === dropped) continue;
    const dx = old.at.x - now.at.x, dy = old.at.y - now.at.y;
    m.shift(now.mark, dx, dy, 0, GLIDE);
    m.colour(now.mark, 'fill', old.mark.getAttribute('fill'), 0, GLIDE);
    const alike = old.numbered === now.numbered && old.anchor === now.anchor;
    for(const el of now.words) m.shift(el, alike ? old.said.x - now.said.x : dx, alike ? old.said.y - now.said.y : dy, 0, GLIDE);
  }
  return m.part(plane, GLIDE);
}
