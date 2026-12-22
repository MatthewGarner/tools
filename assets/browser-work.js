import {FILE_KEY} from './saved-work-keys.js';

// Each draft has its own key, including simultaneous tabs. A history entry
// holds only a pointer. Reload restores it without putting text in a URL.
// An imported file starts in a different store, even when added to a
// browser draft. Persisting the combined copy needs an explicit action.
export function loadFile(raw,kind){
 const data=JSON.parse(raw);
 if(data?.version!==1||data.kind!==kind||typeof data.name!=='string'||!data.body||typeof data.body!=='object')
  throw Error('The saved work is unreadable. Use Backup to recover the original.');
 return data;
}

export function writeFile(storage,key,expected,data){
 const raw=JSON.stringify(data);
 if(!FILE_KEY.test(key)||new Blob([raw]).size>5*1024*1024)throw Error('Too large for browser storage.');
 if(storage.getItem(key)!==expected)return null;
 storage.setItem(key,raw);
 if(storage.getItem(key)!==raw)return null;
 return raw;
}

const generate=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
export function saveSnapshot(name,body){
 const record={version:1,kind:'document',name:String(name).slice(0,160),savedAt:Date.now(),body};
 if(!writeFile(localStorage,'mg:file:1:document:'+generate(),null,record))throw Error('Could not save this copy.');
}

const storage=scope=>scope==='browser'?localStorage:sessionStorage;
export function workingCopy(kind,place){
 let file,latest,failed=false,notice='',forked=false;
 const panel=document.createElement('details');
 panel.className='save-location';
 panel.hidden=true;
 panel.innerHTML='<summary><span role="status"></span></summary><p></p><div><button type="button"></button><a href="/explore/#recent-work">Your work</a><a href="/backup/">Backup</a></div>';
 place.append(panel);
 const action=panel.querySelector('button');
 const isBrowser=()=>file?.scope==='browser';
 function render(){
  panel.hidden=!latest&&!notice;
  panel.classList.toggle('save-problem',!!notice);
  panel.querySelector('span').textContent=notice||(isBrowser()?'Saved in this browser':'This tab only');
  panel.querySelector('p').textContent=isBrowser()?
   'Autosaved on this device. Your work and Backup include the whole copy. Download a file before clearing site data.':
   'Reloading this tab restores the working copy. Closing it can lose the work. To include it in Your work and Backup, save a browser copy. Files on disk stay unchanged.';
  if(latest?.body.form)panel.querySelector('p').textContent='This unfinished form stays here through a reload. When you create your own decision or estimate, it saves in this browser.';
  if(failed)panel.querySelector('p').textContent='Your latest edits are in memory. Download your work before leaving this page.';
  action.hidden=!latest||latest.body.form!==undefined;
  action.textContent=failed?'Retry save':isBrowser()?'Remove browser copy':'Save in this browser';
 }
 function pointer(){
  const work=file?{key:file.key,scope:file.scope}:null;
  // Keep the pointer stable while typing. WebKit rate-limits history
  // writes, so only allocate a new entry reference on a scope or key change.
  const previous=history.state?.work;
  if(!location.hash.startsWith('#work=')&&previous?.key===work?.key&&previous?.scope===work?.scope)return;
  history.replaceState({...history.state,work},'',location.hash.startsWith('#work=')?location.pathname+location.search:location.href);
 }
 function write(data,scope){
  const target=storage(scope);
  const record=scope===file?.scope?file:{key:'mg:file:1:'+kind+':'+generate(),scope,raw:null};
  const raw=writeFile(target,record.key,record.raw,data);
  if(!raw){
   // An open second tab, a restore or a removal must not be overwritten.
   forked=true;
   if(record.raw===null)throw Error('Could not save a new copy.');
   file=null;return write(data,scope);
  }
  file={...record,raw};
  pointer();
 }
 function save(name,body,scope=file?.scope||'tab'){
  latest={version:1,kind,name:String(name).slice(0,160),savedAt:Date.now(),body};
  notice='';failed=false;
  try{
   write(latest,scope);
   if(forked)notice='Saved separately · another tab changed the original';
  }catch{
   failed=true;
   notice='Could not save · download before leaving';
   if(scope==='browser')try{
    write(latest,'tab');failed=false;
    notice='Browser save failed · this tab only';
   }catch{}
  }
  render();
 }
 action.onclick=()=>{
  if(!latest)return;
  if(failed){save(latest.name,latest.body);return}
  const old=file,remove=isBrowser();
  if(remove&&!confirm('Remove this copy from Your work and future backups? The open copy will stay in this tab.'))return;
  if(!remove&&!confirm('Save all of this work in this browser? Anyone using this browser profile or its backup can read it.'))return;
  const scope=remove?'tab':'browser';
  save(latest.name,latest.body,scope);
  if(!failed&&file.scope===scope&&file.key!==old.key){
   try{
    const bin=storage(old.scope);
    if(bin.getItem(old.key)===old.raw)bin.removeItem(old.key);
    else throw Error();
    panel.open=false;forked=false;
   }catch{notice='Saved separately · previous copy may remain';render()}
  }
 };
 function recover(){
  const token=location.hash.match(/^#work=([a-f0-9]{32})$/);
  let ref=history.state?.work;
  if(token){
   // Another page of this site can pass a copy on without making it durable.
   const key='mg:file:1:'+kind+':'+token[1];
   let scope='browser';
   try{if(localStorage.getItem(key)===null&&sessionStorage.getItem(key)!==null)scope='tab'}catch{}
   ref={scope,key};
  }
  if(!ref||FILE_KEY.exec(ref.key)?.[1]!==kind||!['browser','tab'].includes(ref.scope))return;
  try{
   const raw=storage(ref.scope).getItem(ref.key);
   const data=loadFile(raw,kind);
   file={...ref,raw};latest=data;pointer();render();
   return data.body;
  }catch{unavailable()}
 }
 function unavailable(){
  file=null;latest=null;notice='Copy unavailable here · open the original or check Backup';render();
 }
 function remove(){
  if(!file)return true;
  try{
   const bin=storage(file.scope);
   if(bin.getItem(file.key)!==file.raw)throw Error();
   bin.removeItem(file.key);
   forget();return true;
  }catch{
   notice='Could not remove · reopen the latest copy';render();return false;
  }
 }
 function forget(){
  if(file&&!isBrowser())try{sessionStorage.removeItem(file.key)}catch{}
  file=null;latest=null;notice='';failed=false;forked=false;
  try{pointer()}catch{}
  render();
 }
 window.addEventListener('beforeunload',ev=>{
  if(!failed)return;
  ev.preventDefault();ev.returnValue=true;
 });
 return {recover,save,forget,remove,unavailable,panel,get saved(){return isBrowser()},get active(){return !!file}};
}
