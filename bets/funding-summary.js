import {CONDITIONS,NSIM_TEXT,lossText} from './format.js';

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
export const list=set=>set.size?set.selected.map(r=>r.label).join(', '):'no bets';

export const rules='Maximise expected net return from whole bets. Multiply mean success probability by mean gross payoff, then subtract the fixed stake once. Unspent budget earns zero. Ties favour lower spend, fewer bets, then source order.';
export const ranges='Odds use a normal distribution limited to 0–100%. Positive payoff ranges use a log-normal distribution. A range starting at zero uses a normal distribution floored at zero. Each range gives the central 90% before limits. The board shows median estimates, which can differ from these means.';
export const stress=NSIM_TEXT+' runs per set. "'+CONDITIONS.independent.label+'" uses a separate draw for each bet. "'+CONDITIONS.shared.label+'" uses one draw for all of them, while odds and payoff ranges still vary separately. This is a stress test. It does not change the ranking.';
export const constraints='A prerequisite commits both stakes. It never makes one success depend on another. Groups and kill criteria carry no weight.';

export function explain(result,unit){
  const {count,choice:best=result.best,alternative:next=result.next,low,rows,gap,custom}=result;
  const lead=best.size?(rows.length===1?'Fund the bet':'Fund '+best.size+' of '+rows.length+' bets'):'Keep the budget';
  const why=custom?'Your choice keeps the original rules.':!best.size?(count===1?'No non-empty set fits these rules.':'No affordable set has a positive expected return.'):
    best.net<0?'The rules force an expected loss.':best.net===0?'This set breaks even in expectation.':'';
  const alternative=!next?'No other set meets these rules.':
    (custom?'Model recommendation · ':'Next best · ')+list(next)+'. Stake '+withUnit(stakeText(next.stake),unit)+', net '+withUnit(netText(next.net),unit)+
    (gap?' ('+withUnit(netText(gap).slice(1),unit)+(custom?' more).':' less).'):'. The returns tie.');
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
