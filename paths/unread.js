/* Lines Paths made nothing of, for the "not read" line: period headings with nothing under them and items with no lane. 1-based.
   The page keeps only those that are plainly prose (assets/unread-source.js proseOnly), so Now, Next or a short unlaned item is not one. */
export function unreadLines(model){
  const lines = new Set();
  for(const p of model.periods) if(!p.implicit && p.srcLine != null && !p.items.length) lines.add(p.srcLine + 1);
  for(const item of model.items) if(!item.lane) lines.add(item.srcLine + 1);
  return [...lines].sort((a, b) => a - b);
}
