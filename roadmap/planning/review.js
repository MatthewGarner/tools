import {authoredSource,itemBy,changes,parse,review,postponements,month,dateLabel,applyWorld,counts,related} from './model.js';
import {toolbar,chapter} from './views.js';
import {reconcile} from './proposals.js';
import {btn,ib,icon,esc,select,option,smallTitle,plural,avatar} from './ui.js';
import {moveList,board,scenario,itemList,months,message} from './plan.js';

export const row=(key,title,subtitle,detail='',action='inspect')=>btn(action+':'+key,
  `<span><strong>${esc(title)}</strong><small>${esc(subtitle)}</small></span><span>${esc(detail)} ${icon('right',16)}</span>`,'record');
const blank=label=>`<p class="muted">${esc(label)}</p>`;
export const heading=(title,action='')=>`<div class="split panelTitle"><h2>${esc(title)}</h2>${action}</div>`;
const names=authors=>authors.map(esc).join(' + ');
export function proposalsPage(s,m){
  const incoming=s.proposals;
  const {agreed,compatible,conflicts,bundles,limited}=reconcile(m,incoming,s.p.pins);
  const label=k=>esc(itemBy(m,k)?.title);
  const vote=(key,h,authors)=>`<div class="fact"><strong>${label(key)} · ${esc(month(m,h))}</strong><small>${esc(authors)}</small></div>`;
  return `<div class="workbench secondary">
    <section class="paper panel">
      ${heading('Proposals',`<div class="flow">${btn('import','Import link','outline')}${btn('proposal',icon('plus')+' New proposal','solid')}</div>`)}
      ${s.rebased?message('The plan has changed. These requests have been checked again against the current revision.',true):''}
      ${incoming.length?`<div class="people">${incoming.map((p,n)=>`<article>
        <div class="flow">${avatar(p.author)}<strong>${esc(p.author)}</strong></div>
        <p>${esc(p.note||'No note')}</p>${moveList(m,p.targets)}
        <div class="flow">${btn('proposal:'+n,'Edit','link')}${btn('send:'+n,'Copy link','link')}${ib('delete:'+n,'x','Remove '+p.author)}</div>
      </article>`).join('')}</div>`:blank('Invite someone with Share, or add the first proposal here.')}
      ${smallTitle('Can these requests coexist?')}
      ${limited?message('The search reached its limit. This list may be incomplete.',true):''}
      ${bundles.map((b,j)=>`<section class="bundle"><div><strong>${names(b.authors)}</strong>
        <small>${Object.entries(b.targets).map(([k,h])=>label(k)+' · '+esc(month(m,h))).join(' &nbsp; / &nbsp; ')}</small></div>
        ${btn('bundle:'+j,'Review '+icon('arrow'),'outline')}</section>`).join('')||blank('No compatible group found. Review individual requests or protections.')}
      <p class="muted">Each group keeps all of its authors’ requests. Unspecified work can move. A missing vote counts as no opinion.</p>
    </section>
    <aside class="paper panel">
      ${smallTitle('Differences')}<h2>${plural(conflicts.length,'date conflict')}</h2>
      ${conflicts.map(c=>`<h3>${label(c.key)}</h3>${c.choices.map(a=>row(c.key+':'+a.h,month(m,a.h),a.authors.join(', '),'Try','try')).join('')}`).join('')||blank('No item has two different requested dates. Capacity may still constrain the plan.')}
      ${smallTitle('Everyone agrees')}${Object.entries(agreed).map(([k,h])=>vote(k,h,'All '+incoming.length+' authors')).join('')||blank('No shared requests.')}
      ${smallTitle('Unopposed requests')}${compatible.map(x=>vote(x.key,x.h,x.authors.join(', '))).join('')||blank('No other requests.')}
    </aside></div>`;
}

export function historyPage(s,m,baselines=[]){
  const h=s.history,old=h[s.baseline],list=changes(parse(old.text),m);
  const byKind=k=>list.filter(x=>x.kind===k).length;
  const repeated=postponements(h);
  const slips=m.items.filter(i=>repeated.get(i.key)>1);
  const shipped=m.items.filter(i=>i.status==='done').length;
  return `<div class="workbench secondary">
    <section class="paper panel">
      ${heading('Commitment history',btn('snapshot',icon('plus')+' Snapshot','outline'))}
      ${select('baseline','Compare current plan with',h.map((v,n)=>option(n,dateLabel(v.at)+' · '+v.reason.slice(0,60),s.baseline)).join(''))}
      <div class="summary">${[['Moved',byKind('Moved')],['Added',byKind('Added')],['Removed',byKind('Removed')],['Delivered',byKind('Delivered')]].map(([k,n])=>`<div><b>${n}</b><small>${k}</small></div>`).join('')}</div>
      ${list.map(({i,kind,what})=>row(i.key,i.title,what,kind,'trail')).join('')||blank('No item changes since this snapshot.')}
      <p class="muted">${shipped} of ${m.items.length} current initiatives marked done. Select an initiative to see its history across every snapshot.</p>
      ${slips.length?smallTitle('Repeated delays')+slips.map(i=>row(i.key,i.title,'Moved later '+repeated.get(i.key)+' times across the saved plans','View history','trail')).join(''):''}
      ${btn('report','Download review '+icon('download'),'outline')}
      ${baselines.length?`<hr>${select('savedBaseline','Compare in the roadmap',option('','Choose a saved baseline…','')+baselines.map((name,i)=>option(i,name,'')).join(''))}`:''}
    </section>
    <aside class="paper panel">${smallTitle('Decision log')}
      ${h.map((v,j)=>`<button class="logEntry" data-do="compare:${j}" aria-pressed="${s.baseline===j}"><small>${dateLabel(v.at)} · Revision ${j+1}</small>${esc(v.reason)}</button>`).reverse().join('')}
      ${h.length>1?btn('dropSnapshot','Delete selected snapshot','link'):''}
      <p class="muted">History stays in this browser. A shared copy starts its own history.</p>
    </aside></div>`;
}

export function insights(s,m){
  const {decisions,always,gaps,expired,worlds}=review(m,s.p.facts);
  return `<div class="workbench secondary">
    <section class="paper panel">
      ${heading('Decisions by date',btn('mode:back',icon('flag')+' Plan backwards','solid'))}
      <p>Each date allows the recorded preparation time before the first day of work. Select a row to review the assumption.</p>
      ${decisions.map(({i,date,late})=>row(i.key,i.title,s.p.facts[i.key].lead+' days before '+m.horizons[i.h],(late?'Past due · ':'')+dateLabel(date),'facts')).join('')||blank('Record a lead time on work in a dated horizon to see its decision deadline.')}
      ${heading('Work that survives every outcome')}
      ${worlds.length?`<p>${always.length} of ${m.items.length} initiatives remain in scope across ${plural(worlds.length,'combination')} of unresolved bet outcomes. This measures scope. The value of the work still needs your judgement.</p>
      <div class="flow">${always.map(i=>btn('inspect:'+i.key,esc(i.title),'outline')).join('')}</div>`:blank('More than six open bets. Explore individual outcomes in Present instead.')}
    </section>
    <aside class="paper panel">${smallTitle('Assumptions to revisit')}<h2>${plural(expired.length,'review')} due</h2>
      ${expired.map(({i,date})=>row(i.key,i.title,s.p.facts[i.key].evidence||'Review due',dateLabel(date),'facts')).join('')||blank('No reviews due.')}
      ${smallTitle('Missing information')}${gaps.map(({i,missing})=>row(i.key,i.title,'Missing '+missing.join(', '),'','facts')).join('')||blank('Every initiative has an owner, purpose, evidence and lead time.')}
      ${btn('mode:minimum','Find the smallest plan '+icon('arrow'),'solid wide')}
    </aside></div>`;
}

export function report(s,m){
  const changesSince=changes(parse(s.history[s.baseline].text),m);
  const {decisions,gaps,expired}=review(m,s.p.facts);
  return ['# '+(m.title||'Roadmap'),m.headline,'','## Decisions',
    ...s.history.map(v=>'- '+v.at+' · '+v.reason),'','## Changes since revision '+(s.baseline+1),
    ...changesSince.map(({i,kind,what})=>'- '+kind+' · '+i.title+' · '+what),
    '','## Decisions needed',...decisions.map(({i,date})=>'- '+date+' · '+i.title),
    ...gaps.map(({i,missing})=>'- '+i.title+' needs '+missing.join(', ')),...expired.map(({i,date})=>'- '+i.title+' review due '+date),
    '','## Current Roadmap source','',authoredSource(s.p)].join('\n');
}

export function present(s,m){
  const slides=['Plan','If work slips','Bet outcomes','Changes','Decisions'];
  const i=itemBy(m,s.key)||m.items[0];
  const scene=s.slide;
  let focus=m,aside='',highlight=[],r={moves:{},counts:counts(m),remove:[]};
  const picker=select('focus','Focus on',itemList(m,i.key));
  if(scene===1){
    r=scenario({...s,mode:'move',h:s.slip,choice:-1},m);
    const downstream=related(m,[i.key],true).filter(j=>j!==i);
    highlight=downstream.map(j=>j.key);
    aside=picker+select('slip','Proposed start',months(m,s.slip))+`<h2>${downstream.length} downstream</h2>
    <p>${downstream.map(j=>esc(j.title)).join(', ')||'No work depends on this item.'}</p>`+
    (r.raw.problems.length?message(esc(r.raw.problems.join(' ')),true):message('Fits the plan.'))+
    btn('try:'+i.key+':'+s.slip,'Review in plan','outline');
    r={moves:r.targets,counts:r.raw.counts,remove:[]};
  }
  if(scene===2){
    const open=Object.keys(m.bets).filter(k=>!m.bets[k].outcome);
    focus=applyWorld(m,s.world);
    r.counts=counts(focus);
    aside='<h2>What if a bet fails?</h2>'+open.map((k,n)=>select('world'+n,m.items[m.bets[k].itemIndex].title,
      [['','Open'],['won','Won'],['lost','Lost']].map(([a,b])=>option(a,b,s.world[k]||'')).join(''))).join('')+
      (open.length?'<p>Faded work falls out of this scenario. Written outcomes and completed work stay in place.</p>':blank('No open bets.'));
  }
  if(scene===3){
    const old=parse(s.history[s.baseline].text),diff=changes(old,m);
    aside='<h2>What changed?</h2>'+select('baseline','Since',s.history.map((v,j)=>option(j,dateLabel(v.at)+' · '+v.reason,s.baseline)).join(''))+
      (diff.map(({i,kind,what})=>`<div class="fact">${esc(i.title)}<small>${kind} · ${esc(what)}</small></div>`).join('')||blank('No changes.'));
    highlight=diff.map(d=>d.i.key);
    r.origins=Object.fromEntries(m.items.flatMap(j=>{
      const earlier=itemBy(old,j.key);
      const h=earlier?m.horizons.indexOf(old.horizons[earlier.h]):-1;
      return h<0?[]:[[j.key,h]];
    }));
  }
  if(scene===4){
    const {decisions,expired}=review(m,s.p.facts);
    aside='<h2>Decisions needed</h2>'+btn('meetingChange','Explore a change '+icon('arrow'),'solid wide')+expired.map(({i})=>row(i.key,i.title,'Assumption due for review','','facts')).join('')+
      decisions.map(({i,date})=>row(i.key,i.title,dateLabel(date),'','facts')).join('')+btn('report','Download record','outline');
    highlight=expired.map(({i})=>i.key);
  }
  return `<div class="meeting">
    <div class="split meetingHead"><strong>${esc(m.title||"Roadmap")}</strong>${btn("exit","Exit "+icon("close"),"outline")}</div>
    <div class="flow slideTabs">${slides.map((v,j)=>btn('slide:'+j,v,'',`aria-pressed="${j===scene}"`)).join('')}</div>
    ${scene===0?toolbar(s,m)+chapter(s,m)+`<div class="paper talking"><div>${picker}</div><div><h3>${esc(i.title)}</h3><p>${esc(s.p.facts[i.key].why||i.note)}</p></div><p class="muted">${esc(s.p.facts[i.key].evidence)}</p></div>`:`<div class="workbench"><section class="paper calendar">${board({...s,mode:scene===1?'move':'bundle',highlight,base:false},focus,r)}</section>
    <aside class="paper panel">${aside}</aside></div>`}
    <div class="split"><div class="flow">${btn('slide:'+Math.max(0,scene-1),icon('back')+' Previous','outline',scene?'':'disabled')} ${scene+1} / 5
    ${btn('slide:'+Math.min(4,scene+1),'Next '+icon('arrow'),'solid',scene===4?'disabled':'')}</div>${scene?btn('export','Export current plan','outline'):''}</div>
  </div>`;
}
