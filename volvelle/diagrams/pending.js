// A calculation can be useful before anyone asks for a chart. Only load
// drawing code when one is requested. During the import keep the latest
// result, and never attach observers to a discarded or superseded result.
export function pendingSurface(slot){
 let plot,model,loading=false,closed=false;
 async function open(){
  loading=true;
  slot.textContent='Drawing…';
  try{
   const {surface}=await import('./mount.js');
   if(closed||!slot.isConnected)return;
   plot=surface(slot);
   plot.set(model);
  }catch{
   plot?.dispose();plot=null;
   if(!closed)slot.textContent='Could not draw this chart. Reopen the comparison to retry.';
  }finally{loading=false}
 }
 return {
  set(latest){
   if(closed)return;
   model=latest;
   if(plot)plot.set(latest);
   else if(!loading)open();
  },
  dispose(){closed=true;plot?.dispose();model=null}
 };
}
