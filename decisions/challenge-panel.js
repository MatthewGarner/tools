import {prepareRanges} from '../volvelle/decision-ranges.js';
import {calculationsIn} from '../volvelle/metric-decision.js';
import {decimal} from '../volvelle/metrics.js';
import {caseMap,contrastOptions,directChance,directRanges,isolatedChance,previewTrial} from './switch-model.js';
import {analyseFutures,futuresMarkdown} from './two-futures.js';

let css;
function styles(){
 if(!css)css=new Promise((resolve,reject)=>{
  const link=document.createElement('link');
  link.rel='stylesheet';
  link.href=new URL('./challenge.css',import.meta.url).href;
  link.onload=resolve;
  link.onerror=()=>{css=null;link.remove();reject(Error('Unable to load the comparison. Try again.'))};
  document.head.append(link);
 });
 return css;
}
function add(el,tag,text='',cls=''){
 const node=document.createElement(tag);
 if(cls)node.className=cls;
 node.textContent=text;
 el.append(node);
 return node;
}
function button(el,text,fn,cls=''){
 const b=add(el,'button',text,cls);
 b.type='button';b.onclick=fn;
 return b;
}
const moneyUnit=u=>['£','€','$'].includes(u);
const fmt=n=>n&&Math.abs(n)<.01?Number(n.toPrecision(3)).toString():n.toLocaleString('en-GB',{maximumFractionDigits:2});
const amount=(n,u)=>moneyUnit(u)?(n<0?'−':'')+u+fmt(Math.abs(n)):fmt(n)+(u==='1'?'':' '+u);
const pct=p=>fmt(p*100)+'%';
const leader=names=>names.length===1?names[0]:'Tie · '+names.join(' / ');
const esc=s=>s.replace(/[\\\x60*_\[\]!#|~&$^]/g,'\\$&').replaceAll('<','&lt;').replaceAll('>','&gt;');
const crossing=s=>s.exact===pct(s.chance)?s.exact:'≈'+pct(s.chance)+' ('+s.exact+')';
function field(el,name,title,v,percent=false){
 const label=add(el,'label',title);
 const input=add(label,'input');
 input.type='number';input.step='any';input.inputMode='decimal';input.name=name;
 if(percent){input.min=0;input.max=100}
 if(v!==undefined)input.value=v;
 return input;
}
function read(input){
 if(!input.value||!input.validity.valid)throw Error('Check '+input.parentNode.firstChild.textContent+'.');
 return input.valueAsNumber;
}
function copyButton(parent,text,content){
 const b=button(parent,text,async()=>{
  const data=content();
  try{await navigator.clipboard.writeText(data);b.textContent='Copied'}
  catch{const t=add(parent,'textarea');t.readOnly=true;t.value=data;t.setAttribute('aria-label','Copy this text');t.select()}
 });
 return b;
}
function table(parent,columns,rows){
 const table=add(parent,'table');
 const tr=add(add(table,'thead'),'tr');
 for(const label of columns)add(tr,'th',label).scope='col';
 const body=add(table,'tbody');
 for(const cells of rows){
  const row=add(body,'tr');
  add(row,'th',cells[0]).scope='row';
  for(const value of cells.slice(1))add(row,'td',value);
 }
}
function modal(open,title){
 const el=add(document.body,'dialog','','switches');
 el.setAttribute('aria-label',title);
 const top=add(el,'div','','sw-top');
 add(top,'h2',title);
 button(top,'Close',()=>el.close());
 const body=add(el,'div','','sw-body');
 const observer=new MutationObserver(()=>{if(!open.isConnected)el.close()});
 observer.observe(open.getRootNode(),{childList:true,subtree:true});
 observer.observe(document.body,{childList:true,subtree:true});
 el.addEventListener('close',()=>{
  observer.disconnect();el.remove();
  if(open.isConnected)open.focus({preventScroll:true});
 },{once:true});
 el.showModal();
 return {el,body};
}

export async function showChallenge(open,{study,ranges,entry,entries,notes,current,example,commit,onTrial,initial,fromTrial=false}){
 await styles();
 if(!open.isConnected||current&&!current())return;
 if(!study){
  const docs=new Map(Array.from(notes,([name,text])=>[name,calculationsIn(text)]));
  study=prepareRanges(docs,{note:entry.path,source:entry.source});
  ranges=directRanges(study,entry);
 }
 const grid=caseMap(study,ranges);
 const {base,axes,points,risks,robust}=grid;
 const origin=fromTrial?'the displayed trial':'your note';
 const {currency,inputs,options,note,title,pinned}=study.catalogue;
 const money=n=>amount(n,currency);
 const {el,body}=modal(open,'What could change this?');
 const left=add(body,'section'),right=add(body,'section');
 const letter=i=>String(i+1);
 const keys=axes.map(({input,label})=>{
  const chance=entry&&directChance(entry,input);
  const name=chance?(input.title||chance.name.split(' › ')[0]):input.title?input.title+' · '+input.row:label;
  return {name,chance,display:n=>chance?pct(n):amount(n,input.unit)};
 });
 if(keys.length===2&&keys[0].name===keys[1].name)keys.forEach((k,i)=>k.name+=' · '+(i+1));
 const cols=axes[0].levels.length;
 const paired=axes.length===2;
 add(left,'small',paired?'Move two inputs together':'Change one input');
 add(left,'p','Now · '+leader(base.winners)+' · '+money(base.best),'sw-mobile');
 add(left,'h3',keys[0].name+' →');
 if(paired)add(left,'p',keys[1].name+' ↑','sw-axis');
 const map=add(left,'div','','sw-map');
 map.style.setProperty('--cols',cols);
 map.classList.toggle('single',!paired);
 if(paired)add(map,'span');
 const tick=(axis,n)=>{
  const k=keys[axis],unit=axes[axis].input.unit;
  const text=k.chance?pct(n):fmt(n);
  const span=add(map,'span',text.length>8?n.toExponential(1):text);
  span.title=amount(n,unit);
 };
 axes[0].levels.forEach(v=>tick(0,v));
 const buttons=points.map((point,i)=>{
  if(paired&&i%cols===0)tick(1,point.values[1]);
  const ids=point.winners?.map(w=>options.indexOf(w));
  const name=point.issue||leader(point.winners);
  const id=!ids?'×':ids.length===1?letter(ids[0]):'=';
  const b=button(map,id,()=>pick(point.values));
  b.dataset.leader=ids?.length===1?String(ids[0]):'other';
  b.setAttribute('aria-label',point.values.map((n,j)=>keys[j].name+' '+keys[j].display(n)).join(', ')+' · '+name);
  b.title=b.getAttribute('aria-label');
  b.tabIndex=i===0?0:-1;
  b.onkeydown=e=>{
   const step={ArrowRight:1,ArrowLeft:-1,ArrowUp:-cols,ArrowDown:cols}[e.key];
   if(!step)return;
   e.preventDefault();
   if(e.key==='ArrowLeft'&&i%cols===0||e.key==='ArrowRight'&&i%cols===cols-1)return;
   const next=buttons[i+step];
   if(next){next.focus();next.click()}
  };
  return b;
 });
 const legend=add(left,'div','','sw-key');
 options.forEach((label,i)=>{
  const key=add(legend,'span');
  add(key,'b',letter(i)).dataset.leader=String(i);
  add(key,'span',label);
 });
 if(points.some(p=>p.winners?.length>1))add(legend,'span','= Tie');
 const live=add(left,'p','','sw-axis');
 live.setAttribute('role','status');
 const context={entry,entries,notes};
 const editable=axes.map(({input})=>isolatedChance(context,input));
 const single=[];
 if(options.length<=6)for(const [i,axis] of axes.entries()){
  if(!editable[i])continue;
  const at=q=>grid.at(base.values.map((v,j)=>i===j?q:v));
  const rows=contrastOptions(at(0),at(1));
  if(study.catalogue.min)for(const r of rows){r.a=-r.a;r.b=-r.b}
  const result=analyseFutures({options:rows,probability:axis.input.value});
  for(const s of result.switches){
   const below=result.intervals.find(b=>b.to.fraction===s.fraction);
   const above=result.intervals.find(b=>b.from.fraction===s.fraction);
   single.push(keys[i].name+' · Tie at '+crossing(s)+'. '+
    (below?'Below, '+leader(below.winners)+'. ':'')+(above?'Above, '+leader(above.winners)+'.':''));
  }
 }
 if(single.length){
  const section=add(left,'details');
  add(section,'summary','Where does the choice change?');
  add(section,'p','Change just one chance. Hold the others at the values in '+origin+'.');
  for(const name of single)add(section,'p',name,'sw-axis');
 }
 add(left,'p','Select a square to compare its winner with '+origin+'. Each square is a trial. Area says nothing about likelihood.','sw-help');
 const limits=add(left,'details');
 add(limits,'summary','Which choice limits the loss?');
 if(!risks.length)add(limits,'p','× marks an impossible case. Resolve it before comparing worst losses.');
 else{
  add(limits,'p','Smallest worst loss · '+robust.join(' / '),'sw-answer');
  add(limits,'p','If you had to choose now, how far behind the best option could each finish? Only the displayed trials count. Select a row to see its worst case.');
  for(const r of risks){
   const b=button(limits,'',()=>{pick(r.worst.values);right.scrollIntoView({block:'nearest'})},'sw-risk');
   add(b,'span',r.label);add(b,'b',money(r.loss));
  }
 }
 const assumptions=add(left,'details');
 add(assumptions,'summary','Inputs and limits');
 for(const [i,{input,low,high}] of axes.entries()){
  add(assumptions,'p',keys[i].name+' · '+keys[i].display(low)+' to '+keys[i].display(high));
  add(assumptions,'p',(input.note||'This note')+' › '+input.id+' › '+input.row,'sw-help');
 }
 add(assumptions,'p','Each trial recalculates all the options together. Other inputs and pins stay fixed. Results are expected values. Tests and plans come later. A switch may lie between squares.');
 if(pinned.length)add(assumptions,'p','Pinned · '+pinned.join(', '));
 if(inputs.length>axes.length)add(assumptions,'p','Choose other inputs and ranges under Compare assumptions.');
 add(right,'small',fromTrial?'A · Displayed trial':'A · Your note');
 add(right,'h3',leader(base.winners)+' · '+money(base.best));
 add(right,'p',keys.map((k,i)=>k.name+' '+k.display(base.values[i])).join(' · '),'sw-help');
 add(right,'small','B · Try different inputs','trial-start');
 const edit=add(right,'div','','sw-fields');
 const fields=keys.map(({name,chance},i)=>field(edit,'axis'+i,name+(chance?' (%)':axes[i].input.unit==='1'?'':' ('+axes[i].input.unit+')'),undefined,!!chance));
 const answer=add(right,'div','','sw-trial');
 function pick(values){
  fields.forEach((f,i)=>f.value=keys[i].chance?Number((100*values[i]).toPrecision(15)):values[i]);
  update(values);
 }
 function update(specific){
  answer.replaceChildren();
  live.textContent='';
  buttons.forEach(b=>b.setAttribute('aria-pressed','false'));
  try{
   const values=specific??fields.map((f,i)=>keys[i].chance?Number((read(f)/100).toPrecision(15)):read(f));
   const other=grid.at(values);
   live.textContent=values.map((v,i)=>keys[i].display(v)).join(' · ')+' → '+leader(other.winners)+' · '+money(other.best);
   const selected=points.findIndex(p=>p.values.every((v,j)=>v===values[j]));
   if(selected>=0)buttons[selected].setAttribute('aria-pressed','true');
   buttons.forEach((b,i)=>b.tabIndex=i===Math.max(0,selected)?0:-1);
   const options=contrastOptions(base,other);
   add(answer,'h3',leader(other.winners)+' · '+money(other.best));
   table(answer,['Option','A · Note','B · Trial'],options.map(o=>[o.label,money(o.a),money(o.b)]));
   if(values.every((n,i)=>n===base.values[i])){
    add(answer,'p','Change a value or choose another square to compare two different settings.');
    return;
   }
   const settings=keys.map(({name,display},i)=>name+' · '+display(base.values[i])+' → '+display(values[i]));
   if(study.catalogue.min)add(answer,'p','Lower values win. Check the value of a report on the decision itself.');
   else button(answer,'Would a test help? →',()=>{
    const back=()=>{body.hidden=false;evidence.remove();el.scrollTop=0;answer.querySelector('button').focus({preventScroll:true})};
    body.hidden=true;
    const evidence=add(el,'div','','sw-body');
    learn(el,evidence,{options,currency,settings,example,back,origin,request:fromTrial?null:{kind:'contrast',note,title,ranges,values}});
   },'sw-next');
   if(onTrial)button(answer,'Try these inputs on the decision',()=>{onTrial(axes,values);el.close()});
   const snapshot=['## Two settings',...settings.map(esc),...options.map(o=>esc(o.label+' · '+money(o.a)+' → '+money(o.b)))];
   copyButton(answer,'Copy comparison',()=>snapshot.join('\n\n'));
   if(commit&&values.every((v,i)=>v===base.values[i]||editable[i]&&axes[i].input.note===note)){
    const review=add(answer,'details');
    add(review,'summary','Review changes to this note');
    review.ontoggle=()=>{
     if(!review.open||review.children.length>1)return;
     try{
      const draft=previewTrial(context,axes,values);
      for(const row of draft.changes){
       add(review,'strong',row.title+' · line '+row.line);
       add(review,'pre','− '+row.before+'\\n+ '+row.after);
      }
      add(review,'p','Apply the trial to this open copy. Undo restores all these changes together. Saved fallbacks stay fixed.');
      button(review,'Apply to note',()=>{
       if(!current()||!commit(draft.markdown)){review.textContent='Reopen the latest note before applying.';return}
       el.close();
      },'sw-next');
     }catch(error){add(review,'p',error.message,'sw-issue')}
    };
   }
  }catch(error){live.textContent=error.message;add(answer,'p',error.message,'sw-issue')}
 }
 fields.forEach(f=>f.oninput=()=>update());
 const valid=points.filter(p=>p.winners);
 // Prefer a counterexample that differs as little as possible in range
 // units. A worked example has an explicit, repeatable second setting.
 const distance=p=>p.values.reduce((s,v,i)=>s+Math.abs(v-base.values[i])/(axes[i].high-axes[i].low),0);
 const changed=valid.filter(p=>!p.winners.some(w=>base.winners.includes(w))).sort((a,b)=>distance(a)-distance(b));
 const first=changed[0]??valid.sort((a,b)=>distance(b)-distance(a))[0]??points[0];
 pick(initial??(example?[.75,.25]:first.values));
}

export async function priceBoundary(open,model){
 await styles();
 if(!open.isConnected)return;
 const {rows,first,second,unit,probability}=model;
 const {el,body}=modal(open,'Would a test help?');
 learn(el,body,{currency:unit,options:rows.map(r=>({label:r.name,a:r.second,b:r.first})),
  settings:['A · '+second,'B · '+first],probability:probability.chance});
}

function learn(el,body,{options,currency,settings,back,example,request,probability,origin}){
 const left=add(body,'section'),right=add(body,'section');
 if(back)button(left,'← Back to map',back);
 add(left,'h3','What is evidence worth?');
 settings.forEach(item=>add(left,'p',item,'sw-axis'));
 add(left,'p',back?'Suppose only two settings are possible. A uses '+origin+' and B uses the new inputs. The chance below is for the whole setting, separate from the chances inside it.':'Choose after one report. The test can give the wrong answer in either direction.');
 const p=field(left,'probability','Chance of B (%)',example?40:probability===undefined?undefined:Number((probability*100).toPrecision(15)),true);
 const slider=add(left,'input');
 slider.type='range';slider.min=0;slider.max=100;slider.step='.1';slider.setAttribute('aria-label','Adjust chance of B');
 const result=add(left,'div','','sw-limit');
 add(right,'small','One test before choosing');
 add(right,'h3','Would a test help?');
 add(right,'p','How often would the test report the correct setting? Include the total cost of waiting once.');
 const fields=add(right,'div','','sw-fields');
 const specificity=field(fields,'specificity','Right in A (%)',example?80:undefined,true);
 const sensitivity=field(fields,'sensitivity','Right in B (%)',example?80:undefined,true);
 const fee=field(fields,'fee','Test fee ('+currency+')',example?20:undefined);
 const delay=field(fields,'delay','Cost of waiting ('+currency+')',example?5:undefined);
 fee.min=delay.min=0;
 const output=add(right,'div','','sw-test');
 output.setAttribute('aria-live','polite');
 const actions=add(right,'div','','sw-actions');
 const money=n=>amount(n,currency);
 const ratio=f=>Number((read(f)/100).toPrecision(15));
 function calculate(){
  result.replaceChildren();output.replaceChildren();actions.replaceChildren();
  slider.hidden=!p.value;slider.value=p.value;
  if(!p.value){add(result,'p','Enter your estimate to see which option leads.');return}
  let into= result;
  try{
   const probability=ratio(p);
   const pricing=[specificity,sensitivity,fee,delay];
   const ready=pricing.every(f=>f.value);
   const model=analyseFutures({options,probability});
   add(result,'small','Without a test');
   add(result,'h3',leader(model.winners)+' · '+money(model.best));
   const bar=add(result,'div','','sw-strip');
   bar.setAttribute('aria-hidden','true');
   for(const band of model.intervals){
    const v=add(bar,'i');
    v.style.width=(band.to.chance-band.from.chance)*100+'%';
    v.dataset.leader=String(options.findIndex(o=>o.label===band.winners[0]));
   }
   add(bar,'b').style.left=100*probability+'%';
   if(model.switches.length)for(const b of model.intervals)add(result,'p',pct(b.from.chance)+' – '+pct(b.to.chance)+' · '+leader(b.winners),'sw-help');
   for(const s of model.switches)add(result,'p','Tie at '+crossing(s)+' · '+s.winners.join(' / '),'sw-help');
   if(!model.switches.length)add(result,'p','The same choice leads throughout.','sw-help');
   add(result,'p','Perfect evidence is worth at most '+money(model.evpi)+'.','sw-answer');
   const method=add(result,'details');
   add(method,'summary','See expected values');
   table(method,['Option','A','B','Average'],model.options.map(o=>[o.label,money(o.a),money(o.b),money(o.expected)]));
   add(method,'p','Each average weights A by '+pct(1-probability)+' and B by '+pct(probability)+'. Compare the best average with choosing separately after knowing the setting.','sw-help');
   into=output;
   const test=ready?{specificity:ratio(specificity),sensitivity:ratio(sensitivity),fee:read(fee),delay:read(delay)}:null;
   let full=model;
   if(test){
    full=analyseFutures({options,probability,test});
    const {net,gross,breakEvenFee,signals}=full.test;
    add(output,'h3',net>0?'Testing adds '+money(net):net<0?'Acting now saves '+money(-net):'Both break even');
    add(output,'p',money(gross)+' of information − '+money(test.fee)+' fee − '+money(test.delay)+' waiting.');
    add(output,'p',breakEvenFee===null?'Waiting alone costs more than the information is worth.':'Break-even fee after waiting · '+money(breakEvenFee),'sw-answer');
    for(const s of signals){
     const row=add(output,'div','','sw-signal');
     add(row,'strong','Report '+s.report+' · '+(s.chance?leader(s.winners):'Impossible'));
     if(s.chance)add(row,'p',pct(s.chance)+' chance of this report. Chance of B becomes '+pct(s.posterior)+'.','sw-help');
    }
   }else add(output,'p','Enter both accuracies and costs to price a test. Use zero for no cost.');
   const heading=settings.map(esc).join('\n\n')+'\n\n';
   copyButton(actions,test?'Copy test and comparison':'Copy comparison only',()=>heading+futuresMarkdown(full,currency));
   const how=add(actions,'details');
   add(how,'summary','How to check this');
   add(how,'p','For each report, weight A and B by how likely that report is in each setting. Choose the best updated average. Weight those choices by the chance of each report, subtract the best value without a test, then deduct both costs. All amounts use the same unit. Displayed values are rounded.');
   if(request){
    add(how,'p','Settings include note names and inputs. Supply the original notes separately to the study command.');
    copyButton(how,'Copy JSON settings',()=>JSON.stringify({...request,probability,test},null,2));
   }
  }catch(error){add(into,'p',error.message,'sw-issue')}
 }
 slider.oninput=()=>{p.value=slider.value;calculate()};
 for(const f of [p,specificity,sensitivity,fee,delay])f.oninput=calculate;
 if(example)add(left,'p','The 40% chance, test quality and costs are examples. Try your own estimates.','sw-help');
 calculate();el.scrollTop=0;
 p.focus({preventScroll:true});
}
