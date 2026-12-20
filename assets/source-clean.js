/* Cleaning what a person pastes back from an assistant, for File > Paste source and for a paste over the whole
   document (assistant-paste.js). Pure. An assistant wraps its answer in a code fence, sometimes after a "Here is"
   sentence and before notes; Word and the web leave non-breaking spaces; Windows leaves CRLF. */

/* The tools whose syntax is indentation (DSL.md: bets, tree and why by structure; paths, proxy and case by block
   fields). A tab means a level there and the parsers do not all read it, so it becomes two spaces. The others read
   flat lines, where a tab is just a character the author meant. */
export const INDENTED = new Set(['proxy', 'paths', 'bets', 'tree', 'why', 'case']);

const OPEN = /^ {0,3}(`{3,}|~{3,})([^`]*)$/;
const LEAD = /^(?:(?:sure|certainly|of course|okay|ok|absolutely|great)\b[\s,.!:–-]*)?(?:here(?:['’]s| is| are)|below (?:is|are)|this is|i(?:['’]ve| have))\b/i;

/* One fenced block, and nothing else but a "Here is …" lead-in before it and notes after it: only the block's
   content. Anything else (no fence, two blocks, a fence in the middle of the source, an unclosed fence) is returned
   as it came. */
export function stripFence(text){
  const lines = String(text ?? '').split('\n'), blocks = [];
  let open = -1, close = null;
  for(let i = 0; i < lines.length; i++){
    if(open < 0){
      const m = OPEN.exec(lines[i]);
      if(m){ open = i; close = new RegExp('^ {0,3}' + m[1][0] + '{' + m[1].length + ',}\\s*$'); }
    }else if(close.test(lines[i])){ blocks.push([open, i]); open = -1; }
  }
  if(open >= 0 || blocks.length !== 1) return text;
  const [a, b] = blocks[0], before = lines.slice(0, a).filter(l => l.trim());
  if(before.length && !(before.length <= 2 && before.join(' ').length <= 300 && LEAD.test(before[0].trim()))) return text;
  return lines.slice(a + 1, b).join('\n');
}

export function cleanSource(text, {tabs = false} = {}){
  let t = String(text ?? '').replace(/\r\n?/g, '\n').replace(/[  ]/g, ' ');
  t = stripFence(t);
  if(tabs) t = t.replace(/^[ \t]+/gm, lead => lead.replace(/\t/g, '  '));
  return t;
}

// A figure exported for a note already contains authored DSL. Only ask the
// shared scanner for explicit note fences. Ordinary assistant replies keep
// the existing whitespace cleanup and never load the document grammar.
export async function noteFigure(text, tool){
  if(!/^ {0,3}(?:`{3,}|~{3,})[ \t]*(?:volvelle|atlas)\b/m.test(text)) return null;
  const {scanFences} = await import('./figure-fence.js');
  const input = text.replace(/\r\n?/g, '\n');
  const {blocks} = scanFences(input);
  const item = blocks[0];
  if(!item || blocks.length !== 1 || input.slice(0,item.index).trim() || input.slice(item.after).trim())
    throw Error('Paste just one figure, including its opening and closing lines.');
  if(item.figure.tool !== tool) throw Error('This figure belongs to a different tool. The source is unchanged.');
  return item.figure;
}
