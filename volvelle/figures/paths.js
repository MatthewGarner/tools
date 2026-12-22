import {parse as paths,CONFIG_KEYS as pathKeys} from '../../paths/parse.js';
import {project} from '../../paths/project.js';
import {projectLearningCloseOut} from '../../paths/learning-closeout.js';
import {treeLayout} from '../../paths/layout-tree.js';
import {treeProjection} from '../../paths/tree.js';
import {renderTree,renderOutline} from '../../paths/render-tree.js';
import {overviewProjection,decisionImpactProjection} from '../../paths/overview.js';
import {renderOverview,renderOverviewNarrow} from '../../paths/render-overview.js';
import {renderConditions,renderConditionsNarrow} from '../../paths/render-conditions.js';
import {renderQuestionLens,renderQuestionLensNarrow} from '../../paths/render-question-lens.js';
import {learningAgendaProjection} from '../../paths/learning-agenda.js';
import {renderLearningAgenda,renderLearningAgendaNarrow} from '../../paths/render-learning-agenda.js';
import {renderPlans,renderPlansNarrow} from '../../paths/render-plans.js';
import {setQuestion,setSignal,setEnough,setLearn,setOwner,setAnswerBy,clearAnswerBy,applyOps,reviseDecision} from '../../paths/edit-targets.js';
import {chartColors} from '../../assets/accent.js';
import {ripple,rippleSvg} from '../ripple.js';
import {warnings,noteList} from './common.js';
import {verdict} from '../../paths/verdict.js';

function pathFigure(m,p,style,ctx){
 const width=ctx.width,narrow=ctx.compact||width<520;
 const c={...ctx,projection:p,today:p.today,colors:chartColors(m,ctx)};
 if(style==='plans')return (narrow?renderPlansNarrow:renderPlans)(p,c);
 if(style==='tree'){
   const topology=treeProjection(p);
   return narrow?renderOutline(topology,c):renderTree(topology,treeLayout(topology,c),c);
 }
 const ov=style==='agenda'?learningAgendaProjection(m,p):overviewProjection(p);
 const key=p.decisionByName[ctx.selectedKey]?.key||ov.initialSelection?.key;
 const impact=key?decisionImpactProjection(m,p,key):null;
 Object.assign(c,{impact,selectedKey:key,expandedGroups:ctx.expandedGroups||new Set()});
 if(style==='question')return (narrow||width<720?renderQuestionLensNarrow:renderQuestionLens)(ov,c);
 if(style==='conditions')return (narrow||width<720?renderConditionsNarrow:renderConditions)(ov,c);
 if(style==='agenda')return (narrow?renderLearningAgendaNarrow:renderLearningAgenda)(ov,c);
 return narrow?renderOverviewNarrow(ov,c):renderOverview(ov,{...c,fit:ctx.article});
}

const setters={question:setQuestion,signal:setSignal,enough:setEnough,learn:setLearn,owner:setOwner,answerBy:setAnswerBy};
export const questions={question:'Question',signal:'Signal',enough:'Decision threshold',learn:'How to learn',owner:'Owner',answerBy:'Answer by · YYYY-MM-DD'};

export default {
 settings:pathKeys,
 decisionFields:['question','signal','reading','learn','enough','owner','answer-by','when','assume'],
 inspect(f,asOf){
  const m=paths(f.source),p=project(m,asOf);
  const style=m.style||'grid';
  const view=style==='overview'?'brief':style==='dependencies'?'question':style;
  const notes=warnings(p.warnings||m.warnings);
  for(const d of p.decisions)for(const w of projectLearningCloseOut(d,p.today)?.warnings||[])notes.push(w.message);
  return {m,p,view,warnings:notes};
 },
 notes:({m,p,view})=>noteList([{code:view==='ripple'?'plan':'verdict',message:verdict({...p,verdict:m.verdict})?.line}]),
 // The projection repeats the settings it was made from. Follow the model.
 render:(f,c,{m,p,view})=>pathFigure(m,{...p,verdict:m.verdict,title:m.title},view,c),
 ripple:({m,p},day,ctx)=>rippleSvg(ripple({m,p,day}),ctx),
 editDecision(f,name,field,value){
  const decision=paths(f.source).decisionByName[name];
  if(!decision)throw Error('Unknown decision “'+name+'”.');
  return reviseDecision(f.source,decision,{[field]:value});
 },
 revise(f,m,i,field,value){
  const set=field==='answerBy'&&!value?clearAnswerBy:setters[field];
  const ops=set(f.source,m.decisions[i].srcLine,value);
  if(!ops)throw Error('Check the value in Source. The original was kept.');
  return applyOps(f.source,ops);
 }
};
