/* model + layout → Wardley Strategic Field SVG.
   Evolution is an authored horizontal claim. The vertical arrangement is only a
   dependency projection (`A -> B` means A needs B), so this renderer never
   pretends to quantify visibility. The same field has two projections:
   wide for inspection, editing and export, and a source-order phone ledger. */
import {esc, wrapText} from '../assets/svg.js';
import {clipQuoted} from '../assets/input-clip.js';
import {svgVerdict} from '../assets/verdict-svg.js';
import {resolveVerdict} from '../assets/verdict-core.js';
import {diffItems} from '../assets/diff-items.js';
import {STAGES} from './parse.js';
import {stageText} from './layout.js';
import {SANS, SERIF, MONO_FONT, FIG, useFace} from './face.js';

export const GEOM = {w:1200, pad:32};
export const NARROW = 520;

const r = n => Math.round(n * 100) / 100;
const count = (n, singular, plural = singular + 's') => n + ' ' + (n === 1 ? singular : plural);
const componentList = model => [...model.components.values()];
const norm = value => String(value || '').toLowerCase();
const sourceOrder = (a,b) => a.srcLine-b.srcLine || (a.order ?? 0)-(b.order ?? 0) || a.name.localeCompare(b.name);
const markdownOneLine = value => String(value ?? '').replace(/[\r\n]+/g,' ');
const markdownInline = value => markdownOneLine(value)
  .replace(/\\/g,'\\\\').replace(/([`*_\[\]<>])/g,'\\$1');
const markdownHeading = value => markdownInline(value).replace(/#/g,'\\#');
function markdownCode(value){
  const text=markdownOneLine(value), runs=[...text.matchAll(/`+/g)].map(match=>match[0].length);
  const fence='`'.repeat(Math.max(0,...runs)+1);
  const pad=/^(?:`| )|(?:`| )$/.test(text)?' ':'';
  return fence+pad+text+pad+fence;
}

function duplicateDiagnostic(model){
  const warning = model.warnings.find(message => /duplicate (?:component|anchor)/i.test(message));
  if(!warning) return null;
  const match = warning.match(/^line\s+(\d+):/i);
  return {warning, line:match ? Number(match[1]) - 1 : null};
}

export function comparisonSafety(previous, model){
  const duplicate = duplicateDiagnostic(previous) || duplicateDiagnostic(model);
  return duplicate ? {
    safe:false,
    warning:'Snapshot comparison is paused. Two components or user needs have the same name. Rename one before you compare.',
    line:duplicate.line,
  } : {safe:true, warning:'', line:null};
}

/* A source title, identifier, URL, or narrow mobile fact cannot be allowed to
   run through a neighbouring rail. Preserve every character, splitting an
   unbroken word only when measurement proves that it cannot fit. */
function lines(text, font, width, measure){
  const initial = wrapText(String(text || ''), font, width, measure);
  const out = [];
  for(const line of initial){
    if(measure(line, font) <= width){ out.push(line); continue; }
    let bit = '';
    for(const ch of line){
      if(bit && measure(bit + ch, font) > width){ out.push(bit); bit = ch; }
      else bit += ch;
    }
    if(bit) out.push(bit);
  }
  return out.length ? out : [''];
}

function relationIndex(model){
  const names = new Map();
  for(const anchor of model.anchors) names.set(norm(anchor.name), anchor.name);
  for(const component of model.components.values()) names.set(norm(component.name), component.name);
  const needs = new Map(), neededBy = new Map();
  for(const edge of model.edges){
    const out = needs.get(edge.from) || []; out.push(edge.to); needs.set(edge.from, out);
    const incoming = neededBy.get(edge.to) || []; incoming.push(edge.from); neededBy.set(edge.to, incoming);
  }
  const label = key => names.get(key) || key;
  const ancestors = key => {
    const result = [], seen = new Set(), visit = k => {
      if(seen.has(k)) return; seen.add(k);
      for(const parent of neededBy.get(k) || []){
        if(model.anchors.some(anchor => norm(anchor.name) === parent)) result.push(label(parent));
        else visit(parent);
      }
    };
    visit(key);
    return [...new Set(result)];
  };
  return {names, needs, neededBy, label, ancestors};
}

/* The internal verbal line has to remain factual. “Load-bearing” used to turn
   a direct-dependant count into a recommendation; this says exactly what the
   source and projection know, and authored `verdict:` still wins unchanged. */
export function mapReadout(model, layout, opts = {}){
  const components = layout.nodes.filter(node => !node.anchor);
  const placed = components.filter(node => node.x !== null);
  const indexed = placed.map(node => ({node, direct:layout.needs.get(norm(node.name)) || 0}))
    .sort((a,b) => b.direct - a.direct || a.node.srcLine - b.node.srcLine);
  let derived = '', fig = '', named = null;
  if(indexed[0]?.direct){
    const lead = named = indexed[0];
    fig = count(lead.direct, 'direct dependant');
    derived = lead.node.name + ' has ' + fig + ' and sits at ' + stageText(lead.node).replace(' · ', ', ').toLowerCase() + '.';
  }else if(placed.length){
    const left = placed.filter(node => node.x < .5).length;
    fig = left + ' of ' + placed.length;
    derived = fig + ' placed components ' + (left === 1 ? 'is' : 'are') + ' before product.';
  }else derived = 'No evolution positions are placed yet.';
  const flags = [];
  /* Parser warnings are factual source diagnostics. Keep their line identity
     intact in native, phone and markdown;
     a generic ghost count is not an honest substitute for a bad declaration. */
  /* an export leaves out the two warnings that only help the author: "has no position ... add @ custom or drag it" (the node carries its own UNPLACED label) and a setting this tool does not take. Every other diagnostic stays, as above. */
  for(const warning of model.warnings) if(!(opts.exported && /has no (?:position\.|"\w+:" setting)/.test(warning))) flags.push(clipQuoted(warning));   // a quoted source line is shown at about 60 characters
  for(const edge of layout.droppedEdges)
    flags.push('DEPENDENCY LOOP · ' + edge.from + ' → ' + edge.to + ' stays in the source. The vertical layout does not use it.');
  const authored = resolveVerdict(model.verdict, {line:derived, fig});
  /* the drawing may only pick out a part while the published line is the one that names it */
  return {verdict:authored.line, fig:authored.fig, flags, lead:named && authored.line === derived ? named.node : null};
}

function edgeFacts(model, previous){
  const key = edge => edge.from + '→' + edge.to;
  const old = new Map(previous.edges.map(edge => [key(edge), edge]));
  const current = new Map(model.edges.map(edge => [key(edge), edge]));
  return {
    added:[...current.keys()].filter(k => !old.has(k)).map(k => current.get(k)),
    dropped:[...old.keys()].filter(k => !current.has(k)).map(k => old.get(k)),
  };
}

function strategicDiff(model, compare){
  if(!compare?.prev) return null;
  const previous = compare.prev;
  if(!comparisonSafety(previous, model).safe) return null;
  const currentNames = relationIndex(model), previousNames = relationIndex(previous);
  const nodeDiff = diffItems(componentList(previous), componentList(model), {
    key:item => item.name,
    /* This is a strategic claim, not a charting tolerance: comparisons use
       the full parsed coordinate. Named stages and their exact numeric
       equivalent resolve to the same effective position, while 0.3333 →
       0.3349 remains a visible authored change. */
    state:item => item.x === null ? 'unplaced' : 'x:' + String(item.x),
  });
  const previousByName = new Map(componentList(previous).map(item => [norm(item.name), item]));
  const moved = [...nodeDiff.moved.values()];
  const edges = edgeFacts(model, previous);
  const oldAnchors = new Set(previous.anchors.map(anchor => norm(anchor.name))), newAnchors = new Set(model.anchors.map(anchor => norm(anchor.name)));
  const facts = [];
  for(const movement of moved){
    const beforeNode = previousByName.get(norm(movement.item.name));
    const before = beforeNode?.x === null || !beforeNode ? 'Unplaced' : stageText(beforeNode);
    const after = movement.item.x === null ? 'Unplaced' : stageText(movement.item);
    facts.push(movement.item.name + ': was ' + before + ', now ' + after);
  }
  for(const added of nodeDiff.added) facts.push('NEW · ' + added.name);
  for(const dropped of nodeDiff.dropped) facts.push('Dropped: ' + dropped.name);
  for(const edge of edges.added) facts.push('DEPENDENCY ADDED · ' + currentNames.label(edge.from) + ' → ' + currentNames.label(edge.to));
  for(const edge of edges.dropped) facts.push('Dependency dropped: ' + previousNames.label(edge.from) + ' → ' + previousNames.label(edge.to));
  for(const anchor of model.anchors) if(!oldAnchors.has(norm(anchor.name))) facts.push('USER NEED ADDED · ' + anchor.name);
  for(const anchor of previous.anchors) if(!newAnchors.has(norm(anchor.name))) facts.push('User need dropped: ' + anchor.name);
  return {label:compare.label || 'snapshot', facts};
}

function comparisonReceipt(diff, x, y, width, c, measure, size = 12){
  if(!diff) return {svg:'', height:0};
  const all = diff.facts.length ? diff.facts : ['NO CHANGES'];
  const rendered = [];
  let cursor = y;
  rendered.push('<g data-strategic-diff="" aria-label="Comparison with ' + esc(diff.label) + '">');
  rendered.push('<text x="' + x + '" y="' + cursor + '" font-size="12" font-weight="600" fill="' + c.muted + '">Compared with ' + esc(diff.label) + '</text>');
  cursor += 18;
  for(const fact of all){
    for(const line of lines(fact, '600 ' + size + 'px ' + SANS, width, measure)){
      rendered.push('<text x="' + x + '" y="' + cursor + '" font-size="' + size + '" font-weight="600" fill="' + c.ink + '">' + esc(line) + '</text>');
      cursor += size + 6;
    }
  }
  rendered.push('</g>');
  return {svg:rendered.join(''), height:cursor-y};
}

/* A point's area grows with the number of parts that need it directly. */
const radius = direct => Math.min(12, Math.sqrt(25 + direct * 20));
function labelPlane(node, relations, c, edit = false, drag = false, lead = null){
  const x = node.cardX, y = node.y - node.cardH / 2, w = node.cardW, h = node.cardH;
  const detail = node.anchor ? 'User need' : stageText(node), side = node.side || '';
  const plane = node.label || {x, y, w, h}, anchor = side.endsWith('right') ? 'start' : side.endsWith('left') ? 'end' : 'middle';
  const tx = r(anchor === 'start' ? plane.x + 4 : anchor === 'end' ? plane.x + plane.w - 4 : plane.x + plane.w / 2);
  const needs = relations.needs.get(norm(node.name)) || [];
  const by = relations.neededBy.get(norm(node.name)) || [];
  const accessible = node.name + '. ' + (node.anchor ? 'User need.' : 'Evolution ' + detail + '.') +
    (needs.length ? ' Needs ' + needs.map(relations.label).join(', ') + '.' : '') +
    (by.length ? ' Needed by ' + by.map(relations.label).join(', ') + '.' : '');
  const inner = [];
  /* the plane is paper, so a dependency passing behind a label never runs through its words; only a user need is boxed */
  inner.push('<rect class="strategic-label-plane" x="' + r(plane.x) + '" y="' + r(plane.y) + '" width="' + r(plane.w) + '" height="' + r(plane.h) +
    '" fill="' + c.bg + '"' + (node.anchor ? ' stroke="' + c.ink + '" stroke-width="1.25"' : '') + '/>');
  if(!node.anchor) inner.push('<circle' + (node.x === null ? '' : ' data-evolution-pin="" data-authored-x="' + node.x + '"') + ' cx="' + r(node.px) + '" cy="' + r(node.pointY) + '" r="' + r(radius(by.length)) + '" ' +
    (node.x === null ? 'fill="' + c.bg + '" stroke="' + c.muted + '" stroke-width="1.4" stroke-dasharray="2.5 2.5"/>' : 'fill="' + (!lead || lead === node ? c.accent : c.ink) + '" stroke="' + c.bg + '" stroke-width="2"/>'));
  const editKind = node.anchor ? 'anchor' : 'name';
  /* The wide Field keeps one 44px rename plane and one 44px evolution plane
     physically separate. A title never doubles as an ambiguous stage tap. */
  const hitW = Math.max(44, w - 52), hitH = Math.max(44, node.lines.length * 16 + 12);
  if(edit) inner.push('<rect data-title-hit="" data-edit="' + editKind + '" data-line="' + node.srcLine + '" data-raw="' + esc(node.name) +
    '" x="' + r(x+4) + '" y="' + r(y) + '" width="' + r(hitW) + '" height="' + r(hitH) +
    '" fill="' + c.bg + '" fill-opacity="0" tabindex="0" role="button" aria-label="Rename ' + (node.anchor ? 'user need' : 'component') + ': ' + esc(node.name) + '"/>');
  const lineY = node.anchor ? y + 21 : plane.y + 17, leading = node.anchor ? 18 : 17;
  node.lines.forEach((line, index) => {
    inner.push('<text x="' + tx + '" y="' + r(lineY+index*leading) + '" text-anchor="' + anchor + '" font-size="14" font-weight="650" fill="' + (node.ghost ? c.muted : c.ink) + '" pointer-events="none">' + esc(line) + '</text>');
  });
  inner.push('<text x="' + tx + '" y="' + r(node.anchor ? y-8 : plane.y+plane.h-7) + '" text-anchor="' + anchor + '" font-size="12" fill="' + c.muted + '" pointer-events="none">' + esc(detail) + '</text>');
  if(node.anchor) return '<g class="strategic-anchor" data-source-line="' + node.srcLine + '" aria-label="' + esc(accessible) + '">' + inner.join('') + '</g>';
  const raw = node.stage || (node.x === null ? '' : String(node.x));
  const stageHit = !edit || node.ghost ? '' : '<rect data-stage-hit="" data-edit="stage" data-line="' + node.srcLine + '" data-raw="' + esc(raw) +
    '" x="' + r(x+w-44) + '" y="' + r(y+Math.max(0,(h-44)/2)) + '" width="44" height="44"' +
    ' fill="' + c.bg + '" fill-opacity="0" tabindex="0" role="button" aria-label="Cycle evolution stage: ' + esc(node.name) + '"/>';
  /* The two action planes are sibling strips: title at left, exact evolution
     at right. Inert text yields to the correct plane without a hidden overlay. */
  const layered = inner.slice(0,2).concat(stageHit, inner.slice(2)).join('');
  return '<g' + (edit || drag ? ' data-drag="evo" data-name="' + esc(node.name) + '" data-line="' + node.srcLine + '"' : '') + ' data-strategic-node="' + esc(node.id) +
    '" aria-label="' + esc(accessible) + '">' + layered + '</g>';
}

function componentMenu(node, c, width, nodes){
  const others = nodes.filter(other => other !== node).map(other => ({x:other.cardX,y:other.y-other.cardH/2,w:other.cardW,h:other.cardH}));
  const free = (x,y) => x-22 >= 4 && x+22 <= width-4 && !others.some(other =>
    x+22 > other.x && x-22 < other.x+other.w && y+22 > other.y && y-22 < other.y+other.h);
  const right=node.cardX+node.cardW+25,left=node.cardX-25,gap=node.cardH/2+26;
  const candidates=[[right,node.y],[left,node.y],[right,node.y-gap],[left,node.y-gap],[right,node.y+gap],[left,node.y+gap],
    [right,node.y-gap*2],[left,node.y-gap*2],[right,node.y+gap*2],[left,node.y+gap*2],
    /* Dense fields still have one safe last resort: a component's own right
       action strip. It can never cover a neighbouring strategic claim. */
    [node.cardX+node.cardW-22,node.y]];
  const [x,y] = candidates.find(([cx,cy]) => free(cx,cy)) || [node.cardX+node.cardW-22,node.y];
  return {x,y,svg:'<g data-edit="componentmenu" data-line="' + node.srcLine + '" data-raw="' + esc(node.name) + '" data-menu-for="' + esc(node.name) + '" tabindex="0" role="button" aria-label="More options: ' + esc(node.name) + '">' +
    '<rect x="' + r(x-22) + '" y="' + r(y-22) + '" width="44" height="44" fill="' + c.bg + '" fill-opacity="0" data-hit=""/>' +
    '<text x="' + r(x) + '" y="' + r(y+4) + '" text-anchor="middle" font-size="14" font-weight="700" fill="' + c.muted + '" pointer-events="none">⋯</text></g>'};
}

function addZone(stage, y, width, pad, c){
  const x = pad + stage.mid * (width - 2*pad);
  return '<g data-edit="additem" data-stage="' + stage.name + '" data-line="-1" data-raw="" tabindex="0" role="button" aria-label="Add component in ' + stage.name + '">' +
    '<rect x="' + r(x-46) + '" y="' + r(y-16) + '" width="92" height="32" fill="none" stroke="' + c.border + '" stroke-dasharray="3 4"/>' +
    '<text x="' + r(x) + '" y="' + r(y+4) + '" text-anchor="middle" font-size="13" fill="' + c.muted + '" pointer-events="none">+ Add</text>' +
    '<rect x="' + r(x-54) + '" y="' + r(y-22) + '" width="108" height="44" fill="' + c.bg + '" fill-opacity="0" data-hit=""/></g>';
}

function edgePath(link, c, lead = null, live = false){
  const {fromNode, toNode} = link, y1 = fromNode.anchor ? fromNode.y + fromNode.cardH / 2 : fromNode.pointY, y2 = toNode.anchor ? toNode.y - toNode.cardH / 2 : toNode.pointY;
  const marked = lead === toNode && !link.dropped;
  /* A relationship on a Wardley map is a direct claim in the value chain.
     Keep that claim as one straight segment: curves suggest a flowchart route
     and make the evolution coordinate look incidental. Label planes sit above
     the ink, so a direct line stays readable in dense maps too. */
  const path = 'M ' + r(link.x1) + ' ' + r(y1) + ' L ' + r(link.x2) + ' ' + r(y2);
  return '<path class="edge' + (link.dropped ? ' dropped' : '') + '"' + (live ? ' data-from="' + fromNode.id + '" data-to="' + toNode.id + '"' : '') + ' d="' + path + '" fill="none" stroke="' + (link.dropped ? c.err : marked ? c.accent : c.muted) +
    '" stroke-opacity="' + (link.dropped ? '.9' : marked ? '1' : '.55') + '" stroke-width="' + (link.dropped ? '1.4' : marked ? '3' : '1.25') + '"' + (link.dropped ? ' stroke-dasharray="3 4"' : '') + '/>';
}

function ruler(layout, c){
  const {w,pad,axisY} = layout, right = w-pad, span = right-pad, y = axisY+26;
  const fragments = ['<g data-evolution-ruler="">',
    '<path d="M' + pad + ' ' + axisY + 'H' + right + 'M' + (right-7) + ' ' + (axisY-4) + 'L' + right + ' ' + axisY + 'L' + (right-7) + ' ' + (axisY+4) + '" fill="none" stroke="' + c.ink + '" stroke-width="1.2"/>',
    '<text x="' + pad + '" y="' + y + '" font-size="12" fill="' + c.muted + '">Evolution</text>'];
  for(const stage of STAGES)
    fragments.push('<text x="' + r(pad + stage.mid * span) + '" y="' + y + '" text-anchor="middle" font-size="13" font-weight="650" fill="' + c.ink + '">' + stage.name[0].toUpperCase() + stage.name.slice(1) + '</text>');
  fragments.push('</g>');
  return fragments.join('');
}
/* where one stage gives way to the next: behind everything, so a position reads against its column */
function columns(layout, c){
  const {w,pad,axisY} = layout;
  return STAGES.slice(1).map((stage, i) => (STAGES[i].mid + stage.mid) / 2).map(at => pad + at * (w-2*pad))
    .map(x => '<line data-stage-boundary="" x1="' + r(x) + '" y1="0" x2="' + r(x) + '" y2="' + axisY + '" stroke="' + c.border + '" stroke-dasharray="2 5"/>').join('');
}

/* Title, answer, then how to read the picture. With no answer to introduce, the title leads in ink. */
function mapHeader(model, readout, ctx, opts, {W, pad, top, size}){
  const c = ctx.colors, measure = ctx.measure, out = [], shown = readout.verdict, titleSize = shown ? 20 : 24;
  const date = typeof ctx.today === 'string' ? ctx.today : '', room = date ? measure(date, '12px ' + MONO_FONT) + 24 : 0;
  let y = top;
  for(const line of lines(model.title || 'Wardley map', '400 ' + titleSize + 'px ' + SERIF, W-pad*2-room, measure)){
    out.push('<text x="' + pad + '" y="' + y + '" font-family="' + SERIF + '" font-size="' + titleSize + '" font-weight="400" fill="' + (shown ? c.muted : c.ink) + '">' + esc(line) + '</text>');
    y += titleSize * 1.18;
  }
  if(date) out.push('<text font-family="' + MONO_FONT + '" x="' + (W-pad) + '" y="' + top + '" text-anchor="end" font-size="12" fill="' + c.muted + '">' + esc(date) + '</text>');
  const verdict = svgVerdict({x:pad, y:y+4, width:W-pad*2, line:shown, fig:readout.fig,
    ink:c.ink, muted:c.muted, brandText:c.brandText || c.ink, font:String(SERIF), measure, size:size/1.25, scale:1.25,
    edit:opts.edit ? {raw:model.verdict ?? ''} : undefined});
  out.push(verdict.svg);
  y += shown ? 4 + verdict.height : 0;
  for(const line of lines('Left to right is how evolved each part is today. It is not a delivery forecast.' + (opts.points ? ' A larger point has more parts that depend on it.' : ''), '13px ' + SANS, W-pad*2, measure)){
    out.push('<text x="' + pad + '" y="' + r(y) + '" font-size="13" fill="' + c.muted + '">' + esc(line) + '</text>');
    y += 18;
  }
  return {svg:out.join(''), y};
}

function fieldWide(model, suppliedLayout, ctx, opts = {}){
  const c = ctx.colors, measure = ctx.measure;
  let layout = suppliedLayout;
  const {w,pad} = layout;
  const relations = relationIndex(model);
  const diff = strategicDiff(model, opts.compare);
  const components = layout.nodes.filter(node => !node.anchor);
  const readout = mapReadout(model, layout, {exported: !opts.edit});
  const lead = mapHeader(model, readout, ctx, {...opts, points:model.edges.length > 0}, {W:w, pad, top:32, size:42}), header = [lead.svg];
  let y = lead.y;
  const receipt = comparisonReceipt(diff, pad, y+2, w-pad*2, c, measure);
  header.push(receipt.svg); y += receipt.height + 14;
  const fieldTop = y;
  const plane = ['<g data-wardley-strategic-field="" data-dependency-projection="" transform="translate(0 ' + fieldTop + ')">'];
  const columnsAt = plane.push('') - 1;
  /* the part the answer names, with everything that depends on it, drawn last so nothing crosses it */
  const named = readout.lead;
  for(const edge of [...layout.links].sort((a, b) => (a.toNode === named) - (b.toNode === named))) plane.push(edgePath(edge, c, named, opts.edit || opts.drag));
  for(const loop of layout.loopCallouts) plane.push('<g data-loop-callout="' + loop.id + '"><circle cx="' + r(loop.x) + '" cy="' + r(loop.y) + '" r="10" fill="' + c.bg + '" stroke="' + c.err + '" stroke-width="1.4"/><text x="' + r(loop.x+16) + '" y="' + r(loop.y+4) + '" font-size="12" font-weight="700" letter-spacing="1" fill="' + c.err + '">LOOP</text></g>');
  plane.push('<g data-strategic-inventory="" data-components="' + components.length + '" data-dependencies="' + model.edges.length + '">');
  for(const node of layout.nodes){
    if(opts.edit && !node.anchor){
      const menu=componentMenu(node, c, w, layout.nodes);
      const bx=Math.min(node.cardX,menu.x-22),by=Math.min(node.y-node.cardH/2,menu.y-22);
      const br=Math.max(node.cardX+node.cardW,menu.x+22),bb=Math.max(node.y+node.cardH/2,menu.y+22);
      /* The bridge is inert hover geometry, not an invisible action: it keeps
         one component's contextual control available while its real 44px
         target remains non-interactive until that component is engaged. */
      plane.push('<g data-strategic-edit-pair=""><rect data-menu-bridge="" aria-hidden="true" x="'+r(bx)+'" y="'+r(by)+'" width="'+r(br-bx)+'" height="'+r(bb-by)+'" fill="'+c.bg+'" fill-opacity="0"/>'+labelPlane(node, relations, c, true, false, named)+menu.svg+'</g>');
    }else {
      const sourceBacked = !model.edges.some(edge => edge.srcLine === node.srcLine);
      plane.push(labelPlane(
        node, relations, c, Boolean(opts.edit),
        Boolean(opts.drag && !node.anchor && sourceBacked), named
      ));
    }
  }
  plane.push('</g>');
  if(opts.edit){
    const bottom = Math.max(...layout.nodes.map(node => node.y + node.cardH/2), 34) + 34;
    plane.push('<g data-strategic-add-row=""><rect data-add-bridge="" aria-hidden="true" x="'+pad+'" y="'+(bottom-22)+'" width="'+(w-pad*2)+'" height="44" fill="'+c.bg+'" fill-opacity="0"/>');
    for(const stage of STAGES) plane.push(addZone(stage, bottom, w, pad, c));
    plane.push('</g>');
    layout = {...layout, axisY:Math.max(layout.axisY, bottom+34)};
  }
  plane[columnsAt] = columns(layout, c);
  plane.push(ruler(layout, c), '</g>');
  const fieldH = layout.axisY+26;
  const read = [];
  let readY = fieldTop + fieldH + (readout.flags.length ? 20 : 0);
  for(const flag of readout.flags) for(const line of lines(flag, '12px ' + SANS, w-pad*2, measure)){
    readY += 17;
    read.push('<text x="' + pad + '" y="' + readY + '" font-size="12" fill="' + c.err + '">' + esc(line) + '</text>');
  }
  return {naturalHeight:Math.ceil(readY + 24), body:header.join('')+plane.join('')+read.join('')};
}

function ledgerRow(node, relations, c, measure, W, pad, y, opts){
  const inner=W-pad*2,key=norm(node.name),need=(relations.needs.get(key)||[]).map(relations.label),by=(relations.neededBy.get(key)||[]).map(relations.label),from=relations.ancestors(key);
  const title=lines(node.name,'650 16px '+SANS,inner-70,measure),facts=node.anchor?['User need']:[stageText(node)];
  if(!node.anchor){
    if(need.length)facts.push('Needs '+need.join(', '));
    if(by.length)facts.push('Needed by '+by.join(', '));
    /* with a single user need every row would repeat the same root */
    if(opts.needs>1&&from.length)facts.push('Serves '+from.join(', '));
  }
  if(node.ghost&&opts.edit)facts[0]='Unplaced. Tap the line to place it';
  const factLines=facts.flatMap(f=>lines(f,'13px '+SANS,inner-56,measure)),h=30+title.length*19+factLines.length*18+(node.anchor?0:32)+12;
  const row=['<g data-strategic-row="'+node.srcLine+'"'+(!node.anchor&&opts.edit?' data-drag="evo" data-strip="" data-name="'+esc(node.name)+'" data-line="'+node.srcLine+'"':'')+' aria-label="'+esc(node.name+'. '+facts.join('. '))+'">','<rect x="'+pad+'" y="'+y+'" width="'+inner+'" height="'+h+'" fill="'+c.bg+'"/><line x1="'+pad+'" y1="'+y+'" x2="'+(pad+inner)+'" y2="'+y+'" stroke="'+c.border+'"/>'];
  const titleKind=node.anchor?'anchor':'name',titleHitH=Math.max(44,title.length*19+12),titleHitW=Math.max(44,inner-68);
  if(opts.edit) row.push('<rect data-title-hit="" data-edit="'+titleKind+'" data-line="'+node.srcLine+'" data-raw="'+esc(node.name)+'" x="'+(pad+8)+'" y="'+(y+6)+'" width="'+titleHitW+'" height="'+titleHitH+'" fill="'+c.bg+'" fill-opacity="0" tabindex="0" role="button" aria-label="Rename '+(node.anchor?'user need':'component')+': '+esc(node.name)+'"/>');
  title.forEach((line,index)=>row.push('<text x="'+pad+'" y="'+(y+26+index*19)+'" font-size="16" font-weight="650" fill="'+(node.ghost?c.muted:c.ink)+'" pointer-events="none">'+esc(line)+'</text>'));
  let factY=y+28+title.length*19;factLines.forEach(f=>{row.push('<text x="'+pad+'" y="'+factY+'" font-size="13" fill="'+c.muted+'" pointer-events="none">'+esc(f)+'</text>');factY+=18;});
  if(!node.anchor){const tx=pad+6,tw=inner-12,ty=y+h-22,dot=node.x===null?tx:tx+node.x*tw;row.push('<line x1="'+tx+'" y1="'+ty+'" x2="'+(tx+tw)+'" y2="'+ty+'" stroke="'+c.muted+'" stroke-width="1"/>');for(const at of [0,.25,.5,.75,1]){const sx=tx+at*tw;row.push('<line x1="'+sx+'" y1="'+(ty-4)+'" x2="'+sx+'" y2="'+(ty+4)+'" stroke="'+c.muted+'" stroke-width="1"/>');}row.push('<rect data-track="" data-x0="'+tx+'" data-w="'+tw+'" x="'+tx+'" y="'+(ty-22)+'" width="'+tw+'" height="44" fill="'+c.bg+'" fill-opacity="0"/><circle data-dot="" cx="'+dot+'" cy="'+ty+'" r="6" fill="'+(node.ghost?c.bg:c.accent)+'" stroke="'+(node.ghost?c.muted:c.bg)+'" stroke-width="1.6"'+(node.ghost?' stroke-dasharray="2 2"':'')+'/>');/* Phone has one unambiguous menu plane; exact evolution is edited on the ruler, so a second stage plane would overlap it. */if(opts.edit)row.push('<g data-edit="componentmenu" data-line="'+node.srcLine+'" data-raw="'+esc(node.name)+'" tabindex="0" role="button" aria-label="More options: '+esc(node.name)+'"><rect data-hit="" x="'+(pad+inner-52)+'" y="'+(y+8)+'" width="44" height="44" fill="'+c.bg+'" fill-opacity="0"/><text x="'+(pad+inner-10)+'" y="'+(y+31)+'" text-anchor="middle" font-size="14" font-weight="700" fill="'+c.muted+'" pointer-events="none">⋯</text></g>');}
  row.push('</g>');return {svg:row.join(''),h};
}

function renderNarrow(model, layout, ctx, opts){
  const c=ctx.colors,measure=ctx.measure,W=Math.max(280,Math.round(ctx.width||390)),pad=16,relations=relationIndex(model),diff=strategicDiff(model,opts.compare),read=mapReadout(model,layout,{narrow:true,exported:!opts.edit}),lead=mapHeader(model,read,ctx,opts,{W,pad,top:28,size:28}),parts=[lead.svg];let y=lead.y+6;
  const receipt=comparisonReceipt(diff,pad,y,W-pad*2,c,measure,12);parts.push(receipt.svg);y+=receipt.height;parts.push('<g data-strategic-ledger="">');
  for(const node of [...layout.nodes].sort(sourceOrder)){const row=ledgerRow(node,relations,c,measure,W,pad,y,{...opts,needs:model.anchors.length});parts.push(row.svg);y+=row.h;}parts.push('</g>');
  if(opts.edit){parts.push('<g data-edit="additem" data-line="-1" data-raw="" tabindex="0" role="button" aria-label="Add component"><rect x="'+pad+'" y="'+y+'" width="'+(W-pad*2)+'" height="44" fill="none" stroke="'+c.border+'" stroke-dasharray="3 4"/><text x="'+(W/2)+'" y="'+(y+27)+'" text-anchor="middle" font-size="13" fill="'+c.muted+'" pointer-events="none">+ Add component</text><rect data-hit="" x="'+pad+'" y="'+y+'" width="'+(W-pad*2)+'" height="44" fill="'+c.bg+'" fill-opacity="0"/></g>');y+=60;}
  for(const flag of read.flags)for(const line of lines(flag,'12px '+SANS,W-pad*2,measure)){y+=16;parts.push('<text x="'+pad+'" y="'+y+'" font-size="12" fill="'+c.err+'">'+esc(line)+'</text>');}
  const H=Math.ceil(y+24);return '<svg xmlns="http://www.w3.org/2000/svg" data-narrow="" data-strategic-ledger="" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" font-family="'+SANS+'"'+FIG+'><rect width="'+W+'" height="'+H+'" fill="'+c.bg+'"/>'+parts.join('')+'</svg>';
}

export function toMarkdown(model, layout, href, compare = null){
  const out=['# '+markdownHeading(model.title||'Wardley map'),'','> Horizontal positions are current claims about evolution. The vertical order comes from the `A -> B` dependencies. It does not measure visibility.',''];
  const read=mapReadout(model,layout);
  if(read.verdict) out.push('**'+markdownInline(read.verdict)+'**','');

  const diff=strategicDiff(model,compare);
  if(diff){
    out.push('## Compared with '+markdownHeading(diff.label),'');
    for(const fact of diff.facts.length ? diff.facts : ['NO CHANGES']) out.push('- '+markdownInline(fact));
    out.push('');
  }

  out.push('## User needs','');
  for(const anchor of model.anchors) out.push('- **'+markdownInline(anchor.name)+'**');
  out.push('','## Components','');
  for(const node of [...layout.nodes].filter(node=>!node.anchor).sort(sourceOrder))
    out.push('- **'+markdownInline(node.name)+'**: '+stageText(node));

  const relations=relationIndex(model);
  out.push('','## Dependencies','');
  if(model.edges.length){
    for(const edge of model.edges){
      const from=relations.label(edge.from),to=relations.label(edge.to);
      out.push('- '+markdownInline(from)+' needs '+markdownInline(to)+' ('+markdownCode(from+' -> '+to)+')');
    }
  }else out.push('- None');

  if(read.flags.length){
    out.push('','## Projection notes','');
    for(const flag of read.flags) out.push('- '+markdownInline(flag));
  }
  out.push('',count(model.edges.length,'dependency','dependencies')+' · user needs: '+model.anchors.map(anchor=>markdownInline(anchor.name)).join(', '),'');
  out.push(typeof href==='string'&&href ? '[live map]('+href+')' : '_Wardley source in this browser_');
  return out.join('\n')+'\n';
}

export function renderMap(model, layout, ctx, opts = {}){
  const intent=opts.intent||ctx.intent||(ctx.width&&ctx.width<NARROW?'live-narrow':'native');
  ctx = useFace(ctx, model);
  if(intent==='live-narrow'||ctx.width&&ctx.width<NARROW) return renderNarrow(model,layout,ctx,opts);
  const field=fieldWide(model,layout,ctx,opts);
  return '<svg xmlns="http://www.w3.org/2000/svg" data-wardley-strategic-field="" width="'+layout.w+'" height="'+field.naturalHeight+'" viewBox="0 0 '+layout.w+' '+field.naturalHeight+'" font-family="'+SANS+'"'+FIG+'><rect width="'+layout.w+'" height="'+field.naturalHeight+'" fill="'+ctx.colors.bg+'"/>'+field.body+'</svg>';
}
