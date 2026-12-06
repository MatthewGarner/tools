/* The lines of a Paths document the parser made nothing of, for the "most of this was not read" line (assets/unread-source.js).
   Prose reads as period headings with nothing under them and as items with no lane, and only a long heading is warned, so
   no warning counts them: this lists them from the parsed model, so parse.js is untouched. 1-based line numbers. A heading
   a plan would use (Now, Next, a quarter, a year) is a period even when it is empty. */
const PLAN_PERIOD = /^(now|next|later|soon|done|backlog|someday|q[1-4]|h[12]|(19|20)\d\d)\b/i;
export function unreadLines(model){
  const lines = new Set();
  for(const p of model.periods) if(!p.implicit && p.srcLine != null && !p.items.length && !PLAN_PERIOD.test(p.name)) lines.add(p.srcLine + 1);
  for(const item of model.items) if(!item.lane) lines.add(item.srcLine + 1);
  return [...lines].sort((a, b) => a - b);
}
