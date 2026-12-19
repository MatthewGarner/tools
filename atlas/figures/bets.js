import {views} from '../notation.js';
import {parse as parseBets} from '../../bets/parse.js';
import {createSimMemo} from '../../bets/sim-memo.js';
import {renderBoard} from '../../bets/render.js';
import {renderQuadrant} from '../../bets/render-quadrant.js';
import {warningText} from '../../bets/format.js';
import {appearance,intent,headerSettings} from './common.js';
import {comparisonSafety,betsDiff,betsDiffView} from '../../bets/diff.js';

const simulations=createSimMemo();
const betsKeys=[...appearance,'unit'];
const bets={
 toolName:'Bets',label:'Allocate',name:'Portfolio bets',
 question:'How much could we lose if the bets fail together?',
 body:'Several experiments rely on readers returning after a break. If the same readers ignore every prompt, the bets could fail together. Compare that risk with the independent estimate before setting a budget.',
 caption:'Each stake buys a separate experiment. Payoffs are conditional on success and expressed in thousands of pounds.',
 guide:'Indent each bet under a group. Give it a stake, odds and payoff, then indent a kill condition beneath it.',
 source:`title: Retention experiments
unit: £k
Reading together
  Private circles: stake 12, odds 40-55%, payoff 28-48
    kill: Week-four lift below five points
  Buddy reminders: stake 5, odds 30-45%, payoff 10-16
    kill: Two unwanted reminders per 100
Reading alone
  Chapter recaps: stake 8, odds 50-70%, payoff 14-24
    kill: No increase in chapters finished`,
 settings:betsKeys,setting:headerSettings(betsKeys,true),views:views.bets,
 safety:comparisonSafety,
 comparisonWarning:current=>current.view!=='board'?'Switch to Board to see a comparison.':null,
 diff:({m:before,p},{m},label)=>({...betsDiffView(betsDiff(before,m),label),prevSim:p,previousUnit:before.unit}),
 inspect(f){
  const m=parseBets(f.source),p=simulations.get(m),warnings=m.warnings.map(warningText);
  if(!p.bets.size)warnings.push('Add a group and indent a bet beneath it.');
  return {m,p,view:f.view==='quadrant'?'quadrant':'board',warnings};
 },
 setView(f,view){return {...f,view};},
 render(f,ctx,{m,p,view}=bets.inspect(f)){
  if(!p.bets.size)throw Error('Add a group and indent a bet beneath it.');
  return (view==='quadrant'?renderQuadrant:renderBoard)(m,p,{...ctx,compare:ctx.diff,edit:false,intent:intent(ctx)});
 }
};
export default bets;
