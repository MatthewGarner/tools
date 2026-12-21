import {styledProjection} from './block-style.js';
import {markdownBlock} from '../assets/markdown-block.js';
import {fixedChoice,valueOfInformation} from '../tree/information.js';

// These two optional instructions belong to a linked decision, never the
// standalone tree. Leave their lines empty so branch offsets survive repair.
export function instructions(source){
 const plans=new Map();
 let test;
 const tree=source.replace(/\r\n?/g,'\n').split('\n').map((line,i)=>{
  const head=/^(plan|test):\s*(.*)$/.exec(line);
  if(!head)return line;
  const bad=message=>{throw Error('Line '+(i+1)+' · '+message)};
  const parts=head[2].split('|').map(s=>s.trim());
  if(head[1]==='test'){
   if(test)bad('Give this decision just one test.');
   if(parts.length!==3||!parts.slice(0,2).every(x=>/^\d+(?:\.\d+)?%$/.test(x)&&Number(x.slice(0,-1))<=100)||
    !/^\d+(?:\.\d+)?$/.test(parts[2])||!Number.isFinite(+parts[2]))
    bad('Give the chance of a correct report in each state, then the cost. Try “test: 80% | 80% | 2000”.');
   const [accuracy,secondAccuracy]=parts.slice(0,2).map(x=>Number(x.slice(0,-1))/100);
   test={accuracy,secondAccuracy,cost:+parts[2]};
  }else{
   const [option,...steps]=parts;
   if(!option||steps.length!==3||steps.some(s=>!s||/[\[\]]|\s(?:--|->)\s/.test(s)))
    bad('Give the option and three plain steps for Now, Next and Later, separated by |. Leave out brackets, notes and links.');
   if(plans.has(option))bad('Only one plan per option.');
   plans.set(option,steps);
  }
  return '';
 }).join('\n');
 return {tree,plans,test};
}

export function analyseDecision({plans,test},now,unverified){
 if(plans.size&&(plans.size!==now.options.length||now.options.some(o=>!plans.has(o.label))))
  throw Error('Give every option a plan using its exact name, or remove all plan lines.');
 if(test&&now.model.min)throw Error('Test fees require a maximised benefit. Use hours saved instead of hours spent.');
 const choice=test&&fixedChoice(now.model);
 // No active plan under a tie. No recommendations from a stale fallback.
 if(unverified)return {};
 const plan=now.winners.length===1?plans.get(now.choice):undefined;
 const experiment=choice&&{...choice,...test,...valueOfInformation(choice,test)};
 return {plan,experiment};
}

export function standalonePlan({plan,now,unverified,source}){
 if(!plan||unverified)throw Error('A roadmap needs a verified decision with one leading option and a plan.');
 const rows=plan.map((step,i)=>['NOW','NEXT','LATER'][i]+'\nWork: '+step);
 const text='title: '+now.choice+'\nhorizons: Now, Next, Later\n\n'+rows.join('\n\n');
 return markdownBlock('volvelle-roadmap',styledProjection(source,text));
}
