import {workingSettings,readWorkingSettings,workingParams,readWorkingParams,surveyDecision} from './service/trial.js';
import {showReview,readout} from './service/review.js';
import {badge} from './service/check-note.js';
import {assess,nextInput,describeChange,result,advice,signed,limitsText,pairOdds,serviceNote,crossover,working} from './service/assessment.js';
import {defaults,fields,limit} from '../volvelle/buses-model.js';
import {figures,switchChart,waiting,split,proofText,comparison,outcome} from '../volvelle/buses-note.js';
import {markdown,parse} from '../volvelle/diagrams/model.js';
import {pendingSurface} from '../volvelle/diagrams/pending.js';

const $=id=>document.getElementById(id);
const write=(id,text)=>{$(id).textContent=text};
const controls=[...document.querySelectorAll('input[data-key]')];
const history=[];
const initial=assess(defaults);
let model=initial,live,group;
const settings=()=>workingSettings(model.input,live?.input);
const waitTrial=({best,input:v})=>!best&&v.total>1?Math.ceil(120/Math.floor(v.total/2)):v.wait===60&&v.coverage?120:60;
const params=()=>workingParams(model.input,live?.input);

// A split moves one bus at a time. Show the actual number assigned to
// each route, including an empty end when one route has no service.
const bus='<svg viewBox="0 0 42 24" aria-hidden="true"><path fill-rule="evenodd" d="M1 5Q1 2 5 2H35Q38 2 39 6L41 15V19H37A5 5 0 0 0 27 19H15A5 5 0 0 0 5 19H1ZM4 5V11H10V5ZM13 5V11H19V5ZM22 5V11H28V5ZM31 5V11H37L35.5 5Z"/><circle cx="10" cy="19" r="3.3"/><circle cx="32" cy="19" r="3.3"/></svg>';
function fleet({total,west,east}){
 const row=$('fleet');
 if(row.childElementCount!==total)row.innerHTML=bus.repeat(total);
 for(const [i,icon] of [...row.children].entries())icon.setAttribute('class',i<west?'west':'east');
 write('west-count',west+' West');
 write('east-count',east+' East');
 $('west').disabled=!east;
 $('east').disabled=!west;
}

function service(r){
 return !r.trips?'No service':r.capacity+(r.capacity===1?' seat':' seats')+' · '+waiting(r)+' avg wait';
}
function drawLoads({input:v,selected:p,plans}){
 const {loop,line}=p;
 write('rides',p.mean);
 write('unit',p.mean===1?'ride':'rides');
 write('chances','on average · '+p.odds+'% chance of '+v.target+'+');
 write('west-service',service(loop));
 write('east-service',service(line));
 // Keep the scale fixed when moving a bus between routes.
 const scale=Math.max(v.total*v.seats,plans.at(-1).loop.busy.demand,plans[0].line.busy.demand);
 function load(id,{rides,demand},capacity){
  const row=$(id+'-load');
  row.querySelector('i').style.width=100*rides/scale+'%';
  const tail=row.querySelector('b');
  tail.classList.toggle('missed',demand>capacity);
  tail.style.width=100*Math.abs(demand-capacity)/scale+'%';
  row.lastElementChild.textContent=rides+' of '+demand;
 }
 load('busy',loop.busy,loop.capacity);
 load('quiet',loop.quiet,loop.capacity);
 load('east',line.busy,line.capacity);
 write('equation',p.busy+' rides if busy ('+v.chance+'%), '+p.quiet+' if quiet ('+(100-v.chance)+'%).');
 write('math',v.chance+'% × '+p.busy+' + '+(100-v.chance)+'% × '+p.quiet+' = '+p.mean+' expected rides.');
 write('response','At this split, West demand is '+loop.busy.demand+' if busy and '+loop.quiet.demand+' if quiet. East demand is '+line.busy.demand+'.');
}
function trade({selected:p,best,allowed}){
 if(!best)return 'No split keeps both waits within the limit at this total.';
 if(!p.access)return split(best)+' meets the wait limit and averages '+best.mean+' rides.';
 if(p.mean===best.mean&&allowed.some(other=>other!==p&&other.mean===p.mean))
  return 'This split shares the highest average. Compare the waits and worst regret below.';
 const other=best===p?allowed.filter(r=>r.service>p.service).sort((a,b)=>b.service-a.service||b.mean-a.mean)[0]:best;
 if(!other)return 'This split leads on average and offers the best available access.';
 const delta=Number((other.mean-p.mean).toFixed(2));
 const rides=delta===0?'the same average':Math.abs(delta)+(delta>0?' more':' fewer')+(Math.abs(delta)===1?' ride':' rides')+' on average';
 const move=Math.abs(other.west-p.west)===1?'Move one '+(other.west>p.west?'west':'east'):'Try '+split(other);
 const change=move+' for '+rides+'. ';
 if(!other.service)return change+'The '+(other.west?'East line':'West loop')+' would have no service.';
 if(!p.service)return change+'Both routes would run, with waits averaging at most '+waiting(other)+'.';
 const direction=other.wait>p.wait?'rises':'falls';
 return change+(other.wait===p.wait?'The longer wait stays at '+waiting(p):'The longer wait '+direction+' from '+waiting(p)+' to '+waiting(other))+'.';
}

function rowButton(west){
 const button=document.createElement('button');
 button.className='row';
 for(let i=0;i<8;i++)button.append(document.createElement('span'));
 button.lastElementChild.className='mobile';
 button.onclick=()=>update({west});
 return button;
}
function alternatives(m){
 const {input:v,plans,selected:p}=m;
 write('comparison',advice(m));
 $('goal-jump').hidden=!!m.qualifying.length;
 const rule=v.coverage?'We allow up to '+v.wait+' min on each route.':'The wait limit is off, so one route may go unserved.';
 write('keys','Choose a split. ✓ meets every limit. '+rule+' Odds are for '+v.target+' or more rides.');
 const options=$('options');
 if(options.childElementCount!==plans.length)options.replaceChildren(...plans.map(r=>rowButton(r.west)));
 for(const r of plans){
  const row=options.children[r.west];
  const risk=r.access?'Regret '+r.regret:'Outside limit';
  const time=r.service?waiting(r)+' wait':(r.west?'No East':'No West');
  const values=[r.west+' / '+r.east+(r.meets?' ✓':''),r.busy,r.quiet,r.mean,waiting(r),r.odds+'%',r.regret??'—',time+' · '+r.odds+'% odds · '+risk];
  row.setAttribute('aria-pressed',String(r===p));
  row.setAttribute('aria-label',split(r)+'. '+r.busy+' busy, '+r.quiet+' quiet, '+r.mean+' on average. '+time+'. '+r.odds+'% chance of target. '+risk+'. '+(r.meets?'Meets every limit.':'Outside service limits.'));
  values.forEach((value,i)=>{row.children[i].textContent=value});
 }
 const losses=[];
 if(p.access&&m.allowed.length>1){
  if(v.chance)losses.push((m.busy-p.busy)+' if busy');
  if(v.chance<100)losses.push((m.quiet-p.quiet)+' if quiet');
 }
 write('selection','Selected '+split(p)+'. '+outcome(m)+(losses.length?' Rides lost against the best split for each day are '+losses.join(' and ')+'.':''));
}
function drawPair(m){
 const {input:v,selected:a,pair:p}=m,b=p.alternative;
 const current=$('current-split'),other=$('alternative');
 if(current.options.length!==m.plans.length){
  current.replaceChildren(...m.plans.map(r=>new Option(split(r),r.west)));
  other.replaceChildren(...m.plans.map(r=>new Option(split(r),r.west)));
 }
 current.value=a.west;
 other.value=b.west;
 for(const option of other.options)option.disabled=+option.value===a.west;
 write('allocation-size',v.total+(v.total===1?' departure':' departures'));
 write('pair-direction',split(a)+' → '+split(b));
 write('pair-result',result(p.delta));
 write('pair-odds',pairOdds(p));
 write('pair-math',working(p));
 write('pair-pivot',crossover(p));
 write('pair-probability',v.chance+'%');
 const scale=Math.max(1,...p.days.map(d=>Math.abs(d.delta)));
 for(const d of p.days){
  const day=$('day-'+d.key);
  day.classList.toggle('excluded',!d.chance);
  day.querySelector('strong').textContent=(d.key==='busy'?'Busy':'Quiet')+' · '+d.chance+'%';
  day.querySelector('span').textContent=d.from+' → '+d.to;
  day.querySelector('b').textContent=signed(d.delta);
  const bar=day.querySelector('i');
  bar.style.width=50*Math.abs(d.delta)/scale+'%';
  bar.classList.toggle('loss',d.delta<0);
 }
 write('pair-cost','Chance of '+v.target+'+ rides · '+a.odds+'% → '+b.odds+'%');
 const wait=r=>r.service?waiting(r):'one route unserved';
 write('pair-limits','Longer wait · '+wait(a)+' → '+wait(b)+'. '+
  (a.meets&&b.meets?'Both splits meet every limit.':
  a.meets?'Only the current split meets every limit.':
  b.meets?'Only the alternative meets every limit.':'Neither meets every limit.'));
 const changed=m.best&&(!m.best.meets||!m.robust.meets);
 write('qualifying',changed?'Ignoring the ride targets, '+comparison(m):'');
}
function drawRepairs(m){
 const host=$('repairs');
 host.replaceChildren();
 write('repair-status','');
 for(const {patch,plan} of m.changes){
  const row=document.createElement('div');
  const apply=document.createElement('button');
  apply.textContent='Try '+describeChange(patch)+' →';
  apply.onclick=()=>{
   update(patch);
   $('minimum').focus({preventScroll:true});
   $('minimum').scrollIntoView({block:'center'});
   write('repair-status','Now using '+describeChange(patch)+'. Your split is unchanged.');
  };
  const proof=document.createElement('p');
  proof.textContent=split(plan)+' · '+plan.mean+' average · '+plan.odds+'% chance of '+(patch.target??m.input.target)+'+ rides.';
  row.append(apply,proof);
  host.append(row);
 }
}
function goals(m){
 const p=m.minimum;
 write('minimum',p?(p.total===1?'One departure needed':p.total+' departures needed'):'No split meets the limits');
 write('solution',p?split(p)+' averages '+p.mean+' rides with a '+p.odds+'% chance of reaching '+m.input.target+'. '+(p.service?'The longer wait averages '+waiting(p):'The '+(p.west?'East line':'West loop')+' has no service')+'.':
  'We checked every split up to '+limit+' departures.');
 write('proof',proofText(m));
 write('next-step',limitsText(m));
 const safe=$('adopt-cautious');
 safe.hidden=m.reliable===p;
 if(!safe.hidden){
  safe.disabled=m.reliable.total===m.input.total&&m.reliable.west===m.input.west;
  safe.textContent=safe.disabled?'Lower regret selected':'Try '+split(m.reliable)+' ↑';
 }
 drawRepairs(m);
 $('adopt').hidden=!p;
 if(p){
  const active=p.total===m.input.total&&p.west===m.input.west;
  $('adopt').disabled=active;
  write('adopt',active?'Already selected':'Try '+split(p)+' ↑');
 }
 $('odds-label').querySelector('span').textContent='Minimum chance of '+m.input.target+'+ rides (%)';
}

const surfaces={};
function chart(name){
 if(!$(name).closest('details').open)return;
 const boundary=name==='boundary'&&switchChart(model);
 if(boundary){
  write('switch-rule',boundary.why);
  $('boundary').hidden=$('copy-boundary').hidden=!boundary.source;
  if(!boundary.source)return;
 }
 const view=surfaces[name]??=pendingSurface($(name));
 view.set(parse('volvelle-'+name,boundary?boundary.source:figures(model)[name]));
}
$('switch').ontoggle=()=>chart('boundary');
$('chart').ontoggle=()=>chart('frontier');
$('outcomes').ontoggle=()=>chart('scenarios');

// The optional worksheet loads only after a request or a link containing
// estimates. A later draw always receives the latest validated inputs.
const checks=$('demand-check');
let panel,loading;
async function displayChecks(){
 if(!checks.open)return;
 if(!panel){
  if(loading)return;
  loading=true;
  try{
   const {mount}=await import('./service/check-panel.js');
   panel=mount({update,copy,showPlan});
  }catch{
   write('check-loading','The comparison did not load. Close it and reopen to retry.');
   return;
  }finally{loading=false}
 }
 write('check-loading','');
 panel(model);
}
checks.ontoggle=displayChecks;
$('check-link').onclick=()=>{
 checks.open=true;
 checks.querySelector('summary').focus({preventScroll:true});
 checks.scrollIntoView();
};
function updateChecks(){
 const {study:s}=model;
 $('check-link').hidden=!s;
 write('check-link',s?'Showing the base estimate · Check all '+s.selected.results.length+' ↓':'');
 write('check-label',s?badge(model):'');
 write('minimum-label',s?'Work backwards · base estimate':'Work backwards');
 displayChecks();
}

let surveyModule;
async function quoteSurvey(){
 if(!$('survey').open||model.allowed.length<2)return;
 const current=model;
 const target=$('survey-example');
 try{
  if(!surveyModule){
   target.textContent='Comparing responses…';
   surveyModule=await import('./service/survey.js');
  }
  if(model!==current||!$('survey').open)return;
  const lines=surveyModule.describeSurvey(current);
  target.replaceChildren(...lines.map((text,i)=>{
   const el=document.createElement(i?'p':'h3');readout(el,text);return el;
  }));
 }catch{
  if(model===current)target.textContent='The example could not be priced. You can still copy the decision.';
 }
}
$('survey').ontoggle=quoteSurvey;
$('review-trial').onclick=()=>{
 $('live-result').focus({preventScroll:true});
 $('trial-bar').scrollIntoView({block:'center'});
};
function draw(){
 const v=model.input;
 for(const el of controls){
  if(el.valueAsNumber!==v[el.dataset.key])el.value=v[el.dataset.key];
  el.removeAttribute('aria-invalid');
 }
 for(const el of document.querySelectorAll('.error,[id$="-status"],#status,#warning'))el.textContent='';
 $('undo').disabled=!history.length&&!live;
 showReview(model,live,west=>{update({west});showPlan()});
 quoteSurvey();
 write('count',v.total);
 write('probability',v.chance+'%');
 $('chance').setAttribute('aria-valuetext',v.chance+'%');
 $('total').setAttribute('aria-valuetext',v.total+' total, '+split(model.selected));
 write('trial',v.chance===90?'Try 65% busy':'Try 90% busy');
 write('hour-trial',(!model.best&&v.total>1?'Allow ':'Try ')+waitTrial(model)+' min');
 write('short-trial',v.wait===45&&v.coverage?'Try 120 min':'Try 45 min');
 $('coverage').checked=!!v.coverage;
 for(const input of document.querySelectorAll('[data-key=wait],#hour'))input.disabled=!v.coverage;
 write('hour','Limit waits to '+(v.wait===60?120:60)+' min');
 write('stretch','Aim for '+(v.target===600?170:600)+' rides');
 fleet(model.selected);
 drawLoads(model);
 write('trade',trade(model));
 drawPair(model);alternatives(model);
 goals(model);updateChecks();
 chart('frontier');chart('scenarios');chart('boundary');
 write('preview',serviceNote(model,live));
}
// Replace the fragment on committed edits. Slider motion can produce
// many events per second, so wait for change before touching history.
function remember(){
 const hash=settings()===workingSettings(initial.input)?'':'#'+params();
 window.history.replaceState(null,'',location.pathname+location.search+hash);
}
// The entire page follows a trial, including targets, alternative demand
// estimates and exports. Its frozen baseline is never changed by a slider.
function replace(next,baseline,origin){
 if(workingSettings(next.input,baseline?.input)===settings())return;
 if(!origin||origin!==group){
  history.push({input:model.input,live:live?.input});
  if(history.length>60)history.shift();
 }
 group=origin;
 model=next;
 live=baseline;
 draw();
 if(!origin)remember();
}
function update(changes,origin){
 const next=assess(nextInput(model.input,changes));
 replace(next,live,origin);
}
function tryChange(changes,origin){
 const next=assess(nextInput(model.input,changes));
 if(workingSettings(next.input)===workingSettings(model.input))return;
 replace(next,live??model,origin);
}
function finishTrial(apply){
 // Applying a trial is one edit. Undo always restores the exact live
 // timetable even if the trial was reopened after a reload.
 while(history.at(-1)?.live)history.pop();
 if(history.length&&workingSettings(history.at(-1).input)===workingSettings(live.input))history.pop();
 if(apply)history.push({input:live.input});
 else model=live;
 group=live=undefined;
 draw();remember();
 $('draft').focus({preventScroll:true});
 document.querySelector('.decision').scrollIntoView({block:'start'});
}
for(const el of controls){
 const key=el.dataset.key,[name,min,max]=fields[key];
 el.min=min;el.max=max;el.step=1;el.required=true;
 const error=el.closest('.fields')?.nextElementSibling;
 if(error)el.setAttribute('aria-describedby',error.id);
 el.oninput=()=>{
  const value=el.valueAsNumber;
  const change={[key]:value};
  if(key==='total')change.west=Math.min(model.input.west,value);
  try{
   if(el.hasAttribute('data-try'))tryChange(change,el);
   else update(change,el);
   el.removeAttribute('aria-invalid');
   if(error)error.textContent='';
  }catch(e){
   el.setAttribute('aria-invalid','true');
   if(!error)throw e;
   error.textContent=e.message;
  }
 };
 el.onchange=()=>{group=undefined;remember()};
 el.onblur=()=>{
  group=undefined;
  if(el.getAttribute('aria-invalid')){
   el.value=model.input[key];el.removeAttribute('aria-invalid');
   error.textContent+=' Kept '+name.toLowerCase()+' at '+el.value+'.';
  }
 };
}
$('west').onclick=()=>update({west:model.input.west+1});
$('east').onclick=()=>update({west:model.input.west-1});
$('trial').onclick=()=>tryChange({chance:model.input.chance===90?65:90});
$('hour-trial').onclick=()=>tryChange({coverage:1,wait:waitTrial(model)});
$('short-trial').onclick=()=>tryChange({coverage:1,wait:model.input.wait===45&&model.input.coverage?120:45});
$('apply-trial').onclick=()=>finishTrial(true);
$('discard').onclick=()=>finishTrial(false);
$('trial-select').onclick=()=>update({west:model.best.west});
$('show-all').onclick=()=>{$('current-split').focus({preventScroll:true});$('compare-title').scrollIntoView()};
$('see-target').onclick=()=>{$('goal-jump').click()};
$('see-switch').onclick=()=>{
 $('switch').open=true;
 $('switch').querySelector('summary').focus({preventScroll:true});
 $('switch').scrollIntoView();
};
$('coverage').onchange=event=>update({coverage:Number(event.target.checked)});
$('hour').onclick=()=>update({wait:model.input.wait===60?120:60});
$('stretch').onclick=()=>update({target:model.input.target===600?170:600});
$('current-split').onchange=e=>update({west:+e.target.value});
$('alternative').onchange=e=>update({other:+e.target.value});
$('goal-jump').onclick=()=>{$('minimum').focus();$('minimum').scrollIntoView({block:'center'})};
$('swap').onclick=()=>update({west:model.input.other});
$('reset').onclick=()=>replace(initial);
$('undo').onclick=()=>{
 if(!history.length){if(live)finishTrial(false);return}
 const saved=history.pop();
 model=assess(saved.input);
 live=saved.live&&assess(saved.live);
 group=undefined;draw();
 remember();
};
$('adopt').onclick=$('adopt-cautious').onclick=e=>{
 const useMean=e.target.id==='adopt';
 const {total,west}=useMean?model.minimum:model.reliable;
 const other=useMean?model.reliable:model.minimum;
 update(west===other.west?{total,west}:{total,west,other:other.west});
 showPlan();
};
function showPlan(){
 $('headline').focus({preventScroll:true});
 $('headline').closest('.chapter').scrollIntoView();
}
$('take').onclick=()=>$('handoff-title').focus();
function copy(id,provide,status='status'){
 $(id).onclick=async()=>{
  const text=provide();
  const target=$(status);
  try{
   await navigator.clipboard.writeText(text);
   target.textContent='Copied.';
  }catch{
   target.textContent='Copy the selected text.';
   const field=document.createElement('textarea');
   field.value=text;field.readOnly=true;field.setAttribute('aria-label','Text to copy');
   target.append(field);field.select();
  }
 };
}
copy('copy-boundary',()=>markdown('volvelle-boundary',switchChart(model).source),'boundary-status');
copy('copy',()=>$('preview').textContent);
copy('link',()=>location.origin+location.pathname+'#'+params());
copy('copy-survey',()=>surveyDecision(model),'survey-status');
for(const name of ['frontier','scenarios'])copy('copy-'+name,()=>markdown('volvelle-'+name,figures(model)[name]),name+'-status');
$('download').onclick=()=>{
 const link=document.createElement('a');
 link.download='Saturday buses.md';
 link.href=URL.createObjectURL(new Blob([$('preview').textContent],{type:'text/markdown;charset=utf-8'}));
 link.click();
 setTimeout(()=>URL.revokeObjectURL(link.href),30000);
};

const dialog=document.querySelector('dialog'),source=$('source');
function preview(){
 $('apply').disabled=true;
 $('raw').disabled=true;
 if(!source.value.trim()){write('impact','Paste the note or its input block.');return}
 try{
  const values=readWorkingSettings(source.value);
  const next=assess(values.input),baseline=values.live&&assess(values.live);
  const changed=workingSettings(next.input,baseline?.input)!==settings();
  const scope=baseline?'Reopen a trial. Live · '+split(baseline.selected)+'. Trial · ':live?'Replace the trial and live timetable. ':'';
  write('impact',changed?scope+split(next.selected)+' · '+next.selected.mean+' expected rides. '+outcome(next)+' Compare with '+split(next.pair.alternative)+'.'+(next.study?' Demand check · '+badge(next)+'.':''):'The inputs match this page.');
  $('apply').disabled=!changed;
  $('raw').disabled=false;
  return {next,baseline};
 }catch(error){write('impact',error.message)}
}
$('edit').onclick=$('reopen').onclick=event=>{
 const paste=event.currentTarget.id==='reopen';
 source.value=paste?'':settings();
 write('raw-status','');
 preview();dialog.showModal();source.focus();
 // Selecting every line scrolls narrow editors to the trailing value.
 // Start on the first editable number and leave the labels in view.
 if(!paste){
  const start=source.value.indexOf('= ',source.value.lastIndexOf('Saturday buses · inputs'))+2;
  source.setSelectionRange(start,start+String(model.input.total).length);
 }
 source.scrollTo(0,0);
};
source.oninput=preview;
$('apply').onclick=()=>{
 const reviewed=preview();
 if(!reviewed)return;
 replace(reviewed.next,reviewed.baseline);
 dialog.close();
 if(model.study)checks.open=true;
 document.querySelector('main').scrollIntoView();
};
copy('raw',()=>{
 const {input,live}=readWorkingSettings(source.value);
 return workingSettings(input,live);
},'raw-status');

function loadLink(){
 // A figure link opens the corresponding comparison without resetting
 // service inputs or undo history when the reader is already here.
 if(['#switch','#chart','#outcomes','#compare-title','#demand-check'].includes(location.hash)){
  const section=$(location.hash.slice(1));
  if(section.matches('details'))section.open=true;
  draw();
  section.scrollIntoView({block:'start'});
  return;
 }
 let warning='';
 try{
  const {input,live:base}=location.hash==='#wait-limit'?{input:{...defaults,wait:60},live:defaults}:
   location.hash.includes('=')?readWorkingParams(new URLSearchParams(location.hash.slice(1))):{input:defaults};
  const next=assess(input);
  live=base&&assess(base);
  model=next;
  if(model.study)checks.open=true;
  history.length=0;group=undefined;
 }catch{warning='This link has invalid inputs. We kept the current split.'}
 draw();write('warning',warning);
}
loadLink();
window.addEventListener('hashchange',loadLink);
