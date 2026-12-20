import {active,impliedOrder,loops,settledness} from './engine.js';

export function rankingBrief(state){
  const {items,duels}=state, n=items.length;
  const groups=loops(n,duels), evidence=settledness(n,duels), played=active(duels).length;
  const order=impliedOrder(n,duels);
  const choices=played?order.map(({idx,rank,score},pos)=>{
    const tie=order.some(other=>other.idx!==idx&&other.score===score);
    const support=tie?'':evidence[pos]==='settled'?' Direct comparisons support adjacent positions.':' Adjacent positions remain unresolved.';
    const loop=groups.some(g=>g.members.includes(idx))?' This option is in a loop.':
      groups.length?' Other options form a loop.':'';
    return {label:items[idx],detail:'Provisional rank '+rank+' of '+n+(tie?' (tied score)':'')+'. Wins minus losses '+score+'.'+support+loop,
      qualification:'A priority judgement from '+played+' pairwise comparison'+(played===1?'':'s')+'. A separate decision is still needed.'};
  }):[];
  return {method:'Pairwise ranking',picker:'Contender',choices,
    guidance:'Take one rank. Other names, criteria and voting history stay here.'};
}
