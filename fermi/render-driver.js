/* Driver-tree view (#73): a Fermi formula IS a driver tree, so render the AST as
   one — leaves (your ranged inputs) on the left, the outcome on the right, and the
   value-of-information share printed on every leaf edge. Pure: SVG string out,
   colours and text measure from ctx only. */
import {esc} from '../assets/svg.js';
import {SANS, MONO_FONT, SERIF, FIG, txt, useFace} from './face.js';
import {fmt, ratioStr} from './engine.js';
import {topDrivers, treeHeadline} from './words.js';
import {normalizeReceipt, receiptChipLabel, receiptLabel} from './state.js';

const OP = {'*': '×', '/': '÷', '+': '+', '-': '−', '^': '^', neg: '−'};
const PAD = 36, ROW_H = 68, COL_W = 128, CAP_H = 48, OP_R = 13, OUT_H = 84, HEAD_H = 58;

const f1 = n => (Math.round(n * 100) / 100).toString();

/* The face is the shared one (face.js): the house face on the page and in every export, the system stacks in an embed.
   model.title heads the picture with the question. */
export function renderDriverTree(model, ctx){
  useFace(ctx);
  const c = ctx.colors, measure = ctx.measure, MONO = MONO_FONT;
  const TOP = model.title ? 28 : 0;   // room for the question above the finding
  const {ast, ranges, sens = [], p10, p50, p90, fullRatio, scenLabel, bases} = model;
  const HEAD = HEAD_H + TOP;
  const shares = Object.fromEntries(sens.map(s => [s.name, s.share]));
  const tied = new Set(topDrivers(sens));          // every input within 2 points of the top is marked
  const labelled = new Set();                      // a variable used twice shows its share once
  const baseFor = name => normalizeReceipt(bases instanceof Map ? bases.get(name) : bases && bases[name]);

  /* positions: leaves stacked by in-order row; internal nodes at the mean of
     their children; columns by depth from the root (root rightmost) */
  const nodes = [];
  const depthOf = n => n.t === 'bin' ? 1 + Math.max(depthOf(n.l), depthOf(n.r))
    : n.t === 'neg' ? 1 + depthOf(n.e) : 0;
  const maxD = depthOf(ast);
  let li = 0;
  /* subtree VoI share: computed bottom-up here (place() already visits
     children before the parent) and cached on the AST node — shareOf below
     becomes an O(1) lookup instead of a per-edge O(subtree) recursive sum. */
  function place(n, d){
    let node;
    if(n.t === 'bin'){
      const L = place(n.l, d + 1), R = place(n.r, d + 1);
      node = {n, d, y: (L.y + R.y) / 2, kids: [L, R]};
      n._share = n.l._share + n.r._share;
    } else if(n.t === 'neg'){
      const C = place(n.e, d + 1);
      node = {n, d, y: C.y, kids: [C]};
      n._share = n.e._share;
    } else {
      node = {n, d, y: HEAD + li * ROW_H + ROW_H / 2, leaf: true};
      n._share = n.t === 'var' ? (shares[n.name] || 0) : 0;
      li++;
    }
    nodes.push(node);
    return node;
  }
  const root = place(ast, 0);

  const leafTexts = nodes.filter(nd => nd.leaf).map(nd => nd.n.t === 'var'
    ? Math.max(measure(nameOf(nd.n.name), '600 14px ' + SANS),
        measure(rangeText(ranges[nd.n.name]), '13px ' + MONO),
        measure(receiptChipLabel(baseFor(nd.n.name)), '600 12px ' + SANS))
    : measure(fmt(nd.n.v), '600 12px ' + MONO));
  const capW = Math.min(260, Math.max(110, ...leafTexts) + 26);
  const rootCx = PAD + capW + maxD * COL_W + (maxD ? 0 : 30);
  const fullLabel = isFinite(fullRatio) ? '×' + ratioStr(fullRatio) : fmt(p10) + ' – ' + fmt(p90);
  const lead = (scenLabel ? 'Variant ' + scenLabel + ': ' : '') + treeHeadline(sens, fullLabel);
  const range = 'P10 ' + fmt(p10) + ' to P90 ' + fmt(p90), spread = 'Spread ' + fullLabel + (isFinite(fullRatio) ? ' (P90 / P10)' : '');
  const outW = 14 + Math.max(measure(fmt(p50), '600 40px ' + SANS), measure(range, '400 13px ' + SANS), measure(spread, '400 13px ' + SANS));
  const W = Math.ceil(Math.max(rootCx + 30 + outW, PAD + measure(lead, '400 16px ' + SERIF)) + PAD);
  const H = Math.round(Math.max(HEAD + li * ROW_H, root.y + OUT_H / 2 + 8) + PAD - 8);
  const cx = nd => nd.leaf ? null : PAD + capW + (maxD - nd.d) * COL_W;

  const shareOf = n => n._share;
  const widthFor = s => 1.25 + Math.min(1, s) * 3.25;

  const s = [];
  /* header */
  if(model.title) s.push(txt(PAD, PAD + 4, fit(model.title, W - PAD * 2, '400 19px ' + SERIF, measure), 19, c.muted, {weight: 400, family: SERIF}));
  let size = 24;   // the finding leads, as large as the width allows
  while(size > 16 && measure(lead, '400 ' + size + 'px ' + SERIF) > W - PAD * 2) size--;
  s.push(txt(PAD, PAD + 6 + TOP, lead, size, c.ink, {weight: 400, family: SERIF}));

  /* edges (drawn beneath nodes) */
  function edgeAnchors(child){
    const x1 = child.leaf ? PAD + capW : cx(child) + OP_R;
    return {x1, y1: child.y};
  }
  function drawEdge(child, parent, px){
    const {x1, y1} = edgeAnchors(child);
    const x2 = px, y2 = parent.y;
    const mx = (x1 + x2) / 2;
    const sh = shareOf(child.n);
    const isVar = child.leaf && child.n.t === 'var';
    const isTop = isVar && tied.has(child.n.name);
    s.push('<path' + (isVar ? ' data-edge="' + esc(child.n.name) + '"' : '') +
      ' d="M' + f1(x1) + ',' + f1(y1) + ' C' + f1(mx) + ',' + f1(y1) + ' ' + f1(mx) + ',' + f1(y2) +
      ' ' + f1(x2) + ',' + f1(y2) + '" fill="none" stroke="' +
      (isTop ? c.accent : child.leaf ? c.muted : c.border) + '" stroke-width="' + f1(widthFor(sh)) +
      '"' + (isVar ? '' : ' stroke-opacity="0.9"') + '/>');
    if(isVar && sh >= 0.005 && !labelled.has(child.n.name)){
      labelled.add(child.n.name);
      s.push(txt(x1 + 6, y1 - 7, Math.round(sh * 100) + '%', 13,
        isTop ? c.accent : c.muted, {weight: 600}));   // at the input's own end, clear of every other line
    }
  }
  for(const nd of nodes){
    if(nd.kids) for(const k of nd.kids) drawEdge(k, nd, cx(nd) - OP_R);
  }
  /* root → outcome */
  const rootRight = root.leaf ? PAD + capW : cx(root) + OP_R;
  s.push('<path d="M' + f1(rootRight) + ',' + f1(root.y) + ' L' + f1(rootCx + 30) + ',' + f1(root.y) +
    '" stroke="' + c.muted + '" stroke-width="3" fill="none"/>');

  /* nodes */
  for(const nd of nodes){
    if(nd.leaf){
      const y0 = nd.y - CAP_H / 2;
      if(nd.n.t === 'var'){
        const isTop = tied.has(nd.n.name);
        s.push('<rect data-node="var" data-name="' + esc(nd.n.name) + '" x="' + PAD + '" y="' + f1(y0) +
          '" width="' + f1(capW) + '" height="' + CAP_H + '" rx="0" fill="' + c.card + '"/>' +
          '<line' + (isTop ? ' data-top="' + esc(nd.n.name) + '"' : '') + ' x1="' + PAD + '" y1="' + f1(y0) + '" x2="' + PAD + '" y2="' + f1(y0 + CAP_H) + '" stroke="' + (isTop ? c.accent : c.border) + '" stroke-width="' + (isTop ? 3 : 1) + '"/>');
        const base = baseFor(nd.n.name), full = nameOf(nd.n.name), shownName = fit(full, capW - 26, '600 14px ' + SANS, measure);
        let nameText = txt(PAD + 13, nd.y - (base ? 11 : 4), shownName, 14, c.ink, {weight: 600});
        if(shownName !== full) nameText = nameText.replace(/<\/text>$/, ' <title>' + esc(full) + '</title></text>');   // a cut name keeps its full text
        s.push(nameText);
        s.push(txt(PAD + 13, nd.y + (base ? 6 : 14), rangeText(ranges[nd.n.name]), 13, c.muted, {family: MONO}));
        /* a range typed here needs no note; one that came from somewhere else says so */
        if(base) s.push(txt(PAD + 13, nd.y + 22, fit(receiptChipLabel(base), capW - 26, '600 12px ' + SANS, measure), 12, c.accent, {weight: 600}));
      } else {
        s.push('<rect data-node="num" x="' + PAD + '" y="' + f1(nd.y - 12) + '" width="' + f1(capW) +
          '" height="24" rx="0" fill="none" stroke="' + c.border + '" stroke-dasharray="3 3"/>');
        s.push(txt(PAD + 13, nd.y + 4, fmt(nd.n.v), 12, c.muted, {mono: true}));
      }
    } else {
      const x = cx(nd);
      s.push('<circle data-node="op" cx="' + f1(x) + '" cy="' + f1(nd.y) + '" r="' + OP_R +
        '" fill="' + c.card + '" stroke="' + c.border + '" stroke-width="1.5"/>');
      /* the house face draws these signs small, so they go up a size with it */
      const big = String(FIG) ? 1 : 0;
      s.push(txt(x, nd.y + 5 + big, OP[nd.n.t === 'neg' ? 'neg' : nd.n.op], 14 + 5 * big, c.ink,
        {weight: 600, anchor: 'middle'}));
    }
  }

  /* outcome card */
  const oy = Math.max(HEAD + OUT_H / 2, Math.min(root.y, H - PAD - OUT_H / 2));
  const ox = rootCx + 30;
  s.push('<g data-node="out">' +
    txt(ox + 14, oy + 13, fmt(p50), 40, c.accent, {weight: 600}) +
    txt(ox + 14, oy + 36, range, 13, c.ink) +
    txt(ox + 14, oy + 54, spread, 13, c.muted) + '</g>');

  /* pure display — no data-edit targets here, so a role="img" summary is
     safe (it never hides interactive descendants) */
  const provenanceSummary = nodes.filter(nd => nd.leaf && nd.n.t === 'var')
    .map(nd => nd.n.name.replace(/_/g, ' ') + ': ' + receiptLabel(baseFor(nd.n.name))).join('. ');
  const accessibleSummary = 'Driver tree: ' + treeHeadline(sens, fullLabel) +
    ' Median ' + fmt(p50) + '. P10 ' + fmt(p10) + '. P90 ' + fmt(p90) + '. Spread ' + fullLabel + '.' +
    (provenanceSummary ? ' Input sources. ' + provenanceSummary + '.' : '');
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H +
    '" viewBox="0 0 ' + W + ' ' + H + '" font-family="' + SANS + '"' + FIG + ' role="img" aria-label="' +
    esc(accessibleSummary) + '"><title>' + esc(model.title || 'Driver tree') + '</title><desc>' + esc(accessibleSummary) + '</desc>' +
    '<rect width="' + W + '" height="' + H + '" fill="' + c.card + '"/>' + s.join('') + '</svg>';
}

const nameOf = name => name.replace(/_/g, ' ');
function rangeText(r){
  return r ? fmt(r[0]) + ' – ' + fmt(r[1]) : '';
}

function fit(text, maxW, font, measure){
  if(measure(text, font) <= maxW) return text;
  let lo = 0, hi = text.length;
  while(lo < hi){
    const mid = Math.ceil((lo + hi) / 2);
    if(measure(text.slice(0, mid) + '…', font) <= maxW) lo = mid;
    else hi = mid - 1;
  }
  return text.slice(0, lo).trimEnd() + '…';
}
