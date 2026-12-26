/* A changed tree, shown as the change it is: cards and expected values slide to their new places, then, if the best
   choice has moved, the colour leaves the old route and runs down the new one. A card is matched to its old self by its
   labels from the root, so a line added above it does not matter and another example shares nothing. */
import {moves, along, mix, num} from '../assets/change.js';

const SLIDE = 380, LEAVE = 300, LEFT = 220, ARRIVE = SLIDE + 20, ARRIVED = 340, LENGTH = ARRIVE + ARRIVED + 20;
const CARDS = '[data-tree-node], [data-memo-row]';
const lineOf = card => card.dataset.treeNode ?? card.dataset.memoRow;
const numbers = text => text.match(/-?[\d.]+/g).map(Number);
const taken = el => el.dataset.policyState === 'recommended';

/* source line → the labels that lead to it */
export function treeKeys(root){
  const keys = new Map();
  const walk = (node, path) => {
    keys.set(String(node.srcLine), path);
    const met = new Map();
    for(const child of node.children || []){
      const nth = met.get(child.label) || 0; met.set(child.label, nth + 1);
      walk(child, path + '\n' + child.label + '\t' + nth);
    }
  };
  if(root) walk(root, root.label || '');
  return keys;
}
function read(svg, keys){
  const out = new Map(), edges = [...svg.querySelectorAll('[data-tree-edge]')].map(el => [el, numbers(el.getAttribute('d'))]);
  for(const card of svg.querySelectorAll(CARDS)){
    const key = keys.get(lineOf(card)), box = card.querySelector(':scope > rect'), strip = card.querySelector('[data-value-strip]');
    if(key === undefined || !box) continue;
    const x = num(box, 'x'), y = num(box, 'y'), middle = y + num(box, 'height') / 2, [dx, dy] = numbers(card.getAttribute('transform') || '0 0');
    const edge = edges.find(([, d]) => Math.abs(d.at(-2) - x - dx) < 1 && Math.abs(d.at(-1) - middle - dy) < 1);
    out.set(key, {card, box, own: x, x: x + dx, y: y + dy, rail: card.querySelector(':scope > line[stroke-width="3"]'), edge: edge?.[0], d: edge?.[1],
      dot: strip?.querySelector('circle'), zero: strip?.querySelectorAll('line')[1], span: strip?.querySelector('line[stroke-width="6"]')});
  }
  return out;
}

export function rerouteParts(before, beforeKeys, after, afterKeys){
  const was = read(before, beforeKeys), whole = moves();
  /* a drawn tree changes as one picture; in the phone's list each card goes when the reader reaches it */
  const picture = !!after.querySelector('[data-tree-edge]');
  const cards = [...read(after, afterKeys)].flatMap(([key, now]) => {
    const old = was.get(key), m = picture ? whole : moves();
    if(!old) return [];
    m.shift(now.card, old.x - now.x, old.y - now.y, 0, SLIDE);
    /* the strip moves with its card, so its marks are compared within the card */
    const inCard = (el, name) => num(el, name) - (old.own - now.own);
    if(old.dot && now.dot) m.number(now.dot, 'cx', inCard(old.dot, 'cx'), 0, SLIDE);
    for(const end of ['x1', 'x2']){
      if(old.zero && now.zero) m.number(now.zero, end, inCard(old.zero, end), 0, SLIDE);
      if(old.span && now.span) m.number(now.span, end, inCard(old.span, end), 0, SLIDE);
    }
    const gains = taken(now.card) && !taken(old.card), from = gains ? ARRIVE + 60 : LEAVE, ms = gains ? 280 : LEFT;
    for(const [part, name] of [['box', 'stroke'], ['rail', 'stroke'], ['dot', 'fill'], ['span', 'stroke']])
      if(old[part] && now[part]) m.colour(now[part], name, old[part].getAttribute(name), from, ms);
    const dash = el => el.getAttribute('stroke-dasharray') || 'none';
    if(dash(old.box) !== dash(now.box)) m.add(t => { now.box.style.strokeDasharray = t < from + ms / 2 ? dash(old.box) : dash(now.box); }, () => { now.box.style.strokeDasharray = ''; });
    if(old.edge && now.edge) route(old, now, gains, m);
    return picture ? [] : m.part(now.card, LENGTH);
  });
  return picture ? whole.part(after, LENGTH) : cards;
}
function route(old, now, gains, m){
  const edge = now.edge, d = edge.getAttribute('d'), stroke = old.edge.getAttribute('stroke');
  if(old.d.some((v, i) => Math.abs(v - now.d[i]) >= .5)) m.add(t => {
    const k = along(t, 0, SLIDE); let i = 0;
    edge.setAttribute('d', d.replace(/-?[\d.]+/g, () => mix(old.d[i], now.d[i++], k).toFixed(2)));
  }, () => edge.setAttribute('d', d));
  m.number(edge, 'stroke-width', num(old.edge, 'stroke-width'), 0, SLIDE);
  if(!gains) return m.colour(edge, 'stroke', stroke, LEAVE, LEFT);
  /* the new route is drawn over its old self, from the decision outwards */
  const under = edge.cloneNode(), length = edge.getTotalLength();
  under.removeAttribute('data-tree-edge'); under.setAttribute('stroke', stroke);
  edge.before(under);
  m.add(t => {
    for(const name of ['d', 'stroke-width']) under.setAttribute(name, edge.getAttribute(name));
    const k = along(t, ARRIVE, ARRIVED);
    Object.assign(edge.style, {strokeDasharray: length + ' ' + length, strokeDashoffset: length * (1 - k), visibility: k ? '' : 'hidden'});
  }, () => { under.remove(); edge.removeAttribute('style'); });
}
