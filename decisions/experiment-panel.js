import {priceDesigns,maxTests} from './experiment-model.js';
import {action,assumptionMap,days,experimentBrief,experimentTree,finding,percent,ranking,stopAt} from './experiment-handoff.js';
import {standaloneButton} from '../volvelle/metric-view.js';

const css=`
.experiments h3,.experiments h4{margin:12px 0 6px;text-wrap:balance}
.experiments h4{font-size:17px}
.experiments h3:focus,.experiments .answer:focus{outline:none}
.experiments .actions{gap:2px 18px}
.experiments fieldset{display:grid;min-width:0;padding:10px 0 16px;margin:18px 0 0;gap:10px;border:0;border-top:1px solid var(--rule)}
.experiments legend{font-weight:650;padding:0 10px 0 0}
.experiments .pair,.experiments .fees{display:grid;gap:10px;align-items:end}
.experiments .pair{grid-template-columns:1fr 1fr}
.experiments label{text-wrap:balance}
.experiments button{line-height:1.35;text-align:left}
.experiments [hidden]{display:none}
.experiments .check:not([hidden]){display:flex;gap:10px;align-items:center;min-height:44px;background:var(--tint);padding:8px;cursor:pointer}
.experiments .check input{width:20px;height:20px;margin:0;flex-shrink:0;accent-color:var(--accent)}
.experiments .rank{margin:4px 0 16px;border-block:1px solid var(--rule)}
.experiments .design{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 12px;align-items:baseline;text-decoration:none;width:100%;padding:10px 6px 14px;font-variant-numeric:tabular-nums}
.experiments .design+.design{border-top:1px solid var(--rule)}
.experiments .design:hover strong,.experiments .design:focus-visible strong{text-decoration:underline;text-underline-offset:3px}
.experiments .design[aria-pressed=true]{background:var(--tint)}
.experiments .design[aria-pressed=true] strong:before{content:'✓ '}
.experiments .design span{font-weight:400;font-size:14px;grid-column:1/-1}
.experiments b{font-size:18px}
.experiments .ruler,.experiments .line{display:block;position:relative;background:var(--rule);height:5px;margin:6px 0 2px;grid-column:1/-1}
.experiments .ruler:before{content:'';position:absolute;top:-3px;height:11px;left:50%;width:1px;background:currentColor}
.experiments .ruler i{position:absolute;background:currentColor;top:0;height:100%}
.experiments .design[aria-pressed=true] .ruler i{background:var(--accent)}
.experiments .signal{margin-top:12px}
.experiments .likelihood{display:flex;gap:0 8px;align-items:baseline;justify-content:space-between;flex-wrap:wrap}
.experiments .line{margin:13px 7px 12px;height:3px}
.experiments .line i{position:absolute;top:50%;width:0;height:14px;transform:translate(-50%,-50%);border-left:2px solid currentColor}
.experiments .line i.updated{width:11px;height:11px;border-radius:50%;border:1px solid currentColor;background:var(--accent)}
.experiments .method,.experiments .copies{border-top:1px solid var(--rule);margin-top:14px}
.experiments .copies button{display:block}
.experiments .copies p:empty{display:none}
.experiments .method summary{min-height:44px;line-height:1.4;padding:12px 0;box-sizing:border-box}
.experiments .answer,.experiments h3{scroll-margin-top:14px}
@container(min-width:260px){.experiments .fees{grid-template-columns:1fr 1fr 1fr}}
@container(max-width:255px){.experiments .pair{grid-template-columns:minmax(0,1fr)}.experiments .design{grid-template-columns:minmax(0,1fr)}}
`;

const examples=[
 {name:'Quick check',n:10,accuracy:.8,secondAccuracy:.8,setup:10,perUnit:2,days:1},
 {name:'Longer check',n:40,accuracy:.9,secondAccuracy:.9,setup:5,perUnit:3,days:4}
];
const reveal=el=>{el.tabIndex=-1;el.focus({preventScroll:true});el.scrollIntoView({block:'start'})};

export function showTests({box,add,make,entry,study,money,example,back}){
 add(box,'style',css);
 const {currency,test:c}=study.catalogue;
 const nav=add(box,'div','','actions');
 make(nav,'Back to assumptions',back);
 const edit=add(box,'div'),result=add(box,'section','','answer');
 const heading=add(edit,'h3','Which test is worth running?');
 add(edit,'p','Each test gives one report. Estimate how often that report would be correct for each true outcome, using this sample size.');
 add(edit,'p','A larger sample changes the fee. You decide whether it changes either accuracy. Count waiting costs only once.','help');
 if(example)add(edit,'p','The starting tests and costs are examples.','help');
 else if(entry.experiment)add(edit,'p','The saved test fee starts in Setup. If that fee includes delay, leave the daily cost at zero.','help');
 const number=(parent,text,initial,mode='decimal')=>{
  const el=add(add(parent,'label',text),'input');
  el.type='text';el.inputMode=mode;el.spellcheck=false;
  if(initial!=null)el.value=initial;
  return el;
 };
 const rate=number(edit,'Cost of waiting per day ('+currency+')',example?10:0);
 let edited=false;
 const fields=add(edit,'div'),rows=[];
 const buttons=add(edit,'div','','actions'),issue=add(edit,'p');
 issue.setAttribute('role','alert');
 const more=make(buttons,'Add test',()=>{edited=true;append().name.focus()});
 make(buttons,'Compare tests',calculate,'price-run');
 function update(){
  rows.forEach(({legend,remove},i)=>{
   legend.textContent='Test '+(i+1);
   remove.hidden=rows.length===1;
   remove.setAttribute('aria-label','Remove test '+(i+1));
  });
  more.hidden=rows.length>=maxTests;issue.textContent='';
 }
 function append(initial={}){
  const group=add(fields,'fieldset'),legend=add(group,'legend');
  const first=add(group,'div','','pair');
  const name=number(first,'Test name',initial.name,'text');name.maxLength=80;
  const n=number(first,'Sample size',initial.n,'numeric');
  const quality=add(group,'div','','pair');
  const percentage=value=>value===undefined?'':Number((value*100).toPrecision(15));
  const accuracy=number(quality,'Correct if '+c.first+' (%)',percentage(initial.accuracy));
  const secondAccuracy=number(quality,'Correct if '+c.second+' (%)',percentage(initial.secondAccuracy));
  const check=add(group,'label','','check'),confirmed=add(check,'input');
  confirmed.type='checkbox';check.hidden=true;
  add(check,'span','Both report rates apply to this new sample size.');
  const fees=add(group,'div','','fees');
  const setup=number(fees,'Setup ('+currency+')',initial.setup??0);
  const perUnit=number(fees,'Per item ('+currency+')',initial.perUnit??0);
  const days=number(fees,'Days to wait',initial.days??0);
  const remove=make(group,'Remove test',()=>{
   edited=true;rows.splice(rows.indexOf(row),1);group.remove();update();rows.at(-1).name.focus();
  });
  const row={legend,name,n,accuracy,secondAccuracy,setup,perUnit,days,remove,confirmed,check,prior:initial.n};
  n.oninput=()=>{
   check.hidden=row.prior===undefined||+n.value===row.prior;
   confirmed.checked=false;
  };
  rows.push(row);update();return row;
 }
 function calculate(){
  issue.textContent='';
  try{
   const read=(el,scale=1)=>{
    if(!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(el.value.trim())){
     el.focus();throw Error('Enter a non-negative number for '+el.parentElement.textContent+'.');
    }
    const value=Number(el.value)/scale;
    if(scale===100&&value>1){el.focus();throw Error('Enter each correct report rate from 0 to 100%.')}
    return value;
   };
   const dayCost=read(rate);
   const tests=rows.map(r=>{
    if(!r.check.hidden&&!r.confirmed.checked){r.confirmed.focus();throw Error('Check both rates for the new sample size.')}
    return {name:r.name.value,n:read(r.n),accuracy:read(r.accuracy,100),secondAccuracy:read(r.secondAccuracy,100),
     setup:read(r.setup),perUnit:read(r.perUnit),days:read(r.days)};
   });
   const model=priceDesigns(study,{dayCost,tests});
   rows.forEach((r,i)=>{r.prior=tests[i].n;r.check.hidden=true;r.confirmed.checked=false});
   result.replaceChildren();
   report(result,add,make,entry,model,money,example&&!edited,()=>{
    result.hidden=true;edit.hidden=false;reveal(heading);
   });
   edit.hidden=true;result.hidden=false;reveal(result);
  }catch(error){
   issue.textContent=error.message;
   (error.field==='dayCost'?rate:rows[error.index]?.[error.field])?.focus();
  }
 }
 box.oninput=e=>{e.stopPropagation();edited=true;issue.textContent=''};
 box.onkeydown=e=>{
  if(e.key==='Enter'&&e.target.matches('input')){e.preventDefault();calculate()}
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();back()}
 };
 if(example){examples.forEach(append);calculate()}
 else{
  const current=entry.experiment;
  append(current?{...current,name:'Current test',setup:current.cost,n:null}:undefined);
  result.hidden=true;reveal(heading);
 }
}

function report(box,add,make,entry,model,money,example,edit){
 const {tests,choice:c,now,cutoff,leaders,evpi}=model;
 add(box,'small',example?'Example tests & costs':'Experiment comparison');
 add(box,'h3',finding(model,money));
 const best=tests.reduce((a,b)=>a.net>=b.net?a:b);
 add(box,'p','Act now · '+action(model,now)+' for '+money(now.best)+'. '+best.name+' returns '+money(best.afterFee)+' after costs.');
 const actions=add(box,'div','','actions');
 make(actions,'Edit tests',edit,'price-run');
 add(box,'p','Choose a test to inspect it. Bars show the gain or loss against acting now.','help');
 const rank=add(box,'div','','rank');
 const detail=add(box,'div');
 const largest=Math.max(...tests.map(t=>Math.abs(t.net)));
 function select(test){
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(tests[i]===test)));
  detail.replaceChildren();
  add(detail,'h4',test.name+' · '+test.n+(test.n===1?' observation':' observations'));
  add(detail,'p',money(test.evsi)+' for better information, less '+money(test.cost)+' in fees and '+money(test.delay)+' for waiting.');
  add(detail,'p','Before the test, “'+c.first+'” has a '+percent(c.p)+' chance. '+(cutoff===null?'One option is at least as good for every probability.':
   'The mark shows where the options tie, near '+percent(cutoff)+'.')+' The dots show the updated chances.','help');
  for(const [i,s] of test.signals.entries()){
   const line=add(detail,'div','','signal'),label=i?c.second:c.first;
   const head=add(line,'div','','likelihood');
   add(head,'strong','Report of “'+label+'”');
   add(head,'span',s.chance?percent(s.chance)+' likely':'Impossible');
   if(!s.chance)continue;
   const track=add(line,'div','','line');track.setAttribute('aria-hidden','true');
   if(cutoff!==null)add(track,'i').style.left=100*cutoff+'%';
   add(track,'i','','updated').style.left=100*s.posterior+'%';
   add(line,'p',percent(s.posterior)+' chance of “'+c.first+'”.');
   add(line,'strong',(s.switches?'Switch to ':s.switches===false?'Stay with ':'Choose ')+action(model,s)+' · '+money(s.best));
   add(line,'p','Even perfect evidence from here adds at most '+money(s.remaining)+'.','help');
  }
  add(detail,'h4','When to stop');
  add(detail,'p',stopAt(test,money));
  if(tests.length>1)add(detail,'p',ranking(test,money),'changed');
  add(detail,'p','Plan for one report at the agreed sample size. Stop if another study costs at least the value of perfect evidence left after that report. A cheaper study still needs its own analysis.','help');
  const method=add(detail,'details','','method');
  add(method,'summary','How this was calculated');
  add(method,'p',c.option+' pays '+money(c.x)+' for “'+c.first+'” or '+money(c.y)+' for “'+c.second+'”. '+c.alternative+' pays '+money(c.fallback)+' either way.');
  add(method,'p','The whole test reports “'+c.first+'” correctly '+percent(test.accuracy)+' of the time and “'+c.second+'” correctly '+percent(test.secondAccuracy)+' of the time. Sample size only changes the fee.');
  add(method,'p','For each report, multiply each outcome’s original chance by how often it produces that report. The sum gives the report chance. Divide the first product by the sum for the updated chance of “'+c.first+'”.');
  add(method,'p','Weight the best response by each report’s chance and subtract the value of acting now. Perfect information today would add '+money(evpi)+'.');
  add(method,'p',money(test.setup)+' setup + '+test.n+' × '+money(test.perUnit)+' + '+days(test.days)+' at '+money(model.dayCost)+' per day = '+money(test.total)+'.');
  if(tests.length>1)add(method,'p','To find the winning daily costs, compare each test’s gain before waiting minus its days × daily cost. Acting now has zero gain. Durations and report quality stay fixed.');
  add(method,'p','Assumes fixed payoffs, one report and no change to the outcomes from testing. The estimates give no rule for peeking early or repeating the test. Displayed values are rounded.');
  standaloneButton(method,add,()=>JSON.stringify({dayCost:model.dayCost,
   tests:tests.map(({name,n,accuracy,secondAccuracy,setup,perUnit,days})=>({name,n,accuracy,secondAccuracy,setup,perUnit,days}))
  },null,2),'Copy test settings','Copied JSON for all tests, without notes or paths.');
  const copies=add(detail,'div','','copies');
  add(copies,'p','The brief and unplaced assumptions cover '+test.name+'. The fixed decision compares all designs using the best response to each report.','help');
  const copy=(name,fn)=>standaloneButton(copies,add,fn,'Copy '+name,'Copied '+name+'. This copy is independent.');
  copy('experiment brief',()=>experimentBrief(model,test));
  copy('assumption map',()=>assumptionMap(model,test,entry.source));
  copy('fixed decision',()=>experimentTree(model,entry.source));
 }
 const buttons=tests.map(test=>{
  const button=make(rank,'',()=>select(test),'design');
  add(button,'strong',test.name);
  add(button,'b',(test.net>0?'+':'')+money(test.net));
  add(button,'span',test.n+(test.n===1?' observation · ':' observations · ')+days(test.days)+' · '+money(test.total)+' total');
  const ruler=add(button,'i','','ruler');ruler.setAttribute('aria-hidden','true');
  const bar=add(ruler,'i');
  bar.style[test.net<0?'right':'left']='50%';
  bar.style.width=(largest?50*Math.abs(test.net)/largest:0)+'%';
  return button;
 });
 select(tests.find(t=>leaders.includes(t.name))||best);
}
