import {kinds,noteFor,packNotes} from './feedback.js';

// The web reader and the downloaded review copy share this controller.
// Keep notes in memory, separate from the authored document.
export function mountBrief(root,plan,state={author:'',notes:[]}){
 const actions=root.querySelectorAll('[data-notes]');
 for(const el of actions)el.hidden=false;
 function counts(){
  for(const el of actions){
   const id=el.dataset.notes;
   const filled=state.notes.some(n=>n.edition===plan.edition&&n.section?.at===Number(id));
   const n=state.notes.length;
   el.textContent=id===''?(n?'Review '+n+(n===1?' note':' notes'):'Leave feedback'):filled?'Edit note':'+ Note';
  }
 }
 counts();
 root.addEventListener('click',event=>{
  const jump=event.target.closest('[data-jump]');
  if(jump){
   event.preventDefault(); // Preserve the studio route in the URL fragment.
   const target=root.querySelector(jump.getAttribute('href'));
   if(target.id==='contents'){
    const list=target.querySelector('details');
    if(list)list.open=true;
   }
   target.focus({preventScroll:true});
   target.scrollIntoView({block:'start'});
  }
  const opener=event.target.closest('[data-notes]');
  if(opener)open(opener.dataset.notes);
 });

 function open(index){
  const dialog=document.createElement('dialog');
  dialog.className='brief-dialog';
  dialog.setAttribute('aria-label','Your feedback');
  dialog.innerHTML=`<div class="brief-line"><h2>Your feedback</h2><button type="button" data-close>Done</button></div>
   <p>Keep one note per section. Download or copy your notes before closing the page and send them to the author.</p>
   <label>Section<select name="section"></select></label>
   <label>Note type<select name="kind"></select></label>
   <textarea aria-label="Your note" rows="4" maxlength="4000" placeholder="What should the author consider?"></textarea>
   <label>Your name (optional)<input name="author" maxlength="80" autocomplete="off"></label>
   <div class="brief-line"><strong data-total></strong><button type="button" data-preview>Preview notes</button></div>
   <ol hidden></ol>
   <div class="brief-line"><button type="button" data-download>Download notes</button><button type="button" data-copy>Copy notes</button></div>
   <p role="status"></p>`;
  const find=s=>dialog.querySelector(s);
  const section=find('[name=section]'),kind=find('[name=kind]'),body=find('textarea'),name=find('input');
  const preview=find('ol'),status=find('[role=status]');
  const current=()=>state.notes.findIndex(n=>n.edition===plan.edition&&(n.section?.at??-1)===+section.value);
  const labels=['Whole document',...plan.sections.map((s,i)=>(i+1)+' · '+s.label)];
  labels.forEach((label,i)=>section.add(new Option(label,String(i-1))));
  for(const k of kinds)kind.add(new Option(k,k));
  section.value=index||'-1';
  name.value=state.author;
  function refresh(){
   counts();
   labels.forEach((label,i)=>{
    const hasNote=state.notes.some(n=>n.edition===plan.edition&&(n.section?.at??-1)===i-1);
    section.options[i].textContent=(hasNote?'✓ ':'')+label;
   });
   const count=state.notes.length;
   find('[data-total]').textContent=count+(count===1?' note':' notes');
   for(const btn of dialog.querySelectorAll('[data-copy],[data-download],[data-preview]'))btn.disabled=!count;
   status.textContent='';
   if(!count)preview.hidden=true;
   find('[data-preview]').textContent=preview.hidden?'Preview notes':'Hide preview';
   if(preview.hidden)return;
   preview.replaceChildren();
   for(const n of state.notes){
    const item=document.createElement('li');
    const label=n.edition===plan.edition?labels[(n.section?.at??-1)+1]:'Earlier edition';
    item.textContent=label+' · '+n.kind+' — '+n.text;
    const remove=document.createElement('button');
    remove.type='button';remove.textContent='Remove note';
    remove.onclick=()=>{
     state.notes.splice(state.notes.indexOf(n),1);
     changeSection();refresh();find('[data-preview]').focus();
    };
    item.append(remove);
    preview.append(item);
   }
  }
  function changeSection(){
   const note=state.notes[current()];
   body.value=note?.text||'';
   kind.value=note?.kind||kinds[0];
  }
  function write(){
   const at=current(),note=noteFor(plan,+section.value,kind.value,body.value);
   if(at!==-1)state.notes.splice(at,1);
   if(note.text)state.notes.push(note);
   refresh();
  }
  section.onchange=changeSection;
  kind.onchange=body.oninput=write;
  name.oninput=()=>{state.author=name.value;status.textContent=''};
  find('[data-close]').onclick=()=>dialog.close();
  find('[data-preview]').onclick=()=>{preview.hidden=!preview.hidden;refresh()};
  const payload=()=>packNotes(plan.title,state.author,state.notes);
  find('[data-download]').onclick=()=>{
   const a=document.createElement('a');
   a.href=URL.createObjectURL(new Blob([payload()],{type:'application/json'}));
   a.download='volvelle-feedback.json';
   a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
   status.textContent='Send the downloaded JSON file to the author.';
  };
  find('[data-copy]').onclick=async()=>{
   try{await navigator.clipboard.writeText(payload());status.textContent='Copied. Send the copied text to the author.'}
   catch{status.textContent='Clipboard unavailable. Download your notes instead.'}
  };
  changeSection();refresh();
  root.append(dialog);
  dialog.onclose=()=>dialog.remove();
  dialog.showModal();
 }
}
