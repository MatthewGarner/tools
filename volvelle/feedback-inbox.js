import {locate,previewNotes} from './feedback.js';
import {readingPlan} from './brief.js';
import {esc,number} from './text.js';

// Private review state never joins the draft, even for the editable export.
const inboxes=new WeakMap();
const key=doc=>'volvelle:feedback:1:'+doc.id;
function inbox(doc){
 if(!inboxes.has(doc)){
  let notes;
  try{notes=JSON.parse(sessionStorage.getItem(key(doc)))}catch{}
  inboxes.set(doc,Array.isArray(notes)?notes:[]);
 }
 return inboxes.get(doc);
}
export function forgetFeedback(doc){
 try{sessionStorage.removeItem(key(doc))}catch{}
 inboxes.delete(doc);
}
export const unhandled=doc=>inbox(doc).filter(n=>!n.done).length;
// An editor can keep comments in view while rewriting the argument. Recheck
// attachment after each change, especially for anonymous figures.
export function annotate(doc,article){
 const open=inbox(doc).filter(n=>!n.done);
 const plan=open.length?readingPlan(doc):null;
 const groups=new Map();
 for(const note of open){
  const {at,status}=locate(plan,note);
  if(at==null)continue;
  if(!groups.has(at))groups.set(at,[]);
  groups.get(at).push(`<div><strong>${esc(note.author||'Anonymous')} · ${esc(note.kind)}</strong>
    ${status==='Current'?'':esc(status)}<p>${esc(note.text)}</p></div>`);
 }
 article.querySelectorAll('.piece').forEach((section,i)=>{
  const prior=section.querySelector('.editor-notes'),items=groups.get(i);
  if(!items){prior?.remove();return}
  const details=prior||document.createElement('details');
  details.className='editor-notes';
  details.innerHTML=`<summary>${items.length} open ${items.length===1?'note':'notes'}</summary>
    ${items.join('')}<button type="button" data-do="feedback">Manage feedback</button>`;
  if(!prior)section.querySelector('figure').before(details);
 });
}
const btn=(label,action,cls='')=>`<button type="button" data-action="${action}" class="${cls}">${label}</button>`;

function item(plan,n,i,preview){
 const {at,status}=locate(plan,n);
 const to=at!=null?number(at)+' · '+esc(plan.sections[at].label):n.section?'Originally '+number(n.section.at):'Whole document';
 const anchor=!preview&&at!=null?btn(to,'jump:'+at):to;
 return `<div class="feedback-item">
  <strong>${esc(n.author||'Anonymous')} · ${esc(n.kind)}</strong>
  <p>${esc(n.text)}</p>
  <div class="brief-line">${anchor}${status==='Whole document'?'':'<span>'+status+'</span>'}
   ${preview?'':btn(n.done?'Reopen':'Resolve','toggle:'+i)}
  </div></div>`;
}

export function showFeedback(doc,{modal,openDialog,update,jump}){
 const plan=readingPlan(doc),notes=inbox(doc);
 const changes=plan.edges.filter(e=>e.status!=='reviewed');
 const issue=message=>{modal.querySelector('#issue').textContent=message};
 function save(){
  render();
  try{sessionStorage.setItem(key(doc),JSON.stringify(notes))}
  catch{issue('Tab storage unavailable. Keep your feedback files before leaving this page.')}
  update();
 }
 function render(){
  const done=notes.filter(n=>n.done).length;
  const group=resolved=>notes.map((n,i)=>!!n.done===resolved?item(plan,n,i,false):'').join('');
  const changed=changes.map(e=>btn(e.from==null?
   'Missing source · '+esc(e.id)+' → '+number(e.to):
   'Review '+number(e.from)+' → '+number(e.to)+' · '+esc(plan.sections[e.to].label),
   e.from==null?'repair:'+e.to:'link:'+e.from+','+e.to)).join('');
  openDialog('Review the document',`
   <div class="inbox">
   ${changed?'<p>Check these connections before sharing.</p>'+changed:''}
   <p>Share the Volvelle link or a review copy. Both include the full source. Readers return their notes as text or a file.</p>
   <div class="brief-line"><button data-do="copyLink" type="button">Copy Volvelle link</button>
    <button data-do="reviewHTML" type="button">Save review copy</button></div>
   <details ${notes.length?'':'open'}><summary>Import feedback</summary>
    <input type="file" aria-label="Feedback file" accept=".json,application/json">
    <textarea aria-label="Returned notes" placeholder="Or paste copied notes…" rows="3"></textarea>
    ${btn('Preview feedback','preview')}
   </details>
   <p>Notes stay in this tab, separate from the document. Keep the files to reopen them later.</p>
   ${notes.length?'<h3>'+unhandled(doc)+' open</h3>'+group(false):''}
   ${done?'<details><summary>Resolved · '+done+'</summary>'+group(true)+'</details>':''}
   </div>`,'feedback');
  const host=modal.querySelector('.inbox'),file=host.querySelector('input'),raw=host.querySelector('textarea');
  file.onchange=async()=>{
   const chosen=file.files[0];
   if(!chosen)return;
   raw.value='';
   try{
    if(chosen.size>4_000_000)throw Error('Choose a smaller feedback file.');
    const text=await chosen.text();
    if(file.files[0]===chosen&&host.isConnected){raw.value=text;issue('')}
   }catch(err){if(host.isConnected)issue(err.message)}
  };
  host.onclick=e=>{
   const [action,arg]=e.target.closest('[data-action]')?.dataset.action.split(':')||[];
   if(action==='preview'){
    try{preview(previewNotes(raw.value,plan,notes))}catch(err){issue(err.message)}
   }else if(action==='toggle'){
    notes[arg].done=!notes[arg].done;
    save();
   }else if(action)jump(action,...arg.split(',').map(Number));
  };
 }
 function preview(result){
  const count=result.notes.length;
  openDialog('Import feedback?',`<p>${esc(result.title)} · ${count} new ${count===1?'note':'notes'}</p>
   ${result.notes.map((n,i)=>item(plan,n,i,true)).join('')}
   <div class="brief-line">${btn('Add to review','add','primary')}${btn('Cancel','cancel')}</div>`,'feedback');
  modal.querySelector('[data-action=add]').onclick=()=>{notes.push(...result.notes);save()};
  modal.querySelector('[data-action=cancel]').onclick=render;
 }
 render();
}
