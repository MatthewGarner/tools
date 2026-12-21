// Loaded when a reader selects a numeric input. Keep draft values and
// dependencies in this one host. A review is valid for one literal only.
import {decimal,moneyPerPerson} from './metrics.js';
import {markdownBlock} from '../assets/markdown-block.js';
import {previewInput,trialMarkdown} from './input-review.js';

const styles=`
.rehearse{border-block:1px solid var(--rule);padding:14px 0;margin:8px 0 16px;font:400 15px/1.45 var(--calculation-body,'DM Sans',system-ui,sans-serif)}
.rehearse label{display:block;font-weight:600}
.rehearse input{appearance:none;width:100%;min-height:44px;font:inherit;font-family:var(--calculation-number);font-size:16px;color:inherit;background:transparent;box-sizing:border-box;border:1px solid currentColor;border-radius:3px;margin:8px 0 0;padding:8px}
.rehearse input:focus-visible{outline-offset:2px;outline:2px solid var(--accent)}
.rehearse pre{font:400 14px/1.55 ui-monospace,monospace;white-space:pre-wrap;overflow-wrap:anywhere;margin:0}
.rehearse .change{border-left:3px solid var(--accent);padding:7px 10px;background:var(--tint);margin:10px 0}
.rehearse .effect{border-top:1px solid var(--rule);padding:10px 0}
.rehearse .buttons,.rehearse .actions{display:flex;flex-wrap:wrap;align-items:center;gap:0 16px}
.rehearse .actions p{flex-basis:100%}
.rehearse .actions p:empty{display:none}
.rehearse .actions:empty{display:none}
.rehearse .actions{margin-top:10px}
.rehearse .actions .action{padding:0 12px;background:var(--text-normal,var(--ink,CanvasText));color:var(--background-primary,var(--paper,Canvas));text-decoration:none;border-radius:3px}
.rehearse .actions .action:hover{text-decoration:underline}
.rehearse .reviewed:focus-visible{outline:2px solid currentColor;outline-offset:5px}
.rehearse .reviewed{margin:14px 0 12px}
.rehearse .buttons .cancel{margin-left:auto}
.rehearse .actions .cancel{margin-left:0}
.rehearse .actions .cancel:disabled{opacity:.6}
.rehearse .effect p:first-of-type{font-weight:600}
.rehearse .action{font-weight:700}
.rehearse [role=alert]:not(:empty){font-weight:600;padding-block:8px}
.rehearse [hidden]{display:none}
.rehearse p{margin:4px 0}
.rehearse small{display:block}
`;
const number=n=>n.toLocaleString('en-GB',{maximumSignificantDigits:9});
const amount=(n,unit)=>moneyPerPerson(n,unit,number)??(/^[£$€]$/.test(unit)?(n<0?'−':'')+unit+number(Math.abs(n)):
 number(n)+(unit==='1'?'':' '+(unit==='person'&&n!==1?'people':unit)));
const result=r=>r.issue?'Unverified · '+r.issue:(r.choice?r.choice+' · ':'')+amount(r.value,r.unit);
export function showImpact(add,out,review,scope){
 const diff=add(out,'div','','change');
 add(diff,'small','Source line '+(review.noteLine??review.line));
 add(diff,'pre','− '+review.before);
 add(diff,'pre','+ '+review.after);
 for(const item of review.impact){
  const {before,after,mode,title,id,note}=item;
  const row=add(out,'div','','effect');
  add(row,'small',mode==='source'?'This input':mode==='pinned'?'Pinned':'Live');
  add(row,'strong',(note?note+' › ':'')+(title||id)+(id&&id!==title?' · '+id:''));
  const left=result(before),right=result(after);
  if(after.options||before.options)add(row,'small','Best expected value');
  add(row,'p',left===right&&before.value===after.value?left+' · unchanged':left===right?String(before.value)+' → '+String(after.value)+' '+after.unit:left+' → '+right);
  if(after.options&&before.options){
   for(const [i,opt] of after.options.entries()){
    const old=before.options[i];
    if(old.value===opt.value||old.label===before.choice&&opt.label===after.choice)continue;
    add(row,'p','Option · '+opt.label+' · '+amount(old.value,before.unit)+' → '+amount(opt.value,after.unit));
   }
   if(before.testGain!==after.testGain)add(row,'p','Gain from testing · '+amount(before.testGain,before.unit)+' → '+amount(after.testGain,after.unit));
   if(before.plan&&!after.plan)add(row,'p','No single plan leads.');
   if(after.plan)after.plan.forEach((step,i)=>{
    const old=before.plan?.[i];
    if(old!==step)add(row,'p',['Now','Next','Later'][i]+' · '+(old?old+' → ':'')+step);
   });
  }
 }
 add(out,'p',scope);
}

export function openInput({entry,row,context,button,box,add,copy}){
 const original=row.value;
 const form=add(box,'div','','rehearse');
 button.parentElement.after(form);
 add(form,'style',styles);
 const unit=row.result.unit;
 const label=add(form,'label',row.name+(unit==='1'?'':' ('+unit+')'));
 const input=add(label,'input');
 input.type='text';input.value=decimal(original);input.autocomplete='off';
 const error=add(form,'p');error.setAttribute('role','alert');
 const results=add(form,'div','','reviewed');
 const buttons=add(form,'div','','buttons');
 const review=add(buttons,'button','Review change','action');
 // Only the full editor supplies a way to attach a source. A pending
 // numeric change must be reviewed separately before starting a link.
 const link=context.linkInput&&add(buttons,'button','Link to metric');
 if(link){
  link.type='button';
  link.onclick=()=>context.linkInput(entry,row);
 }
 const close=add(buttons,'button','Cancel','cancel');
 close.type=review.type='button';
 const slot=add(form,'div','','actions');
 const note=entry.path??'';
 let revision,submitted=false;
 function reset(){
  results.replaceChildren();buttons.append(close);slot.replaceChildren();
  review.hidden=false;revision=null;error.textContent='';
  if(link)link.hidden=input.value!==decimal(original);
 }
 function cancel(){
  if(submitted)return;
  form.remove();button.focus();
 }
 input.oninput=reset;
 form.addEventListener('calculations-changed',()=>{
  // A prose edit, another mounted note or a changed downstream decision
  // may leave this metric identical. Keep the typing but expire the offer.
  if(submitted||!revision)return;
  reset();
  error.textContent='The open calculations changed. Review your input again.';
 });
 close.onclick=cancel;
 form.onkeydown=e=>{
  if(e.key==='Escape'){e.preventDefault();cancel()}
  if(e.key==='Enter'&&e.target===input){e.preventDefault();review.click()}
 };
 function applyButton(draft,save){
  const apply=add(slot,'button',context.label,'action');apply.type='button';
  apply.onclick=async()=>{
   if(revision!==draft||submitted||!form.isConnected)return;
   submitted=input.disabled=close.disabled=apply.disabled=true;
   try{
    await save(draft);
    if(form.isConnected)form.replaceChildren('Updated. Waiting for the saved note.');
   }catch(e){
    submitted=input.disabled=close.disabled=false;
    reset();error.textContent=e.message;
   }
  };
  return apply;
 }
 review.onclick=()=>{
  if(review.hidden||submitted)return;
  const value=input.value.trim();
  reset();
  try{
   if(!/^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value))throw Error('Enter one decimal number in the original unit.');
   const change={note,id:entry.model.id,row:row.name,value:Number(value),expectedSource:entry.source};
   const notes=context.notes??(context.markdown!==undefined?{'':context.markdown}:null);
   const draft=notes?trialMarkdown(notes,change):
    previewInput(context.documents,change);
   revision=draft;
   const save=context.offer?.();
   showImpact(add,results,draft,context.scope);
   review.hidden=true;
   if(link)link.hidden=true;
   if(save)applyButton(draft,save);
   if(save)slot.append(close);
   copy(slot,add,()=>markdownBlock('volvelle-metrics',draft.source),'Copy revised block','Copied with its original ID, comments and links. Replace the original block to avoid duplicate IDs.');
   if(!save)slot.append(close);
   results.tabIndex=-1;
   results.focus();
  }catch(e){error.textContent=e.message}
 };
 form.setAttribute('aria-label','Review '+row.name);
 input.focus();input.select();
 return form;
}
