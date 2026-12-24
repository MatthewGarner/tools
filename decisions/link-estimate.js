// Turn one number of an ordinary tree into an estimate the tree follows. The
// tree becomes a Markdown document, in place. Every other number stays as written.
import {markdownBlock} from '../assets/markdown-block.js';
import {applies} from '../tree/edit-targets.js';
import {parse} from '../tree/parse.js';
import {rangeMean,probabilityMean} from '../tree/engine.js';
import {decimal} from '../volvelle/metrics.js';
import {readDocument,wrapTree} from './tree-document.js';

// The numbers a tree holds. A chance can follow an estimate only where one other
// outcome takes the rest.
export function treeFields(model,source){
 if(/^(?:plan|test):/m.test(source))throw Error('Rename branches beginning with “plan:” or “test:” before linking. These are instructions in a linked decision.');
 const {root,currency,warnings}=model;
 if(warnings.length)throw Error('Check the tree before you link a number. '+warnings[0]);
 if(root?.kind!=='decision'||root.children.length<2)throw Error('Start with a decision between at least two options.');
 const fields=[];
 function visit(node,parent){
  const line=node.srcLine;
  for(const prob of [true,false]){
   const r=prob?node.p:node.value;
   if(!r||r==='rest'||node.implicit)continue;
   const linkable=!prob||parent?.kind==='chance'&&parent.children.length===2&&parent.children.some(c=>c.p==='rest');
   const scale=n=>prob?Number((n*100).toPrecision(15)):n;
   const lo=scale(r.lo),hi=scale(r.hi);
   const name=(prob?'Chance':'Amount')+' · '+node.label;
   fields.push({line,prob,lo,hi,fixed:r.lo===r.hi?r.lo:null,name,linkable,unit:prob?'%':currency,raw:prob?node.pRaw:node.valueRaw});
  }
  node.children.forEach(child=>visit(child,node));
 }
 visit(root);
 if(!fields.some(f=>f.linkable))throw Error('Give an option an amount or a chance with one remaining outcome.');
 return fields;
}

// Where a range starts as one value: its average, which is what the tree compares. The middle of 10 to 1,000 is 505
// but its average is 266, so starting from the middle could change the recommendation.
export const startValue=f=>f.fixed!==null?f.fixed:
 Number((f.prob?probabilityMean({lo:f.lo/100,hi:f.hi/100})*100:rangeMean(f)).toPrecision(6));

export const linkable=source=>treeFields(parse(source),source).filter(f=>f.linkable);

export function withEstimate(source,field,value){
 const range=field.fixed===null,x=range?value:field.lo;
 if(!Number.isFinite(x)||x<field.lo||x>field.hi)throw Error('Choose a value from '+field.lo+' to '+field.hi+'.');
 // Do not round-trip a fixed probability through the percentage in the form.
 // Its display precision is lower than the grammar's decimal precision.
 const amount=range?(field.prob?x/100:x):field.fixed;
 const literal=range?decimal(x)+(field.prob?'%':''):decimal(field.fixed);
 const rows=source.split(/\r?\n/);
 rows[field.line]=applies[field.prob?'prob':'value'](rows[field.line],field.raw,literal+' live [[#estimate]]');
 const metric='id: estimate\ntitle: '+field.name+(range?' · '+field.raw:'')+(field.prob?' (0 to 1)':'')+'\n'+
  (field.prob?'Chance':'Amount')+' = '+decimal(amount)+(field.prob?'':' '+field.unit);
 const text=wrapTree(rows.join('\n'))+'\n'+markdownBlock('volvelle-metrics',metric)+'\n';
 const {entry}=readDocument(text),ref=entry?.refs?.find(r=>r.id==='estimate');
 if(!ref||entry.unverified||ref.i!==field.line||ref.prob!==field.prob||ref.current!==amount)
  throw Error(entry?.error||'This number could not be linked. Put a plain amount at the end of the line.');
 return text;
}

export async function linkEstimate({source,current,commit,say}){
 // A plan, a test or a link already written by hand only needs its document.
 if(/^(?:plan|test):|\[\[[^\]\n]*#/m.test(source))return commit(wrapTree(source));
 let fields;
 try{fields=linkable(source)}catch(error){return say(error.message)}
 const [{dialog},{styles}]=await Promise.all([import('./local-note-panel.js'),import('./tree-panel.js')]);
 await styles();
 const {el,get,warn,cancel}=dialog('Link an estimate',`<form class="structure-editor" autocomplete="off">
  <p>Keep one number as an estimate of its own. Work it out from other numbers, follow it live or pin it.</p>
  <label>Which number?<select name="field"></select></label>
  <label class="value"><span></span><input type="number" step="any" inputmode="decimal" name="value"></label>
  <p class="range"></p>
  <button type="submit" class="main-action">Link this number</button></form>`);
 const form=get('form'),pick=form.elements.field,value=form.elements.value;
 fields.forEach((f,i)=>pick.add(new Option(f.name+' · '+f.raw+' · line '+(f.line+1),i)));
 const first=fields.findIndex(f=>f.prob);
 if(first!==-1)pick.value=String(first);
 function show(){
  const field=fields[pick.value],{fixed,lo,hi,raw,unit}=field,range=fixed===null;
  get('.value').hidden=!range;value.required=value.disabled=false;
  value.disabled=!range;value.required=range;
  get('.value span').textContent='Start from ('+unit+')';
  value.min=lo;value.max=hi;value.value=range?startValue(field):'';
  get('.range').textContent=range?'An estimate holds one value. It starts at the average of '+raw+', which the tree compares, and its title keeps the range. Every other range in the tree stays.':'The tree keeps its answer until you change the estimate.';
 }
 pick.onchange=show;show();
 form.onsubmit=event=>{
  event.preventDefault();
  if(!current())return warn('The source changed. Close this and try again.');
  try{
   const text=withEstimate(source,fields[pick.value],value.valueAsNumber);
   cancel();commit(text);
  }catch(error){warn(error.message)}
 };
 el.showModal();
}
