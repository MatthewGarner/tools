import {applyFigureType} from '../assets/palette-wiring.js';
import {download,slugify} from '../assets/app-common.js';
import {createSimSequencer} from '../assets/sim-sequencer.js';
import {CONDITIONS} from './format.js';
import {runSimulations} from './sim-memo.js';
import {candidates,chooseFunding,fundedModel,selectFunding} from './funding.js';
import {explain,stakeText,netText,withUnit,rules,ranges,stress,constraints,riskReading} from './funding-summary.js';

const markup=`<style>#fund .ledger td:not(:first-child),#fund .pick-set label span:nth-child(n+3),#fund input[inputmode=decimal],#fund #fund-budget{font-family:var(--figure-number)}

#fund{box-sizing:border-box;width:min(1080px,96vw);max-height:94dvh;padding:0;overflow:auto;overscroll-behavior:contain;--gap:clamp(14px,3vw,30px);background:var(--bg);border:1px solid var(--border);color:var(--ink);font:16px/1.4 var(--ui);font-variant-numeric:tabular-nums}
#fund::backdrop{background:rgb(24 21 32 / .42)}
#fund header,#fund .pair,#fund .rule{display:flex;align-items:center;justify-content:space-between;gap:12px}
#fund header{position:sticky;top:0;z-index:2;margin:0;padding:5px var(--gap);background:var(--bg);border-bottom:1px solid var(--border)}
#fund h2,#fund h3,#fund .hero{font:500 26px/1.1 var(--mg-serif);color:var(--ink);letter-spacing:-.025em;margin:0}
#fund h2{margin-right:auto}
#fund h3{margin:18px 0 10px}
#fund .hero{font-size:clamp(32px,4vw,46px);text-wrap:balance}
#fund .layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(330px,38%)}
#fund section{padding:var(--gap);min-width:0;overflow-wrap:anywhere}
#fund .settings{border-left:1px solid var(--border)}
#fund p{font:400 15px/1.4 var(--ui);color:var(--muted);margin:12px 0}
#fund p:empty{display:none}
#fund .context{font-weight:500;color:var(--muted);margin:0 0 6px}
#fund .return{display:block;border:0;padding:0;font-size:18px;color:var(--accent);font-weight:600;margin:6px 0 14px}
#fund .usage{height:10px;display:flex;background:var(--border);gap:0}
#fund .usage i{height:100%;box-sizing:border-box;background:var(--accent);box-shadow:inset -2px 0 var(--bg)}
#fund table{border-collapse:collapse;text-align:right;width:100%;table-layout:fixed}
#fund th,#fund td{padding:12px 0;border-bottom:1px solid var(--border);vertical-align:top;font-size:15px;font-weight:400}
#fund thead th{color:var(--muted);font-size:14px;border-bottom:1px solid var(--muted)}
#fund th:first-child{text-align:left;padding-right:9px;width:50%}
#fund .risk th:first-child{width:33%}
#fund .ledger td{padding-left:6px}
#fund .ledger tbody th,#fund .ledger .selected td:last-child{font-weight:600}
#fund .ledger tbody th div{display:flex;gap:8px;align-items:baseline;justify-content:space-between}
#fund .ledger small{min-width:22%;max-width:46%;text-align:right}
#fund .ledger tr:not(.selected){color:var(--muted)}
#fund .ledger .selected td:last-child,#fund .selected small{color:var(--accent)}
#fund small{display:block;font-size:14px;font-weight:400}
#fund .ledger-body{max-height:max(180px,36dvh);overflow:auto;margin:12px 0 14px}
#fund .ledger th[scope=col]{position:sticky;top:0;background:var(--bg)}
#fund .alternative{color:var(--ink)}
#fund button:not(.btn),#fund summary{font:600 15px/1.35 var(--ui);min-height:44px;min-width:44px;border:0;padding:0;background:none;color:var(--accent);cursor:pointer}
#fund button:disabled{opacity:.5;cursor:default}
#fund summary{padding-block:12px}
#fund details,#fund .rule{border-top:1px solid var(--border);margin-top:14px}
#fund .rule{padding-block:7px;font-size:15px}
#fund label{display:block;font:500 16px/1.3 var(--ui);margin:12px 0}
#fund input,#fund select,#fund textarea{display:block;width:100%;min-width:0;box-sizing:border-box;background:var(--bg);color:var(--ink);border-radius:0;border:1px solid var(--border);min-height:44px;font:400 16px/1.4 var(--ui);padding:8px;margin-top:4px;text-overflow:ellipsis}
#fund input[type=range]{accent-color:var(--accent);border:0;padding:0;margin:0;cursor:pointer}
#fund .cap{display:grid;grid-template-columns:minmax(0,1fr) minmax(104px,37%);align-items:center;gap:12px}
#fund .settings>label:first-child{margin:0}
#fund select{appearance:none;padding-right:34px}
#fund label:has(select){position:relative}
#fund label:has(select)::after{content:"";position:absolute;right:16px;bottom:20px;width:7px;height:7px;border:solid var(--accent);border-width:0 2px 2px 0;transform:rotate(45deg);pointer-events:none}
#fund .choices label{display:grid;grid-template-columns:minmax(0,1fr) 126px;gap:10px;align-items:center}
#fund .choices label::after{bottom:calc(50% - 1px)}
#fund .buttons{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:10px}
#fund .buttons .btn{justify-content:center}
#fund [role=alert]{color:var(--err)}
#fund .error{display:none}
#fund textarea{resize:vertical}
#fund .markdown{height:38dvh;font:16px/1.4 ui-monospace,monospace}
#fund .pick-set{margin:12px 0;border-bottom:1px solid var(--border)}
#fund .pick-set[hidden],#fund .pick-set [hidden]{display:none}
#fund .pick-set summary{display:flex;justify-content:space-between;align-items:center;gap:6px;padding:0}
#fund .pick-set summary::after{content:'+';font-size:20px}
#fund .pick-set[open] summary::after{content:'−'}
#fund .pick-set label,#fund .set-head{display:grid;grid-template-columns:22px minmax(0,1fr) minmax(48px,19%) minmax(56px,21%);gap:6px;min-height:44px;align-items:center;border-top:1px solid var(--border);margin:0;padding:6px 0;font-size:15px;cursor:pointer}
#fund .pick-set input{min-height:18px;width:18px;height:18px;accent-color:var(--accent);margin:0}
#fund .pick-set label:has(:checked){color:var(--accent);font-weight:650}
#fund .pick-set span:nth-child(n+3){text-align:right;font-variant-numeric:tabular-nums}
#fund .pick-set small{display:block;font-size:13px}
#fund .set-head{font-size:14px;cursor:default;color:var(--muted)}
#fund .set-list{max-height:45dvh;overflow-y:auto}
#fund .pick-warning{color:var(--err)}
#fund .blocked{max-width:64ch}
#fund .jump{display:none}
@media(max-width:800px){
 #fund .layout{display:block}
 #fund .settings{border-left:0;border-top:1px solid var(--border);min-height:calc(94dvh - var(--top) - 2px);box-sizing:border-box}
 #fund header{gap:8px}
 #fund h2{font-size:20px}
 #fund .ledger-body{max-height:max(280px,50dvh)}
 #fund .ledger-body.short{max-height:none}
 #fund .ledger tbody th div{display:block}
 #fund .ledger small{text-align:left;max-width:none}
 #fund .jump{display:block;flex-shrink:0}
 #fund .quick{display:flex;position:sticky;top:var(--top);z-index:1;background:var(--bg);padding:5px 0;border-bottom:1px solid var(--border)}
 #fund .quick span{font:500 15px/1.3 var(--ui)}
 #fund .error{display:block}
 #fund .summary>.pair{margin-top:-8px}
 #fund .risk th:nth-child(2){width:37%}
 #fund .risk th:first-child{width:33%}
 #fund .risk th{font-size:14px}
}
</style>
<header>
  <h2 id="fund-title">Choose funding</h2>
  <button class="reset">Reset</button>
  <button class="review" disabled>Note</button>
  <button class="back" hidden>← Back</button>
  <button class="close" autofocus>Close</button>
</header>
<section class="blocked" hidden>
  <h3>Check the board</h3>
  <p class="problem" role="alert"></p>
</section>
<div class="layout">
  <section class="summary">
    <div class="pair"><p class="context"></p><button class="jump edit">Rules ↓</button></div>
    <div aria-live="polite"><p class="hero" tabindex="-1"></p><p class="return"></p></div>
    <details class="pick-set">
      <summary>Choose a different set</summary>
      <p class="pick-help"></p>
      <p class="difference" role="status"></p>
      <div class="set-head" aria-hidden="true"><span></span><span class="set-type"></span><span>Stake</span><span>Net EV</span></div>
      <div class="set-list" role="group" aria-label="Choose what to fund"></div>
      <p class="pick-warning" role="alert"></p>
      <button class="use-model">Use model recommendation</button>
    </details>
    <div class="answer">
      <div class="usage" aria-hidden="true"></div>
      <p class="spend"></p>
      <p class="why"></p>
      <div class="ledger-body" role="region" aria-label="Funding choices" tabindex="0">
        <table class="ledger"><thead><tr><th scope="col">Bet</th><th scope="col">Stake</th><th scope="col">Net EV</th></tr></thead><tbody></tbody></table>
      </div>
      <p class="alternative"></p>
      <h3>What if the bets move together?</h3>
      <table class="risk">
        <thead><tr><th scope="col">Loss risk</th><th scope="col">${CONDITIONS.independent.label}</th><th scope="col">${CONDITIONS.shared.label}</th></tr></thead>
        <tbody></tbody>
      </table>
      <p class="risk-status" role="status"></p>
      <p class="check"></p>
      <details><summary>How the choice is calculated</summary>
        <p class="rules"></p><p class="ranges"></p><p class="stress"></p><p class="ties"></p>
      </details>
    </div>
  </section>
  <section class="settings">
    <div class="quick jump pair"><span></span><button class="see">Results ↑</button></div>
    <label for="fund-budget" class="unit"></label>
    <div class="cap">
      <input type="range" min="0" aria-label="Adjust budget up to the total stake">
      <input id="fund-budget" inputmode="decimal" autocomplete="off" placeholder="Budget">
    </div>
    <p class="start">Starts at the total stake. You can leave budget unspent.</p>
    <div class="firm" hidden><h3>Firm commitments</h3>
      <p>A range can be exceeded. Enter an exact stake for each of these bets for this trial.</p>
    </div>
    <p class="error" role="alert"></p>
    <details class="choices"><summary>Require or exclude bets</summary></details>
    <div class="links">
      <h3>Prerequisites</h3>
      <p>Require both stakes without linking their chances of success.</p>
      <div class="existing"></div>
      <label>If funding<select name="project"></select></label>
      <label>Also fund<select name="need"></select></label>
      <button class="add">+ Add prerequisite</button>
      <p class="duplicate" role="alert"></p>
    </div>
    <div class="buttons"><button class="btn primary record" disabled>Review Markdown note</button></div>
    <p>Closing discards this trial. Your board and its exports stay unchanged.</p>
  </section>
</div>
<section class="preview-note" hidden>
  <p class="notice"></p>
  <label>Your reasoning (optional)<textarea class="reason" rows="2" placeholder="What would make you reconsider?"></textarea></label>
  <label>Markdown note<textarea class="markdown" readonly spellcheck="false"></textarea></label>
  <div class="buttons">
    <button class="btn primary copy">Copy Markdown</button>
    <button class="btn save">Download .md</button>
  </div>
  <p class="copied" role="status"></p>
</section>`;

export function openFunding(model,source,starting={}){
  if(document.getElementById('fund'))return;
  const dialog=document.createElement('dialog');
  dialog.id='fund';
  dialog.setAttribute('aria-labelledby','fund-title');
  dialog.innerHTML=markup;
  applyFigureType(dialog,model);
  const get=s=>dialog.querySelector(s), say=(s,text)=>{get(s).textContent=text};
  const budget=get('#fund-budget'),slider=get('[type=range]');
  const project=get('[name=project]'),need=get('[name=need]');
  const reset=get('.reset'),review=get('.review'),record=get('.record'),back=get('.back');
  const unit=model.unit||'units';
  get('.close').onclick=()=>dialog.close();
  dialog.onkeydown=e=>e.stopPropagation();
  dialog.onclose=()=>dialog.remove();
  let choices;
  try{choices=candidates(model)}
  catch(e){
    get('.blocked').hidden=false;get('.layout').hidden=reset.hidden=review.hidden=true;
    say('.problem',e.message);
    document.body.append(dialog);dialog.showModal();return;
  }
  say('.context',model.title||'Current board');
  say('.unit','Stake budget ('+unit+')');
  say('.ledger th','Bet · '+unit);
  get('.ledger-body').classList.toggle('short',choices.length<=6);
  if(choices.length===1)say('.answer h3','How often could you lose?');
  say('.rules',rules);say('.ranges',ranges);say('.stress',stress);say('.ties',constraints);
  const available=[],policies=[];
  const measured=new Map();
  let proposal,selectedMask,choiceKey;
  const reasons=new Map();
  let result,risk,needs=[],auto=true,worker,timer,active,scroll,opener,disposed=false;
  const sequence=createSimSequencer({
    spawn({message,failure}){
      if(disposed)return null;
      worker=new Worker(new URL('./sim-worker.js',import.meta.url),{type:'module'});
      worker.onmessage=({data})=>message(data);
      worker.onerror=worker.onmessageerror=failure;
      return worker;
    },
    runSync:runSimulations,
    onResult(key,sims){
      const readings=sims.map(riskReading);
      measured.set(key,readings);
      if(measured.size>12)measured.delete(measured.keys().next().value);
      if(active===key)showRisk(readings);
    },
    onError(key){if(active===key)showRisk(null)}
  });

  function showRisk(readings){
    risk=readings;
    say('.risk-status',risk?'':'Loss simulations unavailable. Only expected values are shown.');
    if(risk)risk.forEach(({independent,shared},i)=>{
      const row=get('.risk tbody').insertRow(), label=document.createElement('th');
      label.scope='row';label.textContent=i?(result.custom?'Model':'Next best'):'Chosen';
      row.append(label);
      row.insertCell().textContent=independent;
      row.insertCell().textContent=shared;
    });
    review.disabled=record.disabled=false;
  }
  function updateRisk(){
    const sets=[result.choice,result.alternative].filter(Boolean);
    const key=JSON.stringify(sets.map(s=>s.selected.map(r=>[r.i,r.stake])));
    active=key;
    if(measured.has(key)){showRisk(measured.get(key));return;}
    say('.risk-status','Checking loss risk…');
    // Keep the exact answer instant while scrubbing. Re-run only on a
    // settled change to one of the two sets, never on a budget-only change.
    timer=setTimeout(()=>sequence.request(key,{models:sets.map(fundedModel)}),100);
  }
  function showLedger(){
    const body=get('.ledger tbody');
    body.replaceChildren();
    const meter=get('.usage');meter.replaceChildren();
    const funded=result.choice.selected;
    for(const r of [...funded,...result.rows.filter(row=>!funded.includes(row))]){
      const row=body.insertRow(), label=document.createElement('th'),status=document.createElement('small');
      if(funded.includes(r)){
        row.className='selected';
        if(r.stake>0){
          const bar=document.createElement('i');
          bar.style.width=(100*r.stake/result.budget)+'%';
          meter.append(bar);
        }
      }
      const title=document.createElement('div');
      label.scope='row';title.textContent=r.label;
      status.textContent=result.custom?(funded.includes(r)?'Chosen':'Leave out'):r.reason;
      title.append(status);label.append(title);row.append(label);
      row.insertCell().textContent=stakeText(r.stake);
      row.insertCell().textContent=netText(r.net);
    }
    get('.ledger-body').scrollTop=0;
  }
  const pick=get('.pick-set'), list=get('.set-list');
  function drawChoices(){
    const {rows,best,list:sets,count}=proposal;
    pick.hidden=count===1&&selectedMask===undefined;
    say('.set-type',sets?'Fund':'Bet');
    say('.pick-help',sets?'Choose from '+count+' feasible '+(count===1?'set':'sets')+'. The original rules stay fixed.':
      'Select the bets to fund. Include any prerequisites. Your choices leave the original rules unchanged.');
    list.replaceChildren();
    function option(name,stake,net,value,highlight){
      const label=document.createElement('label'), input=document.createElement('input');
      input.type=sets?'radio':'checkbox';input.name='selection';input.value=value;
      input.onchange=()=>{
        selectedMask=sets?value:input.checked?(selectedMask??best.mask)|value:(selectedMask??best.mask)&~value;
        showChoice();
      };
      label.append(input);
      for(const t of [name,stakeText(stake),netText(net)]){
        const cell=document.createElement('span');cell.textContent=t;label.append(cell);
      }
      if(highlight){
        const badge=document.createElement('small');badge.textContent='Model recommendation';
        label.children[1].append(badge);
      }
      list.append(label);
    }
    if(sets)for(const s of sets)option(s.selected.map(r=>r.label).join(', ')||'Keep the budget',s.stake,s.net,s.mask,s.mask===best.mask);
    else for(const r of rows)option(r.label,r.stake,r.net,1<<r.i,false);
  }
  get('.use-model').onclick=()=>{selectedMask=undefined;showChoice();get('.pick-set summary').focus()};
  function pending(){
    clearTimeout(timer);
    active=null;result=risk=null;
    review.disabled=record.disabled=true;
    get('.risk tbody').replaceChildren();
    say('.pick-warning','');say('.difference','');
  }
  function update(){
    say('.error','');say('.duplicate','');
    const policy=policies.map(s=>s.value);
    const changed=policy.filter(p=>p!=='open').length;
    say('.choices summary','Require or exclude bets'+(changed?' ('+changed+')':''));
    try{
      proposal=chooseFunding(choices,{shortlist:true,budget:auto?undefined:budget.value,firm:available.map(s=>s.value),policies:policy,needs});
    }catch(e){
      pending();pick.hidden=true;
      say('.hero','Check the funding rules');say('.return',e.message);say('.error',e.message);
      say('.quick span','Check the rules');
      get('.answer').hidden=true;
      if(auto)budget.value='';
      return;
    }
    if(auto)budget.value=proposal.budget;
    slider.disabled=false;
    slider.max=proposal.total||proposal.budget||1;
    slider.step=proposal.step;
    slider.value=proposal.budget;
    drawChoices();showChoice();
  }
  function showChoice(){
    pending();
    const mask=selectedMask??proposal.best.mask;
    for(const input of list.querySelectorAll('input')){
      input.checked=proposal.list?Number(input.value)===mask:!!(Number(input.value)&mask);
    }
    get('.use-model').hidden=selectedMask===undefined;
    try{result=selectFunding(proposal,mask)}
    catch(e){
      say('.hero','Check your selection');say('.return',e.message);say('.pick-warning',e.message);
      say('.quick span','Check your selection');
      get('.answer').hidden=true;pick.open=true;return;
    }
    get('.answer').hidden=false;
    say('.pick-set summary',result.custom?'Your choice · Change set':'Choose a different set');
    const {choice:best,count}=result, text=explain(result,unit);
    const key=JSON.stringify([best.mask,best.selected.map(r=>r.stake)]);
    if(key!==choiceKey){reason.value=reasons.get(key)||'';choiceKey=key}
    say('.hero',text.lead);
    say('.return','Expected net '+withUnit(netText(best.net),unit));
    say('.quick span',best.size+' funded · '+withUnit(netText(best.net),unit)+' net');
    const money=x=>withUnit(stakeText(x),unit);
    say('.spend',money(best.stake)+' of '+money(result.budget)+' committed · '+money(best.left)+' left');
    say('.why',text.why);
    if(result.custom)say('.difference',result.gap?money(result.gap)+' less in expected return than the model recommendation.':'Your selection ties the highest expected return.');
    say('.alternative',count.toLocaleString('en-GB')+' feasible '+(count===1?'set':'sets')+'. '+text.alternative);
    say('.check',text.check);
    showLedger();updateRisk();
  }
  function drawRules(){
    const host=get('.existing');
    host.replaceChildren();
    needs.forEach(([a,b],i)=>{
      const row=document.createElement('div'), remove=document.createElement('button');
      row.className='rule';
      row.textContent=choices[a].label+' needs '+choices[b].label;
      remove.textContent='Remove';remove.setAttribute('aria-label','Remove rule. '+row.textContent);
      remove.onclick=()=>{needs.splice(i,1);drawRules();update();project.focus()};
      row.append(remove);host.append(row);
    });
  }
  for(const {i,label,rangedStake,bet} of choices){
    project.add(new Option(label,i));need.add(new Option(label,i));
    const slot=document.createElement('label'), policy=document.createElement('select');
    slot.textContent=label;
    for(const [value,name] of [['open','Optional'],['must','Required'],['out','Excluded']])policy.add(new Option(name,value));
    policy.onchange=update;
    slot.append(policy);get('.choices').append(slot);policies.push(policy);
    if(rangedStake){
      const group=document.createElement('label'), field=document.createElement('input');
      group.textContent=label+' ('+unit+')';field.placeholder=bet.authored.stake;
      field.inputMode='decimal';field.autocomplete='off';field.oninput=update;
      group.append(field);get('.firm').hidden=false;get('.firm').append(group);
      available[i]=field;
    }
  }
  get('.links').hidden=choices.length<2;
  project.onchange=()=>{
    for(const o of need.options)o.disabled=o.value===project.value;
    if(need.value===project.value)need.selectedIndex=project.selectedIndex===0?1:0;
  };
  get('.add').onclick=()=>{
    const a=project.selectedIndex,b=need.selectedIndex;
    if(needs.some(([i,j])=>i===a&&j===b)){say('.duplicate','This prerequisite is already included.');return;}
    needs.push([a,b]);drawRules();update();
  };
  budget.oninput=()=>{auto=false;update()};
  slider.oninput=()=>{budget.value=Number(Number(slider.value).toFixed(6));budget.oninput()};
  const top=()=>{dialog.scrollTop=0;get('.hero').focus({preventScroll:true})};
  get('.edit').onclick=()=>{
    dialog.scrollTop=get('.settings').offsetTop-get('header').offsetHeight;
    budget.focus({preventScroll:true});
  };
  get('.see').onclick=top;
  function initial(){
    selectedMask=choiceKey=undefined;reasons.clear();pick.open=false;
    auto=starting.budget===undefined;
    needs=(starting.needs||[]).map(pair=>pair.slice());
    if(!auto){
      budget.value=starting.budget;
      say('.start','Reset restores this trial’s original rules. You can leave budget unspent.');
    }
    slider.disabled=true;
    project.selectedIndex=0;need.selectedIndex=1;project.onchange();
    policies.forEach((s,i)=>s.value=starting.policies?.[i]||'open');
    available.forEach((s,i)=>s.value=starting.firm?.[i]||'');
    drawRules();update();dialog.scrollTop=0;
  }
  reset.onclick=initial;

  const reason=get('.reason'), markdown=get('.markdown');
  let fundingRecord;
  function build(){
    say('.copied','');
    markdown.value=fundingRecord({model,source,result:proposal,mask:result.choice.mask,risk,reason:reason.value});
  }
  reason.oninput=()=>{reasons.set(choiceKey,reason.value);build()};
  record.onclick=review.onclick=async event=>{
    const saved=result;
    opener=event.currentTarget;scroll=dialog.scrollTop;
    try{fundingRecord??=(await import('./funding-record.js')).fundingRecord}
    catch{say('.risk-status','Could not load the note. Check your connection and try again.');return}
    if(disposed||saved!==result||!back.hidden)return;
    build();
    say('.notice',(result.custom?'Your choice and the model recommendation are both recorded. ':'')+'Includes all original bets and comments. '+(result.choice.size?'Volvelle can draw the funded set.':'Volvelle can draw the original candidates.')+' Check before sharing.');
    get('.layout').hidden=review.hidden=reset.hidden=true;
    get('.preview-note').hidden=back.hidden=false;
    say('h2','Funding note');dialog.scrollTop=0;back.focus();
  };
  back.onclick=()=>{
    get('.preview-note').hidden=back.hidden=true;
    get('.layout').hidden=review.hidden=reset.hidden=false;
    say('h2','Choose funding');opener.focus({preventScroll:true});dialog.scrollTop=scroll;
  };
  get('.copy').onclick=async()=>{
    try{await navigator.clipboard.writeText(markdown.value);say('.copied','Markdown copied.')}
    catch{markdown.focus();markdown.select();say('.copied','Copy the selected text manually.')}
  };
  get('.save').onclick=()=>download(slugify(model.title,'bets')+'-funding.md',new Blob([markdown.value],{type:'text/markdown;charset=utf-8'}));
  const sizes=new ResizeObserver(()=>dialog.style.setProperty('--top',get('header').offsetHeight+'px'));
  sizes.observe(get('header'));
  dialog.onclose=()=>{
    sizes.disconnect();
    disposed=true;clearTimeout(timer);active=null;sequence.cancel();worker?.terminate();dialog.remove();
  };
  document.body.append(dialog);dialog.showModal();
  initial();
}
