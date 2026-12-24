// Loaded on explicit request, so drawing a figure never needs the linked editor.
import {checkCopy} from './decision-fields.js';
import {sendCopy} from './figure-entry-channel.js';

function add(parent,tag,text=''){
 const el=document.createElement(tag);
 el.textContent=text;
 parent.append(el);
 return el;
}
function chooseMap(form,model){
 if(model.preset!=='assumptions')throw Error('Choose an assumption map to use this action.');
 const title=model.title||'Assumption map';
 add(form,'p','Bring the title and selected wording into a new decision as questions to check. Positions, notes and tests stay in this map.');
 const group=add(form,'fieldset');
 add(group,'legend',title);
 const checks=model.items.map(item=>{
  const label=add(group,'label');
  const input=add(label,'input');
  input.type='checkbox';
  add(label,'span',item.label);
  return input;
 });
 return ()=>({
  kind:'map',title,items:model.items.filter((_,i)=>checks[i].checked).map(item=>item.label)
 });
}
export function openDecision(read,parse){
 if(document.getElementById('decision-copy'))return;
 const source=read();
 const dialog=add(document.body,'dialog');
 dialog.id='decision-copy';
 dialog.setAttribute('aria-labelledby','copy-title');
 dialog.onclose=()=>dialog.remove();
 add(dialog,'style',`
 #decision-copy{box-sizing:border-box;width:min(540px,94vw);max-height:92dvh;border:1px solid var(--border);background:var(--bg);color:var(--ink);padding:0;overflow-wrap:anywhere;font:400 16px/1.42 var(--ui);--space:clamp(14px,4vw,26px)}
 #decision-copy::backdrop{background:rgb(24 21 32 / .42)}
 #decision-copy h2{font:500 29px/1.1 var(--mg-serif);margin:0;letter-spacing:-.03em}
 #decision-copy form{padding:var(--space)}
 #decision-copy p{font-size:15px;margin:10px 0;color:var(--muted)}
 #decision-copy [role=alert]{color:var(--ink)}
 #decision-copy fieldset{border:none;padding:0;margin:18px 0 0;min-width:0}
 #decision-copy legend{font:500 22px/1.25 var(--mg-serif);max-width:100%;padding:0}
 #decision-copy label{display:block;margin-top:16px;font-weight:500}
 #decision-copy fieldset label{display:flex;align-items:center;gap:12px;border-top:1px solid var(--border);min-height:44px;margin:0;padding:6px 0;cursor:pointer}
 #decision-copy fieldset span{flex:1}
 #decision-copy small{display:block;font-size:14px;color:var(--muted);font-variant-numeric:tabular-nums}
 #decision-copy [role=alert]:empty{display:none}
 #decision-copy input,#decision-copy select{font:400 16px/1.4 var(--ui);box-sizing:border-box;border:1px solid var(--border);padding:6px;color:var(--ink);background:var(--bg);min-height:44px}
 #decision-copy select{display:block;height:44px;width:100%;text-overflow:ellipsis;margin-top:5px}
 #decision-copy input[type=checkbox]{width:20px;min-height:20px;height:20px;accent-color:var(--accent)}
 #decision-copy input[type=number]{width:min(155px,49%)}
 #decision-copy button:not(.btn){border:0;color:var(--accent);background:none;cursor:pointer;padding:0;font:600 15px/1.3 var(--ui);min-height:44px}
 #decision-copy div{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;border-top:1px solid var(--border);margin-top:14px;padding-top:12px}
 #decision-copy :focus-visible{outline:2px solid var(--accent);outline-offset:2px}
 `);
 const form=add(dialog,'form');
 add(form,'h2','Choose assumptions').id='copy-title';
 let prepare;
 try{prepare=chooseMap(form,parse(source))}
 catch(e){add(form,'p',e.message)}
 if(prepare)add(form,'p','A separate copy opens in a new tab. This tab stays unchanged.');
 const status=add(form,'p');
 status.setAttribute('role','alert');
 const buttons=add(form,'div');
 const close=add(buttons,'button',prepare?'Cancel':'Close');
 close.type='button';
 close.onclick=()=>dialog.close();
 if(prepare){
  const submit=add(buttons,'button','Open in Decisions ↗');
  submit.className='btn primary';
  form.onsubmit=async event=>{
   event.preventDefault();
   if(submit.disabled)return;
   if(read()!==source){
    status.textContent='The source changed. Close this panel and try again.';
    return;
   }
   try{
    close.textContent='Close';
    submit.disabled=true;
    status.textContent='Opening your copy…';
    const payload=prepare();
    checkCopy(payload);
    await sendCopy('figure-copy',payload);
    dialog.close();
   }catch(e){
    status.textContent=e.message;
    submit.disabled=false;
    close.textContent='Cancel';
   }
  };
 }
 dialog.showModal();
}
