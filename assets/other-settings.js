/* Settings only other tools take. Above the content they are a slip, so a parser ignores them and says so.
   A label can start with the same words, so only a value one of those tools accepts counts. */
const OTHER = /^(?:(font)\s*:\s*[\w -]+|(theme)\s*:\s*(?:system|light|dark)|(date|today)\s*:\s*\d{4}-\d\d-\d\d|(style)\s*:\s*(?:board|focus|register|grid|field|review|decisions|brief|question|conditions|agenda|tree|plans))$/i;

/* The sentence for a stray setting on line `at`, or null. Lines indented under it make it a heading, not a setting. */
export function straySetting(lines, at){
  const bare = l => l.replace(/(^|\s)\/\/.*$/, '');
  const m = !/^\s/.test(lines[at]) && bare(lines[at]).trim().match(OTHER);
  if(!m || /^\s/.test(lines.slice(at + 1).find(l => bare(l).trim()) || '')) return null;
  return 'this tool has no "' + m.slice(1).find(Boolean).toLowerCase() + ':" setting. The tool ignores the line.';
}
