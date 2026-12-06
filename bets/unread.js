/* The lines of a Bets document the parser made nothing of, for the "most of this was not read" line (assets/unread-source.js).
   Prose reads as headings with no bets under them and bets with no stake, odds or payoff, so no warning says "not read".
   From the parsed model, so parse.js (and the published embed) is untouched. 1-based line numbers. */
const WARNED = /^(?:Indented line is not a `kill:`|`kill:` has no bet above it|Unknown config key)/;
export function unreadLines(model){
  const lines = new Set();
  for(const g of model.groups){
    if(!g.bets.length) lines.add(g.srcLine);
    for(const b of g.bets) if(b.stake === null && b.odds === null && b.payoff === null && !Object.keys(b.authored).length) lines.add(b.srcLine);
  }
  for(const w of model.warnings) if(typeof w === 'object' && WARNED.test(w.msg)) lines.add(w.line);
  return [...lines].sort((a, b) => a - b);
}
