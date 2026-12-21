import {cleanPlan,read,stamp} from './model.js';
import {configure,values,layouts} from './settings.js';
import {validateProposal} from './proposals.js';
import {btn,esc,ib,icon} from './ui.js';
import {dialog} from './dialogs.js';

// Source, ordinary templates and baselines remain owned by the Roadmap editor.
// Planning history, notes and potentially large local covers use IndexedDB.
let connection;
function connect(){
  return connection ||= new Promise((resolve,reject)=>{
    const request=indexedDB.open('roadmap-planning',1);
    request.onupgradeneeded=()=>{
      const db=request.result;
      db.createObjectStore('copies',{keyPath:'id',autoIncrement:true});
      db.createObjectStore('drafts').createIndex('recent','updated');
    };
    request.onerror=()=>reject(Error('Planning storage is unavailable in this browser.'));
    request.onsuccess=()=>{
      const db=request.result;
      db.onversionchange=()=>{db.close();connection=null;};
      db.onclose=()=>{connection=null;};
      resolve(db);
    };
  }).catch(error=>{connection=null;throw error;});
}
async function transact(mode,run,store='copies'){
  // Keep the connection warm. A reload immediately after Apply must not
  // leave the private revision waiting for a second database open.
  const db=await connect();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(store,mode);
    const result=run(tx.objectStore(store));
    tx.oncomplete=()=>resolve(result.result);
    tx.onabort=()=>reject(Error('Could not save planning data. Download a backup first.'));
  });
}

export const copies=()=>transact('readonly',db=>db.getAll());
export const loadCopy=id=>transact('readonly',db=>db.get(Number(id)));
export const removeCopy=id=>transact('readwrite',db=>db.delete(Number(id)));

// Exact source matching also restores the right revision after native Undo.
// Only the rolling cache is bounded. Named archives never expire.
export async function loadDraft(text){
  return (await transact('readonly',db=>db.get(text),'drafts'))?.data;
}
// A native editor change may be followed by a reload before Planner is
// reopened. Only consider the revision this tab saved, and only for the
// current local draft. Shared links and unrelated plans start independently.
export async function lastLocalDraft(text){
  try{
    if(localStorage.getItem('roadmap-src')!==text)return;
    const at=Number(sessionStorage.getItem('roadmap-planning-revision'));
    if(at)return (await transact('readonly',db=>db.index('recent').get(at),'drafts'))?.data;
  }catch{} // The normal exact-source lookup still works without session storage.
}
export function saveDraft(text,data){
  const updated=Date.now();
  return transact('readwrite',db=>{
    const put=db.put({data,updated},text);
    const keys=db.index('recent').getAllKeys();
    keys.onsuccess=()=>keys.result.slice(0,-12).forEach(key=>db.delete(key));
    return put;
  },'drafts').then(()=>{
    try{sessionStorage.setItem('roadmap-planning-revision',String(updated));}catch{}
  });
}

export function storeCopy(data,name,kind='Copy'){
  if(!name.trim())throw Error('Enter a name for this copy.');
  if(kind==='Template'){
    data={...data,p:cleanPlan({...data.p,facts:{},pins:[]}),history:[{at:stamp(),text:data.p.text,reason:'Started from template'}],rebased:false,proposals:[]};
  }
  return transact('readwrite',db=>db.add({name,kind,data,at:stamp()}));
}

export function backup(data){
  return new Blob([JSON.stringify({format:'roadmap-planning-1',data})],{type:'application/json'});
}

export function restore(json){
  const {format,data}=JSON.parse(json);
  if(!['roadmap-prototype-1','roadmap-planning-1'].includes(format)||!data?.p)throw Error('Choose a Roadmap planning backup.');
  const p=cleanPlan(data.p),m=read(p.text);
  if(!Array.isArray(data.history)||!data.history.length||data.history.length>50)throw Error('Invalid history.');
  const history=data.history.map(({text,reason,at})=>{
    read(text);
    if(typeof reason!=='string'||!/^\d{4}-\d\d-\d\d$/.test(at)||!Number.isFinite(Date.parse(at)))throw Error('Invalid revision.');
    return {text,reason,at};
  });
  if(!Array.isArray(data.proposals)||data.proposals.length>6||data.proposals.some(v=>validateProposal(m,v)))throw Error('Invalid proposal.');
  const views=data.views.map(({name,settings,titles})=>{
    if(typeof name!=='string'||!Object.hasOwn(layouts,settings.style)||Object.values(settings).some(v=>typeof v!=='string'||/[\r\n]/.test(v)))throw Error('Invalid saved view.');
    return {name,titles:!!titles,settings:values(read(configure(p.text,settings)))};
  });
  const image=typeof data.image==='string'&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(data.image)?data.image:null;
  const cover=data.cover==='coast'?'coast':image?'image':'none';
  return {p,history,views,cover,image,planner:!!data.planner,titles:!!data.titles,rebased:!!data.rebased,proposals:data.proposals};
}

export function library(list,fromLink){
  return dialog('Planning archives',`<div class="flow">
    ${btn('duplicate','Save a copy','solid')}${btn('template','Save as template','outline')}
  </div><p>${fromLink?'This is a temporary shared plan. Save a copy to keep changes here.':'Archives include private planning data and stay in this browser. Find ordinary copies and templates under Your work. Opening one keeps a copy of the current draft.'}</p>
  ${list.length?list.slice().reverse().map(({id,name,kind,at})=>`<div class="audienceRow">${btn('loadCopy:'+id,`<span>${esc(name)}<small>${esc(kind)} · ${esc(at)}</small></span>${icon('right')}`,'record')}
    ${ib('removeCopy:'+id,'x','Delete '+name)}</div>`).join(''):'<p class="muted">No saved plans yet.</p>'}
  <div class="flow">${btn('backup','Download backup','outline')}${btn('restore','Restore backup','outline')}</div>
  <small>This separate backup keeps your active plan, planning notes, history, proposals, saved views and local artwork. Tools Backup excludes this private archive.</small>`);
}
