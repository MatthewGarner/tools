/* Everything the board needs to be edited in place, and nothing it needs to be
   read. Volvelle draws the map; it calls these hooks at the points where a
   control has to sit inside the drawing. */
import {esc} from '../assets/svg.js';
import {STAGES} from '../volvelle/wardley/parse.js';

const r = n => Math.round(n * 100) / 100;
const target = c => 'fill="' + c.bg + '" fill-opacity="0"';
const bounds = node => ({x:node.cardX, y:node.y-node.cardH/2, w:node.cardW, h:node.cardH});
const clear = (cx, cy, box) => cx+22 <= box.x || cx-22 >= box.x+box.w || cy+22 <= box.y || cy-22 >= box.y+box.h;

const renameHit = (node, c, x, y, w, h) =>
  '<rect data-title-hit="" data-edit="' + (node.anchor ? 'anchor' : 'name') + '" data-line="' + node.srcLine + '" data-raw="' + esc(node.name) +
  '" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" ' + target(c) +
  ' tabindex="0" role="button" aria-label="Rename ' + (node.anchor ? 'user need' : 'component') + ': ' + esc(node.name) + '"/>';

function menu(node, c, layout){
  const others = layout.nodes.filter(other => other !== node).map(bounds);
  const free = ([x,y]) => x-22 >= 4 && x+22 <= layout.w-4 && others.every(box => clear(x, y, box));
  const right = node.cardX+node.cardW+25, left = node.cardX-25, gap = node.cardH/2+26;
  /* Dense fields still have one safe last resort: a component's own right
     action strip. It can never cover a neighbouring strategic claim. */
  const own = [node.cardX+node.cardW-22, node.y];
  const [x,y] = [0,-gap,gap,-gap*2,gap*2].flatMap(d => [[right,node.y+d],[left,node.y+d]]).find(free) || own;
  return {x, y, svg:'<g data-edit="componentmenu" data-line="' + node.srcLine + '" data-raw="' + esc(node.name) + '" data-menu-for="' + esc(node.name) + '" tabindex="0" role="button" aria-label="More options: ' + esc(node.name) + '">' +
    '<rect x="' + r(x-22) + '" y="' + r(y-22) + '" width="44" height="44" ' + target(c) + ' data-hit=""/>' +
    '<text x="' + r(x) + '" y="' + r(y+4) + '" text-anchor="middle" font-size="14" font-weight="700" fill="' + c.muted + '" pointer-events="none">⋯</text></g>'};
}

function addZone(stage, y, {w, pad}, c){
  const x = pad + stage.mid * (w - 2*pad);
  return '<g data-edit="additem" data-stage="' + stage.name + '" data-line="-1" data-raw="" tabindex="0" role="button" aria-label="Add component in ' + stage.name + '">' +
    '<rect x="' + r(x-46) + '" y="' + r(y-16) + '" width="92" height="32" fill="none" stroke="' + c.border + '" stroke-dasharray="3 4"/>' +
    '<text x="' + r(x) + '" y="' + r(y+4) + '" text-anchor="middle" font-size="12" font-weight="700" letter-spacing="1.2" fill="' + c.muted + '" pointer-events="none">ADD</text>' +
    '<rect x="' + r(x-54) + '" y="' + r(y-22) + '" width="108" height="44" ' + target(c) + ' data-hit=""/></g>';
}

export const controls = {
  /* The wide Field keeps one 44px rename plane and one 44px evolution plane
     physically separate. A title never doubles as an ambiguous stage tap. */
  title: (node, c, {x, y, w}) =>
    renameHit(node, c, r(x+4), r(y), r(Math.max(44, w-52)), r(Math.max(44, node.lines.length*16+12))),
  stage(node, c, {x, y, w, h}){
    if(node.ghost) return '';
    const raw = node.stage || (node.x === null ? '' : String(node.x));
    return '<rect data-stage-hit="" data-edit="stage" data-line="' + node.srcLine + '" data-raw="' + esc(raw) +
      '" x="' + r(x+w-44) + '" y="' + r(y+Math.max(0,(h-44)/2)) + '" width="44" height="44" ' + target(c) +
      ' tabindex="0" role="button" aria-label="Cycle evolution stage: ' + esc(node.name) + '"/>';
  },
  /* The bridge is inert hover geometry, not an invisible action: it keeps
     one component's contextual control available while its real 44px
     target remains non-interactive until that component is engaged. */
  component(node, c, layout, label){
    if(node.anchor) return label;
    const more = menu(node, c, layout), box = bounds(node);
    const x = Math.min(box.x, more.x-22), y = Math.min(box.y, more.y-22);
    const right = Math.max(box.x+box.w, more.x+22), bottom = Math.max(node.y+node.cardH/2, more.y+22);
    return '<g data-strategic-edit-pair=""><rect data-menu-bridge="" aria-hidden="true" x="' + r(x) + '" y="' + r(y) +
      '" width="' + r(right-x) + '" height="' + r(bottom-y) + '" ' + target(c) + '/>' + label + more.svg + '</g>';
  },
  addRow(layout, c){
    const {w, pad} = layout, y = Math.max(...layout.nodes.map(node => node.y + node.cardH/2), 34) + 34;
    return {bottom:y+28, svg:'<g data-strategic-add-row=""><rect data-add-bridge="" aria-hidden="true" x="' + pad + '" y="' + (y-22) +
      '" width="' + (w-pad*2) + '" height="44" ' + target(c) + '/>' + STAGES.map(stage => addZone(stage, y, layout, c)).join('') + '</g>'};
  },
  rowTitle: (node, c, {x, y, w, lines}) =>
    renameHit(node, c, x+8, y+6, Math.max(44, w-68), Math.max(44, lines*19+12)),
  /* Phone has one unambiguous menu plane; exact evolution is edited on the
     ruler, so a second stage plane would overlap it. */
  rowMenu: (node, c, {x, y, w}) =>
    '<g data-edit="componentmenu" data-line="' + node.srcLine + '" data-raw="' + esc(node.name) + '" tabindex="0" role="button" aria-label="More options: ' + esc(node.name) + '">' +
    '<rect data-hit="" x="' + (x+w-52) + '" y="' + (y+8) + '" width="44" height="44" ' + target(c) + '/>' +
    '<text x="' + (x+w-30) + '" y="' + (y+37) + '" text-anchor="middle" font-size="14" font-weight="700" fill="' + c.muted + '" pointer-events="none">⋯</text></g>',
  rowAdd: (c, {x, y, w}) =>
    '<g data-edit="additem" data-line="-1" data-raw="" tabindex="0" role="button" aria-label="Add component">' +
    '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="44" fill="none" stroke="' + c.border + '" stroke-dasharray="3 4"/>' +
    '<text x="' + (x+w/2) + '" y="' + (y+27) + '" text-anchor="middle" font-size="12" font-weight="700" letter-spacing="1.1" fill="' + c.muted + '" pointer-events="none">ADD COMPONENT</text>' +
    '<rect data-hit="" x="' + x + '" y="' + y + '" width="' + w + '" height="44" ' + target(c) + '/></g>',
};
