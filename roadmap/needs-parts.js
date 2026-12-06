/* Pure facts for dependencies and fixed dates — shared by every roadmap
   surface through chapterFacts, exactly as cond-parts.js hands back the condition
   tag: plain {text, kind, status} data, no painting. A document without [needs: …]
   gets no facts at all, so nothing new is drawn for it. */
const FLAG_WORD = {risk: 'at risk', blocked: 'blocked'};

/* One quiet line per resolved need, then one line saying how many wait on this item.
   A need that is at risk or blocked carries its status word (and the renderer's
   status colour, via `status`); a done need reads "(done)" and stays muted. */
export function needsFacts(item, items){
  const facts = [];
  for(const n of item.needs || []){
    /* work that never runs in the current world is dropped whatever its written status */
    const dropped = items?.[n.index]?.worldState === 'dropped';
    const word = dropped ? '' : FLAG_WORD[n.status];
    facts.push({text: 'needs ' + n.title + (dropped ? ' (dropped)' : word ? ' (' + word + ')' : n.status === 'done' ? ' (done)' : ''),
      kind: 'needs', status: word ? n.status : null});
  }
  const waiting = (item.waiters || []).length;
  if(waiting) facts.push({text: (waiting === 1 ? '1 waits' : waiting + ' wait') + ' on this', kind: 'waits'});
  /* a fixed date is a commitment, so it reads in ink and semibold, not muted */
  if(item.fixed) facts.push({text: 'Fixed ' + item.fixed.label, kind: 'fixed'});
  return facts;
}
