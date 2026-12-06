/* The text a person hands an AI assistant so it can write a tool's source: a short brief, DSL.md's shared
   conventions, that tool's own section, and a place for their material. Pure: the caller fetches DSL.md.
   Loaded on first use (a dynamic import), never at first paint. */

const SHARED = 'Shared conventions';

/* Sections are the `## ` headings at the start of a line. A `## ` inside a fenced code block belongs to the
   block, so fences are tracked and never split a section. */
function sections(md){
  const found = new Map();
  let name = null, body = [], fence = null;
  const close = () => { if(name !== null && !found.has(name)) found.set(name, body.join('\n').trimEnd()); };
  for(const line of String(md).split('\n')){
    const mark = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if(mark){
      if(!fence) fence = mark[1][0];
      else if(mark[1][0] === fence && /^ {0,3}(`{3,}|~{3,})\s*$/.test(line)) fence = null;
    }
    if(!fence && line.startsWith('## ')){ close(); name = line.slice(3).trim(); body = [line]; }
    else if(name !== null) body.push(line);
  }
  close();
  return found;
}

/* One string to paste into an assistant, or null when DSL.md has no shared conventions or no section for the tool. */
export function assistantBrief(md, {tool, name, url}){
  const found = sections(md);
  const shared = found.get(SHARED), own = found.get(tool);
  if(!shared || !own) return null;
  return [
    `Write source for the ${name} tool at ${url}.\n` +
    'Follow the reference below exactly: the tool reads your text as written and warns about anything it cannot place.\n' +
    'Reply with the source only, in one code block, with no commentary inside the block. Underneath, list anything from my material that you left out or could not express in the syntax.\n' +
    'I will paste the block back into the tool with File > Paste source.',
    shared, own, 'My material:\n\n',
  ].join('\n\n');
}
