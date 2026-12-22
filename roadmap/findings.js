/* Everything the plan can tell its author, where roadmapVerdict has room for one line. Pure.
   The first entry is that line. Then every other tier that applies, and what each open bet would break. */
import {roadmapVerdict, wipBreaches, applyWorld, missedFixedTier, fixedWaitTier, dependencyTier, aftermathTier, forkTier} from './parse.js';

/* A bet's answer can drop work that other work needs, or that has a fixed date. The parser warns once the bet
   has resolved. This looks ahead: which answer to an open bet leaves the plan unable to run as written? */
export function breakingAnswers(model){
  const out = [];
  for(const [name, bet] of Object.entries(model.bets || {})){
    if(bet.effective !== 'unresolved' || bet.cycle) continue;
    for(const [answer, words] of [['lost', 'does not pay off'], ['won', 'pays off']]){
      const world = applyWorld(model, {[name]: answer}), when = 'If the ' + bet.display + ' bet ' + words + ', ';
      const falls = i => world.items[i].worldState === 'dropped' && model.items[i].worldState !== 'dropped';
      world.items.forEach((item, i) => {
        if(item.status === 'done') return;
        if(falls(i)){
          if(item.fixed) out.push({line: when + item.title + ' falls away. It has a fixed date, ' + item.fixed.label + '.', srcLine: item.srcLine});
          return;
        }
        if(item.worldState === 'dropped') return;
        for(const need of item.needs || []) if(!need.cycle && falls(need.index) && model.items[need.index].status !== 'done')
          out.push({line: when + item.title + ' loses ' + model.items[need.index].title + ', which it needs.', srcLine: item.srcLine});
      });
    }
  }
  return out;
}

export function roadmapFindings(model){
  const lead = roadmapVerdict(model);
  if(!lead) return [];
  /* the lead already names the worst column over its limit */
  const breaches = wipBreaches(model).filter(line => !model.horizons.some(h => lead.line.startsWith(h + ' is over its WIP limit') && line.startsWith(h + ' has ')));
  return [
    {code: 'verdict', message: lead.line},
    ...breakingAnswers(model).map(b => ({code: 'condition', message: b.line, line: b.srcLine + 1})),
    ...[missedFixedTier, fixedWaitTier, dependencyTier].map(tier => tier(model)).filter(Boolean).map(t => ({code: 'plan', message: t.line})),
    ...breaches.map(message => ({code: 'plan', message})),
    ...[aftermathTier, forkTier].map(tier => tier(model)).filter(Boolean).map(t => ({code: 'plan', message: t.line})),
  ];
}
