import {views} from '../notation.js';
import {parse as parseBets} from '../../bets/parse.js';
import {createSimMemo} from '../../bets/sim-memo.js';
import {renderBoard} from '../../bets/render.js';
import {renderQuadrant} from '../../bets/render-quadrant.js';
import {warningText,signNote} from '../../bets/format.js';
import {betsArticle,concentrationReading} from '../bets-article.js';
import {appearance,intent,headerSettings,noteList} from './common.js';
import {comparisonSafety,betsDiff,betsDiffView} from '../../bets/diff.js';

const simulations=createSimMemo();
const betsKeys=[...appearance,'unit','verdict'];
const bets={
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
 notes:({m,p,view})=>noteList([{code:view==='board'?'verdict':'risk',message:concentrationReading(m,p).line},
  {code:'risk',message:signNote(p.portfolio)||''},
  ...m.groups.flatMap(g=>g.bets).flatMap(b=>(p.bets.get(b.srcLine)?.audits||[]).map(a=>({code:'risk',message:b.name+' · '+a[0]+a.slice(1).toLowerCase().replace('p50','P50')+'.',line:b.srcLine+1})))]),
 render(f,ctx,{m,p,view}=bets.inspect(f)){
  if(!p.bets.size)throw Error('Add a group and indent a bet beneath it.');
  if(ctx.article&&!ctx.diff&&view==='board')return betsArticle(m,p,ctx);
  return (view==='quadrant'?renderQuadrant:renderBoard)(m,p,{...ctx,compare:ctx.diff,edit:false,intent:intent(ctx)});
 }
};
export default bets;
