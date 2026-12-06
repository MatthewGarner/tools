/* Pure line rewrites for edit-in-place on the /why diagram. No DOM. */
import {parse, findStatusTag} from './parse.js';

/* single source in parse.js; the assumption cycle order is that status list */
export {SOLUTION_STATUSES, ASSUMPTION_STATUSES as ASSUMPTION_CYCLE} from './parse.js';

/* ---- add/remove nodes (S1 shared mechanics) ---- */

const lineIndent = raw => raw.replace(/\t/g, '  ').match(/^ */)[0].length;

/* A node's source lines: itself plus every deeper-indented line below it.
   Blank/comment lines inside the subtree ride along; trailing ones do not. */
export function subtreeRange(text, srcLine){
  const lines = text.split(/\r?\n/);
  if(srcLine < 0 || srcLine >= lines.length) return null;
  const t = lines[srcLine].trim();
  if(!t || t.startsWith('//')) return null;
  const base = lineIndent(lines[srcLine]);
  let to = srcLine;
  for(let i = srcLine + 1; i < lines.length; i++){
    const s = lines[i].trim();
    if(!s || s.startsWith('//')) continue;
    if(lineIndent(lines[i]) <= base) break;
    to = i;
  }
  return {from: srcLine, to};
}

const CHILD_FOR = {
  outcome:     {tail: 'New opportunity', select: 'New opportunity'},
  opportunity: {tail: 'New solution [candidate]', select: 'New solution'},
  solution:    {tail: '? New assumption', select: 'New assumption'},
};

/* The line a card's "＋ Add …" action inserts: the natural child for the
   card's kind, at child indent, after the card's whole subtree. `select` is
   the placeholder the editor highlights for immediate rename. */
export function childLineFor(text, srcLine){
  const model = parse(text);
  let node = null;
  (function find(n){ if(n.srcLine === srcLine) node = n; n.children.forEach(find); })(
    {srcLine: -1, children: model.outcomes});
  if(!node) return null;
  const spec = CHILD_FOR[node.kind];
  if(!spec) return null;
  const indent = ' '.repeat(lineIndent(text.split(/\r?\n/)[srcLine]) + 2);
  return {afterLine: subtreeRange(text, srcLine).to, newLine: indent + spec.tail, select: spec.select};
}

export const validators = {
  label(v){
    const s = v.trim();
    return s.length > 0 && !/[[\]\r\n]/.test(s) && !s.startsWith('?') && !/^outcome\s*:/i.test(s);
  },
};

/* parse.js expands tabs to two spaces before recording node.label. Keep the
   rewriter on the original source so a native rename still edits exactly one
   authored line, rather than becoming a falsely acknowledged no-op. */
function normalisedSourceSpan(line, label){
  const raw = String(line);
  let normalised = '';
  const offsets = [];
  for(let index = 0; index < raw.length; index++){
    if(raw[index] === '\t') { normalised += '  '; offsets.push(index, index); }
    else { normalised += raw[index]; offsets.push(index); }
  }
  /* The parser removes exactly the one [status] tag findStatusTag picks before it derives the
     label. A status word can be the same text as the label, so never search
     into that tag. Then skip the two syntactic prefixes which parse.js removes
     from the label itself. */
  const tag = findStatusTag(normalised);
  const labelLimit = tag?.index ?? normalised.length;
  let searchStart = 0;
  while(searchStart < labelLimit && /\s/.test(normalised[searchStart])) searchStart++;
  if(normalised[searchStart] === '?') {
    searchStart++;
    while(searchStart < labelLimit && /\s/.test(normalised[searchStart])) searchStart++;
  }
  const outcome = normalised.slice(searchStart, labelLimit).match(/^outcome\s*:\s*/i);
  if(outcome) searchStart += outcome[0].length;
  /* A leading "Opportunity:" / "Solution:" / "Assumption:" is dropped from the label
     when it names the line's own kind, so it is syntax here too. When the parser kept
     it (it disagrees with the kind) the label itself starts with it, and it is not. */
  const kindLabel = normalised.slice(searchStart, labelLimit).match(/^(?:opportunity|solution|assumption)\s*:\s*/i);
  if(kindLabel && !label.toLowerCase().startsWith(kindLabel[0].toLowerCase())) searchStart += kindLabel[0].length;
  const start = normalised.indexOf(label, searchStart);
  if(start < 0 || start + label.length > labelLimit) return null;
  const end = start + label.length;
  return {start: offsets[start], end: end < offsets.length ? offsets[end] : raw.length};
}

export const applies = {
  /* replace the line's [status] tag (the bracket the parser picks), or append one if it has none */
  status(line, _oldRaw, newRaw){
    const tag = findStatusTag(line);
    if(tag) return line.slice(0, tag.index) + '[' + newRaw + ']' + line.slice(tag.end);
    return line.replace(/\s*$/, '') + ' [' + newRaw + ']';
  },
  label(line, oldRaw, newRaw){
    const span = normalisedSourceSpan(line, oldRaw);
    if(span) return line.slice(0, span.start) + newRaw.trim() + line.slice(span.end);
    /* A status tag in the middle of the label ("Progress [doing] to readers"): the parser reads the label with the tag
       taken out, so it is not in the line as one run. Rename it in the line without the tag, then put the tag back at the end. */
    const tag = findStatusTag(line);
    if(!tag) return line;
    const bare = line.slice(0, tag.index) + line.slice(tag.end), bareSpan = normalisedSourceSpan(bare, oldRaw);
    if(!bareSpan) return line;
    return (bare.slice(0, bareSpan.start) + newRaw.trim() + bare.slice(bareSpan.end)).replace(/\s+$/, '') + ' ' + line.slice(tag.index, tag.end);
  },
};
