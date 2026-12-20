// Keep the ranking, joint stress test and noisy experiment separate. Loss
// against the best action in a scenario is not the value of collecting data.
const format=new Intl.NumberFormat('en-GB',{maximumFractionDigits:2});
const asPercent=n=>n>0&&n<.0001?'<0.01%':n<1&&n>.9999?'>99.99%':format.format(n*100)+'%';
const near=n=>Number(n.toPrecision(15));

function switches(item,add,single,{input,cases},value){
 const [low,high]=cases.map(c=>c.value);
 const rate=input.unit==='1'&&low>=0&&high<=1;
 const show=x=>rate?asPercent(x):value(Number(x.toPrecision(5)),input.unit);
 const ticks=add(item,'div','','ticks');
 ticks.setAttribute('aria-hidden','true');
 function tick(v,cls){
  const el=add(ticks,'i','',cls);
  el.style.left=100*((v-low)/(high-low))+'%';
 }
 if(input.value>=low&&input.value<=high)tick(input.value,'present');
 const marks=add(item,'div','','marks');
 add(marks,'span',show(low));add(marks,'span',show(high));
 if(!single.switches.length){add(item,'p','No switch found.');return}
 for(const {lower,upper} of single.switches){
  const midpoint=lower.value+(upper.value-lower.value)/2;
  tick(midpoint,'crossing');
  const d=add(item,'details');
  add(d,'summary',lower.choice+' → '+upper.choice+' near '+show(midpoint));
  add(d,'p',value(lower.value,input.unit)+' · '+lower.choice);
  add(d,'p',value(upper.value,input.unit)+' · '+upper.choice);
 }
}

export function showExploration(box,add,result,analysis,money,value){
 const {rows,option}=result;
 const {priority,singles,joint,steps,refinements}=analysis;
 const first=singles.find(s=>priority?.includes(s.label));
 const worst=first?.worst;
 const heading=priority===undefined?'Check the ranges':first?'Check '+priority.join(' and ')+' first':'No better option found one input at a time';
 add(box,'h3',heading);
 if(first){
  const row=rows.find(r=>r.label===first.label);
  add(box,'p','At '+first.label+' = '+value(worst.value,row.input.unit)+', choosing '+option+' instead of '+worst.choice+' costs '+money(worst.regret)+' in expected value.');
  add(box,'p','This is the biggest shortfall for '+option+' when varying one input. The value of better evidence depends on likelihood and test quality.','help');
 }
 add(box,'p','The dot marks the current value when it falls in range. A vertical line marks a possible switch.','help');
 for(const row of singles){
  const item=add(box,'div','','switch');
  add(item,'strong',row.label);
  if(row.issue){add(item,'p','Cannot assess · '+row.issue);continue}
  switches(item,add,row,rows.find(r=>r.label===row.label),value);
 }
 const method=add(box,'details','','method');
 add(method,'summary','How we searched');
 add(method,'p','We try '+(steps+1)+' evenly spaced values and include the current input if it lies inside the range. We halve intervals with a change up to '+refinements+' times. Expand a switch for the exact values checked. Unitless ranges within zero to one are shown as percentages.','help');
 add(method,'p','Nearby observations can straddle a jump. Narrow changes can escape this search. Check that fractions make sense for counts.','help');
 if(!joint)return;
 const {labels,total,invalid,firstIssue,outcomes,robust}=joint;
 const describe=inputs=>inputs.map((v,i)=>labels[i]+' '+value(v,rows[i].input.unit)).join(' · ');
 if(invalid){
  add(box,'h3',invalid+' of '+total+' combinations failed');
  add(box,'p',describe(firstIssue.inputs)+' · '+firstIssue.error);
  add(box,'p','No ranking until every combination works. Review values that cannot occur together.');
  return;
 }
 add(box,'h3','When assumptions move together');
 add(box,'p','We tried all '+total+' ways of combining the low and high inputs. Each bar shows the biggest shortfall against the best choice in the same case.','help');
 const largest=Math.max(...outcomes.map(o=>o.worst.regret));
 for(const {option:name,worst} of outcomes){
  const d=add(box,'details','','regret');
  const s=add(d,'summary');
  add(s,'span',name);add(s,'strong',money(worst.regret));
  if(largest){
   const bar=add(s,'i');bar.setAttribute('aria-hidden','true');
   bar.style.width=100*worst.regret/largest+'%';
  }
  if(worst.regret){
   add(d,'p','One worst case · '+describe(worst.inputs));
   add(d,'p',name+' returns '+money(worst.value)+' against '+money(worst.best)+' for '+worst.choice+'.');
  }else add(d,'p','This option leads or ties in every combination checked.');
 }
 add(box,'p','Smallest maximum regret · '+robust.join(' / '),'changed');
 add(box,'p','Expand an option for its worst case. Check that the inputs can coexist. These combinations have no probability weights. Settings between the endpoints may do worse.','help');
}

export function showExperiment(box,add,make,entry,study,money,leave){
 const {test,currency}=study.catalogue;
 const initial=entry.experiment;
 const fields=[];
 const heading=add(box,'h3','Is a test worth the cost?');
 heading.tabIndex=-1;
 add(box,'p','At today’s inputs there is a '+asPercent(test.p)+' chance of “'+test.first+'”. The best certain alternative is '+test.alternative+' at '+money(test.fallback)+'.');
 add(box,'p','Estimate how often the test gives the right report in each case. Enter the cost of waiting separately. If the fee already includes delay, leave the second cost at zero.','help');
 const grid=add(box,'div','','prices');
 function number(name,defaultAmount){
  const el=add(add(grid,'label',name),'input');
  el.type='text';el.inputMode='decimal';el.autocomplete='off';
  if(defaultAmount!==undefined)el.value=String(near(defaultAmount));
  fields.push(el);return el;
 }
 number('Correct if '+test.first+' (%)',initial&&initial.accuracy*100);
 number('Correct if '+test.second+' (%)',initial&&initial.secondAccuracy*100);
 number('Test fee ('+currency+')',initial?.cost);
 number('Cost of delay ('+currency+')',0);
 const buttons=add(box,'div','','actions');
 const error=add(box,'p');
 const result=add(box,'div','','quote');
 result.setAttribute('role','status');result.tabIndex=-1;
 function calculate(){
  result.replaceChildren();error.textContent='';
  const invalid=fields.find((el,i)=>! /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(el.value.trim())||
   !Number.isFinite(Number(el.value))||(i<2&&Number(el.value)>100));
  if(invalid){
   error.textContent=fields.indexOf(invalid)<2?'Enter an accuracy from 0 to 100%.':'Enter a non-negative amount.';
   invalid.focus();return;
  }
  const [first,second,cost,delay]=fields.map(el=>Number(el.value));
  let x;
  try{x=study.price({accuracy:first/100,secondAccuracy:second/100,cost,delay})}
  catch(e){error.textContent=e.message;return}
  const lead=x.net>0?'Testing adds '+money(x.net):x.net<0?'Acting now saves '+money(-x.net):'Testing breaks even';
  add(result,'h3',lead);
  add(result,'p','Act now · '+entry.now.choice+' for '+money(entry.now.value)+'. With the test · '+money(x.afterFee)+' after costs.');
  add(result,'p',x.breakEvenFee===null?'Delay alone costs more than the information.':'Break-even fee after delay · '+money(x.breakEvenFee),'changed');
  add(result,'p','Information is worth '+money(x.evsi)+' before costs. Perfect information would be worth '+money(x.evpi)+'.');
  for(const [i,r] of x.signals.entries()){
   const line=add(result,'div','','signal');
   const name=i?test.second:test.first;
   add(line,'strong','Report of “'+name+'” · '+asPercent(r.chance));
   if(!r.chance){add(line,'p','Impossible with these assumptions.');continue}
   add(line,'p',asPercent(r.posterior)+' chance of “'+test.first+'”. '+(r.action||test.option+' or '+test.alternative)+' gives '+money(r.best)+' before costs.');
  }
  const method=add(result,'details');
  add(method,'summary','How we priced the test');
  add(method,'p','The test changes only what you know. '+test.option+' returns '+money(test.x)+' for “'+test.first+'” and '+money(test.y)+' for “'+test.second+'”. '+test.alternative+' returns '+money(test.fallback)+' in either case.');
  add(method,'p','For each outcome, multiply its original probability by the chance it produces that report. Add both products for the chance of the report. Divide the first product by the total for the updated chance of “'+test.first+'”.');
  add(method,'p','Weight the best response by the chance of each report. The change from acting now is worth '+money(x.evsi)+' before a '+money(x.cost)+' fee and '+money(x.delay)+' for waiting.');
  result.focus({preventScroll:true});result.scrollIntoView({block:'nearest'});
 }
 make(buttons,'Compare test',calculate,'price-run');
 make(buttons,'Back to assumptions',leave);
 error.setAttribute('role','alert');
 box.oninput=e=>{e.stopPropagation();error.textContent='';result.replaceChildren()};
 box.onkeydown=e=>{
  if(e.key==='Enter'&&fields.includes(e.target)){e.preventDefault();calculate()}
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();leave()}
 };
 heading.focus({preventScroll:true});heading.scrollIntoView({block:'start'});
}
