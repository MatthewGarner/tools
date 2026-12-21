// Keep the authoring UI and its model off the initial reading path.
export function mountStructure(host,context){
 let loading=false;
 const status=document.createElement('span');
 status.setAttribute('role','status');
 const restricted=/^(?:plan|test):/m.test(context.entry.source);
 function action(label,mode,parent=host,option=0){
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
    if(host.isConnected)editOptions(host,context,mode,option);
   }catch(error){status.textContent=error instanceof TypeError?'Options could not open. Edit the Markdown or try again.':error.message}
   finally{loading=false}
  };
  parent.append(button);
  return button;
 }
 if(!restricted)action('Add option','add');
 action('Edit options','edit');
 // Select the row itself to edit that option, including on a narrow phone.
 host.previousElementSibling.querySelectorAll('tbody th').forEach((th,i)=>{
  const name=th.textContent;
  th.replaceChildren();
  const b=action(name,'edit',th,i);
  b.setAttribute('aria-label','Edit option '+name);
  b.style.cssText='text-align:left;white-space:normal;overflow-wrap:anywhere;min-height:44px';
 });
 host.append(status);
}
