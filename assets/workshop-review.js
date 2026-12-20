import {workshopSource,workshopSubject} from './workshop-brief.js';
import {markdownBlock} from './markdown-block.js';

// Never read the room or register URL into a brief.
export function reviewBrief({method,picker,choices,manual=false,guidance}, destination){
  if(document.querySelector('#brief-review')) return;
  const dialog=document.createElement('dialog');
  dialog.id='brief-review';
  dialog.setAttribute('aria-labelledby','brief-heading');
  dialog.innerHTML=`
<style>
#brief-review{width:min(640px,calc(100% - 24px));max-height:92dvh;padding:clamp(14px,3vw,26px);box-sizing:border-box;border:1px solid var(--border);font:16px/1.4 var(--ui);color:var(--ink);background:var(--bg);overflow:auto}
#brief-review::backdrop{background:rgb(24 21 32 / .49)}
#brief-review [hidden],#brief-review p:empty{display:none}
#brief-review header,#brief-review footer{display:flex;gap:8px;align-items:center;justify-content:space-between;margin:0}
#brief-review h2{font:500 clamp(25px,5vw,34px)/1.15 var(--mg-serif);margin:0;letter-spacing:-.03em}
#brief-review p{margin:8px 0 12px;color:var(--muted);font:15px/1.4 var(--ui)}
#brief-review label{display:block;font:500 15px/1.35 var(--ui);margin:12px 0}
#brief-review :is(input,textarea,select){margin:5px 0 0;display:block;font:400 16px/1.4 var(--ui);width:100%;min-height:44px;color:var(--ink);background:var(--bg);border:1px solid var(--border);padding:8px;resize:vertical}
#brief-review textarea[rows="2"]{field-sizing:content;max-height:9em}
#brief-review select{appearance:none;padding-right:32px;text-overflow:ellipsis}
#brief-review label:has(select){position:relative}
#brief-review label:has(select)::after{content:"";position:absolute;right:15px;bottom:20px;width:7px;height:7px;border:solid var(--accent);border-width:0 2px 2px 0;transform:rotate(45deg);pointer-events:none}
#brief-review :is(a,button,summary){font:500 15px/1.2 var(--ui);color:var(--accent);cursor:pointer;min-height:44px;min-width:44px;border:0;background:none;padding:0;text-decoration:none}
#brief-review summary{padding-block:12px}
#brief-review :focus-visible{outline:2px solid var(--accent);outline-offset:2px}
#brief-review h2:focus{outline:none}
#brief-review .finding{padding:12px 0;border-block:1px solid var(--border);white-space:pre-wrap;overflow-wrap:anywhere;font:400 20px/1.25 var(--mg-serif);color:var(--ink)}
#brief-review footer{flex-wrap:wrap;gap:0 20px}
#brief-review a{display:flex;align-items:center;justify-content:center;background:var(--accent);color:var(--brand-on);padding:0 14px}
#brief-review a:not([href]){background:var(--card);color:var(--muted);cursor:default}
#brief-review [role=alert]{color:var(--err)}
#brief-review [readonly]{font-family:var(--mg-mono)}
#brief-review .plan{border-block:1px solid var(--border)}
#brief-review .plan div{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:0 12px}
#brief-review .plan label{margin:0 0 12px;min-width:0}
#brief-review input{box-sizing:border-box;min-width:0}
@media(max-width:540px){#brief-review a{width:100%}}
</style>
<header><h2 id="brief-heading" tabindex="-1" autofocus>Review one finding</h2><button type="button">Close</button></header>
<p class="guidance"></p>
<form autocomplete="off">
  <label><span></span><select></select></label>
  <label>Subject in the brief<textarea rows="2" name="subject" spellcheck="false"></textarea></label>
  <label>Group finding<textarea rows="2" name="finding" spellcheck="false"></textarea></label>
  <p class="finding"></p>
  <p class="limit"></p>
  <label>Dissent or open question (optional)<input name="note" spellcheck="false"></label>
  <details class="plan"><summary>Options and review<span></span></summary>
    <label>What needs deciding?<input name="question"></label>
    <div>
      <section><label>Option A<input name="first"></label><label>What A needs<input name="needsA"></label></section>
      <section><label>Option B<input name="second"></label><label>What B needs<input name="needsB"></label></section>
    </div>
    <label>What would change the choice?<input name="reconsider"></label>
    <label>Review by<input name="by" type="date"></label>
  </details>
  <details><summary>Preview Markdown</summary><textarea readonly rows="7" aria-label="Markdown for one open brief" spellcheck="false"></textarea></details>
  <p>Remove sensitive details. The brief link holds this text in browser history. Anyone with it can read it.</p>
  <footer>
    <a target="_blank" rel="noopener noreferrer">Open decision brief ↗</a>
    <button type="button" class="copy">Copy Markdown</button>
    <button type="button" class="save">Download .md</button>
  </footer>
  <p role="alert"></p>
  <p role="status"></p>
  ${workshopSubject(method)?`<p>Paste the Markdown in Decision record → Include a workshop finding. This shortcut sends no workshop data.</p>
  <button type="button" class="linked">Open Linked decisions ↗</button>`:''}
</form>`;
  const get=s=>dialog.querySelector(s);
  const form=get('form'), select=get('select'), target=get('a'), preview=get('[readonly]');
  const {subject,note,finding}=form.elements;
  const copy=get('.copy'), save=get('.save'), error=get('[role=alert]'), status=get('[role=status]');
  get('button').onclick=()=>dialog.close();
  dialog.onclose=()=>dialog.remove();
  dialog.onkeydown=event=>event.stopPropagation();
  form.onsubmit=event=>event.preventDefault();
  const now=new Date(),date=new Date(+now-now.getTimezoneOffset()*60000).toISOString().slice(0,10);
  const plan=get('.plan'),fields=[...plan.querySelectorAll('input')];
  const revisions=choices.map(choice=>({...choice,note:''}));
  let revision=0;
  async function update(){
    const current=++revision;
    target.removeAttribute('href');
    error.textContent=status.textContent=preview.value='';
    save.disabled=copy.disabled=true;
    const choice=revisions[select.selectedIndex];
    choice.label=subject.value;
    choice.note=note.value;
    for(const field of fields)choice[field.name]=field.value;
    plan.querySelector('span').textContent=fields.some(f=>f.value.trim())?' · Included':'';
    if(!form.elements.by.validity.valid){error.textContent='Finish the review date or clear it.';return;}
    if(manual){
      choice.detail=finding.value;
      if(!choice.detail.trim())return;
    }
    let source;
    try{source=workshopSource(method,choice,date);}
    catch(e){error.textContent=e.message;return;}
    preview.value=markdownBlock('volvelle case',source);
    save.disabled=copy.disabled=false;
    let href;
    try{href=await destination(source);}catch{}
    // An older link can finish later.
    if(current!==revision)return;
    if(href)target.href=href;
    else status.textContent='Could not make a link. Keep a Markdown copy instead.';
  }
  function pick(){
    const item=revisions[select.selectedIndex];
    subject.value=item.label;
    note.value=item.note;
    for(const field of fields)field.value=item[field.name]||'';
    if(manual)finding.value=item.detail;
    else get('.finding').textContent=item.detail;
    get('.limit').textContent=item.qualification;
    update();
  }
  get('.guidance').textContent=choices.length?guidance:'There is no recorded result yet. Return to the workshop to add one.';
  form.hidden=!choices.length;
  if(choices.length){
    get('label span').textContent=picker;
    choices.forEach(({label},i)=>select.add(new Option((i+1)+' · '+label,String(i))));
    select.parentElement.hidden=choices.length===1;
    finding.parentElement.hidden=!manual;
    select.onchange=pick;
    for(const field of [subject,note,finding,...fields])field.oninput=update;
    pick();
  }
  copy.onclick=async()=>{
    const current=revision;
    try{
      await navigator.clipboard.writeText(preview.value);
      if(current===revision)status.textContent='Brief copied as editable Markdown.';
    }catch{
      if(current!==revision)return;
      preview.closest('details').open=true;
      preview.focus();
      preview.select();
      status.textContent='Copy the selected Markdown manually.';
    }
  };
  save.onclick=()=>{
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([preview.value],{type:'text/markdown;charset=utf-8'}));
    link.download='workshop-'+date+'.md';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  };
  const open=get('.linked');
  if(open)open.onclick=()=>window.open('/decisions/linked/','_blank','noopener,noreferrer');
  document.body.append(dialog);
  dialog.showModal();
}
