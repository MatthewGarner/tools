// A two-state, non-financial comparison is already representable by the
// independent boundary grammar. Keep the unit attached in every reader.
import {boundary,choice} from '../volvelle/diagrams/boundary.js';
import {markdownBlock} from '../assets/markdown-block.js';

export function outcomePreview({question,option,alternative,win,loss,fixed,chance,currency:unit}){
 if(![question,option,alternative].every(v=>v?.trim())||option===alternative)throw Error('Enter a question and two distinct option names.');
 if([chance,win,loss,fixed].some(v=>!String(v).trim()||!Number.isFinite(+v))||+chance<0||+chance>100)
  throw Error('Enter two amounts and a chance from 0 to 100%.');
 if(!/^[\p{L}]{1,24}$/u.test(unit))throw Error('Use a single word for the unit.');
 const lines=['chance: Success '+Number(chance)+'% | Otherwise',
  option+' = '+Number(win)+' | '+Number(loss),alternative+' = '+Number(fixed)];
 if(lines.some(line=>line.length>240)||[question,option,alternative].some(s=>/[\p{Cc}`]/u.test(s))||
    [option,alternative].some(s=>/^(?:\/\/|\w+:)/.test(s)||/[|=]/.test(s)))
   throw Error('Use short plain option names without settings or separators.');
 const model=boundary(lines.map((text,i)=>({text,n:i+3})),[{min:false,name:unit}]);
 const text=markdownBlock('volvelle-boundary',['title: '+question,'max: '+unit,...lines].join('\n'))+'\n';
 return {text,choice:{choice:choice(model.winners),options:model.rows.map(r=>({
  label:r.name,value:r.expected,best:model.winners.includes(r.name)
 }))}};
}
