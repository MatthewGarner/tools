import {parse} from '../../why/parse.js';
import {branches,childKind,reviseBranch,statuses} from './why-model.js';
import {el,action} from './review.js';
import {selection,choice} from './selection.js';
export {css} from './selection.js';

export const inline='Edit branches →';
const cap=s=>s[0].toUpperCase()+s.slice(1);
export const start=selection({
 name:'Opportunity tree',noun:'Branch',parse,
 empty:'Add an outcome in Edit source.',
 rows:source=>branches(source).map(n=>({...n,key:n.srcLine,title:(n.srcLine+1)+' · '+n.label})),
 initial:items=>items.find(n=>n.kind==='assumption')??items.find(n=>n.kind==='solution'),
 editing({selected:n,context,grid,actions,update,change}){
  const parents=n.kind==='assumption'&&n.readiness?n.path.slice(0,-1):n.path;
  if(parents.length)el(el(context,'p'),'span',parents.join(' › '));
  if(n.readiness)el(context,'p',n.readiness);
  const label=el(grid,'label',cap(n.kind));
  const input=el(label,'textarea');input.rows=1;input.value=n.label;
  const options=statuses[n.kind];
  const status=options&&choice(grid,'Status',options.map(s=>[s,cap(s)]),n.status);
  if(!status)label.className='wide';
  const child=childKind[n.kind];
  let add=false;
  const changed=()=>input.value!==n.label||!!status&&status.value!==n.status;
  const extra=child&&action(actions,'Add '+child,()=>{
   add=true;extra.hidden=true;
   label.firstChild.textContent='New '+child;
   label.className='wide';
   if(status)status.parentElement.hidden=true;
   input.value='';
   update.textContent='Add to draft';
   change();input.focus();
  });
  input.oninput=()=>{if(extra&&!add)extra.hidden=changed();change()};
  if(status)status.onchange=input.oninput;
  return {
   dirty:()=>add||changed(),
   revise:source=>reviseBranch(source,n.srcLine,{label:input.value,status:status?.value??null,add})
  };
 },
 summary:(before,after)=>{
  const broken=s=>branches(s).filter(n=>n.kind==='assumption'&&n.status==='broken').length;
  const a=broken(before),b=broken(after);
  if(a!==b)return 'Assumptions marked broken · '+a+' → '+b+'. Check the evidence before applying.';
 }
});
