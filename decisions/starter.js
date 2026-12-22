import {outcomePreview} from './outcome.js';
import {markdownBlock} from '../assets/markdown-block.js';
import {calculationsIn,resolveCalculations} from '../volvelle/metric-decision.js';

// This is a one-time template for the normal Markdown workspace. Read it
// through the real grammar before opening it so syntax in an option name
// can't introduce a cost, change the tree or silently rename a choice.
export function previewDecision(input){
 const {question,option,alternative,currency,chance,win,loss,fixed}=input;
 const labels=[question,option,alternative];
 if(labels.some(s=>!s.trim()||/[\r\n]/.test(s)))throw Error('Enter a question and two option names.');
 if(option===alternative)throw Error('Give the options different names.');
 const money=['£','$','€'].includes(currency);
 if(!money&&!['minutes','hours','days','people','points'].includes(currency))throw Error('Choose an outcome unit.');
 const numbers=[chance,win,loss,fixed];
 if(numbers.some(s=>!s.trim()||!Number.isFinite(+s)||Math.abs(+s)>Number.MAX_SAFE_INTEGER/100||Number((+s).toFixed(2))!==+s))
  throw Error('Use amounts and percentages with up to two decimal places.');
 if(+chance<0||+chance>100)throw Error('Use a chance from 0 to 100%.');
 if(input.goal==='shared')return outcomePreview(input);
 const goal=input.goal==='min'?'min':money?'currency':'max';
 const evidence=markdownBlock('volvelle-metrics',`id: success
title: Chance of success (0 to 1)
Chance = ${Number((Number(chance)/100).toFixed(4))}`);
 const tree=markdownBlock('volvelle-decision',`title: ${question}
${goal}: ${currency}
Choose
  ${option}
    Outcome
      Success (p=${Number(chance)}% live [[#success]]): ${Number(win)}
      Otherwise (p=rest): ${Number(loss)}
  ${alternative}: ${Number(fixed)}`);
 // The first figure supplies the heading in Tools and leads the note.
 const text=tree+'\n\n'+evidence+'\n';
 const [entry,metric]=resolveCalculations(new Map([['Decision',calculationsIn(text)]]));
 const model=entry?.now?.model;
 if(metric?.error||!model||model.title!==question||model.root.children[0].label!==option||model.root.children[1].label!==alternative)
  throw Error('Use plain names without Markdown links, probability settings or payoff amounts.');
 return {text,choice:entry.now};
}

export function startDecision(input){return previewDecision(input).text}
