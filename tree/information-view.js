import {fixedChoice, valueOfInformation, READING_CLUB} from './information.js';
import {parse} from './parse.js';
import {amountIn} from './format.js';

const markup=`<style>
#trial .test p{font-size:16px}
#trial .test h3{margin-bottom:8px}
#trial .test .win{font-size:clamp(32px,4vw,44px)}
#trial .test .eyebrow{font-size:13px}
#trial .test .limit{display:grid;grid-template-columns:1fr auto;gap:6px 12px;padding-block:7px}
#trial .test .limit strong{color:var(--accent)}
#trial .test .track{grid-column:1/-1;background:var(--border)}
#trial .test .track i{display:block;height:5px;background:var(--accent)}
#trial .test .perfect i{background:var(--muted)}
#trial .test .report{padding-block:10px;border-top:1px solid var(--border)}
#trial .test .report div:first-child{display:flex;justify-content:space-between;gap:12px}
#trial .test .report p{margin:0;font-size:15px}
#trial .test .report strong{color:var(--accent);font-weight:600}
#trial .test .scale-line{margin:14px 7px}
#trial .test .parameters{display:grid;grid-template-columns:minmax(0,1fr) 78px;gap:10px;align-items:center}
#trial .test .parameters input[type=range]{accent-color:var(--accent);border:none;padding:0;margin:0;cursor:pointer}
#trial .test .parameters input[type=text]{text-align:center}
#trial .test .separate{display:flex;align-items:center;gap:10px;min-height:44px;cursor:pointer}
#trial .test input[type=checkbox]{width:20px;height:20px;min-height:20px;flex-shrink:0;margin:0;accent-color:var(--accent)}
#trial .test details{border-top:1px solid var(--border);margin-top:12px}
#trial .test pre{white-space:pre-wrap;user-select:all;font-size:14px}
#trial .test .math h4{margin:16px 0 4px;font-weight:500}
#trial .test .math p{font-size:15px}
#trial .test .problem{max-width:64ch}
#trial .test .problem button{display:block;text-align:left}
#trial .test .fix{border-bottom:1px solid var(--border);margin-bottom:8px}
#trial .test .buttons{margin-top:4px}
</style>
<section class="problem" hidden>
  <p class="eyebrow">Before valuing a test</p>
  <h3></h3>
  <p class="reason"></p>
  <button class="fix" hidden></button>
  <button class="example">Try the reading club example →</button>
  <p>This example stays separate from your tree.</p>
</section>
<div class="grid">
  <section>
    <div class="split"><p class="eyebrow"></p><button class="edit">Test settings ↓</button></div>
    <div class="outcome" aria-live="polite">
      <p class="win"></p><p class="compare"></p>
    </div>
    <div class="figures">
      <h3>Break-even prices</h3>
      <div class="limit noisy"><span class="test-name"></span><strong></strong><span class="track"><i></i></span></div>
      <div class="limit perfect">Perfect information<b></b><span class="track"><i></i></span></div>
      <p class="why"></p>
      <h3>If you ran the test</h3>
      <p class="prior"></p>
      <div class="reports"></div>
      <details><summary>How the figures work</summary><div class="math"></div></details>
    </div>
  </section>
  <section>
    <p class="note"></p>
    <p class="amounts"></p>
    <div class="rates"></div>
    <label class="separate"><input type="checkbox">Set accuracy for each outcome</label>
    <label><span class="fee"></span><input name="cost" inputmode="decimal" autocomplete="off"></label>
    <p class="bad" role="alert"></p>
    <div class="split buttons"><button class="defaults">Reset test</button><button class="see">See result ↑</button></div>
    <p>All changes stay in this comparison. Closing discards them.</p>
    <details class="source" hidden><summary>Reading club source</summary><pre></pre></details>
  </section>
</div>`;

const percent=x=>x>0&&x<.0001?'<0.01%':x<1&&x>.9999?'>99.99%':Number((x*100).toFixed(2))+'%';

export function mountInformation(host,{scenario,currency,min,trial,testSettings,read,editRange}){
  host.className='test';
  host.innerHTML=markup;
  const get=s=>host.querySelector(s), say=(s,text)=>{get(s).textContent=text};
  let choice;
  try{choice=fixedChoice(scenario)}
  catch(e){
    get('.grid').hidden=true;get('.problem').hidden=false;
    say('.problem h3',e.field?'Use fixed inputs for this test':'This test needs a different tree');
    say('.reason',e.message);
    if(e.field){
      const {node,prob}=e.field;
      const open=editRange(node.srcLine,prob);
      if(open){
        get('.fix').hidden=false;
        get('.fix').onclick=open;
        say('.fix','Set “'+node.label+'” '+(prob?'probability':'payoff')+' in Scenarios →');
      }
    }
    get('.example').onclick=()=>{
      currency='£';min=undefined;
      get('.problem').hidden=true;get('.grid').hidden=false;
      get('.source').hidden=false;say('pre',READING_CLUB);
      initialise(fixedChoice(parse(READING_CLUB)),'Reading club example',{});
      top();
    };
    return;
  }
  initialise(choice,trial?'Trial values':'Original tree',testSettings);
  function top(){
    const dialog=host.closest('dialog');
    dialog.scrollTop=0;
    dialog.querySelector('.back').focus({preventScroll:true});
  }
  function initialise(choice,origin,settings){
    const {first,second,option,alternative,p,x,y,fallback}=choice;
    const money=amountIn(currency,n=>n.toLocaleString('en-GB',n<.01?{maximumSignificantDigits:3}:{maximumFractionDigits:2}));
    const better=min?Math.min:Math.max;
    const quote=s=>'“'+s+'”';
    say('.grid .eyebrow',origin);
    say('.note','Pay once before deciding. The test predicts which outcome you would get with '+quote(option)+'. You can still choose '+quote(alternative)+'.');
    say('.amounts',quote(first)+' gives '+money(x)+', '+quote(second)+' gives '+money(y)+'. '+quote(alternative)+' always gives '+money(fallback)+'.');
    say('.fee','Test cost ('+currency+')');
    const cost=get('[name=cost]'),separate=get('.separate input');
    const rates=[first,second].map((name,i)=>{
      const box=document.createElement('div');
      box.innerHTML='<label></label><div class="parameters"><input type="range" min="0" max="100" step="0.1"><input type="text" inputmode="decimal" autocomplete="off"></div>';
      const label=box.querySelector('label'), [slider,input]=box.querySelectorAll('input');
      input.id=label.htmlFor='accuracy-'+i;
      slider.oninput=()=>{input.value=slider.value;update()};
      input.oninput=update;
      get('.rates').append(box);
      return {box,label,slider,input,name};
    });
    function load(data){
      cost.value=data.cost??'2000';
      separate.checked=data.separate??false;
      rates[0].input.value=data.first??'80';rates[1].input.value=data.second??'80';
      update();
    }
    separate.onchange=cost.oninput=update;
    get('.defaults').onclick=()=>load({});
    get('.see').onclick=top;
    get('.edit').onclick=()=>{
      const dialog=host.closest('dialog');
      dialog.scrollTop=get('.note').offsetTop-dialog.querySelector('header').offsetHeight-8;
      rates[0].slider.focus({preventScroll:true});
    };
    function update(){
      rates[1].box.hidden=!separate.checked;
      const data={first:rates[0].input.value,second:rates[1].input.value,cost:cost.value,separate:separate.checked};
      for(const {label,slider,name} of rates){
        label.textContent=separate.checked?'Correct if '+quote(name)+' (%)':'Correct for either outcome (%)';
        slider.setAttribute('aria-label',label.textContent);
      }
      try{
        const options={accuracy:read(data.first,true),secondAccuracy:read(separate.checked?data.second:data.first,true),cost:read(data.cost)};
        rates[0].slider.value=100*options.accuracy;
        rates[1].slider.value=100*options.secondAccuracy;
        const result=valueOfInformation(choice,options);
        Object.assign(settings,data);
        get('.figures').hidden=false;say('.bad','');
        show(result,options);
      }catch(e){
        get('.figures').hidden=true;
        say('.win','Check the test settings');
        say('.compare','');say('.bad',e.message);
      }
    }
    const reports=[first,second].map(()=>{
      const row=document.createElement('div');
      row.className='report';
      row.innerHTML='<div><span></span><b></b></div><div aria-hidden="true" class="scale-line"><i class="zero"></i><i class="bridge"></i></div><p></p>';
      row.style.setProperty('--base',p*100+'%');
      get('.reports').append(row);
      return row;
    });
    function show({now,signals,evpi,evsi,net,afterFee,cutoff},{accuracy,secondAccuracy,cost}){
      say('.win',net>0?'Test first':net<0?'Skip the test':'The test breaks even');
      const base=now.action?'Choosing '+quote(now.action)+' now is worth ':'Both options are worth ';
      say('.compare',base+money(now.best)+'. Testing first gives '+money(afterFee)+' after the '+money(cost)+' fee'+
        (net?', '+money(Math.abs(net))+((min?net<0:net>0)?' more.':' less.'):' as well.'));
      say('.test-name',accuracy===secondAccuracy?'Test at '+percent(accuracy)+' accuracy':'Test at '+percent(accuracy)+' / '+percent(secondAccuracy));
      say('.noisy strong',money(evsi));say('.perfect b',money(evpi));
      get('.noisy i').style.width=(evpi?100*evsi/evpi:0)+'%';
      get('.perfect i').style.width=evpi?'100%':'0%';
      say('.why',!evpi?'Even knowing the outcome would give no advantage.':!evsi?'Neither report improves on the current choice.':
        accuracy+secondAccuracy<1?'The reports point the other way. Each makes the outcome it names less likely.':
        'Perfect information would reveal the outcome before you choose.');
      say('.prior',quote(first)+' starts at '+percent(p)+'. Each line shows its revised chance.'+
        (cutoff===null?'':' The tick marks the tie at '+percent(cutoff)+'.'));
      const math=get('.math');
      math.replaceChildren();
      function line(text,tag='p'){
        const node=document.createElement(tag);node.textContent=text;math.append(node);
      }
      const weighted=(a,b,c,d)=>percent(a)+' × '+money(b)+' + '+percent(c)+' × '+money(d);
      // The gain is what the better informed choice adds, or saves when less is better.
      const compared=min?'then take it from today’s best value':'then subtract today’s best value';
      const gain=(informed,worth)=>line((min?money(now.best)+' − ('+informed+')':informed+' − '+money(now.best))+' = '+money(worth)+'.');
      line('Choose now','h4');
      line(quote(option)+' gives '+weighted(p,x,1-p,y)+' = '+money(now.expected)+'. Compare with '+money(fallback)+' for '+quote(alternative)+'. Shared costs are included.');
      line('Perfect information (EVPI)','h4');
      line('Choose the better option in each state, '+compared+'.');
      gain(weighted(p,better(x,fallback),1-p,better(y,fallback)),evpi);
      signals.forEach(({chance,posterior,action,expected,best},i)=>{
        const row=reports[i], label='Report of '+quote(i?second:first);
        row.querySelector('span').textContent=label;
        row.querySelector('b').textContent=percent(chance);
        row.querySelector('.scale-line').hidden=!chance;
        row.querySelector('.zero').hidden=cutoff===null;
        row.style.setProperty('--zero',100*cutoff+'%');
        row.style.setProperty('--next',100*posterior+'%');
        const result=row.querySelector('p');
        result.textContent=!chance?'This report is impossible.':percent(posterior)+' chance of '+quote(first)+' → ';
        if(!chance)return;
        const selected=document.createElement('strong');
        selected.textContent=action||'Either option';
        result.append(selected);
        const hit=i?1-accuracy:accuracy, miss=i?secondAccuracy:1-secondAccuracy;
        line(label,'h4');
        line('Report chance = '+percent(p)+' × '+percent(hit)+' + '+percent(1-p)+' × '+percent(miss)+' = '+percent(chance)+'.');
        line('Updated chance of '+quote(first)+' = '+percent(p)+' × '+percent(hit)+' ÷ '+percent(chance)+' = '+percent(posterior)+'.');
        line(quote(option)+' is now worth '+money(expected)+'. '+(action?quote(action)+' yields ':'Both yield ')+money(best)+' before the fee.');
      });
      line('Sample information (EVSI)','h4');
      line('Weight the best choice after each possible report, '+compared+'.');
      gain(signals.filter(s=>s.chance).map(s=>percent(s.chance)+' × '+money(s.best)).join(' + '),evsi);
      line('Net gain = '+money(evsi)+' − '+money(cost)+' = '+money(net)+'.');
      line('This assumes the test only changes what you know. Allow for delays in the fee. '+(min?'The lowest':'The highest')+' expected value wins. Only displayed figures are rounded.');
    }
    load(settings);
  }
}
