import {encodeHash, decodeHash} from './series.js';
import {RECENT_TOOLS, HASH_LIMIT, snapshotName} from './recent-store.js';
import {createTemplates} from './template-ui.js';

import {scope,tool,button,store,failure,modal,nameField,shellRow,offer} from './recent-ui.js';

// Capture through the tool's current-state callback, never its debounced URL.
// Saving is explicit; opening an example, editing or visiting never adds a row.
export function mountRecentSave({getState,getHash,note='',maxLength=HASH_LIMIT}){
  if(!RECENT_TOOLS[scope]?.[tool]) return;
  /* Every page has the stamped header: Save a copy, Your work and templates are File items, handed over here. */
  const row=shellRow();
  if(!row)return;
  const status=row.querySelector('[role=status]');
  async function capture(){
    const state=getState ? structuredClone(getState()) : null;
    if(getState && !state)throw new Error('Open a model before you save a copy.');
    const hash=getHash ? (await getHash(state)).replace(/^.*#/,'') : await encodeHash(state);
    if(!hash || hash.length > Math.min(maxLength,HASH_LIMIT)) throw new Error('This model is too large for a saved copy. Export it from the tool instead.');
    return {hash,value:state || await decodeHash(hash)};
  }
  // Fixed teaching exercises and binders keep their existing controls. Templates
  // belong to authored models; starting one first keeps the outgoing draft.
  let templates;
  if(!['alarm','flow','signal-vs-noise','case','paths','frequency'].includes(tool)){
    templates=createTemplates({scope,tool,format:'model-link',capture:async()=>(await capture()).hash,
      name:()=>snapshotName(getState?.(),RECENT_TOOLS[scope][tool]),notice:message=>status.textContent=message,
      description:'If you start from a template, the tool first keeps your current model as a saved copy in Your work.',place:'Your work',
      beforeStart:async()=>{const {hash,value}=await capture(),shelf=store();if(!shelf.list().some(copy=>copy.tool===tool&&copy.hash===hash))shelf.add({id:crypto.randomUUID(),tool,name:snapshotName(value,RECENT_TOOLS[scope][tool]),hash,savedAt:Date.now()});},
      restore:hash=>{if(!/^(?:z:)?[A-Za-z0-9_+/=-]+$/.test(hash)||hash.length>HASH_LIMIT)throw Error('This template does not contain a valid model link.');location.hash=hash;location.reload();},
    });
  }
  async function openSave(opener){
    status.textContent='';
    try{
      const {hash,value}=await capture();
      const ui=modal('Save a copy',opener);
      ui.info.textContent='Saved in this browser. Later edits won’t update this copy.'+(note?' '+note:'');
      const name=nameField(ui.form,ui.error,snapshotName(value,RECENT_TOOLS[scope][tool]));
      const submit=button('Save copy');submit.type='submit';ui.actions.append(submit);
      ui.form.addEventListener('submit',event=>{
        event.preventDefault();if(!name.value.trim()){name.setCustomValidity('Give this copy a name.');name.reportValidity();return;}
        try{store().add({id:crypto.randomUUID(),tool,name:name.value,hash,savedAt:Date.now()});ui.dialog.close();status.textContent='Copy saved in Your work.';}
        catch(error){ui.error.textContent=failure(error);}
      });
      name.addEventListener('input',()=>name.setCustomValidity(''));
      ui.dialog.showModal();name.focus();name.select();
    }catch(error){status.textContent=failure(error);}
  }
  offer({getState,getHash,templates,save:openSave});
}

export {scope,el,button,store,failure,modal,nameField} from './recent-ui.js';
