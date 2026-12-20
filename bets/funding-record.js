import {markdownBlock} from '../assets/markdown-block.js';
import {NSIM_TEXT,mdEscape,lossText} from './format.js';
import {fundedModel} from './funding.js';

const stakeFormat=new Intl.NumberFormat('en-GB',{maximumFractionDigits:6});
const netFormat=new Intl.NumberFormat('en-GB',{maximumFractionDigits:2});
export const stakeText=x=>stakeFormat.format(x);
export const netText=x=>(x<0?'−':x>0?'+':'')+
  (x&&Math.abs(x)<.01?Number(Math.abs(x).toPrecision(3)):netFormat.format(Math.abs(x)));
export function withUnit(text,unit){
  if(!/^[£$€][kKmMbB]?$/.test(unit))return text+' '+unit;
  const sign=/^[+−]/.test(text)?text[0]:'';
  return sign+unit[0]+text.slice(sign.length)+unit.slice(1);
}
const list=set=>set.size?set.selected.map(r=>r.label).join(', '):'no bets';

export const rules='Maximise expected net return from whole bets. Multiply mean success probability by mean gross payoff, then subtract the fixed stake once. Unspent budget earns zero. Ties favour lower spend, fewer bets, then source order.';
export const ranges='Odds use a normal distribution limited to 0–100%. Positive payoff ranges use a log-normal distribution. A range starting at zero uses a normal distribution floored at zero. Each range gives the central 90% before limits. The board shows median estimates, which can differ from these means.';
export const stress=NSIM_TEXT+' runs per set. Independent wins use separate draws. Shared wins use one draw for all bets, while odds and payoff ranges still vary independently. This tests co-movement. It does not change the ranking.';
export const constraints='A prerequisite commits both stakes. It never makes one success depend on another. Groups and kill criteria carry no weight.';

export function explain({count,best,next,low,rows,gap},unit){
  const lead=best.size?(rows.length===1?'Fund the bet':'Fund '+best.size+' of '+rows.length+' bets'):'Keep the budget';
  const why=!best.size?(count===1?'No non-empty set fits these rules.':'No affordable set has a positive expected return.'):
    best.net<0?'The rules force an expected loss.':best.net===0?'This set breaks even in expectation.':'';
  const alternative=!next?'No other set meets these rules.':
    'Next best · '+list(next)+'. Stake '+withUnit(stakeText(next.stake),unit)+', net '+withUnit(netText(next.net),unit)+
    (gap?' ('+withUnit(netText(gap).slice(1),unit)+' less).':'. The returns tie.');
  const check=rows.some(r=>r.uncertain)?
    'With odds and payoffs at their low ends, the chosen set nets '+withUnit(netText(best.low),unit)+'. '+
      (best.mask===low.mask?'The same set still wins.':low.low===best.low?'The chosen set now ties with '+list(low)+'.':
        'That scenario favours '+list(low)+' at '+withUnit(netText(low.low),unit)+'.'):'';
  return {lead,why,alternative,check};
}

export function riskReading(sim){
  if(!sim.scoreableCount)return {independent:'0%',shared:'0%'};
  return {independent:lossText(sim.scenarios.independent),shared:lossText(sim.scenarios.shared)};
}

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

export function fundingRecord({model,source,result,risk,reason}){
  const {rows,best,next,budget,count}=result;
  const unit=model.unit||'units', u=mdEscape(unit);
  const {lead,why,alternative,check}=explain(result,unit);
  const lines=['# Funding choice · '+mdEscape(model.title||'Bets'),'',lead+'. Stake '+withUnit(stakeText(best.stake),u)+' of '+
    withUnit(stakeText(budget),u)+'. Expected net '+withUnit(netText(best.net),u)+'. '+withUnit(stakeText(best.left),u)+' unspent.'];
  if(why)lines.push('',why);
  if(reason?.trim())lines.push('','My reasoning · '+mdEscape(reason.trim()));
  if(best.size)lines.push('','## Chosen set','','Funded · '+mdEscape(list(best))+'.',
    '',markdownBlock('volvelle bets',selectedSource(model,best)));
  lines.push('','## Comparison','',count.toLocaleString('en-GB')+' feasible '+(count===1?'set':'sets')+'. '+mdEscape(alternative));
  if(check)lines.push('',mdEscape(check));
  if(risk){
    for(const [i,set] of [best,next].entries())if(set)
      lines.push('',(i?'Next best':'Chosen set')+' loss risk · '+risk[i].independent+' independent, '+risk[i].shared+' shared.');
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
  lines.push('',ranges,'','## Original inputs','',
    'This is a snapshot. Editing the figure leaves the funding rules and comparison above unchanged.',
    'Paste these two blocks into Worked decisions → Reopen a funding note to recalculate. Numbers after “needs” refer to bet positions. Open means optional, must means required and out means excluded.',
    '',markdownBlock(best.size?'text':'volvelle bets',source),'',markdownBlock('text',fundingInputs(model,result)),'');
  return lines.join('\n');
}
