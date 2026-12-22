import {dressCalculation} from './calculation-style.js';
import {decisionBoundary} from './decision-boundary.js';
import {drawMetric,metricCanvas,standaloneButton} from './metric-view.js';
import {followUpChoices,repairReference,resolveCalculations,standaloneDecision} from './metric-decision.js';
import {standalonePlan} from './decision-options.js';

const amount=new Intl.NumberFormat('en-GB',{maximumFractionDigits:2});
export const moneyFor=({currency})=>n=>/^[£$€]$/.test(currency)?(n<0&&Math.abs(n)>=.005?'−':'')+currency+amount.format(Math.abs(n)):amount.format(n)+' '+currency;
const pct=n=>amount.format(n*100)+'%';
const css=`
.summary{padding:5px 0 13px}
.context{font-weight:600;margin:8px 0 0}
.choice{font:500 clamp(30px,8cqw,46px)/1.04 var(--calculation-display,'Instrument Serif',Georgia,serif);letter-spacing:-.028em}
.change{font-size:14px} .scale,td{font-family:var(--calculation-number);font-variant-numeric:tabular-nums}
table{width:100%;font:inherit;text-align:right;table-layout:fixed;border-collapse:collapse;font-variant-numeric:tabular-nums}
th,td{font-weight:400;width:28%;padding:9px 0;border-top:1px solid var(--rule)}
thead th{font-size:13px}
th:first-child{width:44%;text-align:left;padding-right:6px}
td.best{font-weight:700}
td.best span{display:block;font:500 12px/1.4 var(--calculation-body,system-ui,sans-serif)}
.ref{margin:6px 0 10px}
summary{cursor:pointer;line-height:44px;font-weight:600}
details p{margin-bottom:12px}
summary:focus-visible{outline:2px solid currentColor}
.band{height:6px;margin:24px 9px 14px 9px;background:var(--rule);position:relative}
.band i{position:absolute;top:-7px;height:20px;border-right:1.5px dashed currentColor}
.band b{position:absolute;top:-4px;width:10px;height:10px;margin-left:-7px;background:var(--accent);border:2px solid currentColor;border-radius:100%}
.band .saved{background:var(--background-primary,var(--paper,Canvas))}
.band .current{background:currentColor}
.scale{display:flex;gap:4px;justify-content:space-between;font-size:13px;margin-bottom:12px}
.scale span:nth-child(2){text-align:center}
.scale span:first-child,.scale span:last-child{flex-shrink:0}
.step{display:grid;grid-template-columns:4em minmax(0,1fr);gap:8px;align-items:baseline;padding:7px 0;border-bottom:1px solid var(--rule)}
.test{border-top:1px solid var(--rule);margin:8px 0 14px;padding-top:12px}
.test strong{display:block;font-size:17px}
.test p{font-size:14px}
.plan h4{font-size:16px;font-weight:600;margin:10px 0 4px}
@container(max-width:510px){
 table.wide thead{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}
 table.wide,table.wide tbody{display:block}
 table.wide tr{display:grid;grid-template-columns:minmax(0,1fr)}
 table.wide :is(td,th):nth-child(n){display:block;width:100%;box-sizing:border-box;text-align:left;padding:3px 0;border:0}
 table.wide th:first-child{font-weight:650;padding-top:12px;border-top:1px solid var(--rule)}
 table.wide td:before{font-family:var(--calculation-body);content:attr(data-label)' · ';font-weight:400}
 table.wide td:last-child{padding-bottom:12px}
 table.wide td.best span{display:inline;margin-left:6px}
}
@container(max-width:355px){table{font-size:14px}th,td{width:30%}th:first-child{width:40%}}
`;

function working(add,parent,now,money){
 const {model,result}=now;
 const mean=n=>money(result.stats.get(n).mean);
 function walk(n){
  n.children.forEach(walk);
  if(!n.children.length)return;
  const own=n.value?money(n.value.lo)+' + ':'';
  const calculation=n.kind==='chance'?
   n.children.map(c=>pct(result.effectiveProbability.get(c))+' × '+mean(c)+' ('+c.label+')').join(' + '):
   (model.min?'lowest':'highest')+' of ('+n.children.map(c=>c.label+' '+mean(c)).join(', ')+')';
  add(parent,'p',n.label+' = '+own+calculation+' = '+mean(n),'numeric');
 }
 walk(model.root);
 add(parent,'p','Each option includes its own costs and any common cost. Use the '+(model.min?'lowest':'highest')+' expected value at each choice. A tie means equal expected values. '+(model.ranged?'A range counts as its average. ':'')+'Displayed amounts and percentages are rounded.');
}

function nextSteps(add,box,entry,money){
 const test=entry.experiment;
 if(test){
  const {evsi,evpi,cost,net,accuracy,secondAccuracy,first,second,signals,cutoff}=test;
  const section=add(box,'section','','test');
  add(section,'strong',net?'Testing first is worth '+money(Math.abs(net))+(net>0?' more':' less'):'Testing breaks even');
  add(section,'p','Information worth '+money(evsi)+' at a cost of '+money(cost)+'.');
  const info=add(section,'details');
  add(info,'summary','How the test changes the choice');
  add(info,'p','Correct for “'+first+'” '+pct(accuracy)+' of the time and “'+second+'” '+pct(secondAccuracy)+'. Perfect information is worth '+money(evpi)+'.');
  if(cutoff!==null)add(info,'p','With payoffs fixed, the options tie at '+pct(cutoff)+' chance of “'+first+'”.');
  signals.forEach(({chance,posterior,action,best},i)=>{
   add(info,'p','Report of “'+(i?second:first)+'”'+(chance?' ('+pct(chance)+') → '+pct(posterior)+' chance of “'+first+'”. '+(action||'Either option')+' gives '+money(best)+' before the fee.':' is impossible.'));
  });
  add(info,'p','Multiply the best value after each report by its chance. Subtract the best immediate value, then the fee. The test changes only what you know. Include the cost of delay in the fee.');
 }
 if(entry.plan){
  const boxPlan=add(box,'section','','plan');
  add(boxPlan,'h4','If you choose “'+entry.now.choice+'” now');
  entry.plan.forEach((step,i)=>{
   const row=add(boxPlan,'div','','step');
   add(row,'small',['Now','Next','Later'][i]);add(row,'span',step);
  });
  standaloneButton(boxPlan,add,()=>standalonePlan(entry),'Copy roadmap Markdown','Copied this plan as an independent roadmap.');
 }
}

// Show the next action only on a leading path. Ties stay explicit.
export function followUps(now){
 const found=[];
 function follow(node,path){
  if(node.kind==='decision'&&node.children.length>1){
   const winners=followUpChoices(node,now.result);
   found.push(path+' → '+winners.map(c=>c.label).join(' / ')+(winners.length>1?' (tie)':''));
   for(const c of winners)follow(c,path+' › '+c.label);
  }else for(const c of node.children)follow(c,node.kind==='chance'?path+' › '+c.label:path);
 }
 for(const [i,c] of now.model.root.children.entries())if(now.options[i].best)follow(c,c.label);
 return found;
}

function drawDecision(host,entry,repair,context){
 const {box,add}=metricCanvas(host,css);
 const {before,now,refs,unverified,thresholds}=entry;
 if(entry.error){
  add(box,'strong','Check this decision');
  add(box,'p',entry.error,'ref warn').setAttribute('role','alert');
  add(box,'pre',entry.source).style.whiteSpace='pre-wrap';
  return;
 }
 const money=moneyFor(entry);
 const pinned=refs.every(r=>r.mode==='pinned');
 dressCalculation(box,entry);
 add(box,'small',unverified?'Decision · Unverified':!refs.length?'Decision · Fixed':pinned?'Decision · Pinned':'Linked decision');
 add(box,'p',entry.title,'context');
 if(unverified){
  add(box,'p','Check the linked inputs before relying on this comparison. Earlier values are shown below.','ref warn').setAttribute('role','alert');
 }
 const heading=add(box,'div','','summary');
 add(heading,'h3',now.choice,'choice').style.margin='0';
 const expected=add(heading,'p',unverified?'Provisional · ':'','change');
 add(expected,'span',money(now.value),'numeric');
 expected.append(entry.min?' · lowest expected value':' expected value');
 const table=add(box,'table');
 table.setAttribute('aria-label','Expected value of each option');
 const header=add(add(table,'thead'),'tr');
 for(const title of ['Option',...(refs.length?['In note']:[]),!refs.length?'Fixed':unverified?'Earlier':pinned?'Pinned':'Now'])add(header,'th',title).scope='col';
 const rows=add(table,'tbody');
 for(const [i,current] of now.options.entries()){
  const tr=add(rows,'tr');
  add(tr,'th',current.label).scope='row';
  for(const option of refs.length?[before.options[i],current]:[current]){
   const td=add(tr,'td',money(option.value),option.best?'best':'');
   td.dataset.label=header.children[tr.children.length-1].textContent;
   if(td.textContent.length>9)table.classList.add('wide');
   if(option.best)add(td,'span',entry.min?'Lowest':'Highest');
  }
 }
 if(!unverified)for(const line of followUps(now))add(box,'p',line,'follow-up');
 if(refs.length===1&&refs[0].prob&&thresholds.length){
  const band=add(box,'div','','band');band.setAttribute('aria-hidden','true');
  for(const n of thresholds)add(band,'i').style.left=(n*100)+'%';
  for(const key of ['saved','current'])add(band,'b','',key).style.left=(refs[0][key]*100)+'%';
  const axis=add(box,'div','','scale');
  add(axis,'span','0%');add(axis,'span','Switch near '+thresholds.map(pct).join(', '));add(axis,'span','100%');
 }
 if(!pinned&&!unverified&&context?.documents){
  const control=add(box,'button','Compare assumptions','compare-inputs');
  control.type='button';
  const slot=add(box,'div');
  control.onclick=async()=>{
   if(control.disabled)return;
   control.disabled=true;
   const close=message=>{
    clearRanges(host);
    slot.replaceChildren();
    control.hidden=control.disabled=false;
    if(message)add(slot,'p',message).setAttribute('role','status');
    else control.focus();
   };
   try{
    const {showRanges}=await import('./range-panel.js');
    if(!slot.isConnected)return;
    slot.replaceChildren();control.hidden=true;
    showRanges(slot,add,entry,context,close);
   }catch(e){close(e.message)}
  };
 }
 nextSteps(add,box,entry,money);
 for(const ref of refs){
  const info=add(box,'div','','ref'+(ref.issue?' warn':''));
  const pin=ref.mode==='pinned',fmt=ref.prob?pct:money;
  add(info,'span',pin?'Pinned':ref.issue?'Unverified':'Live','tag');
  add(info,'strong',ref.name);
  add(info,'p',(ref.note||'This note')+' › '+ref.id+(ref.measure?' › '+ref.measure:''));
  add(info,'p','Saved '+fmt(ref.saved)+(ref.issue?'':pin?' · Source now '+fmt(ref.latest):' → Now '+fmt(ref.current)));
  if(ref.issue){
   add(info,'p',ref.issue+' '+(pin?'Kept the pinned value.':ref.retained?'Last verified in this session · '+fmt(ref.current)+'.':'Using the saved value.'));
   repair?.(info,ref);
  }else context?.trace?.(info,ref);
 }
 const details=add(box,'details');
 add(details,'summary','Show working');
 working(add,details,now,money);
 if(!unverified){
  const foot=add(box,'footer');
  standaloneButton(foot,add,()=>standaloneDecision(entry));
  const snapshot=decisionBoundary(entry);
  if(snapshot)standaloneButton(foot,add,()=>snapshot,'Copy decision boundary','Copied the immediate choices as a fixed chart.'+(entry.experiment?' Pilot costs are excluded.':''));
 }
}

// Editing a path is an explicit source change. A rename event can suggest
// a new address, but only the author can accept it and permit the file read.
function repairControl(entry,context,el,ref){
 const doc=el.ownerDocument;
 const button=text=>{const b=doc.createElement('button');b.type='button';b.textContent=text;return b};
 const edit=button('Repair link');
 el.append(edit);
 edit.onclick=()=>{
  const form=doc.createElement('form');
  const label=doc.createElement('label'),input=doc.createElement('input');
  label.textContent='Note path and figure ID';
  input.style.cssText='font:inherit;font-size:16px;padding:6px;width:100%;min-height:44px;box-sizing:border-box;background:transparent;color:inherit;border:1px solid currentColor';
  input.value=(context.moved?.get(ref.note)??ref.note)+'#'+ref.id;
  input.autocomplete='off';input.spellcheck=false;
  label.append(input);
  const apply=button('Apply to note'),cancel=button('Cancel');
  apply.type='submit';apply.style.marginRight='14px';
  const review=doc.createElement('pre'),help=doc.createElement('p');
  review.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere';
  help.setAttribute('role','status');
  form.append(label,review,help,apply,cancel);
  edit.replaceWith(form);input.focus();
  let draft;
  input.oninput=()=>{
   try{
    draft=repairReference(entry,ref,input.value);
    const row=s=>s.split(/\r?\n/)[ref.i];
    review.textContent='− '+row(entry.source)+'\n+ '+row(draft);
    help.textContent='Applying this change lets Volvelle read the named note and its linked inputs.';
    apply.disabled=false;
   }catch(error){review.textContent='';help.textContent=error.message;apply.disabled=true}
  };
  input.oninput();
  cancel.onclick=()=>{form.replaceWith(edit);edit.focus()};
  form.onsubmit=async event=>{
   event.preventDefault();
   if(apply.disabled)return;
   apply.disabled=input.disabled=cancel.disabled=true;
   try{await context.save(draft);help.textContent='Updated. Waiting for the saved note.'}
   catch(error){help.textContent=error.message;input.disabled=cancel.disabled=false}
  };
 };
}

export function clearRanges(host){
 const panel=host.shadowRoot?.querySelector('.ranges');
 if(panel)panel.dispatchEvent(new panel.ownerDocument.defaultView.Event('ranges-close'));
}

export function drawCalculation(host,entry,context){
 clearRanges(host);
 const open=Array.from(host.shadowRoot?.querySelectorAll('details')??[],node=>node.open);
 const repair=context?.review?(el,ref)=>{
  context.unresolved?.(el,ref);
  const offer=context.review();
  if(offer?.save)repairControl(entry,{...offer,moved:context.moved},el,ref);
 }:null;
 if(entry.tool==='decision')drawDecision(host,entry,repair,context?.trial);
 else drawMetric(host,entry,repair,context?.trial);
 host.shadowRoot.querySelectorAll('details').forEach((node,i)=>{node.open=!!open[i]});
}

// Browser integrations scope references to one enhance() call. Separate
// documents mounted on the same page must never resolve each other's IDs.
export function paintCalculation(host,figure){
 const {group,index}=figure;
 group.entries??=resolveCalculations(new Map([['',group.records]]));
 const slot=host.ownerDocument.createElement('div');
 host.replaceChildren(slot);
 drawCalculation(slot,group.entries[index],{trial:{
  documents:new Map([['',group.records]]),
  scope:'Only linked figures supplied by this page are included. Copy the revised block to keep your trial.'
 }});
 return ()=>{clearRanges(slot);slot.remove()};
}
