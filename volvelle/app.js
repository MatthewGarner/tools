import {$,modal,displayPage,filter,msg,works} from './gallery.js';
import {lanternIds,ids,specimen} from './catalog.js';
import {prepare} from './editors.js';

// The gallery and draft shelf work immediately. A deep link or an action
// that needs the studio takes the same path as returning from a native tool.
let studio,sequence=0;
const openingEditor=cmd=>/^(?:briefWith|resume):/.test(cmd);
function loadStudio(cmd,activate){
 const [action,arg]=(cmd||'').split(':');
 const [destination,id]=location.hash.slice(1).split('/');
 const example=action==='example'||(!cmd&&destination==='lantern');
 const draft=!cmd&&['edit','read','present'].includes(destination);
 const figures=action==='briefWith'?[{tool:arg}]:action==='resume'?works[arg]?.figures:
  example?lanternIds.map(tool=>({tool})):draft?works.find(d=>d.id===id)?.figures:null;
 const edit=activate&&!example&&(!draft||destination==='edit');
 // Start branches of the studio's static import graph in parallel. Otherwise
 // even a single drawing waits for a third round trip (e.g. studio →
 // notation → markdown-block). Keep the shared editor behind activation.
 // Request dependencies before their parents so WebKit can reuse a
 // completed request when it discovers the same static import.
 const dependencies=[
  import('/assets/work-metadata.js'),
  import('/assets/chapter-font-loader.js'),
  import('/assets/schemes.js'),
  import('./feedback-inbox.js'),
  import('./notation.js'),
  import('/assets/snapshots.js'),
  edit&&figures&&import('/assets/editor-common.js'),
  figures?.length&&prepare(figures[0].tool,edit)
 ];
 return Promise.all([import('./studio.js'),...dependencies]);
}
// Start resolving the studio on a sustained hover or press. CodeMirror
// waits for an edit command, even if a touch turns into a scroll.
let warmup;
function warmOnIntent(event){
 if(studio||navigator.connection?.saveData)return;
 const button=event.target.closest('[data-do]');
 if(!button||button.contains(event.relatedTarget)||!openingEditor(button.dataset.do))return;
 const touch=event.pointerType==='touch';
 if(touch?event.type!=='pointerdown':event.type!=='pointerover')return;
 clearTimeout(warmup);
 warmup=setTimeout(()=>{
  if(!studio&&button.isConnected&&(touch||button.matches(':hover')))loadStudio(button.dataset.do,false).catch(()=>{});
 },touch?45:100);
}
document.addEventListener('pointerover',warmOnIntent);
document.addEventListener('pointerdown',warmOnIntent);
document.addEventListener('pointercancel',()=>clearTimeout(warmup));
async function launch(btn){
 clearTimeout(warmup);
 const request=++sequence,hash=location.hash;
 const cmd=btn?.dataset.do;
 if(cmd?.startsWith('filter:'))return filter(cmd.slice(7));
 if(!studio&&cmd==='gallery'){location.hash='#gallery';return}
 if(!studio&&!cmd&&['','#gallery','#drafts'].includes(hash)){
  displayPage(hash==='#drafts'?'drafts':'gallery');
  window.scrollTo(0,0);
  return;
 }
 const tool=!cmd&&ids.includes(hash.slice(1))?hash.slice(1):null;
 const opening=tool||!studio||(!btn&&hash.startsWith('#edit/'));
 const indicator=opening&&setTimeout(()=>{
  if(request!==sequence)return;
  $('#page').setAttribute('aria-busy','true');
  if(!$('#toast').textContent)$('#toast').textContent='Opening Volvelle…';
 },130);
 try{
  if(tool){
   // A linked example opens the same editor as Tools. Replace only this
   // fragment entry so Back returns to the gallery without redirecting.
   const [{toolState},{encodeHash}]=await Promise.all([import('./tool-state.js'),import('/assets/series.js')]);
   const state=await encodeHash(toolState(specimen(tool)));
   if(request===sequence&&hash===location.hash)location.replace('/'+tool+'/#'+state);
   return;
  }
  if(!studio){
   // Load the editor in parallel when the destination is already known.
   const [app]=await loadStudio(cmd,true);
   if(request!==sequence||hash!==location.hash)return;
   studio=app;
  }
  if(!btn)return await studio.route();
  await studio.command(cmd);
  if(!btn.isConnected&&/^(answer|figure|explore|tab|palette):/.test(cmd))
   document.querySelector('[data-do="'+cmd+'"]')?.focus({preventScroll:true});
 }catch(err){
  if(tool&&request===sequence&&hash===location.hash){
   history.replaceState(null,'','#gallery');
   displayPage('gallery');
   msg('Could not open the example in Tools. Try again.');
  }else if(modal.open){$('#issue').className='bad';$('#issue').textContent=err.message}
  else msg(studio?err.message:'Could not open the studio. Reload Volvelle and try again.');
 }finally{
  if(indicator){
   clearTimeout(indicator);
   $('#page').removeAttribute('aria-busy');
   if($('#toast').textContent==='Opening Volvelle…')$('#toast').textContent='';
  }
 }
}

document.addEventListener('click',event=>{
 const btn=event.target.closest('[data-do]');
 if(btn)launch(btn);
});
window.addEventListener('hashchange',()=>launch());
launch();
