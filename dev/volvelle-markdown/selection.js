import {draftPanel} from './editor.js';
import {el,action} from './review.js';
import draftCSS from './tree.css';

export const css=draftCSS+`
.trial .selection{padding:6px 0 0}
.selection [hidden]{display:none}
.selection .fields{display:grid;grid-template-columns:minmax(0,1fr);gap:10px 16px;margin:10px 0 2px}
.selection .wide{grid-column:1/-1}
.selection label,.selection .context{font:550 16px/1.4 var(--vvl-body);min-width:0}
.selection select{white-space:nowrap;text-overflow:ellipsis}
.selection textarea,.selection input{font:400 16px/1.4 var(--vvl-body);white-space:pre-wrap;overflow-wrap:anywhere}
.selection textarea{resize:vertical;field-sizing:content;max-height:10em}
.selection input{display:block;width:100%;color:inherit;background:var(--paper,Canvas);margin-top:6px;padding:8px 10px;border-radius:5px;border:1px solid color-mix(in srgb,currentColor 35%,transparent);cursor:text}
.selection .context{margin:8px 0 0}
.selection .context span{font-weight:400}
.selection .context b{font-weight:550}
.selection .context p{margin:2px 0;font-size:14px}
.selection .pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 16px;grid-column:1/-1}
.selection .pair input{font-family:var(--vvl-number);font-variant-numeric:tabular-nums;padding-inline:7px}
@container(max-width:300px){.selection .pair{grid-template-columns:minmax(0,1fr)}}
.selection .actions{display:flex;flex-wrap:wrap;gap:0 18px}

@container(min-width:515px){
 .selection .fields{grid-template-columns:minmax(0,2fr) minmax(155px,1fr)}
}
`;

// Moving a declaration can shift existing diagnostics. Compare their text
// and multiplicity so another identical problem still blocks the edit.
export function validateWarnings(next,prior){
 const key=w=>w.replace(/^line \d+:\s*/i,'');
 const warnings=prior.map(key);
 for(const warning of next){
  const i=warnings.indexOf(key(warning));
  if(i<0)throw Error(warning);
  warnings.splice(i,1);
 }
}

export function choice(parent,title,values,value){
 const select=el(el(parent,'label',title),'select');
 for(const [key,text] of values){
  const option=el(select,'option',text);option.value=key;
 }
 select.value=value;
 return select;
}

// A planning edit is a single undo step even when several fields and
// dependent lines change. Keep unsubmitted typing outside the redraw.
export function fields(grid,change){
 const inputs=[];
 function field(name,title,value='',options){
  const select=Array.isArray(options);
  const input=select?choice(grid,title,options,value):el(el(grid,'label',title),options||'input');
  input.name=name;
  input.value=value;
  input[select?'onchange':'oninput']=change;
  inputs.push({input,original:input.value});
  return input;
 }
 const dirty=()=>inputs.some(({input,original})=>input.value!==original);
 const values=()=>Object.fromEntries(inputs.map(({input})=>[input.name,input.value]));
 return {field,dirty,values};
}

export function selection({name,noun,rows,parse,editing,initial,empty,summary}){
 return (host,panel,figure,review,redraw,day,close,engine)=>{
  let key;
  function validate(source,prior){
   const next=parse(source);
   if(!(next.items??rows(source)).length)throw Error(empty);
   validateWarnings(next.warnings,parse(prior).warnings);
  }
  function controls(box,{read,commit,lock}){
   const form=el(box,'fieldset');form.className='selection';
   let picker,fields;
   function sync(){
    form.replaceChildren();
    const items=rows(read());
    const index=items.findIndex(row=>row.key===key);
    const selected=items[index]??initial?.(items)??items[0];
    if(!selected){el(form,'p',empty);fields=picker=null;return}
    key=selected.key;
    picker=choice(form,noun,items.map(row=>[row.key,row.title]),key);
    picker.onchange=()=>{key=items[picker.selectedIndex].key;sync();lock();picker.focus()};
    const context=el(form,'div');context.className='context';
    const grid=el(form,'div');grid.className='fields';
    const error=el(form,'div');error.setAttribute('role','alert');
    const actions=el(form,'div');actions.className='actions';
    const update=action(actions,'Update figure',()=>{
     try{
      const result=fields.revise(read());
      validate(result.source,read());
      key=result.key;
      commit({source:result.source});
      picker?.focus({preventScroll:true});
     }catch(e){error.textContent=e.message}
    });
    const cancel=action(actions,'Discard edits',()=>{sync();lock();picker?.focus()});
    function change(){
     error.textContent='';
     const dirty=fields.dirty();
     update.hidden=update.disabled=!dirty;
     cancel.hidden=!dirty;
     picker.disabled=dirty;
     lock();
    }
    fields=editing({selected,context,grid,actions,update,change,figure:{...figure,source:read()}});
    cancel.hidden=update.hidden=update.disabled=true;
   }
   return {sync,dirty:()=>fields?.dirty()??false,lock:typing=>{form.disabled=typing}};
  }
  const editor=draftPanel(host,panel,figure,review,{engine,name,redraw,controls,validate,summary});
  return {get source(){return editor.read().source}};
 };
}
