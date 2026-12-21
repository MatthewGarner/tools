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
 return input;
}
const pair=parent=>add(parent,'div','','pair');
const fmt=new Intl.NumberFormat('en-GB',{maximumFractionDigits:2});

export function editOptions(host,context,action,optionIndex=0){
 const {entry,showSource,commit}=context;
 const {options,literals,chances,restricted,test,preview}=structureModel(context);
 const {el,get,cancel,warn}=dialog(action==='add'?'Add option':'Edit options','<form class="structure-editor" autocomplete="off"></form>');
 const form=get('form');
 const unit=entry.currency,monetary=['£','$','€'].includes(unit);
 const money=n=>(n<0?'−':'')+(monetary?unit:'')+fmt.format(Math.abs(n))+(monetary?'':' '+unit);
 const best=entry.min?'lowest':'highest';
 const measure=monetary?'Net amount ('+unit+')':'Amount ('+unit+')';
 const inputArea=add(form,'div');
 const submit=add(add(form,'div','','tree-submit'),'button','Preview change','main-action');
 const result=add(el,'div','','impact structure-result');
 result.hidden=true;
 function showLine(line){cancel();showSource(line)}
 function chanceFields(area,key,first,second){
  const sources=chances();
  let source;
  if(sources.length===1){
   const [only]=sources;
   const opt=add(area,'label','','single-source');
   source=add(opt,'input');
   source.type='checkbox';source.name='source';source.value=only.reference;
   add(opt,'span','Use '+fmt.format(only.value*100)+'% from '+only.title+' · '+only.reference);
  }else if(sources.length){
   source=field(area,'source','Chance from','',[
    ['','New assumption in this note'],
    ...sources.map(s=>[s.reference,fmt.format(s.value*100)+'% · '+s.title+' · '+s.reference])
   ]);
   source.required=false;
  }
  const row=add(area,'fieldset','','pair');
  const title=field(row,'assumption','Assumption');
  title.placeholder='Friday demand';
  const p=number(row,key,'Chance (%)');
  p.min=0;p.max=100;
  const help=add(area,'p','','branch-help');
  function explain(){
   const live=source&&(source.type!=='checkbox'||source.checked)&&sources.find(s=>s.reference===source.value);
   row.hidden=row.disabled=!!live;
   const percent=live?live.value*100:p.value&&p.validity.valid?p.valueAsNumber:null;
   const share=percent===null?'the remaining chance':fmt.format(100-percent)+'%';
   const event=first.value.trim()||'First outcome',other=second.value.trim()||'Other outcome';
   help.textContent=(live?'The selected estimate stays live. ':'')+'“'+event+'” takes '+
    (percent===null?'the chance you enter':fmt.format(percent)+'%')+'. “'+other+'” takes '+share+'.';
  }
  for(const input of [p,first,second,source])if(input)input.addEventListener('input',explain);
  explain();
 }
 function fillOption(){
  field(inputArea,'option','Option name').placeholder='Fridays only';
  const kind=field(inputArea,'kind','Outcome','fixed',[['fixed','One fixed amount'],['chance','Two possible amounts']]);
  const body=add(inputArea,'div');
  const fixed=number(body,'fixed','Fixed amount ('+entry.currency+')');
  add(body,'p',monetary?'Use the amount after costs. Enter a negative number for a loss.':'Use '+unit+' throughout. The '+best+' expected value wins.');
  const chance=add(inputArea,'fieldset');
  const names=[];
  for(const [key,label,payoff] of [['first','Success','win'],['second','Otherwise','loss']]){
   const row=pair(chance);
   names.push(field(row,key,key==='first'?'First outcome':'Other outcome',label));
   const amount=number(row,payoff,measure);
   amount.setAttribute('aria-label',(key==='first'?'First outcome':'Other outcome')+' '+measure.toLowerCase());
  }
  chanceFields(chance,'chance',...names);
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
  el.classList.add('edit-tree');
  const picker=field(inputArea,'index','Which option?',String(optionIndex),options.map((o,i)=>[i,o.option]));
  const body=add(inputArea,'div','','tree-body');
  const footer=add(inputArea,'div','','bar branch-tools');
  const list=literals();
  let selected=picker.value;
  const clean=()=>!body.querySelector('.branch-growth')&&[...body.querySelectorAll('input')].every(input=>input.value===input.defaultValue)||
   confirm('Discard the edits to this option?');
  button(footer,'Show in source',()=>{if(clean())showLine(options[+picker.value].line)});
  if(list.length)button(footer,'Create assumption',()=>{if(clean())fillAssumption(list,+picker.value)});
  if(list.length&&context.trace)button(footer,'Link an estimate',()=>{
   if(!clean())return;
   const current=options[+picker.value],next=options[+picker.value+1];
   const field=list.find(r=>r.line>current.line&&(!next||r.line<=next.line));
   cancel();context.trace(entry,field?.name);
  });
  if(!restricted&&options.length>2)button(footer,'Remove option',()=>{
   if(clean())review({action:'remove',index:+picker.value});
  });

  function expand(parent,node,kind,opener){
   const panel=add(parent,'fieldset','','branch-growth');
   const choice=kind==='decision';
   for(const [name,value] of [['grow',kind],['parent',node.i]]){
    const marker=add(panel,'input');marker.type='hidden';marker.name=name;marker.value=value;
   }
   const name=form.elements[node.title],value=form.elements[node.amount];
   const header=add(panel,'div','','bar');
   const title=add(header,'h3',choice?'Decide next':'Two outcomes');
   button(header,'Cancel step',()=>{
    panel.remove();body.oninput=null;opener.focus();
   });
   const advice=add(panel,'p');
   const row=pair(panel);
   const first=field(row,'a',choice?'First action':'First outcome',choice?'Carry on':'Success');
   const keep=add(row,'p','','inherit');
   const extra=pair(panel);
   const second=field(extra,'b',choice?'Other action':'Other outcome',choice?'':'Otherwise');
   if(choice)second.placeholder='Find cover';
   number(extra,'otherValue',measure);
   function refresh(){
    if(!panel.isConnected)return;
    const event=name.value.trim()||'this outcome';
    advice.textContent=choice?'After “'+event+'”, choose the action with the '+best+' expected value.':
     'For “'+event+'”, weight each outcome by its chance.';
    keep.textContent='Keeps '+(value.value?money(value.valueAsNumber):'the amount above');
   }
   body.oninput=refresh;
   if(!choice)chanceFields(panel,'splitChance',first,second);
   refresh();
   first.focus({preventScroll:true});
   first.select();
   title.scrollIntoView({block:'start'});
  }

  function drawStep(parent,node,fields){
   const root=node.depth===0,observed=node.role==='chance';
   const item=add(parent,'div','','branch-node');
   const row=add(item,'div','','branch-row');
   const label=root?'Option name':observed?'Outcome':'Next action';
   const name=field(row,node.title,label,node.label);
   name.readOnly=node.nameAt===undefined||test||restricted&&root;
   function bound(key,title){
    const data=fields[key],input=number(row,key,title,data);
    if(data.label){
     const source=add(item,'span',title+' · '+data.label,'origin');
     source.id='ref-'+key;
     input.setAttribute('aria-describedby',source.id);
    }
    return input;
   }
   if(node.chance){
    const input=bound(node.chance,'Chance (%)');
    input.min=0;input.max=100;
   }else if(node.remainder){
    add(row,'output','','remainder').setAttribute('aria-label','Remaining chance');
   }
   if(node.amount){
    const title=node.kind!=='leaf'?'Up front ('+unit+')':root?'Fixed amount ('+unit+')':measure;
    bound(node.amount,title);
   }
   const links=add(item,'div','','bar branch-links');
   if(!test&&node.kind==='leaf'){
    function grow(title,kind){
     const open=button(links,title,()=>expand(item,node,kind,open));
     open.className='grow';
     open.setAttribute('aria-label',title+' · '+node.label);
    }
    grow('Add outcomes','chance');
    if(observed)grow('Decide next','decision');
   }
   if(!root){
    const jump=button(links,'Line '+(node.line+1),()=>{if(clean())showLine(node.line)});
    jump.setAttribute('aria-label','Show '+node.label+' in source');
   }
   if(!node.children.length)return;
   const [child]=node.children;
   // A single wrapper is a common result of moving a standalone tree
   // into a decision. It has no choice to make or amount to edit.
   const bare=node.children.length===1&&node.kind==='decision'&&!child.amount&&child.label==='Outcome';
   const next=bare?child:node;
   const group=add(item,'div','','branch-group');
   if(next.children.length>1)add(group,'p',next.kind==='chance'?'Possible outcomes':'Next choice · '+best+' expected value','branch-heading');
   for(const c of next.children)drawStep(group,c,fields);
   const rest=group.querySelector(':scope > .branch-node > .branch-row > .remainder');
   if(rest){
    const inputs=next.children.filter(c=>c.chance).map(c=>form.elements[c.chance]);
    function remaining(){
     const left=100-inputs.reduce((sum,input)=>sum+input.valueAsNumber,0);
     rest.value=left>=-1e-8&&inputs.every(input=>input.validity.valid)?fmt.format(Math.max(0,left))+'% left':'Check chances';
    }
    for(const input of inputs)input.addEventListener('input',remaining);
    remaining();
   }
  }
  picker.onchange=()=>{
   if(!clean()){picker.value=selected;return}
   selected=picker.value;
   const {root,fields}=options[+picker.value];
   body.replaceChildren();body.oninput=null;warn('');
   submit.hidden=false;
   drawStep(body,root,fields);
   const values=Object.values(fields);
   if(values.some(f=>f.readOnly))add(body,'p','A shared, calculated or pinned value can be reviewed at its source.');
   if(values.some(f=>f.target))add(body,'p','Editing a live estimate here updates its source and preserves its saved fallback.');
   if(values.some(f=>f.label)&&context.trace)button(body,'Inspect linked inputs',()=>{
    if(clean()){cancel();context.trace(entry,null)}
   });
   if(restricted){
    add(body,'p',test?'This test needs one uncertain option and one fixed alternative. The test and option names stay in place.':
     'The plan follows these option names. Changes below an option keep its plan intact.');
    submit.hidden=!body.querySelector('input:not([readonly]),.grow');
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
   if(draft.follow) add(result,'p',draft.follow.length>1?'After “'+draft.after+'”, either action gives the same result.':'After “'+draft.after+'”, choose “'+draft.follow[0]+'”.','branch-answer');
   if(fields.source)add(result,'p','Using the live chance from '+fields.source+'. A change to the source updates all its live uses.');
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
