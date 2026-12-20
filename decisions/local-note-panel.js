// Local working copies only. Selecting a file grants no access to siblings.
// No selected paths, names or source text are written to browser storage.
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
 el.addEventListener('close',()=>el.remove(),{once:true});
 document.body.append(el);
 return {el,get,cancel,warn:message=>get('[role=alert]').textContent=message};
}

function inspect(text){
 try{
  const {blocks}=scanFences(text,calculationInfo);
  const n=blocks.length;
  return n?n+' calculation'+(n===1?'':'s'):'No calculations found';
 }catch(e){return e.message}
}

export function openNotes({notes,path,example,apply}){
 const existing=path?notes:new Map();
 const {el,get,cancel,warn}=dialog(path?'Add notes':'Open your notes',`
  <p>Bring a decision and its inputs together. Only chosen files and pasted text are used. Copies stay in this tab until you leave.</p>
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
 function update(){
  get('.queued').hidden=!list.length;
  open.textContent='Open '+list.length+' note'+(list.length===1?'':'s');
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
  info.textContent=inspect(text);
  const record={input,text};
  item.querySelector('button').onclick=()=>{
   list.splice(list.indexOf(record),1);item.remove();update();get('.browse').focus();
  };
  item.oninput=()=>warn('');
  get('.files').append(item);
  list.push(record);
  if(paste){
   const area=document.createElement('textarea');
   area.setAttribute('aria-label','Paste Markdown for note '+list.length);
   area.placeholder='Paste Markdown with volvelle-metrics or volvelle-decision blocks';
   area.autocomplete='off';area.spellcheck=false;
   area.oninput=()=>{record.text=area.value;info.textContent=inspect(record.text)};
   item.querySelector('.bar').before(area);
   area.focus();
  }
  update();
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
   const additions=list.map(({input,text})=>{
    if(!text.trim())throw Error('Paste Markdown or remove the empty note.');
    return {name:input.value,text};
   });
   const updated=addNotes(existing,additions);
   const focus=additions.find(a=>a.text.includes('volvelle-decision'))||additions[0];
   apply(updated,path||notePath(focus.name));
   cancel();
   document.getElementById('current').focus();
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
  <p>These calculations keep their live links, saved inputs and pins. Check the figure comments before sharing. Prose and other figures are excluded.</p>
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
