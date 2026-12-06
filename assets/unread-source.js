/* "Most of this was not read": a document pasted into a tool that is not its syntax. Each parser lists what it
   could not place as `line N: …` (or `lines N-M: …`); when those warnings cover more than half of the lines that
   carry content, the page points at File > Copy syntax for an assistant. Pure; the page lists the warnings as text,
   so the text is what is read. */

/* What each tool's own warning says when it could not place a line (the text after `line N: `). A tool is absent when
   its parser reads any line as something (a ghost component, a group, an outcome, a node worth 0, a period heading, an
   item) and so never says "not read". Tree, Wardley and Why do warn about those lines in words of their own (a node
   worth 0, a ghost component, a top-level line taken as an outcome), so a pattern counts them. Bets, Map and Paths read
   prose without a warning (a heading with no bets, a label with no position, a period heading with nothing under it) but
   their `unread.js` lists those lines itself (`unreadLines`), so their pages hand mostlyUnread a function in place of a pattern. */
export const UNREAD = {
  proxy: /line ignored$/,
  roadmap: / — skipped$/,
  timeline: /^(?:no date on this line|unknown config|couldn’t read the date)/,
  gauge: /^not a question/,
  'energy/cycles': /^don’t know/,
  'energy/risk': /^don’t know/,
  case: /^not recognised\./,
  tree: /has no value — treated as 0$/,
  wardley: /has no position — ghost until/,
  why: /is top-level — treated as an outcome/,
};

export const UNREAD_NOTE = name =>
  `Most of this was not read as ${name} syntax. File > Copy syntax for an assistant gives you a brief that turns notes like these into it.`;

const SPAN = /^lines?\s+(\d+)(?:\s*[-–—]\s*(\d+))?\s*:\s*/i;
const textOf = w => typeof w === 'string' ? w : w?.message ?? (w?.line ? `line ${w.line}: ${w.msg}` : w?.msg ?? '');

/* True when the document has at least four lines with content (not blank, not a `//` comment) and the warnings
   `unread` matches cover more than half of them. A range counts the lines with content inside it; a line warned
   twice counts once; a warning with no line number counts for nothing. `unread` is a pattern for the warnings, or a
   function from the source to the numbers of the lines the parser could make nothing of. */
export function mostlyUnread(source, warnings, unread){
  if(!unread) return false;
  const counted = new Set();
  String(source ?? '').split(/\r?\n/).forEach((line, i) => { const t = line.trim(); if(t && !t.startsWith('//')) counted.add(i + 1); });
  if(counted.size < 4) return false;
  const hit = new Set();
  if(typeof unread === 'function'){
    for(const n of unread(String(source ?? ''))) if(counted.has(n)) hit.add(n);
    return hit.size * 2 > counted.size;
  }
  for(const w of warnings || []){
    const text = textOf(w), m = SPAN.exec(text);
    if(!m || !unread.test(text.slice(m[0].length))) continue;
    for(let n = +m[1], last = +(m[2] || m[1]); n <= last; n++) if(counted.has(n)) hit.add(n);
  }
  return hit.size * 2 > counted.size;
}
