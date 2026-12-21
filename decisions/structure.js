// Keep the authoring UI and its model off the initial reading path.
export function mountStructure(host,context){
 let loading=false;
 const status=document.createElement('span');
 status.setAttribute('role','status');
 const restricted=/^(?:plan|test):/m.test(context.entry.source);
 function action(label,mode){
  const button=document.createElement('button');
  button.textContent=label;
  button.type='button';
  button.setAttribute('aria-haspopup','dialog');
  button.onclick=async()=>{
   if(loading)return;
   loading=true;
   status.textContent='';
   try{
    const {editOptions}=await import('./structure-edit.js');
    if(host.isConnected)editOptions(host,context,mode);
   }catch(error){status.textContent=error instanceof TypeError?'Options could not open. Edit the Markdown or try again.':error.message}
   finally{loading=false}
  };
  host.append(button);
 }
 if(!restricted)action('Add option','add');
 action('Edit options','edit');
 host.append(status);
}
