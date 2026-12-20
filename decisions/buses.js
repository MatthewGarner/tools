import {analyse,defaults,fields,limit} from '../volvelle/buses-model.js';
import {settings,readSettings,readValues,figures,switchChart,note,waiting,split,proofText,comparison,outcome} from '../volvelle/buses-note.js';
import {markdown,parse} from '../volvelle/diagrams/model.js';
import {surface} from '../volvelle/diagrams/mount.js';

const $=id=>document.getElementById(id);
const write=(id,text)=>{$(id).textContent=text};
const controls=[...document.querySelectorAll('input[data-key]')];
const history=[];
let model=analyse(defaults),group;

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
 write('comparison',comparison(m));
 const rule=v.coverage?'We allow up to '+v.wait+' min on each route.':'The wait limit is off, so one route may go unserved.';
 write('keys','Choose a split. We show the longer average wait. '+rule+' Odds are for '+v.target+' or more rides.');
 const options=$('options');
 if(options.childElementCount!==plans.length)options.replaceChildren(...plans.map(r=>rowButton(r.west)));
 for(const r of plans){
  const row=options.children[r.west];
  const risk=r.access?'Regret '+r.regret:'Outside limit';
  const time=r.service?waiting(r)+' wait':(r.west?'No East':'No West');
  const values=[r.west+' / '+r.east,r.busy,r.quiet,r.mean,waiting(r),r.odds+'%',r.regret??'—',time+' · '+r.odds+'% odds · '+risk];
  row.setAttribute('aria-pressed',String(r===p));
  row.setAttribute('aria-label',split(r)+'. '+r.busy+' busy, '+r.quiet+' quiet, '+r.mean+' on average. '+time+'. '+r.odds+'% chance of target. '+risk+'.');
  values.forEach((value,i)=>{row.children[i].textContent=value});
 }
 const losses=[];
 if(p.access&&m.allowed.length>1){
  if(v.chance)losses.push((m.busy-p.busy)+' if busy');
  if(v.chance<100)losses.push((m.quiet-p.quiet)+' if quiet');
 }
 write('selection','Selected '+split(p)+'. '+outcome(m)+(losses.length?' Rides lost against the best split for each day are '+losses.join(' and ')+'.':''));
}
function goals(m){
 const p=m.minimum;
 write('minimum',p?(p.total===1?'One departure is enough':p.total+' departures are enough'):'No split meets the limits');
 write('solution',p?split(p)+' averages '+p.mean+' rides with a '+p.odds+'% chance of reaching '+m.input.target+'. '+(p.service?'The longer wait averages '+waiting(p):'The '+(p.west?'East line':'West loop')+' has no service')+'.':
  'We checked every split up to '+limit+' departures.');
 write('proof',proofText(m));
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
 const view=surfaces[name]??=surface($(name));
 view.set(parse('volvelle-'+name,boundary?boundary.source:figures(model)[name]));
}
$('switch').ontoggle=()=>chart('boundary');
$('chart').ontoggle=()=>chart('frontier');
$('outcomes').ontoggle=()=>chart('scenarios');

function draw(){
 const v=model.input;
 for(const el of controls){
  if(el.valueAsNumber!==v[el.dataset.key])el.value=v[el.dataset.key];
  el.removeAttribute('aria-invalid');
 }
 for(const el of document.querySelectorAll('.error,[id$="-status"],#status,#warning'))el.textContent='';
 $('undo').disabled=!history.length;
 write('count',v.total);
 write('probability',v.chance+'%');
 $('chance').setAttribute('aria-valuetext',v.chance+'%');
 $('total').setAttribute('aria-valuetext',v.total+' total, '+split(model.selected));
 write('trial',v.chance===90?'Return to a 65% chance':'Try a 90% chance');
 $('coverage').checked=!!v.coverage;
 document.querySelector('[data-key=wait]').disabled=$('hour').disabled=!v.coverage;
 write('hour','Limit waits to '+(v.wait===60?120:60)+' min');
 write('stretch','Aim for '+(v.target===600?170:600)+' rides');
 fleet(model.selected);
 drawLoads(model);
 write('trade',trade(model));
 alternatives(model);
 goals(model);
 chart('frontier');chart('scenarios');chart('boundary');
 write('preview',note(model));
}
// Replace the fragment on committed edits. Slider motion can produce
// many events per second, so wait for change before touching history.
function remember(){
 const hash=settings(model.input)===settings(defaults)?'':'#'+new URLSearchParams(model.input);
 window.history.replaceState(null,'',location.pathname+location.search+hash);
}
function update(changes,origin){
 const next=analyse({...model.input,...changes});
 if(settings(next.input)===settings(model.input))return;
 if(!origin||origin!==group){
  history.push(model.input);
  if(history.length>60)history.shift();
 }
 group=origin;
 model=next;
 draw();
 if(!origin)remember();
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
   update(change,el);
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
$('trial').onclick=()=>update({chance:model.input.chance===90?65:90});
$('coverage').onchange=event=>update({coverage:Number(event.target.checked)});
$('hour').onclick=()=>update({wait:model.input.wait===60?120:60});
$('stretch').onclick=()=>update({target:model.input.target===600?170:600});
$('reset').onclick=()=>update(defaults);
$('undo').onclick=()=>{
 if(!history.length)return;
 model=analyse(history.pop());group=undefined;draw();
 remember();
};
$('adopt').onclick=()=>{
 const {total,west}=model.minimum;
 update({total,west});
 showPlan();
};
function showPlan(){
 $('total').focus({preventScroll:true});
 document.querySelector('main').scrollIntoView();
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
copy('link',()=>location.origin+location.pathname+'#'+new URLSearchParams(model.input));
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
  const next=analyse(readSettings(source.value));
  const changed=settings(next.input)!==settings(model.input);
  write('impact',changed?split(next.selected)+' · '+next.selected.mean+' expected rides. '+outcome(next):'The inputs match this page.');
  $('apply').disabled=!changed;
  $('raw').disabled=false;
  return next.input;
 }catch(error){write('impact',error.message)}
}
$('edit').onclick=$('reopen').onclick=event=>{
 const paste=event.currentTarget.id==='reopen';
 source.value=paste?'':settings(model.input);
 write('raw-status','');
 preview();dialog.showModal();source.focus();
 // Selecting every line scrolls narrow editors to the trailing value.
 // Start on the first editable number and leave the labels in view.
 if(!paste){
  const start=source.value.indexOf('= ')+2;
  source.setSelectionRange(start,start+String(model.input.total).length);
 }
 source.scrollTo(0,0);
};
source.oninput=preview;
$('apply').onclick=()=>{
 const next=preview();
 if(next){update(next);dialog.close();showPlan()}
};
copy('raw',()=>settings(readSettings(source.value)),'raw-status');

function loadLink(){
 // A figure link opens the corresponding comparison without resetting
 // service inputs or undo history when the reader is already here.
 if(['#switch','#chart','#outcomes','#compare-title'].includes(location.hash)){
  const section=$(location.hash.slice(1));
  if(section.matches('details'))section.open=true;
  draw();
  section.scrollIntoView({block:'start'});
  return;
 }
 let warning='';
 try{
  const v=location.hash.includes('=')?readValues(new URLSearchParams(location.hash.slice(1))):defaults;
  model=analyse(v);
  history.length=0;group=undefined;
 }catch{warning='This link has invalid inputs. We kept the current split.'}
 draw();write('warning',warning);
}
loadLink();
window.addEventListener('hashchange',loadLink);
