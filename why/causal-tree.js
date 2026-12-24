/* Causal Tree: a rooted, measured continuation of the production OST geometry. */
import {resolveVerdict} from '../assets/verdict-core.js';
import {whyVerdict} from './project.js';
import {svgVerdict} from '../assets/verdict-svg.js';
import {esc, btnAttrs} from '../assets/svg.js';
import {SANS, SERIF, MONO_FONT, FIG, useFace} from './face.js';
import {causalColours, wrapCausal} from './causal-shared.js';

const STATE = {
  candidate:'Candidate', testing:'Testing', delivering:'Delivering', shipped:'Shipped', parked:'Parked',
  untested:'Untested', holds:'Holds', broken:'Broken',
};
const KIND = {outcome:'Outcome', opportunity:'Opportunity', solution:'Solution', assumption:'Assumption'};
const PAD = 32, STEP = 278, GAP = 16, INSET = 14, NOTE_LEADING = 15;
const measureFallback = text => String(text || '').length * 7;
const state = node => (node.kind === 'solution' || node.kind === 'assumption') ? (STATE[node.status] || STATE.untested) : '';
const broken = node => node.kind === 'assumption' && node.status === 'broken';
const kind = node => ['outcome', 'opportunity', 'solution', 'assumption'].includes(node.kind) ? node.kind : 'opportunity';
const type = entry => entry.kind === 'outcome' ? {size:18, leading:23, weight:700, width:224} : entry.kind === 'opportunity' ? {size:15, leading:20, weight:650, width:224} : entry.kind === 'solution' ? {size:15, leading:20, weight:650, width:224} : {size:13, leading:17, weight:650, width:200};
/* committed work: the solutions a team is building, trying or has shipped */
const committed = node => node.kind === 'solution' && ['delivering', 'testing', 'shipped'].includes(node.status);
/* How much committed work a branch carries: its own solution and every one below it. A branch with none stays a hairline. */
const underWay = node => (committed(node) ? 1 : 0) + (node.children || []).reduce((sum, child) => sum + underWay(child), 0);
const WORK_KEY = 'A solid branch leads to work in testing, delivery or use, and is thicker where there is more of it. A dashed branch has none yet.';
const thick = work => work ? Math.min(14, 1 + work * 2.5) : 1.25;
const hasSolution = node => (node.children || []).some(child => child.kind === 'solution' || hasSolution(child));
/* The note inside a node only points at the source line: the full sentence lives in the warnings
   list under the editor, where it has room. A long sentence here broke mid-word and left the node. */
const nodeWarning = (model, node) => (model.warnings || []).some(w => w.startsWith('line ' + (node.srcLine + 1) + ':')) ? 'line ' + (node.srcLine + 1) : '';
/* the full sentence(s) for a node's source line, for the live page's tooltip and screen readers */
const nodeWarningText = (model, node) => (model.warnings || []).filter(w => w.startsWith('line ' + (node.srcLine + 1) + ':')).map(w => w.replace(/^line \d+:\s*/, '')).join(' ');
const nodeTrail = entry => entry.trail.slice(0, -1).map(node => node.label).join(' › ');
const semanticName = entry => entry.kind + ' · ' + entry.trail.map(node => node.label).join(' › ') + (state(entry.node) ? ' · ' + state(entry.node).toUpperCase() : '');
const menu = entry => ' data-edit="cardmenu-' + entry.kind + '" data-line="' + entry.node.srcLine + '" data-raw="" data-menu=""' + btnAttrs('More options: ' + semanticName(entry));
const rename = entry => ' data-edit="label" data-line="' + entry.node.srcLine + '" data-raw="' + esc(entry.node.label) + '" data-in-menu=""' + btnAttrs('Rename: ' + semanticName(entry));
const stateEdit = entry => ' data-edit="' + (entry.kind === 'solution' ? 'status' : 'astatus') + '" data-line="' + entry.node.srcLine + '" data-raw="' + esc(entry.node.status) + '"' + btnAttrs('Set ' + entry.kind + ' state: ' + semanticName(entry));
const sentence = label => label ? label[0].toUpperCase() + label.slice(1).toLowerCase() : '';
const badge = (entry, diff) => sentence(diff?.badge?.(entry.node)?.label);

function makeEntry(node, parent, outcome, trail, depth){
  const entry = {node, parent, outcome:outcome || node, trail:[...trail, node], depth, kind:kind(node), children:[], assumptions:[]};
  for(const child of node.children || []){
    /* A normal terminal assumption is evidence inside its solution. If source
       nesting continues beneath it, preserve that malformed structure as real
       tree cards; a ruled band cannot silently swallow its descendants. */
    if(node.kind === 'solution' && child.kind === 'assumption' && !(child.children || []).length) entry.assumptions.push(makeEntry(child, entry, outcome || node, entry.trail, depth + 1));
    else entry.children.push(makeEntry(child, entry, outcome || node, entry.trail, depth + 1));
  }
  return entry;
}
function roots(model){ return (model.outcomes || []).map(node => makeEntry(node, null, node, [], 0)); }

/* Every row of a card has its own baseline: a kicker, the title, the state and a comparison note, then the
   assumptions. `compact` (a picture, which has no tap targets) sizes a card to its text; the page keeps 44px planes. */
function measureEntry(entry, model, diff, measure, widthOverride = null, compact = false, kicker = null){
  const spec = type(entry);
  entry.w = widthOverride || spec.width;
  const inner = entry.w - INSET * 2;
  entry.kicker = kicker || (entry.kind === 'outcome' ? [KIND.outcome] : []);
  entry.lines = wrapCausal(entry.node.label, spec.weight + ' ' + spec.size + 'px ' + SANS, inner, measure);
  entry.note = state(entry.node); entry.badge = badge(entry, diff);
  entry.gap = entry.kind === 'opportunity' && !hasSolution(entry.node);
  entry.warning = nodeWarning(model, entry.node); entry.warningText = nodeWarningText(model, entry.node);
  entry.warningLines = entry.warning ? wrapCausal('SOURCE WARNING · ' + entry.warning, '400 12px ' + SANS, inner, measure) : [];
  entry.titleY = entry.kicker.length ? 21 + (entry.kicker.length - 1) * 16 + spec.leading : 11 + spec.size;
  let last = entry.titleY + (entry.lines.length - 1) * spec.leading;
  if(entry.note || entry.gap) entry.stateY = last += 21;
  if(entry.badge) entry.badgeY = last += 18;
  entry.menuH = Math.max(compact ? 0 : 44, last + 14);
  entry.assumptions.forEach(assumption => {
    assumption.w = inner;
    assumption.note = state(assumption.node); assumption.badge = badge(assumption, diff);
    // The status and its tap target share a column, measured so the label beside it wraps before it.
    assumption.stateWidth = Math.max(compact ? 0 : 56, Math.ceil(measure(assumption.note, '12px ' + SANS)));
    assumption.lines = wrapCausal(assumption.node.label, '500 13px ' + SANS, inner - assumption.stateWidth - 26, measure);
    assumption.warning = nodeWarning(model, assumption.node); assumption.warningText = nodeWarningText(model, assumption.node);
    assumption.warningLines = assumption.warning ? wrapCausal('SOURCE WARNING · ' + assumption.warning, '400 12px ' + SANS, inner - 12, measure) : [];
    const text = 17 + (assumption.lines.length - 1) * 17 + (assumption.badge ? 17 : 0);
    assumption.h = Math.max(compact ? 0 : 44, text + 9) + assumption.warningLines.length * NOTE_LEADING + (assumption.warning ? 4 : 0);
  });
  const assumptions = entry.assumptions.length ? 28 + entry.assumptions.reduce((sum, assumption) => sum + assumption.h, 0) + 5 : 0;
  entry.h = entry.menuH + assumptions + (entry.warning ? entry.warningLines.length * NOTE_LEADING + 8 : 0);
}

/* The layout model is immutable: connectors only ever cross their reserved gutter,
   while a deeply or malformed nested source receives new physical tree depth. */
export function layoutCausalTree(model, ctx, diff = null){
  ctx = useFace(ctx, model);
  const measure = ctx.measure || measureFallback, tree = roots(model), cards = [], links = [];
  let cursor = 0, maxDepth = 0;
  const prep = entry => { maxDepth = Math.max(maxDepth, entry.depth); measureEntry(entry, model, diff, measure, null, !ctx.edit); entry.children.forEach(prep); };
  const place = entry => {
    if(entry.children.length){
      entry.children.forEach(place);
      const first = entry.children[0], last = entry.children.at(-1);
      entry.y = (first.y + last.y + last.h) / 2 - entry.h / 2;
    } else { entry.y = cursor; cursor += entry.h + GAP; }
    entry.x = PAD + entry.depth * STEP;
    cards.push(entry);
    entry.children.forEach(child => links.push({parent:entry, child}));
  };
  tree.forEach(root => { prep(root); place(root); cursor += 12; });
  /* Median placement preserves the production tree silhouette, but a tall
     non-leaf can overlap its next sibling at the same physical depth. Move the
     later branch as a unit so every card keeps a measured vertical interval and
     every connector still terminates on its true parent/child boundary. */
  const shiftBranch = (entry, delta) => {
    entry.y += delta;
    entry.children.forEach(child => shiftBranch(child, delta));
  };
  for(let depth = 0; depth <= maxDepth; depth++){
    const level = cards.filter(entry => entry.depth === depth).sort((a, b) => a.y - b.y || a.node.srcLine - b.node.srcLine);
    let bottom = -Infinity;
    for(const entry of level){
      const delta = Math.max(0, bottom + GAP - entry.y);
      if(delta) shiftBranch(entry, delta);
      bottom = Math.max(bottom, entry.y + entry.h);
    }
  }
  /* A tall parent is median-centred on its children; it can therefore start
     above the first leaf. Shift the immutable layout, never the source model,
     so no root title is clipped by the native SVG's viewBox. */
  const topInset = Math.max(0, -Math.min(0, ...cards.map(entry => entry.y)));
  if(topInset) cards.forEach(entry => { entry.y += topInset; });
  const last = cards.filter(entry => entry.depth === maxDepth).reduce((max, entry) => Math.max(max, entry.x + entry.w), PAD);
  const bottom = Math.max(cursor + topInset, ...cards.map(entry => entry.y + entry.h + GAP));
  return {tree, cards, links, width:last + PAD, height:bottom};
}

function attrs(entry){
  return ' data-causal-node="' + entry.node.srcLine + '" data-line="' + entry.node.srcLine + '" data-causal-card="" data-causal-stage="' + entry.kind + '" data-causal-context="' + esc(nodeTrail(entry)) + '" data-causal-x="' + entry.x + '" data-causal-y="' + entry.y + '" data-causal-w="' + entry.w + '" data-causal-h="' + entry.h + '"' + (entry.parent ? ' data-causal-parent="' + entry.parent.node.srcLine + '"' : '') + (broken(entry.node) ? ' data-causal-claim="broken"' : '');
}
/* The note under a node. On the live page (edit) it carries the full sentence as a tooltip / accessible
   name and is a button that opens the source at its line; exports get the bare text only. */
function drawNote(out, e, c, edit, x, bottom, lh, w){
  const n = e.warningLines.length;
  if(!n) return;
  const top = bottom - (n - 1) * lh - 10, title = edit ? '<title>' + esc(e.warningText) + '</title>' : '';
  if(edit) out.push('<rect data-warn-source="' + e.node.srcLine + '" x="' + (x - 3) + '" y="' + (top - 12) + '" width="' + w + '" height="' + (n * lh + 6) + '" fill="transparent" pointer-events="all" style="cursor:pointer"' + btnAttrs('Show source line ' + (e.node.srcLine + 1) + ': ' + e.warningText) + '><title>' + esc(e.warningText) + '</title></rect>');
  e.warningLines.forEach((line, index) => out.push('<text data-causal-diagnostic-line="' + e.node.srcLine + '" pointer-events="none" x="' + x + '" y="' + (top + index * lh) + '" font-size="12" fill="' + c.muted + '">' + title + esc(line) + '</text>'));
}
/* A state is a word with a mark beside it, so it reads without colour: filled is settled, half is under way,
   open is not started, a cross is broken. */
export function stateMark(status, x, y, c){
  const ring = '<circle cx="' + x + '" cy="' + y + '" r="4" fill="none" stroke="' + c.muted + '" stroke-width="1.4"/>';
  if(status === 'broken') return '<path d="M' + (x - 3.5) + ' ' + (y - 3.5) + 'l7 7m0-7l-7 7" fill="none" stroke="' + c.err + '" stroke-width="1.8"/>';
  if(status === 'parked') return '<path d="M' + (x - 4) + ' ' + y + 'h8" fill="none" stroke="' + c.muted + '" stroke-width="1.8"/>';
  if(status === 'testing') return '<circle cx="' + x + '" cy="' + y + '" r="4" fill="none" stroke="' + c.accent + '" stroke-width="1.4"/><path d="M' + x + ' ' + (y - 4) + 'a4 4 0 0 1 0 8z" fill="' + c.accent + '"/>';
  if(status === 'delivering' || status === 'shipped' || status === 'holds') return '<circle cx="' + x + '" cy="' + y + '" r="4.7" fill="' + c.accent + '"/>';
  return ring;
}
function drawAssumptions(out, entry, c, edit, y){
  if(!entry.assumptions.length) return y;
  const x = entry.x + INSET, right = entry.x + entry.w - INSET;
  out.push('<line x1="' + x + '" y1="' + y + '" x2="' + right + '" y2="' + y + '" stroke="' + c.border + '"/><text data-causal-assumption-band="' + entry.node.srcLine + '" x="' + x + '" y="' + (y + 20) + '" font-size="12" fill="' + c.muted + '">' + (entry.assumptions.length === 1 ? 'Assumption' : 'Assumptions') + '</text>');
  y += 28;
  for(const assumption of entry.assumptions){
    const menuW = assumption.w - assumption.stateWidth - 8, stateX = x + menuW + 8, alert = broken(assumption.node);
    out.push('<g data-causal-node="' + assumption.node.srcLine + '" data-line="' + assumption.node.srcLine + '" data-causal-stage="assumption" data-causal-context="' + esc(nodeTrail(assumption)) + '" data-causal-parent="' + entry.node.srcLine + '"' + (alert ? ' data-causal-claim="broken"' : '') + '>');
    if(edit) out.push('<rect' + menu(assumption) + ' data-hit="" x="' + x + '" y="' + y + '" width="' + menuW + '" height="' + assumption.h + '" fill="transparent" pointer-events="all"/><rect' + stateEdit(assumption) + ' data-hit="" x="' + stateX + '" y="' + y + '" width="' + assumption.stateWidth + '" height="44" fill="transparent" pointer-events="all"/>');
    let ay = y + 17;
    out.push(stateMark(assumption.node.status, x + 5, ay - 4.5, c));
    assumption.lines.forEach((line, index) => { out.push('<text' + (edit && index === 0 ? rename(assumption) : ' pointer-events="none"') + ' x="' + (x + 18) + '" y="' + ay + '" font-size="13" font-weight="500" fill="' + c.ink + '">' + esc(line) + '</text>'); ay += 17; });
    out.push('<text data-causal-state="' + esc(assumption.node.status) + '" pointer-events="none" x="' + right + '" y="' + (y + 17) + '" text-anchor="end" font-size="12" fill="' + (alert ? c.err : c.muted) + '">' + esc(assumption.note) + '</text>');
    if(assumption.badge) out.push('<text data-causal-diff="' + esc(assumption.badge.toLowerCase()) + '" pointer-events="none" x="' + (x + 18) + '" y="' + ay + '" font-size="12" font-weight="700" fill="' + c.muted + '">' + esc(assumption.badge) + '</text>');
    drawNote(out, assumption, c, edit, x + 18, y + assumption.h, NOTE_LEADING, assumption.w - 18);
    out.push('</g>'); y += assumption.h;
  }
  return y;
}
/* One card for both layouts. A solution someone has committed to carries the accent on its edge; an opportunity
   nobody has answered is dashed and says so. */
function drawCard(out, entry, c, edit){
  const spec = type(entry), alert = broken(entry.node), x = entry.x + INSET, live = committed(entry.node);
  const border = entry.kind === 'outcome' ? c.ink : c.border;
  out.push('<g' + attrs(entry) + '><rect x="' + entry.x + '" y="' + entry.y + '" width="' + entry.w + '" height="' + entry.h + '" fill="' + c.bg + '" stroke="' + (entry.gap ? c.muted : border) + '" stroke-width="' + (entry.kind === 'outcome' ? 1.5 : 1) + '"' + (entry.gap ? ' stroke-dasharray="4 4"' : '') + '/>');
  if(live) out.push('<rect x="' + (entry.x - 1) + '" y="' + entry.y + '" width="3" height="' + entry.h + '" fill="' + c.accent + '"/>');
  /* the state plane is the bottom left of the head; the menu plane is everything beside it, so neither covers the other */
  const planeW = entry.note ? 104 : 0;
  if(edit) out.push('<rect' + menu(entry) + ' data-hit="" x="' + (entry.x + planeW) + '" y="' + entry.y + '" width="' + (entry.w - planeW) + '" height="' + entry.menuH + '" fill="transparent" pointer-events="all"/>');
  /* the label's wrapped lines run above the state plane: a click there passes to the menu (app.js) */
  if(edit && planeW && entry.menuH > 44) out.push('<rect data-menu-area="" x="' + entry.x + '" y="' + entry.y + '" width="' + planeW + '" height="' + (entry.menuH - 44) + '" fill="transparent" pointer-events="all" style="cursor:pointer"/>');
  if(edit && entry.note) out.push('<rect' + stateEdit(entry) + ' data-hit="" x="' + entry.x + '" y="' + (entry.y + entry.menuH - 44) + '" width="' + planeW + '" height="44" fill="transparent" pointer-events="all"/>');
  if(entry.kicker.length){
    out.push('<g data-causal-breadcrumb="' + esc(entry.path || entry.kind.toUpperCase()) + '" pointer-events="none">');
    entry.kicker.forEach((line, index) => out.push('<text x="' + x + '" y="' + (entry.y + 21 + index * 16) + '" font-size="12" fill="' + c.muted + '">' + esc(line) + '</text>'));
    out.push('</g>');
  }
  entry.lines.forEach((line, index) => out.push('<text' + (edit && index === 0 ? rename(entry) : ' pointer-events="none"') + ' x="' + x + '" y="' + (entry.y + entry.titleY + index * spec.leading) + '" font-size="' + spec.size + '" font-weight="' + spec.weight + '" fill="' + c.ink + '">' + esc(line) + '</text>'));
  if(entry.note){
    out.push(stateMark(entry.node.status, x + 5, entry.y + entry.stateY - 4.5, c) +
      '<text data-causal-state="' + esc(entry.node.status) + '" pointer-events="none" x="' + (x + 18) + '" y="' + (entry.y + entry.stateY) + '" font-size="13" fill="' + (alert ? c.err : c.muted) + '">' + esc(entry.note) + '</text>');
  }else if(entry.gap) out.push('<text data-causal-gap="" pointer-events="none" x="' + x + '" y="' + (entry.y + entry.stateY) + '" font-size="13" fill="' + c.muted + '">No solution yet</text>');
  if(entry.badge) out.push('<text data-causal-diff="' + esc(entry.badge.toLowerCase()) + '" pointer-events="none" x="' + x + '" y="' + (entry.y + entry.badgeY) + '" font-size="12" font-weight="700" fill="' + c.muted + '">' + esc(entry.badge) + '</text>');
  drawAssumptions(out, entry, c, edit, entry.y + entry.menuH);
  drawNote(out, entry, c, edit, x, entry.y + entry.h, NOTE_LEADING, entry.w - INSET * 2);
  out.push('</g>');
}
/* The published line: the author's own, or the tool's when the source says `verdict: auto`. The live page shows
   its verdict above the canvas, so only a finished drawing carries one. */
function conclusion(model, projection, ctx){
  if(ctx.edit || ctx.bare) return {line: '', fig: ''};
  return resolveVerdict(model.verdict, model.autoVerdict && whyVerdict(model, projection) || {line: '', fig: ''});
}
/* Title, then the published line at reading size. With no line to introduce, the title leads in ink. */
export function heading(model, projection, ctx, c, {W, pad, top, size}){
  if(ctx.bare) return {svg:'', y:16};
  const measure = ctx.measure || measureFallback, answer = conclusion(model, projection, ctx), titleSize = answer.line ? 20 : size > 28 ? 27 : 23;
  const date = String(ctx.today || ''), room = date ? measure(date, '12px ' + MONO_FONT) + 24 : 0, out = [];
  let y = top;
  wrapCausal(model.title || 'Untitled discovery', '400 ' + titleSize + 'px ' + SERIF, Math.max(96, W - pad * 2 - room), measure).forEach(line => {
    out.push('<text x="' + pad + '" y="' + y + '" font-size="' + titleSize + '" font-family="' + SERIF + '" font-weight="400" fill="' + (answer.line ? c.muted : c.ink) + '">' + esc(line) + '</text>');
    y += Math.round(titleSize * 1.16);
  });
  if(date) out.push('<text x="' + (W - pad) + '" y="' + top + '" text-anchor="end" font-family="' + MONO_FONT + '" font-size="12" fill="' + c.muted + '">' + esc(date) + '</text>');
  if(answer.line){
    const block = svgVerdict({x:pad, y:y + 4, width:W - pad * 2, line:answer.line, fig:answer.fig, ink:c.ink, muted:c.muted, brandText:c.brandText, font:String(SERIF), measure, size});
    out.push('<g data-causal-verdict="">' + block.svg + '</g>'); y += 4 + block.height;
  }
  return {svg:out.join(''), y};
}
function wide(model, projection, ctx, diff, c){
  const layout = layoutCausalTree(model, ctx, diff), measure = ctx.measure || measureFallback;
  const W = Math.ceil(layout.width), lead = heading(model, projection, ctx, c, {W, pad:PAD, top:36, size:42});
  const narrative = !ctx.bare && diff ? wrapCausal(diff.narrative, '600 13px ' + SANS, Math.max(360, W - PAD * 2), measure) : [];
  const header = ctx.bare ? 16 : lead.y + narrative.length * 17 + 14;
  const dropped = diff?.dropped?.length ? wrapCausal('Dropped: ' + diff.dropped.join(' · '), '600 12px ' + SANS, Math.max(360, W - PAD * 2), measure) : [];
  const key = layout.links.some(link => underWay(link.child.node)) ? wrapCausal(WORK_KEY, '12px ' + SANS, W - PAD * 2, measure) : [];
  const H = Math.ceil(header + layout.height + (key.length ? 12 + key.length * 17 : 0) + (dropped.length ? 14 + dropped.length * 14 : 0) + 18);
  const out = ['<svg xmlns="http://www.w3.org/2000/svg" data-causal-tree="why" data-causal-field="why" data-causal-layout="tree" role="' + (ctx.edit ? 'group' : 'img') + '" aria-label="Opportunity tree" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" font-family="' + SANS + '"' + FIG + '><rect width="' + W + '" height="' + H + '" fill="' + c.bg + '"/>'];
  out.push(lead.svg);
  narrative.forEach((line, index) => out.push('<text data-causal-narrative-line="' + index + '" x="' + PAD + '" y="' + (lead.y + index * 17) + '" font-size="13" font-weight="600" fill="' + c.muted + '">' + esc(line) + '</text>'));
  /* branches leave a card side by side, so what goes in on the left is what comes out on the right */
  const from = new Map();
  for(const parent of new Set(layout.links.map(link => link.parent))){
    const list = layout.links.filter(link => link.parent === parent && underWay(link.child.node)).sort((a, b) => a.child.y - b.child.y);
    let at = -list.reduce((sum, link) => sum + thick(underWay(link.child.node)), 0) / 2;
    for(const link of list){ const t = thick(underWay(link.child.node)); from.set(link, at + t / 2); at += t; }
  }
  /* quiet branches first, so work under way is never crossed by one with none */
  for(const link of [...layout.links].sort((a, b) => underWay(a.child.node) - underWay(b.child.node))){
    const {parent, child} = link, work = underWay(child.node), x1 = parent.x + parent.w, y1 = header + parent.y + parent.h / 2 + (from.get(link) || 0), x2 = child.x, y2 = header + child.y + child.h / 2, mid = (x1 + x2) / 2;
    out.push('<path data-causal-link="' + parent.node.srcLine + ':' + child.node.srcLine + '" data-causal-work="' + work + '" d="M' + x1 + ' ' + y1 + ' C' + mid + ' ' + y1 + ' ' + mid + ' ' + y2 + ' ' + x2 + ' ' + y2 + '" fill="none" stroke="' + (work ? c.accent : c.muted) + '" stroke-opacity="' + (work ? 1 : .6) + '" stroke-width="' + thick(work) + '"' + (work ? '' : ' stroke-dasharray="4 4"') + ' aria-hidden="true"/>');
  }
  layout.cards.sort((a, b) => a.depth - b.depth || a.y - b.y || a.node.srcLine - b.node.srcLine).forEach(entry => drawCard(out, {...entry, y:entry.y + header}, c, ctx.edit));
  key.forEach((line, index) => out.push('<text data-causal-key="" x="' + PAD + '" y="' + Math.round(header + layout.height + 16 + index * 17) + '" font-size="12" fill="' + c.muted + '">' + esc(line) + '</text>'));
  if(dropped.length){ let y = H - 18 - (dropped.length - 1) * 14; dropped.forEach(line => { out.push('<text data-causal-dropped="" x="' + PAD + '" y="' + y + '" font-size="12" font-weight="600" fill="' + c.muted + '" text-decoration="line-through">' + esc(line) + '</text>'); y += 14; }); }
  return out.join('') + '</svg>';
}
function narrow(model, projection, ctx, diff, c){
  /* The mobile stage is already inset by its workspace. Keep a precise 16px
     internal edge so even a depth-clamped source claim has a 300px reading
     plane on the actual 362px iPhone preview surface. */
  const W = ctx.width || 390, pad = 16, measure = ctx.measure || measureFallback, tree = roots(model), rows = [];
  const prep = entry => {
    entry.x = pad + Math.min(entry.depth, 3) * 10;
    /* the attribute keeps the full ancestry; the eye needs it only where the card above is not the parent */
    entry.path = entry.parent ? entry.kind.toUpperCase() + ' · ' + nodeTrail(entry) : entry.kind.toUpperCase();
    const named = entry.parent && rows.at(-1) !== entry.parent ? KIND[entry.kind] + ' for ' + entry.parent.node.label : KIND[entry.kind];
    const width = W - entry.x - pad;
    measureEntry(entry, model, diff, measure, width, !ctx.edit, wrapCausal(named, '12px ' + SANS, width - INSET * 2, measure));
    rows.push(entry); entry.children.forEach(prep);
  };
  tree.forEach(prep);
  const out = ['<svg xmlns="http://www.w3.org/2000/svg" data-causal-tree="why" data-causal-field="why" data-causal-layout="outline" role="' + (ctx.edit ? 'group' : 'img') + '" aria-label="Opportunity tree, source-order outline" width="' + W + '" height="HEIGHT" viewBox="0 0 ' + W + ' HEIGHT" font-family="' + SANS + '"' + FIG + '><rect width="' + W + '" height="HEIGHT" fill="' + c.bg + '"/>'];
  const lead = heading(model, projection, ctx, c, {W, pad, top:30, size:28});
  out.push(lead.svg); let y = lead.y;
  if(!ctx.bare && diff) wrapCausal(diff.narrative || '', '600 13px ' + SANS, W - pad * 2, measure).forEach(line => { out.push('<text data-causal-narrative-line="" x="' + pad + '" y="' + y + '" font-size="13" font-weight="600" fill="' + c.muted + '">' + esc(line) + '</text>'); y += 17; });
  for(const entry of rows){ entry.y = y; drawCard(out, entry, c, ctx.edit); y += entry.h + 12; }
  const dropped = diff?.dropped?.length ? wrapCausal('Dropped: ' + diff.dropped.join(' · '), '600 12px ' + SANS, W - pad * 2, measure) : [];
  if(dropped.length){ y += 6; dropped.forEach(line => { out.push('<text data-causal-dropped="" x="' + pad + '" y="' + y + '" font-size="12" font-weight="600" fill="' + c.muted + '" text-decoration="line-through">' + esc(line) + '</text>'); y += 14; }); }
  return out.join('').replaceAll('HEIGHT', String(Math.ceil(y + 18))) + '</svg>';
}

export function renderCausalTree(model, projection, ctx, diff = null){
  ctx = useFace(ctx, model);
  const colours = causalColours(model, ctx);
  return ctx.compact || ctx.width && ctx.width < 520 ? narrow(model, projection, ctx, diff, colours) : wide(model, projection, ctx, diff, colours);
}
