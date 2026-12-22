// The address that opened linked decisions. It starts a new one, takes notes or
// a copy from another page, and hands each to Decision tree, which edits it.
import {workingCopy} from '../../assets/browser-work.js';
import {openTree,openNotesAsTree,treeNote} from '../open-tree.js';

const $=s=>document.querySelector(s),form=$('#starter'),opening=$('#opening'),status=opening.querySelector('[role=status]');
const place=document.createElement('div');
place.className='location-bar';
const copy=workingCopy('linked',place);

function stop(message,label='Open downloaded Markdown →',action=openFiles){
 opening.hidden=false;form.hidden=true;
 status.textContent=message;
 opening.querySelector('.next')?.remove();
 const next=document.createElement('button');
 next.type='button';next.className='next';next.textContent=label;next.onclick=action;
 status.after(next);
}
// Metrics on their own have their own page.
function openMetrics(notes,path){
 const target=document.createElement('div');
 const metrics=workingCopy('metrics',target);
 const name=notes.get(path).match(/^title:\s*(.+)$/m)?.[1]||path||'Calculations';
 metrics.save(name,{path,notes:[...notes]},'tab');
 const key=history.state?.work?.key;
 if(!key)throw Error('This browser could not pass the notes on. Open them on the Metric trees page.');
 location.replace('/decisions/metrics/#work='+key.split(':').at(-1));
}
const openAll=(notes,path)=>treeNote(notes)===undefined?openMetrics(notes,path):openNotesAsTree(notes,path,{replace:true});

async function openFiles(){
 const [{openNotes},{coverNote}]=await Promise.all([import('../local-note-panel.js'),import('./examples.js')]);
 stop('Choose the notes that hold a decision and its estimates. They become one document in Decision tree, saved in this browser. Your files stay as they are.','Choose notes');
 const at=coverNote.indexOf('```volvelle tree');
 openNotes({notes:new Map([['','']]),path:'',
  example:{metric:coverNote.slice(0,at).trimEnd(),decision:coverNote.slice(at).replaceAll('[[#busy]]','[[Demand#busy]]')},
  apply(notes,path){
   openAll(notes,path)?.catch?.(error=>stop(error.message));
   stop('Opening your notes…','Choose notes');
  }});
}

function draftFields(map){
 copy.save('Unfinished decision',{form:Object.fromEntries(new FormData(form)),map:map&&{kind:'map',items:map.items,title:map.title}},'tab');
}
function starter(map,fields){
 opening.hidden=true;form.hidden=false;
 $('main').classList.add('starting');
 form.before(place);
 for(const [name,v] of Object.entries(fields??{})){
  const item=form.elements.namedItem(name);
  if(item&&typeof v==='string'&&item.matches('input,select'))item.value=v;
 }
 import('../starter-preview.js').then(({preview})=>preview(form)).catch(()=>{$('#try-case').hidden=true});
 form.addEventListener('input',()=>draftFields(map));
 if(map){
  const intro=document.createElement('aside');
  intro.className='context';
  const title=document.createElement('strong');
  title.textContent=map.title||'Assumption map';
  const text=document.createElement('p');
  text.textContent='Keep these assumptions in your note. Set your own chance of success below. Your original map stays open.';
  const list=document.createElement('ul');
  for(const item of map.items){
   const li=document.createElement('li');li.textContent=item;list.append(li);
  }
  intro.append(title,text,list);
  form.querySelector('h1').after(intro);
 }
 form.onsubmit=async event=>{
  event.preventDefault();
  const button=form.querySelector('button[type=submit]'),notice=form.querySelector('[role=alert]');
  button.disabled=true;notice.textContent='';
  try{
   const {startDecision}=await import('../starter.js');
   const values=Object.fromEntries([...new FormData(form)].map(([name,value])=>[name,value.trim()]));
   const text=startDecision(values)+(map?'\n\n'+map.context:'');
   copy.forget();
   await openAll(new Map([['Decision',text]]),'Decision');
  }catch(error){
   notice.textContent=error instanceof TypeError?'The starter could not load. Try again.':error.message;
  }finally{button.disabled=false}
 };
}

const cover=()=>import('./examples.js').then(m=>m.coverNote);
const worked=id=>()=>import('./examples.js').then(m=>m.examples[id].note);
const samples={
 '':[cover],'#simulation':[cover,'simulation'],'#target':[cover,'target'],'#experiments':[cover,'experiments'],
 '#commute':[worked('#commute')],'#rollout':[worked('#rollout')],
 '#switch':[()=>import('../switch-example.js').then(m=>m.eveningNote),'map'],
 '#festival':[()=>import('../experiment-festival.js').then(m=>m.festivalNote),'experiments'],
 '#reading-club':[()=>import('../../volvelle/launch-model.js').then(m=>m.readingClubSample())]
};

async function route(){
 const {hash}=location;
 const stored=copy.recover();
 if(stored&&!stored.form){
  if(!Array.isArray(stored.notes)||!stored.notes.length||stored.notes.some(row=>!Array.isArray(row)||row.length!==2||row.some(v=>typeof v!=='string')))
   throw Error('This saved decision is unreadable. Use Backup to recover the original.');
  return openAll(new Map(stored.notes),stored.path);
 }
 if(hash.startsWith('#work='))throw Error('This saved decision is not in this browser. Open the original note or check Backup.');
 if(hash==='#new'||stored?.form)
  return starter(stored?.map?(await import('../figure-entry.js')).readFigure(stored.map):null,stored?.form);
 if(hash==='#open')return openFiles();
 if(hash.startsWith('#figure-copy=')){
  const map=await (await import('../figure-entry.js')).receiveFigure();
  starter(map);
  return draftFields(map);
 }
 if(hash.startsWith('#reading-club-copy='))
  return openTree(await (await import('../launch-transfer.js')).receiveReadingClub(),{own:true,replace:true});
 const [read,show]=samples[hash]??samples[''];
 return openTree(await read(),{show,replace:true});
}
const start=()=>route().catch(error=>stop(error instanceof TypeError?'The decision could not load. Try again.':error.message));
window.addEventListener('hashchange',()=>{if(!document.querySelector('dialog[open]'))location.reload()});
start();
