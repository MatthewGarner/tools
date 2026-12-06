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
export function assistantBrief(md, {tool, name, url, table = false}){
  const found = sections(md);
  const shared = found.get(SHARED), own = found.get(tool);
  if(table) return own ? tableBrief(own, {name, url}) : null;
  if(!shared || !own) return null;
  return [
    `Write source for the ${name} tool at ${url}.\n` +
    'Follow the reference below exactly: the tool reads your text as written and warns about anything it cannot place.\n' +
    'Reply with the source only, in one code block, with no commentary inside the block. Underneath, list anything from my material that you left out or could not express in the syntax.\n' +
    'I will paste the block back into the tool with File > Paste source.',
    shared, own, 'My material:\n\n',
  ].join('\n\n');
}

/* A tool whose section describes a table, not source (Rank). No shared conventions: they are about the DSL tools. It
   ends by saying where the answer goes, and my material goes in under it. */
function tableBrief(own, {name, url}){
  return [
    `Write a table for the ${name} tool at ${url}, for its Pounds and weeks mode.\n` +
    'Follow the reference below exactly: the tool reads your table as written and tells the person about any cell it cannot read.\n' +
    'My material comes after this brief.',
    own,
    'Reply with the table only, in one code block, with no commentary inside the block. Underneath, list anything from my material that you left out or could not express in the table.\n' +
    `I will paste your table into ${name}'s “Paste from spreadsheet” box, in Pounds and weeks mode.`,
  ].join('\n\n');
}
