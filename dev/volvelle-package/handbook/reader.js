// The static page, source and download all work without JavaScript.
// Open one disposable copy on request. No storage or remote services.
const {parser,reader}=document.querySelector('script[data-parser]').dataset;
const dialog=document.querySelector('dialog'),trial=document.querySelector('#trial');
let dispose;
function clear(){
 dispose?.();
 dispose=undefined;
 trial.replaceChildren();
}
// The close event is queued. A fast second click may already have opened
// another figure by the time the first close event arrives.
dialog.onclose=()=>{if(!dialog.open)clear()};
for(const button of document.querySelectorAll('section button')){
 button.hidden=false;
 const section=button.closest('section');
 button.onclick=async()=>{
  clear();
  const slot=document.createElement('div');
  slot.textContent='Opening figure…';
  trial.append(slot);
  document.querySelector('#question').textContent=section.querySelector('h2').textContent;
  dialog.showModal();
  try{
   const [{blocks},{mountFigure}]=await Promise.all([import(parser),import(reader)]);
   if(!dialog.open||!slot.isConnected)return;
   const [figure]=blocks(section.querySelector('code').textContent);
   dispose=mountFigure(slot,figure);
  }catch{
   slot.textContent='The reader is unavailable. Close this window to see the original figure and source.';
  }
 };
}
