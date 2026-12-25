import {list,esc,fact,title,button,small,field,warnings} from '../assets/workbench-ui.js';
import {needsRepair,rehearse,solve} from './explore.js';
import {verdict} from './verdict.js';
import {STATUSES} from './parse.js';
import {newDecision,planSettings,reviseItem,reviseDecision,recordAnswer} from './edit-targets.js';

const label=d=>d.question||d.name;
const names={'in-plan':'In plan','waiting':'Waiting','limbo':'Following assumption','set-aside':'Set aside','not-needed':'Not needed'};
function state(item){
  if(needsRepair(item))return 'Repair condition';
  if(item.status==='done')return 'Completed';
  return names[item.itemState]||item.itemState;
}
const task=(item)=>`<div class="task"><b>${esc(item.title)}</b>
  <small>${[item.lane,item.status&&item.status!=='done'?item.status:'',item.condition?.original].filter(Boolean).map(esc).join(' · ')}</small></div>`;
const heading=(p,question,sub,active)=>`<div class="row"><small>${title(p.title)} · ${esc(p.today)}</small>
  <div class="links">${active?small('Clear rehearsal','clear'):''}${small('Edit plan','settings')}${small('Add question','addDecision')}${small('Add work','addItem')}</div></div><h2>${question}</h2><p class="intro">${sub}</p>`;

function question(d,i,answers,baseline){
  const actual=d.answer?.direction,open=d.availability==='active'&&!d.cycle;
  const status=d.cycle?'Repair dependency':!open?d.availability==='moot'?'Does not apply':'Not open yet':
    actual?'Recorded '+actual:answers.has(d.key)?'Trying '+answers.get(d.key):d.assumption?.inForce?'Assumed '+d.assumption.direction:'Unanswered';
  return `<section class="question"><small>${esc(d.name)} · ${esc(status)}${d.overdue?' · overdue':''}</small>
    <b>${esc(label(d))}</b>
    ${!actual&&open?`<div class="switches">${list(['','yes','no'],(v,k)=>button(k===0?'As planned':k===1?'Try yes':'Try no','try'+k,i,(answers.get(d.key)||'')===v))}</div>`:''}
    <details><summary>${actual?'Recorded evidence':'Evidence and ownership'}</summary>
      ${fact('Owner',d.owner)}${fact('Answer by',d.answerBy)}${fact('When',d.when?.source)}
      ${fact('Signal',d.signal)}${fact('Latest reading',d.reading,'No reading yet')}
      ${fact('How to learn',d.learn)}${fact('Enough to decide',d.enough)}
      ${actual?fact('Recorded answer',d.answer.raw||actual):''}
      ${d.assumption?fact('Planning assumption',d.assumption.raw||d.assumption.direction):''}
      <div class="links">${small('Edit question','decision',i)}${small('Open in source','line',d.srcLine)}</div></details>
    <div class="links">
      ${baseline.availability==='active'&&!baseline.cycle?small(actual?'Edit answer':'Record answer','record',i):''}
      ${small(actual?'Learning & close-out':'Learning','learn',i)}
    </div></section>`;
}
function ripple(p,result,answers,focus){
  const delta=result.items.filter((item,i)=>state(item)!==state(p.items[i])).length;
  const periods=new Map();
  result.items.forEach((item,i)=>{
    if(!periods.has(item.period))periods.set(item.period,[]);
    const prior=state(p.items[i]),now=state(item);
    periods.get(item.period).push(`<div class="work ${now===prior?'':'changed'}">${task(item)}
      <div class="status">${now===prior?'':`<small>Was ${esc(prior.toLowerCase())}</small>`}${esc(now)}</div>
      ${small('Edit','item',i)}</div>`);
  });
  const ledger=Array.from(periods,([period,entries])=>`<section><h4>${esc(period)}</h4>${entries.join('')}</section>`).join('');
  const decisions=result.decisions.map((d,i)=>({d,i})).sort((a,b)=>Number(!!a.d.answer)-Number(!!b.d.answer));
  const chosen=decisions.find(({d})=>d.key===focus)||decisions[0];
  const picker=chosen?`<div class="picker"><label>Question
    <select aria-label="Question">${list(decisions,({d,i})=>`<option value="${i}" ${d===chosen.d?'selected':''}>${esc(d.name)}</option>`)}</select></label>
    ${question(chosen.d,chosen.i,answers,p.decisions[chosen.i])}</div>`:'';
  return heading(p,answers.size?`${delta} ${delta===1?'item changes':'items change'} in this rehearsal.`:esc(verdict(p)?.line||'What changes if the answer is yes?'),
      answers.size?'These answers are temporary. Shared links and exports keep the authored plan.':
        'Try yes or no beside a question to see what changes. Nothing is recorded.',answers.size)+
    `<div class="split ripple">${picker}<div>${ledger||'Add work in the source to explore a plan.'}</div>
    <aside><h3>Questions</h3>${list(decisions,({d,i})=>question(d,i,answers,p.decisions[i]))||'No questions yet.'}
</aside></div>`;
}

function backwards(p,requests,solution,deliveryIssue){
  const {fits,total,repairs,error}=solution;
  if(error)return heading(p,'Work backwards',esc(error),false)+small('Edit source','source');
  const controls=list(p.items,(item,i)=>{
    const locked=item.status==='done'||!item.condition;
    return `<div class="work">${task(item)}${locked?`<small>${state(item)}</small>`:
      `<div class="switches" role="group" aria-label="${esc(item.title)}">${list(['','keep','avoid'],(v,k)=>button(['Either','Keep','Avoid'][k],'want'+k,i,v===(requests.get(i)||'')))}</div>`}</div>`;
  });
  const scenarios=fits.flatMap(plan=>plan.assignments);
  const matches=list(scenarios,(a,i)=>{
    const issue=deliveryIssue(a.answers);
    return `<div class="scenario"><p>${a.contextLabels.map(esc).join(' · ')||'No open questions'}</p>
      ${button('Try this combination','play',i)}
      ${issue?`<small>Roadmap unavailable. ${esc(issue)}</small>`:small('Review for Roadmap','prepare',i)}</div>`;
  });
  const fixes=list(repairs,(set,i)=>button('Relax '+set.map(idx=>p.items[idx].title).join(' + '),'release',i));
  return heading(p,'What would have to be true?','Choose the work you want to keep or avoid. Each match is a possible plan, with no probability attached.',requests.size)+
    `<div class="split reverse"><div class="tally">${button(`${fits.length} of ${total} plans fit · ${fits.length?'See plans':'Resolve conflict'}`,'tally')}</div><div>${controls||'Add work in the source.'}</div><aside>
      <small>Compatible plans</small><h3 class="number" role="status">${fits.length} of ${total}</h3>
      ${fits.length?`<p>${scenarios.length} ${scenarios.length===1?'combination':'combinations'} of answers. Recorded decisions stay fixed.</p>
        <div class="possibilities">${matches}</div>`:
        `<p>No plan fits. Release at least ${repairs[0].length} ${repairs[0].length===1?'request':'requests'} to find a match.</p>
        <div class="fixes">${fixes}</div>`}</aside></div>`;
}

function questionForm(d={}){
  return [d.name?'Edit '+d.name:'Add question',
    (d.name?'':field('Short name for conditions, e.g. pilot','name'))+
    field('Question','question',d.question)+field('Owner','owner',d.owner)+
    field('Signal','signal',d.signal)+field('Answer by (YYYY-MM-DD)','answer-by',d.answerBy)+
    field('Open when','when',d.when?.source)+
    field('Planning assumption (yes or no and YYYY-MM-DD)','assume',d.assumption?.raw)+
    field('Latest reading','reading',d.reading)+
    field('How to learn','learn',d.learn)+field('Enough to decide','enough',d.enough)+
    '<p>Editing evidence leaves any recorded answer unchanged.</p>'];
}

function workForm(model,item){
  const periods=model.periods.map(p=>p.name);
  const names=model.decisions.map(d=>d.name);
  return [item?'Edit work':'Add work',
    (item?'':field('Period (existing or new)','period',periods[0]||'NOW')+
      (periods.length?`<small>${periods.map(esc).join(' · ')}</small>`:''))+
    field('Lane','lane',item?.lane)+field('Work item','title',item?.title)+
    field('Status','status',item?.status,['',...STATUSES])+
    field('Condition, e.g. if '+(names[0]||'pilot'),'condition',item?.condition?.original)+
    (names.length?`<small>Use ${names.map(esc).join(', ')}. Leave blank for unconditional work.</small>`:'')+
    field('Note','note',item?.note)+field('Link','url',item?.url)+
    (item?small('Edit in source','raw'):'')];
}

function answerForm(d,today){
  const a=d.answer||{};
  return [label(d),'<p>This changes the authored plan. Rehearsal choices stay separate.</p>'+
    field('Answer','direction',a.direction,['','yes','no'])+
    field('Date (YYYY-MM-DD)','date',a.date||today)+
    field('Target','target',a.target)+field('Actual','actual',a.actual)+
    field('Evidence or reference','receipt',a.receipt),a.direction?'Update answer':'Record answer'];
}

export function planViews(app){
  let choices=new Map(),requests=new Map(),solution,focus;
  const figures=view=>['figures','learning'].includes(view);
  return {
    tabs:[['what','What if'],['reverse','Work backwards'],['learning','Learning'],['figures','Figures'],['delivery','Roadmap']],
    graphic:figures,
    reset(){choices.clear();requests.clear()},
    enter:app.enter,
    // Changing the published figure doesn't change what the user is trying.
    content:text=>text.replace(/^style\s*:.*\n?/gmi,''),
    render(view,m){
      const p=app.projected();
      let content='';
      if(view==='what'){
        const {result,active}=rehearse(m,app.today,choices);
        choices=active;
        content=ripple(p,result,choices,focus);
      }else if(view==='reverse'){
        solution=solve(p,requests);
        content=backwards(p,requests,solution,app.deliveryIssue);
      }
      return warnings(p.warnings)+content;
    },
    pick(i){focus=app.model().decisions[i]?.key},
    act(key,i,{go,edit,body}){
      if(key==='settings'){
        const m=app.model();
        return edit(['Plan settings',field('Title','title',m.title)+
          field('Evaluate as of (YYYY-MM-DD, blank for today)','today',m.today)+
          field('Report date (YYYY-MM-DD, off or blank)','date',m.dateStr)+
          field('Verdict (blank for automatic, off to hide)','verdict',m.verdict)],planSettings);
      }
      if(key==='addDecision')return edit(questionForm(),newDecision);
      if(key==='item'||key==='addItem'){
        const m=app.model(),item=key==='item'?m.items[i]:null;
        return edit(workForm(m,item),(text,fields)=>reviseItem(text,item,fields),null,item?.srcLine);
      }
      if(key==='decision'){
        const d=app.model().decisions[i];
        return edit(questionForm(d),(text,fields)=>reviseDecision(text,d,fields));
      }
      if(key==='record'){
        const d=app.projected().decisions[i];
        return edit(answerForm(d,app.today),(text,fields)=>recordAnswer(text,d,fields));
      }
      if(key==='learn')return go('learning',app.model().decisions[i]);
      if(key==='clear'){choices.clear();requests.clear()}
      if(key==='tally')return body.querySelector('aside').scrollIntoView({block:'start'});
      if(key.startsWith('try')){
        const name=app.model().decisions[i].key;
        if(key==='try0')choices.delete(name);
        else choices.set(name,key==='try1'?'yes':'no');
      }
      if(key.startsWith('want')){
        if(key==='want0')requests.delete(i);
        else requests.set(i,key==='want1'?'keep':'avoid');
      }
      if(key==='release')for(const idx of solution.repairs[i])requests.delete(idx);
      if(key==='play'||key==='prepare'){
        const option=solution.fits.flatMap(p=>p.assignments)[i];
        if(key==='prepare')return go('delivery',option.answers);
        choices=new Map(Object.entries(option.answers));
        return go('what');
      }
    },
  };
}
