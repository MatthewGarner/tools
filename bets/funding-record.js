import {markdownBlock} from '../assets/markdown-block.js';
import {CONDITIONS,mdEscape} from './format.js';
import {fundedModel,selectFunding} from './funding.js';

import {list,withUnit,stakeText,netText,explain,rules,stress,constraints,ranges} from './funding-summary.js';
export * from './funding-summary.js';

// Only the chosen subset is a live figure. Plain code preserves the complete
// board, including comments, without silently running a second portfolio.
export function selectedSource(model,set){
  const lines=['title: Funded bets'+(model.title?' · '+model.title:'')];
  for(const key of ['unit','palette','accent','paper','ink'])if(model[key])lines.push(key+': '+model[key]);
  const {groups}=fundedModel(set);
  // "Region: North" is a heading only after an ordinary heading. Keep that
  // original first heading (without its unfunded rows) when it is needed.
  if(/^[A-Za-z][\w-]*\s*:/.test(groups[0]?.name))lines.push('',model.groups[0].name);
  for(const group of groups){
    lines.push('',group.name);
    for(const b of group.bets){
      lines.push('  '+b.name+': stake '+b.authored.stake+', odds '+b.authored.odds+'%, payoff '+b.authored.payoff);
      if(b.kill)lines.push('    kill: '+b.kill.text+(b.kill.by?' by '+b.kill.by:''));
    }
  }
  return lines.join('\n');
}

// Keep the worked example and note importer out of the board's lazy comparison.
// Refer to rows by number, verify by name and group. Moving or replacing
// a bet must never silently give it someone else's commitments.
function fundingInputs(model,{budget,rows}){
  return ['Funding trial','Unit = '+JSON.stringify(model.unit),'Budget = '+budget,
    ...rows.map(r=>(r.i+1)+'. '+JSON.stringify([r.group,r.bet.name])+' '+r.policy+
      (r.rangedStake?' stake '+r.stake:'')+
      (r.direct.length?' needs '+r.direct.map(n=>n+1).join(','):''))
  ].join('\n');
}

// Keep the decision separate from the two trial blocks. The terms below
// detect changed estimates even when they leave the winning set unchanged.
export function decisionBlock(result,unit){
  const ids=plan=>JSON.stringify(plan.selected.map(r=>r.i+1));
  return ['Funding decision','Chosen = '+ids(result.choice),'Recommended = '+ids(result.best),
    'Terms = '+JSON.stringify([unit,result.budget]),
    ...result.rows.map(r=>(r.i+1)+'. '+JSON.stringify([r.group,r.bet.name,r.stake,r.bet.odds,r.bet.payoff,r.policy,r.direct.map(i=>i+1)]))].join('\n');
}

export function fundingRecord({model,source,result,risk,reason,mask}){
  result=selectFunding(result,mask);
  const {rows,choice:best,alternative:next,budget,count,custom}=result;
  const unit=model.unit||'units', u=mdEscape(unit);
  const {lead,why,alternative,check}=explain(result,unit);
  const lines=['# Funding choice · '+mdEscape(model.title||'Bets'),'',lead+'. Stake '+withUnit(stakeText(best.stake),u)+' of '+
    withUnit(stakeText(budget),u)+'. Expected net '+withUnit(netText(best.net),u)+'. '+withUnit(stakeText(best.left),u)+' unspent.'];
  if(why)lines.push('',why);
  if(reason?.trim())lines.push('','My reasoning · '+mdEscape(reason.trim()));
  if(best.size)lines.push('','## Chosen set','','Funded · '+mdEscape(list(best))+'.',
    '',markdownBlock('volvelle bets',selectedSource(model,best)));
  lines.push('','## Comparison','',count.toLocaleString('en-GB')+' feasible '+(count===1?'set':'sets')+'. '+mdEscape(alternative));
  if(!custom)lines.push('','The chosen set matches the model recommendation.');
  if(check)lines.push('',mdEscape(check));
  if(risk){
    for(const [i,set] of [best,next].entries())if(set)
      lines.push('',(i?(custom?'Model recommendation':'Next best'):'Chosen set')+' loss risk · '+CONDITIONS.independent.label+' '+risk[i].independent+' · '+CONDITIONS.shared.label+' '+risk[i].shared+'.');
    lines.push('',stress);
  }else lines.push('','Loss simulations unavailable.');
  lines.push('','## Funding rules','',rules,'',constraints,'',
    '| Bet | Instruction | Needs | Firm stake ('+u+') | Expected net ('+u+') |',
    '| --- | --- | --- | ---: | ---: |');
  for(const r of rows){
    const policy={must:'Required',out:'Excluded',open:'Optional'}[r.policy];
    const links=r.direct.map(i=>rows[i].label).join(', ')||'—';
    lines.push('| '+[r.label,policy,links,stakeText(r.stake),netText(r.net)].map(mdEscape).join(' | ')+' |');
  }
  lines.push('',ranges,'','## Recorded choice','',
    'Chosen and recommended numbers refer to rows in the original board. Review checks the recorded terms. Recalculate uses only the two original input blocks.',
    '',markdownBlock('text',decisionBlock(result,unit)),'','## Original inputs','',
    'This is a snapshot. Editing the figure leaves the funding rules and comparison above unchanged.',
    'Paste these two blocks into Worked decisions → Reopen a funding note to recalculate. Numbers after “needs” refer to bet positions. Open means optional, must means required and out means excluded.',
    '',markdownBlock(best.size?'text':'volvelle bets',source),'',markdownBlock('text',fundingInputs(model,result)),'');
  return lines.join('\n');
}
