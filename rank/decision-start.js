// Both entry points are initial states of Rank. A saved link wins over the
// example. Never attempt to infer a journey from an authored label.
import {markdownBlock} from '../assets/markdown-block.js';
import {pctStr} from './engine.js';

const jobs = [
  ['Design studio', 9, 6, 8, 1],
  ['Remote team', 6, 10, 7, 1],
  ['Local agency', 7, 8, 9, 1],
];
export function start(key, scores){
  if(key === 'offers') return {
    via:key, c:[['Growth',5],['Flexibility',3],['Team',2]],
    i:jobs, k:1, w:50, s:0
  };
  return {...scores, via:key, m:'u', u:{c:12,i:[
    ['Booking system','£0','3',''],
    ['Online reservations','£48k','5','Booking system'],
    ['Reminder texts','£15k','2','Booking system'],
    ['Faster check-in','£26k','4',''],
    ['Extra classes','£35k','6','']
  ]}};
}

export function offerExamples(load){
  return {
    blank:() => load([['Offer A',5,5,5,1],['Offer B',5,5,5,1]],1),
    examples:[{name:'Job offers', pick:() => load(jobs,1)}]
  };
}

export function offerSummary(state, result){
  const {baseOrder,baseScore,stats,k}=result;
  const total=state.criteria.reduce((s,c)=>s+c.w,0);
  if(!total) return {headline:'Give a criterion some weight.',body:' The current weights leave every offer tied.'};
  const first=baseOrder[0],best=baseScore[first];
  const tied=baseOrder.filter(i=>baseScore[i]===best);
  const score=String(+(best/total).toFixed(3));
  const headline=tied.length>1 ? tied.length+' options tie for first place.' : (state.items[first].name.trim()||'Option '+(first+1))+' leads.';
  const share=pctStr(stats.find(s=>s.i===first).ptop);
  const stability=tied.length>1 ? 'Ties share places.' :
    'It places '+(k===1?'first':'in the top '+k)+' in '+share+' of the trials.';
  return {headline,body:' Top score '+score+' out of 10. '+stability+' The trials test how the ranking holds up under the variations below.'};
}

// A portable figure is a snapshot of the central comparison. Keep the
// detailed table even where Volvelle cannot express an exact projection.
const labels=names=>names.every(n=>n && !/^(?:\/\/|.*:)|[=|`\x00-\x1f]/.test(n)) &&
  new Set(names.map(n=>n.toLowerCase())).size===names.length;
function snapshot(kind,lines){
  if(lines.some(line=>line.length>240)) return '';
  return '\n\n'+markdownBlock('volvelle-'+kind,lines.join('\n'));
}
export function ratingsFigure(criteria,items){
  const names=criteria.map(c=>c.name.trim()), rows=items.map(i=>i.name.trim());
  if(!labels(names)||!labels(rows)||items.length<2||items.length>12||criteria.length<2||criteria.length>6||
     items.some(i=>i.e!==1||i.s.some(v=>!Number.isInteger(v)))) return '';
  const total=criteria.reduce((sum,c)=>sum+c.w,0);
  const points=criteria.map(c=>Math.round(c.w/total*10000));
  if(!total||points.some((p,i)=>!(p>0)||Math.abs(p-criteria[i].w/total*10000)>1e-9)) return '';
  return snapshot('matrix',[
    'title: Weighted scores','scale: 1 .. 10',
    'weights: '+names.map((n,i)=>n+' = '+points[i]/100+'%').join(' | '),
    ...items.map((r,i)=>rows[i]+' = '+r.s.join(' | '))
  ]);
}
export function planFigure(result){
  const rows=result.rows.filter(r=>r.inPlan);
  // The allocation grammar has six decimal places. Never round a range
  // median into a different quantity to make it fit.
  if(!rows.length||rows.length>16||result.warnings.length||!labels(rows.map(r=>r.name.trim()))||
    [result.cap,...rows.map(r=>r.weeks)].some(n=>!/^\d{1,8}(?:\.\d{1,6})?$/.test(String(n)))) return '';
  return snapshot('allocation',[
    'title: Selected work at median effort','unit: weeks','capacity: Team = '+result.cap,
    ...rows.map(r=>r.name.trim()+' = '+r.weeks)
  ]);
}

// Each row goes to the real editable option, including after the order
// changes. Ranks in the full results still show variation across trials.
function overview(container,mode,data,state){
  container.replaceChildren();
  if(!data||!mode) return;
  const units=mode==='units';
  if(units&&(!data.plan||data.warnings.length))return;
  const scale=units?data.cap:state.criteria.reduce((sum,c)=>sum+c.w,0);
  if(!scale||!Number.isFinite(scale))return;
  const list=units ? data.rows.filter(r=>r.inPlan).map(r=>[r.i,r.name,r.weeks]) :
    data.baseOrder.map(i=>[i,state.items[i].name,data.baseScore[i]/scale]);
  if(!list.length)return;
  const label=document.createElement('h2');
  label.textContent=units?'Plan for '+scale+(scale===1?' week':' weeks'):'Weighted scores out of 10';
  container.append(label);
  for(const [i,name,value] of list){
    const row=document.createElement('button');
    row.type='button';
    row.title='Edit '+(name||'option '+(i+1));
    row.innerHTML='<span></span><i aria-hidden="true"></i><b></b>';
    row.firstChild.textContent=name||'Option '+(i+1);
    row.lastChild.textContent=Number(value.toFixed(3))+(units?' wk':'');
    row.querySelector('i').style.setProperty('--portion',100*value/(units?scale:10)+'%');
    if(!units&&value===list[0][2])row.className='highest';
    row.addEventListener('click',()=>{
      const target=document.querySelectorAll((units?'#urows':'#rows')+' .iname')[i];
      target?.focus({preventScroll:true});target?.select();
      target?.scrollIntoView({block:'center'});
    });
    container.append(row);
  }
}

export function mount(key, $, isExample, read, plan){
  const css=document.createElement('link');
  css.rel='stylesheet';
  css.href=new URL('./decision-start.css',import.meta.url).href;
  document.head.append(css);
  const offers=key==='offers';
  const mast=document.querySelector('.mg-masthead');
  const home=mast.querySelector('.mg-identity');
  home.href='/';
  home.textContent='Tools';
  mast.querySelector('nav').innerHTML='<a href="/decisions/">Decisions</a>';
  const intro=document.createElement('div');
  intro.className='decision-start';
  intro.innerHTML='<button type="button"></button><button type="button"></button><p></p>';
  const scores=document.createElement('div');
  scores.className='decision-scores';
  const check=document.createElement('details');
  check.className='rank-check';
  check.innerHTML='<summary>What could change this?</summary><div></div>';
  check.ontoggle=()=>{if(check.open) import('./challenge.js').then(m=>m.mount(check,read,plan))
    .catch(()=>check.lastChild.textContent='Close and reopen to retry.');};
  intro.append(scores,check);
  $('main').before(intro);
  // Each mode has its own table. Keep the other one available without
  // presenting a second, unrelated decision before the person's own data.
  const other=document.createElement('details');
  other.innerHTML='<summary>Other scoring methods</summary><p>Each method keeps its own rows. Saved links include both tables.</p>';
  other.append($('modebar').parentElement);
  $('about-scores').before(other);
  document.body.classList.add('from-decision');
  const title=document.querySelector('[data-tool-header] h1');
  const [edit,action]=intro.querySelectorAll('button');
  edit.textContent='Edit weights ↓';
  edit.onclick=()=>{
    const field=document.querySelector($('wstrip').offsetWidth?'.wsnum':'.weight');
    field.focus({preventScroll:true});
    field.scrollIntoView({block:'center'});
  };
  const tip=intro.querySelector('p');
  let example=isExample?(offers?'Try these job offers or add your own options. ':'Try the example or replace the rows. '):'';
  if(isExample) $('main').addEventListener('input',()=>{
    tip.textContent=tip.textContent.replace(example,'');
    example='';
  },{once:true});
  if(offers){
    $('addrow').textContent='＋ Add option';
    $('mode-scores').textContent='Preferences';
    $('ph').textContent='Add two options to compare their ratings.';
    $('kin').parentNode.firstChild.textContent='Shortlist';
    $('kin').parentNode.lastChild.textContent='';
    $('kin').setAttribute('aria-label','Shortlist places');
    // Replace the whole section: its headings describe the prioritisation reading.
    $('method-scores').innerHTML='<h3>How a choice is scored</h3><p>Multiply each rating by its weight and divide their sum by the total weight. Larger ratings are better. A zero weight ignores that criterion. A strength can compensate for a weakness, so check any essential requirements separately.</p>'+
      '<h3>How to read the result</h3><p>The trials show how often each option makes your shortlist. At 50% weight variation, the central 90% of values for a weight run from dividing by 1.5 to multiplying by 1.5. A score variation of 1 allows each rating to move by up to a point.</p>';
  }
  function show(units){
    const rating=offers&&!units;
    check.hidden=!units&&!rating;
    edit.hidden=units;
    if(other.open)action.focus({preventScroll:true});
    other.open=false;
    scores.replaceChildren();
    document.body.classList.toggle('ratings',rating);
    title.textContent=units?'Capacity':rating?'Choices':'Prioritisation';
    document.title=title.textContent+' · Tools';
    tip.textContent=units ?
      (offers?'':example)+'Choose work for one team. Set the available weeks and compare annual value, including prerequisites.' :
      rating ? example+'Rate each option from 1 to 10. A higher weight gives that criterion more influence.' :
      'Compare initiatives using scores and effort. Each mode keeps its own table.';
    action.textContent=units?'Set capacity ↓':rating?'Test the ranking ↓':'See ranking ↓';
    action.onclick=()=>{
      const el=units&&!$('uresults').hidden ? $('ucap') : $(units?'uresultcard':'resultcard');
      if(el.tagName!=='INPUT') el.tabIndex=-1;
      el.focus({preventScroll:true});
      el.scrollIntoView({block:units?'center':'start'});
    };
  }
  return {show,invalidate:()=>check.invalidate?.(),result:(mode,data,state)=>overview(scores,mode,data,state)};
}
