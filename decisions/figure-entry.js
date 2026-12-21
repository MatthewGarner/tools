import {parse as parseTree} from '../tree/parse.js';
import {applies} from '../tree/edit-targets.js';
import {markdownBlock} from '../assets/markdown-block.js';
import {decimal} from '../volvelle/metrics.js';
import {calculationsIn,resolveCalculations} from '../volvelle/metric-decision.js';
import {receiveCopy} from '../assets/figure-entry-channel.js';
import {checkCopy,treeFields} from '../assets/decision-fields.js';

export const treeInputs=source=>treeFields(parseTree(source),source);

function treeNote({source,values,input,keepRanges}){
 const fields=treeInputs(source);
 const chosen=fields[input];
 if(!Number.isInteger(input)||!chosen?.linkable)throw Error('Choose the input you want to vary.');
 const lines=source.split(/\r?\n/),snapshot=[];
 const estimates=[];
 for(const [i,f] of fields.entries()){
  const range=f.fixed===null;
  if(!range&&i!==input)continue;
  const x=range?values?.[i]:f.lo;
  if(!Number.isFinite(x)||x<f.lo||x>f.hi)throw Error('Choose a value inside the range for '+f.name+'.');
  const id=i===input?'estimate':keepRanges&&range&&f.linkable?'range-'+(i+1):null;
  const link=id?' live [[#'+id+']]':'';
  // Do not round-trip a fixed probability through the percentage UI.
  // Its display precision is lower than the grammar's decimal precision.
  const literal=range?decimal(x)+(f.prob?'%':''):decimal(f.fixed);
  if(range)snapshot.push('- '+prose(f.name)+' · '+prose(f.raw)+' → '+prose(f.prob?literal:f.unit+literal));
  if(id){
   const amount=f.fixed??(f.prob?x/100:x);
   const title=f.name+(range?' · '+f.raw:'')+(f.prob?' (0 to 1)':'');
   const equation=(f.prob?'Chance':'Amount')+' = '+decimal(amount)+(f.prob?'':' '+f.unit);
   estimates.push({id,f,amount,block:markdownBlock('volvelle-metrics','id: '+id+'\ntitle: '+title+'\n'+equation)});
  }
  lines[f.line]=applies[f.prob?'prob':'value'](lines[f.line],f.raw,literal+link);
 }
 if(estimates.length>31)throw Error('Choose one live input and fix the remaining ranges.');
 estimates.sort((a,b)=>Number(b.id==='estimate')-Number(a.id==='estimate'));
 const text=[markdownBlock('volvelle-decision',lines.join('\n')),...estimates.map(e=>e.block)].join('\n\n')+'\n';
 const [decision,...metrics]=resolveCalculations(new Map([['Decision',calculationsIn(text)]]));
 for(const {id,f,amount} of estimates){
  const ref=decision?.refs?.find(r=>r.id===id);
  if(!ref||decision.unverified||ref.i!==f.line||ref.prob!==f.prob||ref.saved!==amount||ref.current!==amount||metrics.find(m=>m.model?.id===id)?.result?.value!==amount)
   throw Error(decision?.error||'This input could not be linked. Use a plain amount at the end of the line.');
 }
 const record=snapshot.length?'\n## Ranges in the original tree\n\nFixed snapshot of the values chosen when copying. Later changes leave this record unchanged.\n\n'+snapshot.join('\n')+'\n':'';
 return {kind:'tree',markdown:text+record};
}

// Quote Markdown punctuation so a branch or a selected map label cannot
// become an embed, a reference, or a new calculation in the note.
const prose=s=>s.replace(/[\\\x60*_\[\]!#|~&$^]/g,'\\$&').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function readFigure(data){
 checkCopy(data);
 if(data.kind==='tree')return treeNote(data);
 const {kind,title,items}=data;
 const context='## Assumptions to check\n\nFrom '+prose(title)+' · Judgements copied from the map.\n\n'+items.map(s=>'- [ ] '+prose(s)).join('\n')+'\n';
 return {kind,title,items,context};
}

export function receiveFigure(){
 return receiveCopy('figure-copy',readFigure);
}
