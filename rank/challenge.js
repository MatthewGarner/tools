import {encodeHash} from '../assets/series.js';
import {mdCell} from './md.js';
import {weights,budgets,tables} from './what-if.js';

const css=document.createElement('link');
css.rel='stylesheet';
css.href=new URL('./challenge.css',import.meta.url).href;
document.head.append(css);

const number=n=>Number(n.toPrecision(6)).toLocaleString('en-GB',{maximumSignificantDigits:6});
const named=list=>list.join(' · ')+(list.length>1?' (tie)':'');
const table=rows=>[rows[0],rows[0].map(()=>'---'),...rows.slice(1)]
  .map(row=>'| '+row.map(mdCell).join(' | ')+' |').join('\n');

function ratingReport(s,study,axis,x){
  const {now,criteria,labels,cuts,positiveOnly}=study;
  const trial=study.score(x);
  if(trial.score===null)throw Error('The total weight would be zero. Try a positive weight.');
  const summary=d=>['Weight '+d.x,named(d.leaders)||'No result',
    d.score===null?'No weight assigned':number(d.score)+' out of 10'];
  const bands=[];
  for(const [i,p] of cuts.entries()){
    if(p.below.length)bands.push([i?'Between '+cuts[i-1].at+' and '+p.at:'Below '+p.at,named(p.below)]);
    bands.push(['At '+p.at,named(p.tie)]);
  }
  if(cuts.length)bands.push(['Above '+cuts.at(-1).at,named(cuts.at(-1).above)]);
  return {
    title:criteria[axis]+' weight',
    current:summary(now),preview:summary(trial),
    finding:cuts.length?'First place as this weight rises':'No switch. First place stays the same for every '+(positiveOnly?'positive':'non-negative')+' weight.',
    rows:bands,highlight:i=>i===trial.band,
    method:'Only this weight changes. Divide the sum of weighted ratings by total weight. Ties use exact scores before rounding. '+(positiveOnly?'No score at zero total weight. ':'')+'No simulated variation here.',
    inputs:[['Option',...criteria.map((c,i)=>c+' × '+s.c[i][1])],...s.i.map((r,i)=>[labels[i],...r.slice(1,-1)])]
  };
}
function planReport(s,r,study,x){
  const {now,values,weeks,labels,needs,limit}=study;
  const trial=study.preview(x);
  const delta=trial.value-now.value;
  const money=n=>r.symbol+number(n);
  const summary=d=>[d.x+(d.x===1?' week':' weeks'),money(d.value)+' / yr',number(d.weeks)+(d.weeks===1?' week used':' weeks used')];
  const line=i=>labels[i]+' · '+number(weeks[i])+' wk · '+money(values[i])+
    (needs[i].length?' · needs '+needs[i].map(j=>labels[j]).join(', '):'');
  const rows=[
    ...trial.added.map(i=>['Add',line(i)]),
    ...trial.removed.map(i=>['Drop',line(i)]),
    ...trial.indices.filter(i=>now.indices.includes(i)).map(i=>['Keep',line(i)])
  ];
  const capped=[!now.exact?'current':'',!trial.exact?'preview':''].filter(Boolean);
  const warning=capped.length?'Search limit reached ('+limit+' steps) for '+capped.join(' and ')+'. These are the best sets found so far.':'';
  return {
    title:'Team capacity',
    current:summary(now),preview:summary(trial),
    finding:!rows.length?'Neither budget fits any work at the stated estimates.':
      !trial.added.length&&!trial.removed.length?'Same work and annual value.':
      delta===0?'Different work, same annual value.':money(Math.abs(delta))+(delta>0?' more':' less')+' per year',
    rows,warning,highlight:i=>rows[i][0]!=='Keep',
    method:'Maximise annual value for one team, counting each prerequisite once. Ties favour fewer weeks, then earlier rows. Uses median estimates, rounded for display. This comparison does not test delivery risk.',
    inputs:[['Work','Annual value','Weeks','Needs','Current','Preview'],...labels.map((name,i)=>[
      name,s.u.i[r.items[i].i][1],s.u.i[r.items[i].i][2],needs[i].map(j=>labels[j]).join(', '),
      now.indices.includes(i)?'In':'Out',trial.indices.includes(i)?'In':'Out'
    ])]
  };
}

async function link(state){
  const url=new URL(location.pathname,location.origin);
  url.hash=await encodeHash(state);
  return url.href;
}
function markdown(d,links){
  return ['## What could change this?','**'+mdCell(d.title)+'**',
    table([['Comparison','Input','Result','Measure'],['Current',...d.current],['Preview',...d.preview]]),
    mdCell(d.finding),d.warning,
    d.rows.map(([label,who])=>'- **'+mdCell(label)+'** · '+mdCell(who)).join('\n'),
    d.method,table(d.inputs),
    links?'[live table]('+links[0]+') · [Open preview]('+links[1]+')':'This table exceeds the link limit.'
  ].filter(Boolean).join('\n\n');
}

function el(tag,text){
  const node=document.createElement(tag);
  node.textContent=text;
  return node;
}
function paint(area,d){
  const pair=el('div','');
  pair.className='check-pair';
  for(const [label,[x,headline,detail]] of [['Current',d.current],['Preview',d.preview]]){
    const side=el('div','');
    side.append(el('span',label+' · '+x),el('strong',headline),el('span',detail));
    pair.append(side);
  }
  const list=el('dl','');
  for(const [i,[key,value]] of d.rows.entries()){
    const row=el('div','');
    if(d.highlight(i))row.className='check-highlight';
    row.append(el('dt',key),el('dd',value));
    list.append(row);
  }
  area.replaceChildren(pair);
  if(d.warning)area.append(el('b',d.warning));
  area.append(el('h3',d.finding),list);
}

export function mount(check,read,plan){
  if(check.invalidate)return;
  const panel=check.lastChild;
  let generation=0;
  // Changes in the live editor invalidate the preview, including a slider
  // drag that deliberately defers the main simulation until release.
  const main=document.getElementById('main');
  check.invalidate=()=>{
    if(!check.open)return;
    // The comparison is above the edited field. Without an explicit
    // anchor both WebKit and Chromium scroll the field off the phone.
    const before=main.getBoundingClientRect().top;
    check.open=false;
    if(before<innerHeight)scrollBy(0,main.getBoundingClientRect().top-before);
  };
  main.addEventListener('input',check.invalidate);
  check.ontoggle=async()=>{
    const id=++generation;
    panel.replaceChildren();
    if(!check.open)return;
    panel.textContent='Comparing…';
    const s=read(),capacity=s.m==='u';
    const active=()=>generation===id&&check.open;
    try{
      const r=capacity?await plan():null;
      const solver=capacity?await import('./units.js'):null;
      if(!active())return;
      let axis=0;
      let study=capacity?budgets(s,r,solver):weights(s,axis);
      panel.innerHTML=`
        <div class="check-controls">
          <label>Criterion<select></select></label>
          <div><label for="check-x"></label>
            <div class="check-step"><button aria-label="Decrease by one">−</button>
              <input id="check-x" type="number" step="any" inputmode="decimal">
              <button aria-label="Increase by one">+</button></div>
          </div>
        </div>
        <div class="check-out" aria-live="polite" aria-atomic="true"></div>
        <div class="check-record">
          <div class="check-method"></div>
          <div class="check-actions">
            <button class="btn">Copy Markdown</button>
            <a target="_blank" rel="noopener" hidden>Use in new tab ↗</a>
            <button>Done</button>
          </div>
          <div role="status"></div>
        </div>`;
      const $=sel=>panel.querySelector(sel);
      const field=$('input'),select=$('select'),area=$('.check-out'),record=$('.check-record');
      const status=$('[role=status]'),open=$('a'),copy=$('.btn');
      if(capacity)select.parentElement.hidden=true;
      else study.criteria.forEach((name,i)=>select.add(new Option(name,i)));
      $('label[for]').textContent=capacity?'Try a budget in team-weeks':'Try a weight';
      field.min='0';
      const [minus,plus]=panel.querySelectorAll('.check-step button');
      let request=0;
      async function update(){
        const turn=++request;
        record.hidden=true;
        status.textContent='';
        open.hidden=true;
        open.removeAttribute('href');
        const x=field.valueAsNumber;
        minus.disabled=!(x>=1)||capacity&&x===1;
        plus.disabled=!Number.isFinite(x);
        if(!Number.isFinite(x)||x<0){
          area.textContent=capacity?'Enter more than zero weeks.':'Enter zero or a positive weight.';
          return;
        }
        let d;
        try{d=capacity?planReport(s,r,study,x):ratingReport(s,study,axis,x);}
        catch(e){area.textContent=e.message;return;}
        paint(area,d);
        $('.check-method').textContent=d.method;
        record.hidden=false;
        copy.disabled=true;
        const models=tables(s,axis,x);
        let links;
        try{if(models)links=await Promise.all(models.map(link));}catch{}
        if(!active()||turn!==request)return;
        if(links){
          open.href=links[1];
          open.hidden=false;
        }else status.textContent='Reopen links unavailable. You can still copy the comparison.';
        const note=markdown(d,links);
        copy.disabled=false;
        copy.onclick=async()=>{
          let ok=false;
          try{await navigator.clipboard.writeText(note);ok=true;}catch{}
          if(!active()||turn!==request)return;
          if(ok)status.textContent='Copied as Markdown with '+(links?'both table links.':'the inputs.');
          else{
            const box=el('textarea',note);
            box.readOnly=true;
            box.setAttribute('aria-label','Comparison Markdown');
            status.replaceChildren('Select and copy the Markdown below.',box);
            box.focus();box.select();
          }
        };
      }
      function reset(){
        field.value=capacity?study.now.x+2:study.suggest;
        update();
      }
      select.onchange=()=>{
        axis=select.selectedIndex;
        study=weights(s,axis);
        reset();
      };
      field.oninput=update;
      for(const [button,step] of [[minus,-1],[plus,1]])button.onclick=()=>{
        field.value=Number((field.valueAsNumber+step).toFixed(12));
        update();
      };
      $('.check-actions button:last-child').onclick=()=>{
        check.open=false;
        check.firstChild.focus({preventScroll:true});
        check.scrollIntoView({block:'center'});
      };
      reset();
    }catch(e){if(active())panel.textContent=e.message;}
  };
  check.ontoggle();
}
