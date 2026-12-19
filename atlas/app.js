import {$,modal,displayPage,filter,msg} from './gallery.js';

// The gallery and draft shelf work immediately. A deep link or an action
// that needs the studio takes the same path as returning from a native tool.
let studio,sequence=0;
async function launch(btn){
 const request=++sequence,hash=location.hash;
 const cmd=btn?.dataset.do;
 if(cmd?.startsWith('filter:'))return filter(cmd.slice(7));
 if(!studio&&cmd==='gallery'){location.hash='#gallery';return}
 if(!studio&&!cmd&&['','#gallery','#drafts'].includes(hash)){
  displayPage(hash==='#drafts'?'drafts':'gallery');
  window.scrollTo(0,0);
  return;
 }
 const opening=!studio||(!btn&&hash.startsWith('#edit/'));
 const indicator=opening&&setTimeout(()=>{
  if(request!==sequence)return;
  $('#page').setAttribute('aria-busy','true');
  if(!$('#toast').textContent)$('#toast').textContent='Opening Atlas…';
 },130);
 try{
  if(!studio){
   const app=await import('./studio.js');
   if(request!==sequence||hash!==location.hash)return;
   studio=app;
  }
  if(!btn)return await studio.route();
  await studio.command(cmd);
  if(!btn.isConnected&&/^(answer|figure|explore|tab|palette):/.test(cmd))
   document.querySelector('[data-do="'+cmd+'"]')?.focus({preventScroll:true});
 }catch(err){
  if(modal.open){$('#issue').className='bad';$('#issue').textContent=err.message}
  else msg(studio?err.message:'Could not open the studio. Reload Atlas and try again.');
 }finally{
  if(indicator){
   clearTimeout(indicator);
   $('#page').removeAttribute('aria-busy');
   if($('#toast').textContent==='Opening Atlas…')$('#toast').textContent='';
  }
 }
}

document.addEventListener('click',event=>{
 const btn=event.target.closest('[data-do]');
 if(btn)launch(btn);
});
window.addEventListener('hashchange',()=>launch());
launch();
