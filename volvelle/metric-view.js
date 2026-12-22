import {dressCalculation} from './calculation-style.js';
import {standalone,moneyPerPerson} from './metrics.js';

const number=new Intl.NumberFormat('en-GB',{maximumSignificantDigits:7});
export const display=result=>moneyPerPerson(result.value,result.unit,number.format)??number.format(result.value)+(result.unit==='1'?'':' '+(result.unit==='person'&&result.value!==1?'people':result.unit));
export const glyph={'+':'+','-':'−','*':'×','/':'÷'};
const style=`
:host{display:block;color:inherit;container-type:inline-size}
article{height:100%;box-sizing:border-box;line-height:1.45;font-family:var(--calculation-body,'DM Sans',system-ui,sans-serif);font-size:15px;overflow-wrap:anywhere;--rule:color-mix(in srgb,currentColor 24%,transparent);--accent:var(--interactive-accent,var(--brand,#7653ad));--tint:color-mix(in srgb,var(--accent) 10%,transparent);padding:18px clamp(14px,4cqw,28px);border:1px solid var(--rule);border-top:3px solid var(--accent);background:var(--background-primary,var(--paper,transparent))}
[hidden]{display:none}
h3,p{margin:0}
strong,h3,output{overflow-wrap:anywhere;min-width:0}
h3{font:500 clamp(24px,6cqw,32px)/1.15 var(--calculation-display,'Instrument Serif',Georgia,serif);letter-spacing:-.025em;margin:6px 0 18px}
small,.tag{font:600 12px/1.5 var(--calculation-body);letter-spacing:.06em;text-transform:uppercase}
.root{display:flex;gap:2px 14px;align-items:baseline;justify-content:space-between;flex-wrap:wrap;padding-bottom:9px}
.root strong{font-size:18px}
.root output{font:400 clamp(30px,9cqw,44px)/1.14 var(--calculation-number);letter-spacing:-.02em}
output,.numeric{font-family:var(--calculation-number);font-variant-numeric:tabular-nums;font-weight:650}
.tree{padding-left:19px;position:relative}
.tree:before{content:"";position:absolute;top:0;left:5px;height:100%;border-left:1px solid var(--rule)}
.tree:last-child:before{height:20px}
.row{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:3px 12px;position:relative;border-top:1px solid var(--rule);padding:10px 0}
.row:before{content:"";position:absolute;top:19px;left:-14px;width:10px;border-top:1px solid var(--rule)}
.op{display:block;padding:7px 10px;background:var(--tint);font-weight:550;font-size:14px}
.ref{margin:0 0 10px;padding:8px 10px;border-left:3px solid var(--accent);background:var(--tint);font-size:14px}
.tag{margin-right:8px}
.warn{border-color:currentColor;font-weight:600}
footer{border-top:1px solid var(--rule);padding-top:6px;font-size:14px}
button{background:none;border:0;min-height:44px;font:inherit;font-weight:650;max-width:100%;overflow-wrap:anywhere;cursor:pointer;text-decoration:underline;text-underline-offset:4px;color:inherit;padding:0}
button:focus-visible{outline:2px solid currentColor;outline-offset:3px}
.try{text-decoration:none;border-bottom:1px dotted currentColor;font-variant-numeric:tabular-nums;max-width:100%;overflow-wrap:anywhere}
.try:hover,.try:focus-visible{text-decoration:underline}
.try:after{content:" ↗";font:500 14px/1.2 var(--calculation-body);vertical-align:middle}
.try output{cursor:pointer}
.try:disabled{opacity:.65}
textarea{width:100%;min-height:120px;box-sizing:border-box;font-size:16px}
@container(max-width:355px){.tree{padding-left:14px}.row:before{left:-9px;width:6px}.row,.root{display:grid;grid-template-columns:minmax(0,1fr);gap:1px}.root{padding-top:4px}}
`;

export function metricCanvas(host,extra=''){
 const root=host.shadowRoot||host.attachShadow({mode:'open'});
 root.replaceChildren();
 const doc=host.ownerDocument;
 const add=(parent,tag,text='',cls='')=>{
  const el=doc.createElement(tag);
  el.className=cls;el.textContent=text;parent.append(el);return el;
 };
 add(root,'style',style+extra);
 const box=add(root,'article');
 return {box,add};
}

export function drawMetric(host,entry,repair,context){
 const {box,add}=metricCanvas(host);
 const {model,error,result,usedBy}=entry;
 if(error){
  add(box,'strong','Check this metric tree');
  add(box,'p',error,'ref warn').setAttribute('role','alert');
  add(box,'pre',entry.source).style.whiteSpace='pre-wrap';return;
 }
 dressCalculation(box,entry);
 add(box,'small','Metric tree'+(model.id?'  /  '+model.id:''));
 if(model.title)add(box,'h3',model.title);
 if(result.issue)add(box,'p','Unverified · using an earlier input. '+result.issue,'ref warn');
 const shown=new Set();
 let loading=false;
 function value(row,item,out){
  if(!context||!model.id||item.mode||item.op||result.issue)
   return add(row,'output',display(out));
  const button=add(row,'button','','try');
  button.type='button';
  button.setAttribute('aria-label','Try '+item.name+' · '+display(out));
  button.title='Try another value and preview its effects';
  add(button,'output',display(out));
  button.onclick=async()=>{
   if(loading)return;
   const previous=box.querySelector('.rehearse');
   if(previous){
    previous.querySelector('input')?.focus();
    const alert=previous.querySelector('[role=alert]');
    if(alert)alert.textContent='Finish or cancel this trial first.';
    return;
   }
   loading=true;
   button.setAttribute('aria-busy','true');
   try{
    const {openInput}=await import('./input-panel.js');
    if(!button.isConnected)return;
    openInput({entry,row:item,context,button,box,add,copy:standaloneButton});
   }catch{
    const alert=add(row,'span','Could not open the trial. The source stays unchanged.');
    alert.setAttribute('role','alert');
   }finally{loading=false;button.removeAttribute('aria-busy')}
  };
 }
 function draw(parent,name,depth){
  const item=model.rows.get(name),out=item.result;
  const node=depth?add(parent,'div','','tree'):parent;
  const row=add(node,'div','',depth?'row':'root');
  add(row,depth?'span':'strong',name);value(row,item,out);
  if(shown.has(item))return;
  shown.add(item);
  if(item.mode){
   const pinned=item.mode==='pinned';
   const info=add(node,'div','','ref'+(out.issue||item.unverified?' warn':''));
   add(info,'span',pinned?'Pinned':out.issue?'Unverified':'Live','tag');
   add(info,'span',(item.note||'This note')+' › '+item.id);
   const msg=out.issue?(item.retained?'Last verified in this session · ':'Using saved ')+display(out)+'.':item.unverified?'Saved at the decision. Source unavailable or incompatible.':
    pinned?(item.latest===out.value?'Source still matches.':'Source now shows '+display({...out,value:item.latest})+'.'):
     'Following '+item.target.model.root+'. Saved input '+display({...out,value:item.value})+'.';
   add(info,'p',msg);
   if(out.issue||item.unverified)repair?.(info,item);
   else context?.trace?.(info,item);
  }
  if(!item.op)return;
  add(node,'div',item.args.join(' '+glyph[item.op]+' '),'op');
  for(const child of item.args)draw(depth>=4?box:node,child,depth+1);
 }
 draw(box,model.root,0);
 const foot=add(box,'footer');
 if(usedBy.length)add(foot,'p','Used by '+usedBy.map(r=>(r.path===entry.path?'':r.path+' › ')+r.id+' › '+r.name+' ('+r.mode+')').join(', '));
 if(result.issue)return;
 standaloneButton(foot,add,()=>standalone(entry));
}

export function standaloneButton(foot,add,source,label='Copy standalone Markdown',message='Copied with fixed inputs and no links. Source comments are included.'){
 const doc=foot.ownerDocument;
 const copy=add(foot,'button',label);
 copy.type='button';
 const status=add(foot,'p');status.setAttribute('role','status');
 copy.onclick=async()=>{
  let block;
  try{
   block=source();
   await doc.defaultView.navigator.clipboard.writeText(block);
   status.textContent=message;
  }catch(e){
   status.textContent=block?'Copy the selected Markdown.':e.message;
   if(block){
    const text=add(status,'textarea');text.readOnly=true;text.value=block;
    text.setAttribute('aria-label','Standalone Markdown');text.select();
   }
  }
 };
}
