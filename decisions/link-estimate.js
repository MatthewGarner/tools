// Turn one number of an ordinary tree into an estimate the tree follows. The
// tree becomes a Markdown document, in place. Every other number stays as written.
import {treeFields} from '../assets/decision-fields.js';
import {markdownBlock} from '../assets/markdown-block.js';
import {applies} from '../tree/edit-targets.js';
import {parse} from '../tree/parse.js';
import {decimal} from '../volvelle/metrics.js';
import {dialog} from './local-note-panel.js';
import {readDocument,wrapTree} from './tree-document.js';
import {styles} from './tree-panel.js';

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
  const {fixed,lo,hi,raw,unit}=fields[pick.value],range=fixed===null;
  get('.value').hidden=!range;value.required=value.disabled=false;
  value.disabled=!range;value.required=range;
  get('.value span').textContent='Start from ('+unit+')';
  value.min=lo;value.max=hi;value.value=range?Number(((lo+hi)/2).toPrecision(15)):'';
  get('.range').textContent=range?'An estimate holds one value. Its title keeps the range '+raw+'. Every other range in the tree stays.':'The tree keeps its answer until you change the estimate.';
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
