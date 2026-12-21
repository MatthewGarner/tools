import {dialog} from './local-note-panel.js';
import {structureModel} from './structure-model.js';

function add(parent,tag,text='',className=''){
 const node=document.createElement(tag);
 node.textContent=text;
 node.className=className;
 parent.append(node);
 return node;
}
function button(parent,text,click){
 const target=add(parent,'button',text);
 target.type='button';
 target.onclick=click;
 return target;
}
function field(parent,name,title,value='',items){
 const label=add(parent,'label',title);
 const input=add(label,items?'select':'input');
 input.name=name;
 if(items)for(const [key,caption] of items)input.add(new Option(caption,key));
 else input.maxLength=90;
 input.required=true;
 input.value=value;
 return input;
}
function number(parent,name,title,data={}){
 const input=field(parent,name,title,data.initial);
 input.type='number';
 input.inputMode='decimal';
 input.step='any';
 input.readOnly=!!data.readOnly;
 if(data.label)add(input.parentNode,'span',data.label,'origin');
 return input;
}
const pair=parent=>add(parent,'div','','pair');
const fmt=new Intl.NumberFormat('en-GB',{maximumFractionDigits:2});

export function editOptions(host,context,action,optionIndex=0){
 const {entry,showSource,commit}=context;
 const {options,literals,restricted,preview}=structureModel(context);
 const {el,get,cancel,warn}=dialog(action==='add'?'Add option':'Edit options','<form class="structure-editor" autocomplete="off"></form>');
 const form=get('form');
 const money=n=>(n<0?'−':'')+entry.currency+fmt.format(Math.abs(n));
 const inputArea=add(form,'div');
 const submit=add(form,'button','Preview change','main-action');
 const result=add(el,'div','','impact structure-result');
 result.hidden=true;
 function showLine(line){cancel();showSource(line)}
 function fillOption(){
  field(inputArea,'option','Option name').placeholder='Fridays only';
  const kind=field(inputArea,'kind','Outcome','fixed',[['fixed','One fixed amount'],['chance','Two possible amounts']]);
  const body=add(inputArea,'div');
  const fixed=number(body,'fixed','Fixed amount ('+entry.currency+')');
  add(body,'p','Use the amount after costs. Enter a negative number for a loss.');
  const chance=add(inputArea,'fieldset');
  const names=[];
  for(const [key,label,payoff] of [['first','Success','win'],['second','Otherwise','loss']]){
   const row=pair(chance);
   names.push(field(row,key,key==='first'?'First outcome':'Other outcome',label));
   const amount=number(row,payoff,'Net amount ('+entry.currency+')');
   amount.setAttribute('aria-label',(key==='first'?'First outcome':'Other outcome')+' net amount ('+entry.currency+')');
  }
  const row=pair(chance);
  const title=field(row,'assumption','Assumption');
  title.placeholder='Friday demand';
  const p=number(row,'chance','Chance (%)');
  p.min=0;p.max=100;
  const help=add(chance,'p');
  function explain(){
   const first=names[0].value.trim()||'First outcome',other=names[1].value.trim()||'Other outcome';
   const share=p.value&&p.validity.valid?Number((100-p.valueAsNumber).toFixed(2))+'%':'the remaining chance';
   help.textContent='The live estimate sets the chance of “'+first+'”. “'+other+'” takes '+share+'.';
  }
  chance.oninput=explain;
  explain();
  kind.onchange=()=>{
   const certain=kind.value==='fixed';
   body.hidden=fixed.disabled=!certain;
   chance.hidden=chance.disabled=certain;
   warn('');
  };
  kind.onchange();
 }
 function fillAssumption(list,index){
  const current=options[index],next=options[index+1];
  const match=list.findIndex(r=>r.line>current.line&&(!next||r.line<=next.line));
  action='assume';
  get('h2').textContent='Create assumption';
  el.setAttribute('aria-label','Create assumption');
  inputArea.replaceChildren();
  submit.hidden=false;
  const source=field(inputArea,'literal','Value to link',String(Math.max(0,match)),list.map((r,i)=>[i,(r.probability?fmt.format(r.saved*100)+'%':money(r.saved))+' · '+r.name]));
  const detail=add(inputArea,'p','','origin');
  add(inputArea,'p','Your new estimate will update the decision. The original number stays as its fallback.');
  const title=field(inputArea,'assumption','Assumption name');
  title.placeholder='Weekend receipts';
  const body=add(inputArea,'div');
  source.onchange=()=>{
   const item=list[+source.value];
   body.replaceChildren();warn('');
   detail.textContent=item.name+' · line '+item.line;
   const rule=field(body,'rule','How do you estimate it?','scalar',[
    ['scalar','Keep the current value'],
    item.probability?['ratio','Successes ÷ trials']:['product','Quantity × unit value']
   ]);
   const inputs=add(body,'fieldset');
   const row=pair(inputs);
   const count=number(row,'value',item.probability?'Successes':'Quantity');
   const other=number(row,'other',item.probability?'Trials':'Per unit ('+entry.currency+')');
   count.min=0;
   if(item.probability){count.step=other.step=1;other.min=1}
   rule.onchange=()=>{inputs.hidden=inputs.disabled=rule.value==='scalar';warn('')};
   rule.onchange();
  };
  source.onchange();source.focus();
 }
 function fillEdit(){
  const picker=field(inputArea,'index','Which option?',String(optionIndex),options.map((o,i)=>[i,o.option]));
  const body=add(inputArea,'div');
  const footer=add(inputArea,'div','','bar');
  const list=literals();
  let selected=picker.value;
  const clean=()=>[...body.querySelectorAll('input')].every(input=>input.value===input.defaultValue)||
   confirm('Discard the edits to this option?');
  button(footer,'Show in source',()=>{if(clean())showLine(options[+picker.value].line)});
  if(!restricted&&options.length>2)button(footer,'Remove option',()=>{
   if(clean())review({action:'remove',index:+picker.value});
  });
  if(list.length)button(footer,'Create assumption',()=>{if(clean())fillAssumption(list,+picker.value)});
  picker.onchange=()=>{
   if(!clean()){picker.value=selected;return}
   selected=picker.value;
   const {option,fields,first,second}=options[+picker.value];
   body.replaceChildren();warn('');
   submit.hidden=false;
   field(body,'option','Option name',option).readOnly=restricted;
   if(fields.fixed)number(body,'fixed','Fixed amount ('+entry.currency+')',fields.fixed);
   else if(fields.chance){
    const p=number(body,'chance','Chance of “'+first+'” (%)',fields.chance);
    p.min=0;p.max=100;
    const row=pair(body);
    number(row,'win',first+' ('+entry.currency+')',fields.win);
    number(row,'loss',second+' ('+entry.currency+')',fields.loss);
    add(body,'p','“'+second+'” takes the remaining chance. Separate costs stay in place.');
   }else add(body,'p','This branch has more steps. Edit the outcomes in its Markdown.');
   if(Object.values(fields).some(f=>f.readOnly))add(body,'p','Use the linked source or Markdown to change a read-only value.');
   if(Object.values(fields).some(f=>f.target))add(body,'p','Changing a live estimate updates its source in this note and keeps its saved fallback.');
   if(restricted){
    add(body,'p','This decision includes a plan or test. Edit names and add options in the Markdown.');
    submit.hidden=!Object.values(fields).some(f=>!f.readOnly);
   }
   for(const input of body.querySelectorAll('input'))input.defaultValue=input.value;
  };
  picker.onchange();
 }
 if(action==='add')fillOption();
 else fillEdit();

 form.onsubmit=e=>{
  e.preventDefault();
  const fields=Object.fromEntries(new FormData(form));
  review({...fields,action,index:+fields.index,literal:+fields.literal});
 };
 function review(fields){
  warn('');
  try{
   const draft=preview(fields);
   form.hidden=true;
   result.hidden=false;
   result.replaceChildren();
   if(fields.action==='remove')add(result,'p','Remove “'+options[fields.index].option+'” and its outcomes? Supporting estimates stay in your note.');
   add(result,'p','Expected value after this change');
   const headline=add(result,'h3',draft.now.choice+' · '+money(draft.now.value));
   const rows=add(result,'div','','outcomes');
   draft.now.options.forEach((option,i)=>{
    const before=fields.action==='remove'?entry.now.options.find(o=>o.label===option.label):entry.now.options[i];
    const row=add(rows,'div','','outcome');
    add(row,option.best?'strong':'span',option.label);
    add(row,'span',(!before?'New · ':before.value!==option.value?money(before.value)+' → ':'')+money(option.value));
   });
   if(draft.linked){
    const {prob,current,saved}=draft.linked;
    const value=n=>prob?fmt.format(n*100)+'%':money(n);
    const formula=fields.rule==='product'?fields.value+' × '+money(fields.other)+' = ':
     fields.rule==='ratio'?fields.value+' ÷ '+fields.other+' = ':'';
    add(result,'p','Live · '+fields.assumption+' · '+formula+value(current)+
     (current!==saved?' (saved '+value(saved)+')':''));
   }
   const detail=add(result,'details');
   add(detail,'summary','Review Markdown');
   add(detail,'pre',draft.update);
   add(result,'p','Apply to the open copy. Undo restores the previous Markdown.');
   const actions=add(result,'div','','bar');
   button(actions,'Apply change',()=>{
    if(!host.isConnected){warn('The note has changed. Cancel and reopen this decision.');return}
    cancel();
    commit(draft.markdown);
   }).className='main-action';
   button(actions,'Back to edit',()=>{
    result.hidden=true;form.hidden=false;
    submit.focus();
   });
   headline.tabIndex=-1;
   headline.focus();
   el.scrollTop=0;
  }catch(error){
   warn(error.message);
   get('[role=alert]').scrollIntoView({block:'nearest'});
  }
 };
 el.showModal();
 inputArea.querySelector('input,select').focus({preventScroll:true});
}
