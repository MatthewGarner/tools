import {parse} from './model.js';
import {choice,replaceChance} from './boundary.js';

const model=source=>parse('volvelle-boundary',source);
export function reviewBoundary(before,after){
 let original;
 try{original=model(before)}catch{return 'Repairs the decision boundary.'}
 const next=model(after);
 const summary=m=>choice(m.winners)+' at '+m.probability.label+' for '+m.first;
 return 'Current choice · '+summary(original)+'. Proposed choice · '+summary(next)+'.';
}

// Moving the slider is a local preview. The host keeps the source, history
// and copy locked until Keep chance or Discard trial resolves the preview.
export function boundaryPanel(host,{read,commit,lock,preview}){
 function el(parent,name,text){
  const node=host.ownerDocument.createElement(name);
  if(text)node.textContent=text;
  parent.append(node);
  return node;
 }
 function action(parent,label,fn){
  const b=el(parent,'button',label);b.type='button';b.onclick=fn;
  return b;
 }
 const section=el(host,'fieldset');section.className='boundary-trial';
 el(section,'legend','Try a different chance');
 const track=el(section,'label'),name=el(track,'span');
 const amount=el(track,'b');
 const range=el(track,'input');range.type='range';range.min='0';range.max='100';range.step='any';
 const jumps=el(section,'div');
 const result=el(section,'p');result.setAttribute('role','status');
 const actions=el(section,'div');
 let original,trial,proposed;
 function show(m){
  amount.textContent=m.probability.exact.length>15?m.probability.short:m.probability.label;
  const winner=m.rows.find(row=>m.winners.includes(row.name));
  const text=choice(m.winners)+' · Expected '+m.unit+' '+winner.expectedText;
  const position=m.probability.chance*100;
  if(range.valueAsNumber!==position)range.value=position;
  range.setAttribute('aria-valuetext',m.probability.label+' · '+text);
  result.textContent=(trial?'Local trial · ':'')+text;
  section.toggleAttribute('data-preview',Boolean(trial));
  actions.hidden=!trial;
 }
 function sync(){
  proposed=trial=null;
  try{original=model(read())}catch{section.hidden=true;return}
  section.hidden=false;
  name.textContent='Chance of '+original.first;
  range.setAttribute('aria-label',name.textContent);
  jumps.replaceChildren();
  for(const [i,point] of original.switches.entries()){
   const label=point.exact.length>15?'T'+(i+1)+' ('+point.short+')':point.exact;
   action(jumps,'Try tie at '+label,()=>change(point.exact));
  }
  show(original);
 }
 function change(token){
  try{
   const source=replaceChance(read(),token),next=model(source);
   trial=next.probability.fraction===original.probability.fraction?null:next;
   proposed=trial?source:null;
   const current=trial||original;
   show(current);preview(current);lock();
  }catch(e){result.textContent=e.message}
 }
 function cancel(){
  if(!trial)return;
  sync();preview(original);lock();
 }
 action(actions,'Keep chance',()=>{
  trial=null;
  commit({source:proposed});
  range.focus({preventScroll:true});
 });
 action(actions,'Discard trial',()=>{cancel();range.focus({preventScroll:true})});
 // A snapped tie can sit between steps. Keep its true thumb position,
 // and let arrows move to either neighbouring whole percentage.
 range.oninput=()=>change(Math.round(range.valueAsNumber)+'%');
 range.onkeydown=e=>{
  const here=Number(range.valueAsNumber.toFixed(12));
  const next={Home:0,End:100,ArrowLeft:Math.ceil(here)-1,ArrowDown:Math.ceil(here)-1,
   ArrowRight:Math.floor(here)+1,ArrowUp:Math.floor(here)+1}[e.key];
  if(typeof next==='number'){
   e.preventDefault();
   change(Math.max(0,Math.min(100,next))+'%');
  }
 };
 section.onkeydown=e=>{
  if(e.key==='Escape'&&trial){e.preventDefault();cancel();range.focus({preventScroll:true})}
 };
 return {
  sync,cancel,dirty:()=>Boolean(trial),lock:disabled=>{section.disabled=disabled},
  resume(){if(trial)preview(trial);else sync()}
 };
}
