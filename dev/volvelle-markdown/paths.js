import {mount,newState} from '../../volvelle/path-reader.js';
import {plan} from '../../volvelle/ripple.js';
import {editQuestion,validatePlan,reviewPlan} from './plan-model.js';
import {draftPanel} from './editor.js';
import pathsCSS from '../../volvelle/paths.css';
import draftCSS from './tree.css';

export const css=pathsCSS+draftCSS+`
[data-question] .paths-ui>:not(svg){display:none}
.draft:has(.question:not([hidden]))>:not(.question){display:none}
.draft .question{border:0;padding:4px 0 12px;margin:0;min-width:0}
.draft .question legend{font:400 28px/1.15 var(--vvl-display);max-width:100%}
.draft .question label{display:block;min-width:0;font-size:14px}
.draft .question input{display:block;font:400 16px/1.4 var(--vvl-body);width:100%;margin-top:4px;padding:8px 10px;cursor:text;background:var(--paper,Canvas);border:1px solid color-mix(in srgb,currentColor 35%,transparent);border-radius:5px}
.draft .question>div{display:grid;grid-template-columns:1fr 1fr;gap:12px 20px;margin:14px 0 6px}
.draft .question .wide{grid-column:1/-1}
.draft .question button{margin-right:20px}
@container(max-width:490px){.draft .question>div{grid-template-columns:minmax(0,1fr)}}
`;

const labels=[
 ['question','Question',true],['signal','Signal'],['reading','Latest reading'],
 ['enough','Decision threshold',true],['learn','How to learn',true],
 ['owner','Owner'],['answer-by','Answer by · YYYY-MM-DD']
];

export function start(host,panel,figure,review,redraw,day,close,engine){
 let state=newState(),current,model,openQuestion;
 const load=source=>plan(source,day);
 const validate=(source,prior)=>validatePlan(load(source),load(prior));
 const editor=draftPanel(host,panel,figure,review,{engine,name:'Conditional plan',redraw,controls,validate,
  summary:(before,after)=>reviewPlan(load(before),load(after))});

 function controls(box,{el,action,read,commit,lock}){
  const form=el(box,'fieldset');form.className='question';form.hidden=true;
  openQuestion=key=>{
   const decision=model.m.decisionByName[key];
   form.replaceChildren();
   el(form,'legend','Edit question · '+decision.name);
   const context=[decision.when&&'Ask when '+decision.when.source,
    decision.assumption&&'Assumption · '+decision.assumption.raw,decision.answer&&'Recorded · '+decision.answer.raw];
   if(context.some(Boolean))el(form,'p',context.filter(Boolean).join(' · ')).className='sub';
   el(form,'p','Updating the draft clears trial answers and work selections. It does not record a decision.').className='sub';
   const grid=el(form,'div'),fields={};
   for(const [field,title,wide] of labels){
    const label=el(grid,'label',title);
    if(wide)label.className='wide';
    const input=fields[field]=el(label,'input');
    input.value=decision[field==='answer-by'?'answerBy':field]??'';
    input.defaultValue=input.value;
   }
   const error=el(form,'p');error.setAttribute('role','alert');
   const update=action(form,'Update question',()=>{
    try{
     const values=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value]));
     const source=editQuestion(read(),model,key,values);
     validatePlan(load(source),model);
     state.focus=key;
     commit({source});
     const target=box.querySelector(':scope > button:not([hidden])')||panel.querySelector('[data-path=revise]');
     target?.focus();
    }catch(e){error.textContent=e.message}
   });
   action(form,'Discard edits',()=>{
    form.hidden=true;lock();
    panel.querySelector('[data-path=revise]')?.focus();
   });
   form.oninput=()=>{
    error.textContent='';
    update.disabled=Object.values(fields).every(v=>v.value===v.defaultValue);
   };
   form.hidden=false;update.disabled=true;lock();
   fields.question.focus({preventScroll:true});form.scrollIntoView({block:'nearest'});
  };
  return {
   dirty:()=>!form.hidden,
   lock(typing){form.disabled=typing;panel.toggleAttribute('data-question',!form.hidden)},
   sync:()=>{form.hidden=true}
  };
 }

 return {read:()=>editor.read().source,draw(ctx){
  const {source}=editor.read();
  if(current!==source){
   const prior=state.focus;
   state=newState();
   state.focus=prior;
   state.evidence=current!==undefined;
   current=source;
   model=load(source);
  }
  mount(panel,model,state,{context:ctx,onClose:close,onRevise:openQuestion});
  const style=panel.firstElementChild.style;
  return ['paper','text','accent'].map(key=>style.getPropertyValue('--px-'+key));
 }};
}
