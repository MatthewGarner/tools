// In an offline article this module owns only the rendered surface. The
// authoring controls, local drafts and browser storage are never initialised.
import {engine} from './engine.js';
import {operations} from './operations.js';
import {esc} from './text.js';
import {observeFigure} from './reader-size.js';

// A standalone article supplies only its adapters. Importing the eager API
// here would make every single-figure export carry all nine renderers.
export function createReader(adapters,applyWorld){
 const engines=new Map(Object.entries(adapters).map(([tool,adapter])=>[tool,engine(tool,adapter)]));
 const {compare}=operations(tool=>engines.get(tool),{roadmap:{applyWorld}});
 const render=(figure,ctx)=>engines.get(figure.tool).render(figure,ctx);
 return {render,figure:(host,f,day,prefix)=>reader(host,f,day,prefix,render,compare)};
}
function reader(host,f,day,prefix,render,compare){
 const canvas=document.createElement('canvas').getContext('2d');
 const measure=(t,font)=>{canvas.font=font;return canvas.measureText(t).width};
 let answers=new Map();
 function draw({svg},picker){
  host.innerHTML=svg;
  if(picker)host.prepend(picker);
  if(f.tool!=='roadmap')return;
  const {questions,active,items}=compare(f,answers,day);
  answers=active;
  const rows=items.filter(t=>t.before!==t.after).map(t=>`<li>${esc(t.name)} · <s>${esc(t.before)}</s> → ${esc(t.after)}</li>`);
  host.insertAdjacentHTML('beforeend',questions.length?`<div class="try"><strong>Explore the decision</strong>${questions.map((q,i)=>
   `<label>${esc(q.name)}<select data-index="${i}" ${q.disabled?'disabled':''}>
   ${['','won','lost'].map(v=>`<option value="${v}" ${active.get(q.id)===v?'selected':''}>${v||'Open'}</option>`).join('')}</select></label>`).join('')}
   <div aria-live="polite">${rows.length?'<ul>'+rows.join('')+'</ul>':'Try an answer to see which items change.'}</div>
   </div>`:'');
  host.onchange=e=>{
   const i=e.target.dataset.index;
   if(i===undefined||!questions[i])return;
   const key=questions[i].id;
   if(e.target.value)answers.set(key,e.target.value);else answers.delete(key);
   draw({svg},picker);host.querySelectorAll('.try select')[i]?.focus({preventScroll:true});
  };
 }
 const dispose=observeFigure(host,f,(shown,ctx)=>render(shown,{...ctx,today:day,measure,prefix,article:true}),draw);
 return ()=>{dispose();host.onchange=null};
}
