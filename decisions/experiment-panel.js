import {priceDesigns,maxTests,testChoice,testSettings} from './experiment-model.js';
import {experimentAmount,objective,sharedEvent,signalName,chances,payoffs,reportRates,fee,sample,action,assumptionMap,days,experimentBrief,experimentTree,finding,percent,ranking,stopAt} from './experiment-handoff.js';
import {standaloneButton} from '../volvelle/metric-view.js';

// This style leaves with the comparison, restoring the normal linked grid.
const css=`
.experiments{min-width:0;overflow-wrap:anywhere;font-family:var(--calculation-body,inherit);font-size:16px;line-height:1.45}
.experiments h3{font:500 clamp(26px,6cqw,36px)/1.12 var(--calculation-display,Georgia,serif);letter-spacing:-.025em}
.experiments p{margin:6px 0}
.experiments .help{font-size:14px}
.experiments .actions{display:flex;flex-wrap:wrap;align-items:center}
.experiments button{min-height:44px;font:inherit;font-weight:650;border:0;background:none;color:inherit;padding:0;cursor:pointer;text-decoration:underline;text-underline-offset:4px;max-width:100%;overflow-wrap:anywhere}
.experiments .price-run{background:var(--ink);color:var(--paper);padding:5px 16px;text-decoration:none;border-radius:3px}
.experiments summary{min-height:44px;cursor:pointer;font-weight:600}
.experiments label{display:block;min-width:0;font-size:16px;font-weight:550}
.experiments .test-grid input,.experiments .day-cost input,.experiments select{display:block;box-sizing:border-box;min-width:0;width:100%;height:44px;margin-top:4px;padding:6px;font:400 16px/1 var(--calculation-body,system-ui,sans-serif);border:1px solid var(--rule);border-radius:3px;background:var(--paper,Canvas);color:inherit}
.experiments :is(button,select,input,summary):focus-visible{outline:2px solid currentColor;outline-offset:2px}
.experiments [role=alert]:not(:empty){margin:14px 0;font-weight:600}
.experiments b,.experiments input:not([inputmode=text]),.experiments .likelihood span,.experiments .first-test strong,.experiments .numeric{font-family:var(--calculation-number,inherit);font-variant-numeric:tabular-nums}
.experiments .policy{display:block;margin:6px 0}
.experiments .test-grid input[inputmode=text]{font-family:var(--calculation-body,system-ui,sans-serif)}
.experiments input:not([type=checkbox]){border-bottom:1px solid currentColor}
.experiments .intro{margin:12px 0 18px}
.experiments .intro .actions{margin-block:12px}
.experiments .total{display:flex;justify-content:space-between;gap:4px 16px;align-items:baseline;flex-wrap:wrap;padding:8px 0;border-bottom:1px solid var(--rule)}
.experiments .total b{font-weight:500}
.experiments .costs{border-left:2px solid var(--accent);padding-left:12px}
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
.experiments .first-tests{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:6px;margin-top:10px}
.experiments .first-test{display:flex;align-items:baseline;justify-content:space-between;flex-wrap:wrap;gap:4px;padding:10px;border:1px solid var(--rule);text-decoration:none;font-variant-numeric:tabular-nums}
.experiments .first-test[aria-pressed=true]{border-color:currentColor;background:var(--tint)}
.experiments .first-test[aria-pressed=true] span:before{content:'✓ '}
.experiments .branch-rule{min-width:0;padding:12px 0 0;border-top:2px solid var(--rule)}
.experiments .branch-rule .last-action{border-left:2px solid var(--accent);padding-left:10px;margin:10px 0;font-size:15px}
.experiments .policy-report h3{color:var(--accent)}
.experiments .method,.experiments .copies{border-top:1px solid var(--rule);margin-top:14px}
.experiments .copies button{display:block}
.experiments .copies p:empty{display:none}
.experiments .method summary{min-height:44px;line-height:1.4;padding:12px 0;box-sizing:border-box}
.experiments .answer,.experiments h3{scroll-margin-top:14px}
@container(min-width:260px){.experiments .fees{grid-template-columns:1fr 1fr 1fr}}
@container(max-width:255px){.experiments .pair{grid-template-columns:minmax(0,1fr)}.experiments .design{grid-template-columns:minmax(0,1fr)}}
.experiments .cases{display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr))}
.experiments .cases .signal{min-width:0;margin-top:0}
:host([data-type=decision]){grid-column:1/-1}
.experiments .answer,.experiments h3{scroll-margin-top:50px}
.experiments p{max-width:77ch}
.experiments .cases{margin:14px 0}
.experiments .cases .signal{padding:14px 0 6px;border-top:1px solid var(--rule)}
@container(min-width:740px){
 .experiments .intro,.experiments .test-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);column-gap:5%;align-items:start}
 .experiments .intro>div{min-width:0}
 .experiments .test-grid fieldset:only-child{grid-column:1/-1}
 .experiments .copies{display:flex;flex-wrap:wrap;column-gap:24px}
 .experiments .copies p{flex-basis:100%;max-width:none}
 .experiments .copies button{display:inline-block}
 .experiments .day-cost{max-width:22em}
 .experiments .cases{column-gap:26px}
}

`;

const examples=[
 {name:'Quick check',n:10,accuracy:.8,secondAccuracy:.8,setup:10,perUnit:2,days:1},
 {name:'Longer check',n:40,accuracy:.9,secondAccuracy:.9,setup:5,perUnit:3,days:4}
];
const reveal=el=>{el.tabIndex=-1;el.focus({preventScroll:true});el.scrollIntoView({block:'start'})};

export function showTests({box,add,make,entry,study,money,example,back,backLabel='Back to assumptions',
 choice:c=testChoice(study,entry),matrix,initial,onChange}){
 const saved=initial&&priceDesigns(study,initial);
 box.classList.add('experiments');
 add(box,'style',css+(matrix?.matrixStyle||''));
 const {currency}=study.catalogue;
 const nav=add(box,'div','','actions');
 make(nav,backLabel,back);
 if(!money||!/^[£$€]$/.test(currency))money=experimentAmount(currency);
 const edit=add(box,'div'),result=add(box,'section','','answer');
 const heading=add(edit,'h3','Which test is worth running?');
 add(edit,'p',matrix?'Name the possible reports from the whole test. For each true outcome, estimate the chance of each report at this sample size. Each row must add to 100%.':
  'Each test gives one report. Estimate how often that report would be correct for each true outcome, using this sample size.');
 add(edit,'p','For a flat fee, enter it in Setup. Leave sample size blank and per item at zero. For a total delay cost, use one day. Count waiting costs only once.','help');
 if(c.shared)add(edit,'p',sharedEvent);
 if(study.catalogue.min)add(edit,'p',objective(study.catalogue),'help');
 if(example)add(edit,'p','The starting tests and costs are examples.','help');
 else if(entry.experiment)add(edit,'p','The saved test fee starts in Setup. If that fee includes delay, leave the daily cost at zero.','help');
 const number=(parent,text,initial,mode='decimal')=>{
  const el=add(add(parent,'label',text),'input');
  el.type='text';el.inputMode=mode;el.spellcheck=false;
  if(initial!=null)el.value=initial;
  return el;
 };
 const rate=number(edit,'Cost of waiting per day ('+currency+')',saved?.dayCost??(example?10:0));
 rate.parentElement.className='day-cost';
 let edited=false;
 const fields=add(edit,'div','','test-grid'),rows=[];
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
  const percentage=value=>value===undefined?'':Number((value*100).toPrecision(15));
  let accuracy,secondAccuracy,grid;
  if(matrix)grid=matrix.reportFields({group,choice:c,initial,number,percentage,make,add});
  else{
   const quality=add(group,'div','','pair');
   accuracy=number(quality,'Correct if '+c.first+' (%)',percentage(initial.accuracy));
   secondAccuracy=number(quality,'Correct if '+c.second+' (%)',percentage(initial.secondAccuracy));
  }
  const check=add(group,'label','','check'),confirmed=add(check,'input');
  confirmed.type='checkbox';check.hidden=true;
  add(check,'span',matrix?'All report rates apply to this new sample size.':'Both report rates apply to this new sample size.');
  const fees=add(group,'div','','fees');
  const setup=number(fees,'Setup ('+currency+')',initial.setup??0);
  const perUnit=number(fees,'Per item ('+currency+')',initial.perUnit??0);
  const days=number(fees,'Days to wait',initial.days??0);
  const remove=make(group,'Remove test',()=>{
   edited=true;rows.splice(rows.indexOf(row),1);group.remove();update();rows.at(-1).name.focus();
  });
  const row={legend,name,n,accuracy,secondAccuracy,grid,setup,perUnit,days,remove,confirmed,check,prior:initial.n,responses:initial.responses};
  n.oninput=()=>{
   check.hidden=row.prior===undefined||(n.value.trim()===''?null:+n.value)===row.prior;
   confirmed.checked=false;
  };
  rows.push(row);update();return row;
 }
 function display(model,active,focus){
  result.replaceChildren();
  const design=testSettings(model);
  model.tests.forEach((test,i)=>{rows[i].responses=test.responses});
  const editTests=()=>{
   result.hidden=true;edit.hidden=false;reveal(heading);
  };
  const respond=(test,index,value)=>{
   const n=model.tests.indexOf(test);
   const responses=test.responses?.slice()??[null,null];
   if(index===null)responses.fill(null);
   else responses[index]=value;
   const next=testSettings(model);
   next.tests[n].responses=responses;
   display(priceDesigns(study,next),n,index??0);
  };
  report(result,add,make,entry,model,money,example&&!edited,matrix,editTests,respond,active);
  edit.hidden=true;result.hidden=false;
  if(focus===undefined)reveal(result);
  else (result.querySelector('[data-response="'+focus+'"]')??result.querySelector('select'))?.focus({preventScroll:true});
  onChange?.(design,model);
 }
 function calculate(){
  issue.textContent='';
  try{
   const read=(el,scale=1)=>{
    if(!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(el.value.trim())){
     el.focus();throw Error('Enter a non-negative number for '+el.parentElement.textContent+'.');
    }
    const value=Number(el.value)/scale;
    if(scale===100&&value>1){el.focus();throw Error(matrix?'Enter each report rate from 0 to 100%.':'Enter each correct report rate from 0 to 100%.')}
    return value;
   };
   const dayCost=read(rate);
   const tests=rows.map(r=>{
    if(!r.check.hidden&&!r.confirmed.checked){r.confirmed.focus();throw Error(matrix?'Check all report rates for the new sample size.':'Check both rates for the new sample size.')}
    return {name:r.name.value,n:r.n.value.trim()===''?null:read(r.n),
     ...(matrix?r.grid.read(read):{accuracy:read(r.accuracy,100),secondAccuracy:read(r.secondAccuracy,100)}),
     setup:read(r.setup),perUnit:read(r.perUnit),days:read(r.days),responses:r.responses};
   });
   const model=priceDesigns(study,{dayCost,tests});
   rows.forEach((r,i)=>{r.prior=tests[i].n;r.check.hidden=true;r.confirmed.checked=false});
   display(model);
  }catch(error){
   issue.textContent=error.message;
   if(error.field==='conditionals')rows[error.index]?.grid.focus(error.row,error.column);
   else (error.field==='dayCost'?rate:rows[error.index]?.[error.field])?.focus();
  }
 }
 box.oninput=e=>{e.stopPropagation();edited=true;issue.textContent=''};
 box.onkeydown=e=>{
  if(e.key==='Enter'&&e.target.matches('input')){e.preventDefault();calculate()}
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();back()}
 };
 if(saved){saved.tests.forEach(append);display(saved)}
 else if(example){(Array.isArray(example)?example:examples).forEach(append);calculate()}
 else{
  const current=entry.experiment;
  append(current?{...current,name:'Current test',setup:current.cost,n:null}:undefined);
  result.hidden=true;reveal(heading);
 }
}

function report(box,add,make,entry,model,money,example,matrix,edit,respond,active){
 const {tests,choice:c,now,cutoff,leaders,evpi}=model;
 const intro=add(box,'div','','intro');
 const summary=add(intro,'div'),designs=add(intro,'div');
 add(summary,'small',example?'One test · Example costs':tests.length>1?'Compare one test at a time':
  (tests[0].n===null?'Fixed quote · ':'')+(tests[0].responses?'Your responses':'Best available responses'));
 const headline=add(summary,'h3',finding(model,money));
 headline.setAttribute('role','status');
 if(example&&matrix)add(summary,'p','A small hall guarantees '+money(c.fallback)+'. The outdoor stage depends on turnout. Waiting costs '+money(model.dayCost)+' a day in lost publicity.');
 const best=tests.reduce((a,b)=>a.net>=b.net?a:b);
 const totals=tests.length===1?designs:summary;
 function total(label,value){
  const row=add(totals,'div','','total');
  add(row,'span',label);add(row,'b',money(value));
 }
 total('Act now · '+action(model,now),now.best);
 total(best.name+' · after costs',best.afterFee);
 if(model.min)add(totals,'p','Lower totals win. A positive gain is a saving.','help');
 if(c.shared)add(summary,'p',sharedEvent,'help');
 const actions=add(summary,'div','','actions');
 make(actions,'Edit tests',edit,'price-run');
 if(tests.length>1)add(designs,'p','Choose a test to inspect it. Bars show the gain or loss against acting now.','help');
 const rank=add(designs,'div','','rank');rank.hidden=tests.length===1;
 const detail=add(box,'div');
 const largest=Math.max(...tests.map(t=>Math.abs(t.net)));
 function select(test){
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(tests[i]===test)));
  detail.replaceChildren();
  if(tests.length>1||test.n!==null)add(detail,'h4',test.name+' · '+sample(test));
  const cost='Information worth '+money(test.evsi)+(test.responses?' − '+money(test.loss)+' for your responses':'');
  add(detail,'p',cost+' − '+money(test.cost)+' to test'+(test.delay?' − '+money(test.delay)+' for waiting':'')+'.','costs');
  const marks=model.cutoffs??(cutoff===null?[]:[cutoff]);
  if(matrix){
   add(detail,'p','Before the test · '+chances(c,now.posterior));
   add(detail,'p','The ticks mark those starting chances. The bars show how each report changes them.','help');
  }else add(detail,'p','Before the test, “'+c.first+'” has a '+percent(c.p)+' chance. '+(!marks.length?'The same options lead throughout.':
   'The leading options tie near '+marks.map(percent).join(' and ')+'.')+' The dots show the updated chances.','help');
  const cases=add(detail,'div','','cases');
  for(const [i,s] of test.signals.entries()){
   const line=add(cases,'div','','signal'),label=signalName(c,test,i);
   const head=add(line,'div','','likelihood');
   add(head,'strong','Report of “'+label+'”');
   add(head,'span',s.chance?percent(s.chance)+' likely':'Impossible');
   if(!s.chance)continue;
   if(matrix){
    matrix.updatedChances(add,line,c,s);
   }else{
    const track=add(line,'div','','line');track.setAttribute('aria-hidden','true');
    for(const mark of marks)add(track,'i').style.left=100*mark+'%';
    add(track,'i','','updated').style.left=100*s.posterior+'%';
    add(line,'p',percent(s.posterior)+' chance of “'+c.first+'”.');
   }
   if(s.selected){
    add(line,'strong',s.selected+' · '+money(s.value),'policy');
    add(line,'p','Best response · '+action(model,s)+' · '+money(s.best),'help');
   }else add(line,'strong',(s.switches?'Switch to ':s.switches===false?'Stay with ':'Choose ')+action(model,s)+' · '+money(s.best),'policy');
   if(matrix&&s.action)add(line,'p',s.action===c.option?c.alternative+' · '+money(c.fallback)+'.':
    c.option+(model.min?' would cost ':' would return ')+money(s.expected)+' on average.','help');
   if(s.choices){
    const field=add(line,'label','Action after a “'+label+'” report');
    const input=add(field,'select');
    input.dataset.response=i;
    add(input,'option','Auto · best response').value='';
    for(const item of s.choices)add(input,'option',item.name+' · '+money(item.value)).value=item.name;
    input.value=s.selected??'';
    input.onchange=()=>respond(test,i,input.value||null);
   }
   add(line,'p','Perfect evidence from here is worth at most '+money(s.remaining)+'.','help');
  }
  if(test.responses){
   if(tests.length>1)add(detail,'p','Your responses give '+money(test.afterFee)+' after costs. Relative to acting now, the gain is '+money(test.net)+'.','changed');
   make(detail,'Use best responses',()=>respond(test,null));
  }
  add(detail,'h4','When to stop');
  add(detail,'p',stopAt(test,money));
  if(tests.length>1)add(detail,'p',ranking(test,money),'changed');
  add(detail,'p','Plan for one report at the agreed sample size. Stop if another study costs at least the value of perfect evidence left after that report. A cheaper study still needs its own analysis.','help');
  const method=add(detail,'details','','method');
  add(method,'summary','How this was calculated');
  if(matrix){
   add(method,'p',payoffs(c,money));
   add(method,'p','Rates for the whole test · sample size only changes the fee.');
   for(const row of test.conditionals)add(method,'p','If “'+row.outcome+'” · '+reportRates(test,row));
   add(method,'p','Multiply each starting chance by how often that outcome produces the report. Add the products for the report chance. Divide each product by that sum to update all chances. A zero total makes that report impossible.');
  }else{
   add(method,'p',payoffs(c,money));
   add(method,'p','The whole test reports “'+c.first+'” correctly '+percent(test.accuracy)+' of the time and “'+c.second+'” correctly '+percent(test.secondAccuracy)+' of the time. Sample size only changes the fee.');
   add(method,'p','For each report, multiply each outcome’s original chance by how often it produces that report. The sum gives the report chance. Divide the first product by the sum for the updated chance of “'+c.first+'”.');
  }
  add(method,'p',objective(model));
  const weighted=test.signals.filter(s=>s.chance).map(s=>percent(s.chance)+' × '+money(s.value??s.best)).join(' + ');
  const total=test.afterFee+(model.min?-test.total:test.total);
  add(method,'p','Before costs · '+weighted+' = '+money(total)+'.','numeric');
  add(method,'p','Weight the '+(test.responses?'selected':'best')+' responses by the report chances. '+(model.min?'Subtract that total from the cost of acting now.':'Subtract the value of acting now from that total.')+' Perfect information today is worth '+money(evpi)+'.');
  add(method,'p',fee(test,money)+' + '+days(test.days)+' at '+money(model.dayCost)+' per day = '+money(test.total)+'.');
  if(tests.length>1)add(method,'p','To find the winning daily costs, compare each test’s gain before waiting minus its days × daily cost. Acting now has zero gain. Durations and report quality stay fixed.');
  add(method,'p','Assumes fixed payoffs, one report and no change to the outcomes from testing. The estimates give no rule for peeking early or repeating the test. Displayed values are rounded.');
  standaloneButton(method,add,()=>JSON.stringify(testSettings(model),null,2),'Copy test settings','Copied JSON for all tests, without notes or paths.');
  const copies=add(detail,'div','','copies');
  add(copies,'p','The brief and unplaced assumptions cover '+test.name+'. The fixed decision compares all designs using their chosen responses.','help');
  const copy=(name,fn)=>standaloneButton(copies,add,fn,'Copy '+name,'Copied '+name+'. This copy is independent.');
  copy('experiment brief',()=>experimentBrief(model,test));
  copy('assumption map',()=>assumptionMap(model,test,entry.source));
  copy('fixed decision',()=>experimentTree(model,entry.source));
 }
 const buttons=tests.map(test=>{
  const button=make(rank,'',()=>select(test),'design');
  add(button,'strong',test.name);
  add(button,'b',(test.net>0?'+':'')+money(test.net));
  add(button,'span',sample(test)+' · '+days(test.days)+' · '+money(test.total)+' total');
  const ruler=add(button,'i','','ruler');ruler.setAttribute('aria-hidden','true');
  const bar=add(ruler,'i');
  bar.style[test.net<0?'right':'left']='50%';
  bar.style.width=(largest?50*Math.abs(test.net)/largest:0)+'%';
  return button;
 });
 select(tests[active]??tests.find(t=>leaders.includes(t.name))??best);
 if(tests.length<2)return;
 if(tests.some(t=>t.responses)){
  add(box,'p','Use best responses for every test to compare follow-ups.','help');
  return;
 }
 const next=add(box,'details','','method followup');
 add(next,'summary','Would a second test help?');
 const panel=add(next,'div');
 next.ontoggle=async()=>{
  if(!next.open)return;
  next.ontoggle=null;
  try{
   const {stoppingPanel}=await import('./stopping-panel.js');
   if(panel.isConnected)stoppingPanel(panel,add,make,model,entry.source,money);
  }catch{panel.textContent='Could not load the comparison. Reopen the tests to try again.'}
 };
}
