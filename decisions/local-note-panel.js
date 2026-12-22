// Local working copies only. Selecting a file grants no access to siblings.
// Only the host can retain accepted notes. File selection never saves them.
import {addNotes,collectFigures,notePath} from '../volvelle/local-notes.js';
export {connections,editText} from '../volvelle/local-notes.js';
import {download} from '../assets/app-common.js';
import {scanFences} from '../assets/figure-fence.js';
import {calculationInfo} from '../volvelle/metric-info.js';

export function dialog(title,content){
 const el=document.createElement('dialog');
 el.className='note-editor';
 el.setAttribute('aria-label',title);
 el.innerHTML='<div class="bar"><h2></h2><button class="close">Cancel</button></div>'+content+'<p role="alert"></p>';
 const get=s=>el.querySelector(s);
 get('h2').textContent=title;
 const cancel=()=>el.close();
 get('.close').onclick=cancel;
 // The working copy contains applied edits only. An option under review
 // must not silently disappear, or change the calculation, on a reload.
 function pending(event){
  if(!el.open)return;
  event.preventDefault();event.returnValue=true;
 }
 el.querySelector('.structure-editor')?.addEventListener('input',()=>{
  window.addEventListener('beforeunload',pending);
 },{once:true});
 el.addEventListener('close',()=>{
  window.removeEventListener('beforeunload',pending);
  el.remove();
 },{once:true});
 document.body.append(el);
 return {el,get,cancel,warn:message=>get('[role=alert]').textContent=message};
}

function inspect(text){
 try{
  const {blocks}=scanFences(text,(info,body)=>info.trim()==='volvelle-boundary'?{tool:'boundary'}:calculationInfo(info,body));
  const n=blocks.length;
  return n?n+' calculation'+(n===1?'':'s'):'';
 }catch(e){return e.message}
}

export function openNotes({notes,path,example,apply}){
 const existing=path?notes:new Map();
 const {el,get,cancel,warn}=dialog(path?'Add notes':'Open your notes',`
  <p>Open linked calculations, a decision boundary or a saved priorities or capacity table. Only chosen files and pasted text are read.</p>
  <div class="bar methods"><button class="browse main-action">Choose Markdown files</button>
   <input type="file" multiple accept=".md,.markdown,text/markdown,text/plain" hidden>
   <button class="paste">Paste a note</button>
  </div>
  <button class="sample">Try two linked notes →</button>
  <div class="queued" hidden>
   <p>Match each name to its links. For <code>[[Team/Demand#busy]]</code> use <b>Team/Demand</b>.</p>
   <div class="files"></div>
   <button class="accept main-action"></button>
  </div>`);
 const list=[],file=get('input'),open=get('.accept');
 get('.sample').hidden=!!path||!example;
 function workingNotes(){return list.filter(item=>!item.tableOnly)}
 function update(){
  const n=workingNotes().length;
  open.hidden=get('.queued>p').hidden=!n;
  get('.queued').hidden=!list.length;
  open.textContent='Open '+n+' note'+(n===1?'':'s');
  warn('');
  get('.sample').hidden=!!path||!example||!!list.length;
 }
 function queue(name,text,paste=false){
  const item=document.createElement('div');
  item.className='pending';
  item.innerHTML='<label>Note path<input type="text" placeholder="Demand" autocomplete="off" spellcheck="false"></label>'+
   '<div class="bar"><span></span><button>Remove</button></div>';
  const input=item.querySelector('input'),info=item.querySelector('span');
  input.value=name;
  const record={input,text};
  const links=add(item,'div');
  links.setAttribute('aria-live','polite');
  let version=0;
  async function review(){
   const check=++version;
   const summary=inspect(record.text);
   const candidate=record.text.includes('[live table](');
   links.replaceChildren();
   record.tableOnly=candidate&&!summary;
   input.parentElement.hidden=record.tableOnly;
   info.textContent=summary||(candidate?(paste?'Saved table':name):'No calculations found');
   update();
   if(!candidate)return;
   const current=()=>item.isConnected&&check===version;
   try{
    const {savedTables}=await import('./reopen-table.js');
    if(!current())return;
    const {tables,skipped}=await savedTables(record.text,location.origin);
    if(!current())return;
    if(!tables.length&&!skipped){
     // A fenced example or escaped link is ordinary Markdown.
     input.parentElement.hidden=record.tableOnly=false;
     info.textContent=summary||'No calculations found';
     update();return;
    }
    if(tables.length){
     add(links,'p','Open the saved snapshot in a new tab to edit it. Later changes to the table or diagram in your note are separate.');
     for(const {href,name,detail,line} of tables){
      const row=add(links,'div','','bar');
      const a=add(row,'a','Open '+name+' ↗');
      a.href=href;a.target='_blank';a.rel='noopener noreferrer';
      add(row,'span',detail+(tables.length>1?' · line '+line:''));
     }
    }
    if(skipped)add(links,'p','Could not reopen '+(tables.length?'every':'this')+' table link. Use the original Markdown from Tools, with up to eight saved tables per note.');
   }catch{
    if(current())add(links,'p','Could not check the saved table. Try copying the original table again.');
   }
  }
  item.querySelector('button').onclick=()=>{
   list.splice(list.indexOf(record),1);item.remove();update();get('.browse').focus();
  };
  item.oninput=()=>warn('');
  get('.files').append(item);
  list.push(record);
  if(paste){
   const area=document.createElement('textarea');
   area.setAttribute('aria-label','Paste Markdown for note '+list.length);
   area.placeholder='Paste a decision, metric, decision boundary or saved table with its link';
   area.autocomplete='off';area.spellcheck=false;
   area.oninput=()=>{record.text=area.value;review()};
   item.querySelector('.bar').before(area);
   area.focus();
  }
  review();
 }
 if(!path&&!example)queue('Draft',notes.get(''));
 get('.paste').onclick=()=>queue('Note '+(existing.size+list.length+1),'',true);
 get('.browse').onclick=()=>file.click();
 file.onchange=async()=>{
  const files=Array.from(file.files);
  if(!files.length)return;
  file.value='';
  open.disabled=get('.browse').disabled=true;
  try{
   if(files.length+list.length+existing.size>32)throw Error('Choose up to 32 notes in total.');
   if(files.some(f=>f.size>2_000_000))throw Error('Choose files up to 2 MB each or paste a section.');
   const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
   const texts=await Promise.all(files.map(async f=>decoder.decode(await f.arrayBuffer())));
   if(!el.open)return;
   files.forEach((f,i)=>queue(f.name.replace(/\.(md|markdown)$/i,''),texts[i]));
  }catch(error){warn(error instanceof TypeError?'Choose UTF-8 Markdown files.':error.message)}
  finally{open.disabled=get('.browse').disabled=false}
 };
 get('.sample').onclick=()=>{
  queue('Decision',example.decision);
  queue('Demand',example.metric);
  open.focus();
 };
 open.onclick=()=>{
  try{
   const additions=workingNotes().map(({input,text})=>{
    if(!text.trim())throw Error('Paste Markdown or remove the empty note.');
    return {name:input.value,text};
   });
   const updated=addNotes(existing,additions);
   const focus=additions.find(a=>/volvelle[ -]tree/.test(a.text))||additions[0];
   apply(updated,path||notePath(focus.name));
   cancel();
   document.getElementById('current')?.focus();
  }catch(error){warn(error.message)}
 };
 el.showModal();
}

export function saveNote(path,text){
 const name=path.split('/').at(-1)||'Calculations';
 download(name+'.md',new Blob([text],{type:'text/markdown;charset=utf-8'}));
}

export function combinedCopy(entries,path){
 const result=collectFigures(entries,path);
 const {el,get,warn}=dialog('One independent note',`
  <p class="scope"></p>
  <p>These calculations keep their live links, saved inputs and pins. Check the figure comments before sharing. Only linked decisions and metrics are included. Download the full note to keep decision boundaries, checklists and prose.</p>
  <label>Combined Markdown<textarea readonly spellcheck="false"></textarea></label>
  <div class="bar"><button class="save main-action">Download .md</button><button class="copy">Copy Markdown</button></div>`);
 get('.scope').textContent=result.count+' calculation'+(result.count===1?'':'s')+' from '+result.notes.join(', ')+'.';
 get('textarea').value=result.markdown;
 get('.save').onclick=()=>saveNote((path||'Calculations')+'-combined',result.markdown);
 get('.copy').onclick=async()=>{
  try{await navigator.clipboard.writeText(result.markdown);get('.copy').textContent='Copied'}
  catch{get('textarea').select();warn('Copy the selected text.')}
 };
 el.showModal();
}

const add=(parent,tag,text='',cls='')=>{
 const element=document.createElement(tag);
 element.textContent=text;element.className=cls;parent.append(element);
 return element;
};

export function modeButton(info,ref,{notes,entries,current,commit}){
 const button=add(info,'button',ref.mode==='live'?'Pin saved value':'Use live value');
 button.style.display='block';
 button.onclick=async()=>{
  button.disabled=true;
  try{
   const [{previewMode},{showImpact}]=await Promise.all([import('../volvelle/link-mode.js'),import('../volvelle/input-panel.js')]);
   if(!current())return;
   const entry=entries.find(e=>e.refs?.includes(ref)||e.model?.rows.get(ref.name)===ref);
   const draft=previewMode(notes,entries,entry,ref);
   const pin=draft.mode==='pinned';
   const {el,get,warn,cancel}=dialog(pin?'Pin the saved value?':'Follow the live source?',`
    <p class="meaning"></p>
    <div class="impact"></div>
    <button class="accept main-action">Apply to Markdown</button>`);
   get('.meaning').textContent=pin?'Keep the number written in this link. Later edits to its source will leave it fixed.':
    'Use the latest verified reading. The saved number remains in the link as a fallback.';
   showImpact(add,get('.impact'),draft,'This changes one link in the current copy. You can undo it.');
   get('.accept').onclick=()=>{
    if(!current()){warn('The notes changed. Close this review and try again.');return}
    cancel();commit(entry,draft);
   };
   el.showModal();
  }catch(e){
   if(current())add(info,'p',e.message).setAttribute('role','alert');
  }finally{button.disabled=false}
 };
}

export function showUsers(footer,users,path,go){
 const list=document.createElement('div');list.append('Used by');
 for(const {entry,ref} of users){
  const name=entry.title||entry.model.title||entry.model.root;
  const caption=(entry.path&&entry.path!==path?entry.path+' › ':'')+name+' › '+ref.name+' · '+ref.mode+' →';
  const button=add(list,'button',caption);
  button.style.cssText='display:block;text-align:left';
  button.onclick=()=>go(entry);
 }
 footer.prepend(list);
}
