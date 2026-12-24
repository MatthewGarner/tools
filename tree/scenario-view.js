import {applyFigureType} from '../assets/palette-wiring.js';
import {assumptions, averages, trialTree, solve, summary} from './scenario.js';
import {WORLDS} from './engine.js';
import {parseMoney} from './parse.js';
import {amountIn} from './format.js';

const css=`
#trial{width:min(990px,96vw);max-height:94dvh;box-sizing:border-box;border:1px solid var(--border);padding:0;background:var(--bg);color:var(--ink);font:16px/1.4 var(--ui);overflow:auto;overscroll-behavior:contain}
#trial::backdrop{background:rgb(22 18 30/.48)}
#trial [hidden],#trial p:empty{display:none}
#trial header,#trial .split,#trial .pins div{display:flex;align-items:center;gap:14px;justify-content:space-between}
#trial header{position:sticky;top:0;z-index:2;background:var(--bg);border-bottom:1px solid var(--border);padding:6px var(--pad);margin:0}
#trial{--pad:clamp(15px,3vw,32px);font-variant-numeric:tabular-nums}
#trial h2,#trial h3,#trial .win{font:500 25px/1.1 var(--mg-serif);letter-spacing:-.025em;margin:0;color:var(--ink)}
#trial h2{margin-right:auto}
#trial h3{margin-top:20px}
#trial .win{font-size:clamp(30px,4vw,44px);text-wrap:balance;margin-top:4px}
#trial .grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(320px,40%)}
#trial section{padding:var(--pad);min-width:0;overflow-wrap:anywhere}
#trial section+section{border-left:1px solid var(--border)}
#trial p{margin:12px 0;font-size:15px;color:var(--muted)}
#trial button,#trial summary{font:600 15px/1.3 var(--ui);background:none;border:0;padding:0;color:var(--accent);min-height:44px;min-width:44px;cursor:pointer}
#trial button:disabled{cursor:default;color:var(--muted)}
#trial summary{padding-block:12px}
#trial :focus-visible{outline:2px solid var(--accent);outline-offset:2px}
#trial label{display:block;font:500 15px/1.4 var(--ui);margin:12px 0 0}
#trial input,#trial select{display:block;width:100%;box-sizing:border-box;background:var(--bg);color:var(--ink);border:1px solid var(--border);min-height:44px;font:400 16px/1.4 var(--ui);padding:8px;margin-top:4px;text-overflow:ellipsis}
#trial select{appearance:none;padding-right:32px}
#trial label:has(select){position:relative}
#trial label:has(select)::after{content:"";position:absolute;pointer-events:none;right:16px;bottom:20px;width:7px;height:7px;border:solid var(--accent);border-width:0 2px 2px 0;transform:rotate(45deg)}
#trial .note{margin-top:0}
#trial .eyebrow{font-weight:600;font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:var(--accent);margin:0}
#trial .chart{margin-top:16px;max-height:40dvh;overflow:auto}
#trial .row{display:grid;grid-template-columns:1fr 1fr;gap:3px 12px;border-top:1px solid var(--border);padding:12px 6px}
#trial .row>b,#trial .scale-line{grid-column:1/-1}
#trial .row>b{font-weight:500}
#trial .row span:last-child{color:var(--accent);text-align:right;font-weight:600}
#trial .scale-line{position:relative;height:2px;margin:12px 2px;background:var(--border)}
#trial .scale-line::before,#trial .scale-line::after{position:absolute;content:'';box-sizing:border-box;width:13px;height:13px;border-radius:100%;left:var(--base);top:50%;transform:translate(-50%,-50%);background:var(--bg);border:2px solid var(--muted);z-index:1}
#trial .scale-line::after{left:var(--next);background:var(--accent);border-color:var(--accent);width:7px;height:7px}
#trial .bridge{position:absolute;top:0;bottom:0;background:var(--accent);left:min(var(--base),var(--next));width:max(0px,calc(max(var(--base),var(--next)) - min(var(--base),var(--next))))}
#trial .zero{position:absolute;top:-8px;height:18px;left:var(--zero);border-left:1px solid var(--muted)}
#trial .pins div{border-bottom:1px solid var(--border);font-size:14px}
#trial .pins button:first-child{text-align:left;overflow-wrap:anywhere;color:var(--ink);font-weight:500}
#trial .see,#trial .edit{display:none}
#trial .use{padding:0 14px;background:var(--accent);color:var(--brand-on);margin-top:6px}
#trial [role=alert]{color:var(--err)}
#trial .row span,#trial input,#trial .limit :is(b,strong),#trial .report :is(b,strong),#trial .math p{font-family:var(--figure-number)}
@media(max-width:760px){
 #trial .grid{display:block}
 #trial section+section{border-left:0;border-top:1px solid var(--border)}
 #trial h2{font-size:20px}
 #trial header{gap:8px}
 #trial .chart{max-height:max(160px,36dvh)}
 #trial .see,#trial .edit{display:block;flex-shrink:0}
 #trial .split{margin-top:-10px}
}
`;

const markup=`<style>`+css+`</style>
<header>
  <h2 id="trial-title">Compare scenarios</h2>
  <button class="reset">Reset</button>
  <button class="back" aria-label="Back to scenarios" hidden>← Back</button>
  <button class="close" autofocus>Close</button>
</header>
<div class="grid">
<section>
  <div class="split"><p class="eyebrow"></p><button class="edit">Inputs ↓</button></div>
  <p class="win" aria-live="polite"></p>
  <p class="change"></p>
  <div class="chart" role="region" aria-label="Original and trial values" tabindex="0"></div>
  <p class="range"></p>
  <button class="sample"></button>
  <p class="warning" role="status"></p>
  <button class="information">Value of information →</button>
  <p class="information-error" role="alert"></p>
  <details><summary>How to read the comparison</summary>
    <p>Both columns include shared costs. A decision takes the largest expected value. A chance weights each outcome by its probability. The line joins the original value to the trial on a common scale. The small vertical mark is zero.</p>
    <p>The instant view uses the average of every range, as the tree does. For a range above zero the average is below the middle: 10 to 1,000 averages 266. A trial amount fixes that input. A trial probability fixes that split, leaving other splits independent.</p>
    <p class="method"></p>
  </details>
</section>
<section>
  <p class="note">Change a value, then pick another input to combine changes. Closing discards the trial and leaves your tree untouched.</p>
  <label>Assumption<select></select></label>
  <label><span class="unit"></span><input name="amount" autocomplete="off" spellcheck="false"></label>
  <p class="original"></p>
  <p class="error" role="alert"></p>
  <div class="pins"></div>
  <button class="see">See results ↑</button>
  <h3>Work backwards</h3>
  <p class="match"></p>
  <label>Target expected value<input name="target" autocomplete="off" spellcheck="false"></label>
  <p class="answer"></p>
  <button class="use"></button>
</section>
</div>`;

const precise=n=>String(Number(n.toPrecision(12)));
const inputText=(field,x)=>precise(field.prob?100*x:x);
function read(s,prob=false){
  const v=s.trim().replaceAll('−','-');
  if(prob){
    if(!/^(?:\d*\.)?\d+%?$/.test(v)) throw Error('Enter a percentage from 0 to 100.');
    return Number(v.replace('%',''))/100;
  }
  if(!/^-?(?:\d{1,3}(?:,\d{3})+|\d+)?(?:\.\d+)?[kmb]?$/i.test(v))
    throw Error('Enter one amount, such as 1200 or −5k.');
  const value=parseMoney(v)?.lo;
  if(!Number.isFinite(value))throw Error('Enter a finite amount.');
  return value;
}

export function compareScenarios(model,results,focus){
  if(document.getElementById('trial'))return;
  const fields=assumptions(model);
  const names=model.root.children.map((node,i,all)=>
    all.some(o=>o!==node&&o.label===node.label)?node.label+' (line '+(node.srcLine+1)+')':node.label);
  const baseline=averages(model), actual=summary(model,results);
  const money=amountIn(model.currency,n=>n.toLocaleString('en-GB',
    n<1?{maximumSignificantDigits:4}:{maximumFractionDigits:n<1000?2:0}));
  // Less is better when the tree minimises, so the leader is the lowest.
  const way=model.min?-1:1, first=values=>values.indexOf(model.min?Math.min(...values):Math.max(...values));
  const percent=x=>Number((x*100).toPrecision(6))+'%';
  const fmt=(field,x)=>field.prob?percent(x):money(x);
  const dialog=document.createElement('dialog');
  dialog.id='trial';
  dialog.setAttribute('aria-labelledby','trial-title');
  dialog.innerHTML=markup;
  applyFigureType(dialog,model);
  const get=s=>dialog.querySelector(s), say=(s,text)=>{get(s).textContent=text};
  const menu=get('select'), amount=get('[name=amount]'), target=get('[name=target]');
  const pins=get('.pins'), chart=get('.chart'), sample=get('.sample'), use=get('.use');
  const changes=new Map();
  const information=get('.information'), back=get('.back'), grid=get('.grid'), testSettings={};
  information.onclick=async()=>{
    if(!values||information.hasAttribute('aria-busy'))return;
    information.setAttribute('aria-busy','true');
    say('.information-error','');
    try{
      const {mountInformation}=await import('./information-view.js');
      if(!dialog.open||!values)return;
      const host=document.createElement('div'), scroll=dialog.scrollTop;
      function editRange(line,prob){
        const match=fields.find(f=>f.node.srcLine===line&&!!f.prob===prob);
        if(match)return ()=>{back.click();choose(match);amount.focus()};
      }
      mountInformation(host,{scenario,currency:model.currency,min:model.min,trial:changes.size>0,testSettings,read,editRange});
      dialog.append(host);
      grid.hidden=get('.reset').hidden=true;
      say('h2','Value of information');
      back.hidden=false;back.focus();dialog.scrollTop=0;
      back.onclick=()=>{
        host.remove();back.hidden=true;back.onclick=null;
        grid.hidden=get('.reset').hidden=false;
        say('h2','Compare scenarios');
        information.focus({preventScroll:true});dialog.scrollTop=scroll;
      };
    }catch{say('.information-error','Could not open the test. Try again.')}
    finally{information.removeAttribute('aria-busy')}
  };
  let field,worker,scenario,solution,values;
  fields.forEach(f=>menu.add(new Option(f.name)));
  const active=fields.find(f=>f.node.srcLine===focus?.line && (f.prob?'prob':'value')===focus.kind);
  const worlds=WORLDS.toLocaleString('en-GB');
  say('.method','Figures are rounded. Targets use the average of each range. With ranges, the tree uses '+worlds+' runs and a fixed seed. Ranges are central 90% intervals. Amounts above zero are log-normal, those below zero are the mirror image, and those that reach zero are normal. Probabilities are normal, clamped and normalised among siblings. Ranged probabilities use sampled average weights. Payoff means are exact. P10 to P90 covers the central 80% of expected values under the chosen policy. It describes uncertainty in the inputs. The simulation does not draw actual payouts.');
  function stop(){
    worker?.terminate();worker=null;
    sample.disabled=false;
    sample.textContent='Compare with ranges';
  }
  function show(before,after,run){
    const order=after.map((_,i)=>i).sort((i,j)=>way*(after[j]-after[i]));
    const [leader,next]=order, gap=way*(after[leader]-after[next]);
    const prior=first(before);
    const tied=gap<=Number.EPSILON*8*Math.max(1,Math.abs(after[leader]));
    say('.eyebrow',run?'With ranges':actual.ranged?'At average values':'Expected values');
    say('.win',tied?'A tie for first place':names[leader]+' leads by '+money(gap));
    say('.change',before.filter(v=>v===before[prior]).length>1?'The original has a tie.':
      prior!==leader||tied?'Original leader · '+names[prior]:'');
    const lo=Math.min(0,...before,...after), hi=Math.max(0,...before,...after);
    const pos=x=>hi===lo?'50%':((x-lo)/(hi-lo)*100)+'%';
    if(!chart.children.length)names.forEach(name=>{
      const row=document.createElement('div');
      row.className='row';
      row.innerHTML='<b></b><div aria-hidden="true" class="scale-line"><i class="zero"></i><i class="bridge"></i></div><span></span><span></span>';
      row.firstChild.textContent=name;chart.append(row);
    });
    chart.style.setProperty('--zero',pos(0));
    names.forEach((_,i)=>{
      const row=chart.children[i];
      row.style.setProperty('--base',pos(before[i]));
      row.style.setProperty('--next',pos(after[i]));
      row.children[2].textContent='Original '+money(before[i]);
      row.children[3].textContent='Trial '+money(after[i]);
    });
    const band=r=>r.ranged?money(r.p10)+' to '+money(r.p90):'fixed';
    const fullLeader=first(actual.values);
    say('.range',run?'P10–P90 for the leading options. Original '+band(actual)+'. Trial '+band(run)+'.':
      actual.ranged?'With full ranges the original tree picks '+names[fullLeader]+(fullLeader===prior?'.':' instead.'):'');
    say('.warning',[...new Set([...actual.warnings,...(run?.warnings||[])])].join(' '));
    sample.hidden=!actual.ranged;
    sample.textContent=run?'Return to averages':'Compare with ranges';
    sample.onclick=run?refresh:simulate;
  }
  function simulate(){
    if(!changes.size){show(actual.values,actual.values,actual);return;}
    sample.disabled=true;sample.textContent='Calculating…';
    const fail=()=>{
      stop();say('.warning','Could not calculate the ranges. The comparison at average values is still available.');
    };
    try{
      const job=worker=new Worker(new URL('./scenario-worker.js',import.meta.url),{type:'module'});
      job.onerror=()=>{if(job===worker)fail()};
      job.onmessage=({data})=>{
        if(job!==worker)return;
        stop();
        if(data.error){say('.warning',data.error);return;}
        show(actual.values,data.values,data);
      };
      job.postMessage(scenario);
    }catch{fail()}
  }
  function goal(values){
    const others=values.map((_,i)=>i).filter(i=>i!==field.i);
    const rival=others.reduce((i,j)=>way*(values[j]-values[i])>0?j:i);
    target.placeholder=money(values[rival]);
    say('.match','Set a target for '+names[field.i]+(actual.ranged?' at average values.':'.')+' Leave blank to match '+names[rival]+' at '+target.placeholder+'.');
    use.hidden=true;
    try{
      const aim=target.value.trim()?read(target.value):values[rival];
      const found=solve(model,changes,field,aim);
      const {low,high,span,x}=found;
      if(found.unreachable){
        say('.answer','Out of reach. At 0% the value is '+money(low)+'. At '+percent(span)+' it is '+money(high)+'.');
        return;
      }
      const value=fmt(field,x);
      const explanation=field.prob?'At 0% this option is worth '+money(low)+'. At '+percent(span)+' it is worth '+money(high)+'.':
        'At zero payoff this option is worth '+money(low)+'. Each unit of payoff adds '+precise((high-low)/span)+' to its value.';
      say('.answer',(actual.ranged?'At average values, set ':'Set ')+field.node.label+' to about '+value+' to reach '+money(aim)+'. '+explanation);
      solution=x;
      use.textContent='Try '+value;
      use.hidden=false;
    }catch(e){say('.answer',e.message)}
  }
  function redrawPins(){
    pins.replaceChildren();
    for(const [f,x] of changes){
      const row=document.createElement('div');
      const select=document.createElement('button'), remove=document.createElement('button');
      select.textContent=f.name+' · '+fmt(f,x);
      select.onclick=()=>{choose(f);amount.focus()};
      remove.textContent='Remove';
      remove.setAttribute('aria-label','Remove '+f.name);
      remove.onclick=()=>{changes.delete(f);choose(field);amount.focus()};
      row.append(select,remove);pins.append(row);
    }
  }
  function refresh(){
    stop();
    information.disabled=false;
    say('.error','');
    redrawPins();
    try{
      scenario=trialTree(model,changes);
      values=averages(scenario);
      show(baseline,values);
      goal(values);
    }catch(e){invalid(e)}
  }
  function invalid(e){
    stop();
    information.disabled=true;
    values=null;
    say('.error',e.message);
    say('.win','Check the trial value');
    for(const sel of ['.range','.warning','.change','.answer','.match'])say(sel,'');
    chart.replaceChildren();
    use.hidden=sample.hidden=true;
  }
  function choose(f){
    field=f;menu.selectedIndex=fields.indexOf(f);
    const current=changes.get(f);
    amount.value=current===undefined?'':inputText(f,current);
    amount.placeholder=inputText(f,f.start);
    amount.inputMode=f.prob?'decimal':'text';
    say('.unit',f.prob?'Trial probability (%)':'Trial payoff ('+model.currency+')');
    const split=f.prob?(f.rest?'The remainder absorbs the change. Other explicit odds use their averages.':'Other outcomes split the rest in proportion to their average weights.'):'';
    const raw=f.prob?f.node.p:f.node.value;
    say('.original','Original '+fmt(f,raw.lo)+(raw.lo===raw.hi?'':' to '+fmt(f,raw.hi))+'. '+split);
    refresh();
  }
  menu.onchange=()=>choose(fields[menu.selectedIndex]);
  amount.oninput=()=>{
    try{
      if(amount.value.trim())changes.set(field,read(amount.value,field.prob));
      else changes.delete(field);
      refresh();
    }catch(e){changes.delete(field);redrawPins();invalid(e)}
  };
  target.oninput=()=>{if(values)goal(values)};
  function see(){dialog.scrollTop=0;chart.focus({preventScroll:true})}
  get('.see').onclick=see;
  get('.edit').onclick=()=>{dialog.scrollTop=get('.note').offsetTop-get('header').offsetHeight-8;menu.focus({preventScroll:true})};
  use.onclick=()=>{changes.set(field,solution);choose(field);see()};
  get('.reset').onclick=()=>{changes.clear();target.value='';choose(active||fields[0]);dialog.scrollTop=0};
  get('.close').onclick=()=>dialog.close();
  dialog.onkeydown=event=>event.stopPropagation();
  dialog.onclose=()=>{stop();dialog.remove()};
  choose(active||fields[0]);
  document.body.append(dialog);
  dialog.showModal();
}
