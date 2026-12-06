/* Lines Paths made nothing of, for the "not read" line: empty period headings (other than Now, Next, a quarter...) and items with no lane. 1-based. */
const PLAN_PERIOD = /^(now|next|later|soon|done|backlog|someday|q[1-4]|h[12]|(19|20)\d\d)\b/i;
export function unreadLines(model){
  const lines = new Set();
  for(const p of model.periods) if(!p.implicit && p.srcLine != null && !p.items.length && !PLAN_PERIOD.test(p.name)) lines.add(p.srcLine + 1);
  for(const item of model.items) if(!item.lane) lines.add(item.srcLine + 1);
  return [...lines].sort((a, b) => a - b);
}
