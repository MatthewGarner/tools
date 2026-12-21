/* Pure decision-tree layout. No DOM and no model mutation.
   The renderer adds theme and edit chrome after these rectangles are fixed. */
import {wrapText} from '../assets/svg.js';
import {clipLines} from '../assets/clip-lines.js';
import {SANS} from './face.js';

export const TREE_GEOM = {
  pad: 32,
  cardW: 216,
  cardPad: 14,
  colGap: 58,
  rowGap: 20,
  labelSize: 13,
  labelLeading: 17,
  detailSize: 12,
  detailLeading: 14,
  registerW: 1180,
  registerGap: 34,
  registerHeadH: 46,
  registerPad: 18,
  registerRowGap: 12,
  narrowPad: 18,
  narrowGap: 12,
};

const font = size => '600 ' + size + 'px ' + SANS;

function allNodes(root){
  const out = [];
  (function walk(node, depth, path){
    const next = [...path, node.label];
    out.push({node, depth, path: next});
    node.children.forEach(child => walk(child, depth + 1, next));
  })(root, 0, []);
  return out;
}

function leafCount(node){
  return node.children.length ? node.children.reduce((n, c) => n + leafCount(c), 0) : 1;
}

function maxDepth(node, depth = 0){
  return node.children.length
    ? Math.max(...node.children.map(c => maxDepth(c, depth + 1)))
    : depth;
}

function policySelection(root, results){
  const chosen = new Set([root]);
  (function walk(node){
    if(!node.children.length) return;
    if(node.kind === 'decision'){
      const pick = results.policy.get(node) || node.children[0];
      if(pick){ chosen.add(pick); walk(pick); }
      return;
    }
    /* A chance is not a choice: every authored outcome remains visible. */
    for(const child of node.children){ chosen.add(child); walk(child); }
  })(root);
  return chosen;
}

function onPolicySet(root, results){
  const set = new Set([root]);
  (function walk(node, active){
    for(const child of node.children){
      const childActive = active && (node.kind !== 'decision' || results.policy.get(node) === child);
      if(childActive) set.add(child);
      walk(child, childActive);
    }
  })(root, true);
  return set;
}

function rawProbability(node){
  if(node.p == null) return '—';
  if(node.p === 'rest') return 'rest';
  return node.p.lo === node.p.hi ? String(node.p.lo) : node.p.lo + '–' + node.p.hi;
}

function rawRange(node){
  if(!node.value) return '—';
  return node.value.lo === node.value.hi ? String(node.value.lo) : node.value.lo + ' … ' + node.value.hi;
}

export {clipLines};

/* `evRows(node)`: how many detail rows the expected-value block of this card takes (the renderer owns that text) */
function cardFor(node, measure, {maxLines = 2, evRows, g = TREE_GEOM} = {}){
  const full = wrapText(node.label, font(g.labelSize), g.cardW - g.cardPad * 2, measure);
  const {lines, clipped} = clipLines(full, maxLines, font(g.labelSize), g.cardW - g.cardPad * 2, measure);
  const detailRows = (node.p != null ? 1 : 0) + (node.value ? 1 : 0) + (evRows ? evRows(node) : 1);
  return {
    lines,
    clipped,
    fullLines: full,
    w: g.cardW,
    h: g.cardPad * 2 + lines.length * g.labelLeading + detailRows * g.detailLeading + 2,
  };
}

function layoutBranch(root, included, measure, evRows, g){
  const items = [];
  const edges = [];
  let deepest = 0;

  function place(node, depth, top){
    deepest = Math.max(deepest, depth);
    const card = cardFor(node, measure, {evRows,g});
    const children = node.children.filter(c => included.has(c));
    if(!children.length){
      const item = {node, depth, x: depth * (g.cardW + g.colGap), y: top, ...card};
      items.push(item);
      return {h: card.h, centre: top + card.h / 2, item};
    }
    const childBoxes = [];
    let cursor = top;
    for(const child of children){
      const box = place(child, depth + 1, cursor);
      childBoxes.push(box);
      cursor += box.h + g.rowGap;
    }
    const childH = cursor - top - g.rowGap;
    const h = Math.max(card.h, childH);
    const centre = top + h / 2;
    const item = {node, depth, x: depth * (g.cardW + g.colGap), y: centre - card.h / 2, ...card};
    items.push(item);
    for(const childBox of childBoxes) edges.push({from: item, to: childBox.item});
    return {h, centre, item};
  }

  const rootBox = place(root, 0, 0);
  items.sort((a, b) => a.depth - b.depth || a.y - b.y || a.node.srcLine - b.node.srcLine);
  return {
    items,
    edges,
    width: (deepest + 1) * g.cardW + deepest * g.colGap,
    height: rootBox.h,
    deepest,
  };
}

function registerRows(entries, measure, width){
  const g = TREE_GEOM;
  const pathW = Math.max(360, width * .46);
  let y = g.registerHeadH;
  return entries.map((entry, index) => {
    const path = entry.path.join('  ›  ');
    const lines = wrapText(path, font(12), pathW - g.registerPad * 2, measure);
    const h = Math.max(48, 21 + lines.length * 15);
    const row = {...entry, id: 'T' + String(index + 1).padStart(2, '0'), path, pathLines: lines, y, h};
    y += h + g.registerRowGap;
    return row;
  });
}

export function status(node, root, policy, results, neutral){
  if(node === root) return root.kind === 'chance' ? 'CHANCE' : 'DECISION';
  if(node.p != null){
    const effective = results.effectiveProbability?.get(node);
    const zero = node.p.lo === 0 && node.p.hi === 0;
    if(effective === 0 || (effective === undefined && zero)) return 'EXCLUDED · ZERO PROBABILITY';
    return 'POSSIBLE OUTCOME';
  }
  if(policy.has(node)) return node.kind === 'leaf' ? 'CHOSEN OUTCOME' : 'ON POLICY';
  return node.kind === 'leaf' ? 'OUTCOME' : neutral ? 'OPTION' : 'ALTERNATIVE';
}

function narrowRows(entries, measure, width, policy, results, neutral){
  const g = TREE_GEOM;
  let y = 0;
  return entries.map((entry, index) => {
    const indent = Math.min(entry.depth, 3) * 16;
    const rowW = width - indent;
    const lines = wrapText(entry.node.label, '650 14px ' + SANS, rowW - 32, measure);
    const id = 'T' + String(index + 1).padStart(2, '0');
    const state = status(entry.node, entries[0].node, policy, results, neutral);
    const prefix = policy.has(entry.node) || neutral ? '' : 'ALTERNATIVE PATH · ';
    // Reserve the same 44px menu space in both the editable and saved memo.
    const heading = wrapText(id + ' · ' + prefix + state, '650 12px ' + SANS, rowW - 62, measure)
      .map(line => line.replace(/^· | ·$/g, ''));
    // Beyond the indent cap, only the full path distinguishes parents.
    const ancestry = entry.depth > 3 ? entry.path.slice(0, -1).join(' › ') : '';
    const ancestryLines = ancestry
      ? wrapText('Continues from · ' + ancestry, font(12), rowW - 32, measure)
      : [];
    const ancestryH = ancestryLines.length ? ancestryLines.length * 14 + 4 : 0;
    const h = 54 + (heading.length - 1) * 16 + ancestryH + lines.length * 19 +
      ((entry.node.p != null) ? 16 : 0) + (entry.node.value ? 16 : 0);
    const row = {...entry, id, heading, x: indent, y, w: rowW, h,
      labelLines: lines, ancestry, ancestryLines, indentCapped: entry.depth > 3,
      onPolicy: policy.has(entry.node)};
    y += h + g.narrowGap;
    return row;
  });
}

/* Returns renderer-neutral rectangles and deterministic composition metadata.
   intent: live-wide | native | live-narrow | presentation. */
export function layoutTree(model, results, {measure, intent = 'native', width = 480, evRows, neutral = false} = {}){
  if(!model || !model.root) return null;
  const entries = allNodes(model.root);
  const policy = neutral ? new Set() : onPolicySet(model.root, results);   // nothing chosen: no path is drawn as the policy
  const selected = policySelection(model.root, results);
  const depth = maxDepth(model.root);
  const leaves = leafCount(model.root);
  // Use the connector gaps before taking room from labels. At the
  // minimum cell width keep the tree pannable, with full-size edit targets.
  let g = TREE_GEOM;
  if(intent==='live-wide'&&width>0&&depth){
    const available=width-g.pad*2;
    const colGap=Math.max(32,Math.min(g.colGap,Math.floor((available-(depth+1)*g.cardW)/depth)));
    const cardW=Math.max(196,Math.min(g.cardW,Math.floor((available-depth*colGap)/(depth+1))));
    g={...g,colGap,cardW};
  }
  const hasLong = entries.some(({node}) => cardFor(node, measure, {evRows,g}).clipped);
  const dense = depth > 3 || leaves > 8 || hasLong;

  if(intent === 'live-narrow'){
    const innerW = Math.max(284, Math.min(480, width || 480) - TREE_GEOM.narrowPad * 2);
    const rows = narrowRows(entries, measure, innerW, policy, results, neutral);
    return {
      intent, mode: 'memo', entries, rows, policy,
      width: innerW + TREE_GEOM.narrowPad * 2,
      height: rows.length ? rows[rows.length - 1].y + rows[rows.length - 1].h : 0,
      total: entries.length, shown: entries.length, continuation: 0,
    };
  }

  const included = intent === 'presentation' || dense ? selected : new Set(entries.map(e => e.node));
  const branch = layoutBranch(model.root, included, measure, evRows, g);
  const shownSourceLines = new Set(branch.items.filter(i => !i.node.implicit).map(i => i.node.srcLine));
  const continuation = entries.filter(e => !e.node.implicit && !shownSourceLines.has(e.node.srcLine)).length;
  const registerNeeded = dense && intent !== 'presentation';
  const widthOut = Math.max(branch.width, registerNeeded ? TREE_GEOM.registerW : 0);
  const rows = registerNeeded ? registerRows(entries.filter(e => !e.node.implicit), measure, widthOut) : [];
  const registerHeight = rows.length ? rows[rows.length - 1].y + rows[rows.length - 1].h : 0;

  return {
    intent,
    mode: intent === 'presentation' ? 'presentation' : (registerNeeded ? 'continuation' : 'hero'),
    entries,
    branch,
    rows,
    policy,
    selected,
    width: widthOut,
    height: branch.height + (registerNeeded ? TREE_GEOM.registerGap + registerHeight : 0),
    total: entries.filter(e => !e.node.implicit).length,
    shown: shownSourceLines.size,
    continuation,
    depth,
    leaves,
    dense,
    rawProbability,
    rawRange,
  };
}
