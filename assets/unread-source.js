/* "The tool did not read most of this": a document pasted into a tool that is not its syntax. Each parser lists what it
   could not place as `line N: …` (or `lines N-M: …`); when those warnings cover more than half of the lines that
   carry content, the page points at File > Copy syntax for an assistant. Pure; the page lists the warnings as text,
   so the text is what is read. */

/* What each tool's own warning says when it could not place a line (the text after `line N: `). A tool is absent when
   its parser reads any line as something (a ghost component, a group, an outcome, a node worth 0, a period heading, an
   item): paths, wardley, tree and why, and Bets and Map. Their warnings, or what they parsed, also describe a legitimate
   first draft (a list of bare component names, a list of outcomes, an outline with no values yet), so the page hands
   mostlyUnread a function (`unreadLines`) in place of a pattern, and only the lines that are plainly prose count (`proseOnly`). */
export const UNREAD = {
  proxy: /(?:The line is|They are|Those lines are) ignored\.$/,
  roadmap: /The tool skips (?:it|them)\.$/,
  timeline: /^(?:no date on this line|unknown config|couldn’t read the date)/,
  gauge: /^not a question/,
  'energy/cycles': /^The tool does not read (?:this line|the key)/,
  'energy/risk': /^The tool does not read this line/,
  case: /^not recognised\./,
};

/* The warning each prose-reading tool gives for a line it made nothing of. Used only through `warnedLines` + `proseOnly`. */
export const PROSE_WARNING = {
  tree: /has no value\. The tool uses 0\.$/,
  wardley: /has no position\. The map shows it as a ghost/,
  why: /is top-level\. The tool reads it as an outcome\./,
};
/* the numbers of the lines whose warning matches `pattern` (a warning is `line N: ...`, or an object with a line) */
export function warnedLines(warnings, pattern){
  const out = [];
  for(const w of warnings || []){ const m = SPAN.exec(textOf(w)); if(m && pattern.test(textOf(w).slice(m[0].length))) out.push(+m[1]); }
  return out;
}
/* Plainly prose: a sentence (ends . ! ? or runs to nine words) or a Markdown marker (- * # 1.). A short label ("Offline store",
   "Reader", "Bid for the contract") is what these tools hold when a first draft is a list of names, so it is never counted. */
export const isProse = t => { t = String(t).trim(); return /^(?:[-*•#]+|\d+[.)])\s/.test(t) || /[.!?]$/.test(t) || t.split(/\s+/).length >= 9; };
/* the measure a page hands mostlyUnread: its own list of unread lines (`unreadLines`), or the lines its parser warned about
   (`unreadWarnings`: source to warnings, matched by PROSE_WARNING[tool]); either way only prose counts. null: no measure. */
export const unreadMeasure = (tool, unreadLines, unreadWarnings) =>
  unreadLines ? s => proseOnly(s, unreadLines(s))
  : unreadWarnings && PROSE_WARNING[tool] ? s => proseOnly(s, warnedLines(unreadWarnings(s), PROSE_WARNING[tool])) : null;
export const proseOnly = (source, numbers) => { const lines = String(source ?? '').split(/\r?\n/); return numbers.filter(n => isProse(lines[n - 1] ?? '')); };

export const UNREAD_NOTE = name =>
  `The tool did not read most of this as ${name} syntax. File > Copy syntax for an assistant gives a brief that turns notes like these into source.`;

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
