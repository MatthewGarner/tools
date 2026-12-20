import {fence} from '../../volvelle/notation.js';
import {changeSpan} from './draft.js';

export const el=(parent,name,text)=>{
  const node=parent.ownerDocument.createElement(name);
  if(text!==undefined)node.textContent=text;
  parent.append(node);
  return node;
 };
export const action=(parent,text,fn)=>{
  const b=el(parent,'button',text);
  b.type='button';b.onclick=fn;
  return b;
 };

// A draft never writes through the clipboard. Only an exact host section
// has a save action, and the reviewed version must still be current.
export function reviewActions(box,footer,figure,review,read,summary,portable,reset){
 const name=portable?'diagram':({wardley:'Wardley map',map:'map',paths:'plan',roadmap:'roadmap',timeline:'timeline',bets:'portfolio',case:'decision brief'})[figure.tool]??'tree';
 const copy=action(footer,'Copy Markdown',async()=>{
  const source=read();
  const {tool,view,target,level}=figure;
  const text=portable?portable(source):fence({tool,source,view,target,level},{language:'volvelle'});
  try{
   await box.ownerDocument.defaultView.navigator.clipboard.writeText(text);
   status.textContent='Markdown copied, including any source comments. The original is unchanged.'
  }catch{
   status.textContent='Copy the selected Markdown manually.';
   const area=el(status,'textarea');
   area.readOnly=true;area.value=text;area.rows=6;
   area.setAttribute('aria-label','Markdown to copy');area.select()
  }
 });
 copy.className='copy';
 let saved=false;
 const reviewButton=review&&action(box,'Review changes',()=>{
  const draft=read();
  const {start,removed,added}=changeSpan(figure.source,draft);
  status.textContent='';
  changes.replaceChildren();
  el(changes,'h4','Update this '+name+'?');
  const description=summary?.();
  if(description)el(changes,'p',description);
  el(changes,'p','Changes from source line '+(start+1)+'. Only this '+name+' will change.');
  // A multi-line replacement can include unchanged context between edits.
  // Marking each line as removed would misrepresent the proposed update.
  const multiline=removed.length>1||added.length>1;
  for(const [lines,title,key,mark] of [[removed,'Current','old','− '],[added,'Proposed','new','+ ']]){
   if(!lines.length)continue;
   if(multiline)el(changes,'b',title);
   el(changes,'pre',(multiline?'':mark)+lines.join('\n')).className=key;
  }
  const submit=action(changes,'Apply to note',async()=>{
   if(changes.hidden||draft!==read()||submit.disabled||!submit.isConnected)return;
   submit.disabled=cancel.disabled=true;
   try{
    await review.save(draft,()=>{
     // Reading view can coalesce the write and its immediate Undo without
     // remounting this editor. Only roll back the untouched saved draft.
     if(!box.isConnected)return;
     saved=false;
     if(!copy.disabled&&read()===draft)reset();
     else refresh(copy.disabled,'Note restored. Your newer draft is still here.');
    });
    saved=true;refresh(false);
    status.textContent='Note updated.';
   }catch{
    changes.hidden=true;reviewButton.hidden=false;
    status.textContent='Could not update safely. Check the active note for newer edits. You can still copy your draft.';
   }
  });
  const cancel=action(changes,'Cancel',()=>{
   changes.hidden=true;reviewButton.hidden=false;reviewButton.focus();
  });
  changes.hidden=false;reviewButton.hidden=true;
  cancel.focus();
 });
 const changes=el(box,'div');changes.className='changes';changes.hidden=true;
 const status=el(box,'p');status.className='status';status.setAttribute('role','status');
 function refresh(dirty,message=''){
  changes.hidden=true;
  if(reviewButton)reviewButton.hidden=saved||dirty||read()===figure.source;
  copy.disabled=dirty;
  status.textContent=message;
 }
 return refresh;
}
