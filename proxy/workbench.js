import {list,esc,fact,title,button,small,field,warnings} from '../assets/workbench-ui.js';
import {MAX_FAILURE_THEORIES} from './parse.js';
import {project} from './project.js';
import {reviseHunt} from './revise.js';

function review(model,selected){
  const h=project(model,selected),r=h.selectedReceipt,t=h.target,p=h.reportedPattern;
  const index=h.failureTheories.findIndex(a=>a.id===h.selectedTheoryId);
  const monitor=t.mode==='monitor';
  const scope=monitor?'Measure to protect':'Measure under pressure';
  const story=monitor?'What might this measure miss?':'Could we hit the target and still lose?';
  const chooser=list(h.failureTheories,(a,i)=>button(a.id,'choose',i,i===index));
  const add=h.failureTheories.length<MAX_FAILURE_THEORIES?small('Add a failure theory','add'):'';
  const readings=p?`<section class="report"><div class="row"><h3>Reported pattern</h3>${small('Edit readings','pattern')}</div>
    <div class="pair">${fact(h.measurement.proxy||'Measure',p.proxyReading,'Missing reading')}${fact(p.outcome||'Outcome',p.outcomeReading,'Missing reading')}</div>
    <p>${[p.population,p.horizon,p.comparator&&'versus '+p.comparator,p.source].filter(Boolean).map(esc).join(' · ')}</p>
    <small>${!p.complete?'Incomplete comparison. ':r?.reportedPattern?'Matches this outcome. ':'Separate from this theory. '}These readings cannot tell us what caused the change.</small></section>`:small('Add reported readings','pattern');
  const answered=!!h.verdict?.line;
  return `<div class="row"><small>${title(h.title)}${h.date?' · '+esc(h.date):''}</small>${small(monitor?'Edit the measure':'Edit the target','target')}</div>
    ${answered?`<p class="ask">${story}</p><h2><slot name="answer"></slot></h2>`:`<h2>${story}</h2>`}
    <div class="split hunt">
      <div>
        <section class="action"><small>Proposed action</small><h3>${esc(t.action||'Describe the action under review.')}</h3></section>
        <div class="pair routes">
          <section><div class="row"><b>As intended</b>${small('Edit','intent')}</div>
          <p>${esc(h.intendedRoute.mechanism||'Describe why this should work.')}</p>
          ${fact('Desired outcome',t.outcome,'Choose an outcome')}</section>
          <section><div class="row"><b>How it could fail</b>${r?small('Edit','risk',index):''}</div>
          <p>${esc(r?.failureTheory||'What could go wrong even if the metric looks good?')}</p>
          ${r?fact('Outcome at risk',r.harmedOutcome,'Choose an outcome'):''}</section>
        </div>
        <div class="switches">${chooser}${add}</div>
        <div class="context">${readings}
        ${h.protectedOutcomes.length?fact('Also protect',h.protectedOutcomes.join(' · ')):''}
        ${small('Edit outcomes','outcomes')}
        ${h.tradeOff?`<section class="rule">${fact('Trade-off',h.tradeOff.description)}${fact('Decision rule',h.tradeOff.decisionRule,'Undecided')}${small('Edit trade-off','target')}</section>`:''}</div>
      </div>
      <aside>
        <small>${scope}</small><h3>${esc(h.measurement.proxy||'Choose a measure')}</h3>
        ${monitor?fact('Pressure to watch',t.optimisationPressure,'Missing pressure'):''}
        ${r?`<div class="rule"><small>Watch alongside it</small><h3 class="accent">${esc(r.guardrail||'Missing guardrail')}</h3>
          ${fact('What would weaken this concern?',r.weakenWith,'Missing test')}
          <details><summary>Why this is a concern</summary>
            ${fact('Basis',r.basis==='speculative-concern'?'Speculative concern':r.basis?'Reasoned mechanism':'Unspecified')}
            ${fact('Supporting observation',r.support)}</details></div>`:''}
        <div class="rule"><slot name="judgement"></slot></div>
        ${r?small('View selected receipt','receipt'):''}
      </aside>
    </div>`;
}


function watch(model,picks){
  const theories=model.failureTheories;
  const gauges=[...new Set(theories.map(t=>t.guardrail).filter(Boolean))];
  const selected=gauges.filter((_,i)=>picks.has(i));
  const missing=theories.filter(t=>!selected.includes(t.guardrail));
  const prompt=model.mode==='monitor'?'What might slip past the guardrail?':'Suppose the target looks good.';
  return `<div class="row"><small>${title(model.title)} · rehearsal</small>${picks.size?small('Start over','clear'):''}</div>
    <h2>${prompt}</h2>
    <p class="intro">Pick the measures you would bring to the review. See which failure theories still lack their paired check. Nothing here changes the test.</p>
    <div class="split"><div>
      <small>Already watching</small><h3>${esc(model.proxy||'Missing measure')}</h3>
      ${fact('Action',model.action)}${fact('Desired outcome',model.outcome)}
      <h4>What else would you watch?</h4>
      <div class="gauges">${list(gauges,(g,i)=>button(g,'gauge',i,picks.has(i)))||'Add a guardrail to a failure theory to try it here.'}</div>
      ${theories.length<MAX_FAILURE_THEORIES?small('Add a failure theory','add'):''}</div>
      <aside><small>Failure theories without their paired check</small><h3 class="number" role="status">${missing.length} of ${theories.length}</h3>
      ${list(theories,(t,i)=>`<section class="scenario">
        <p>${esc(t.mechanism||t.id)}</p>
        <b class="${selected.includes(t.guardrail)?'accent':''}">${selected.includes(t.guardrail)?'Paired check selected':t.guardrail?'Check missing':'No guardrail authored'}</b>
        ${small('Inspect '+t.id,'inspect',i)}</section>`)}
      <small>This matches only the pairings in your source. A paired check can still miss a problem. Test the mechanism and the quality of the measure separately.</small></aside>
    </div>`;
}

function editFields(m,kind,i){
  if(kind==='outcomes')return ['Outcomes',
    field('Desired outcome','outcome',m.outcome)+
    list(m.protectedOutcomes,(o,n)=>field('Protected outcome '+(n+1),'name'+n,o.name))+
    field('Add another protected outcome','extra')+
    '<p>Renaming an outcome updates linked theories and readings.</p>'];
  if(kind==='pattern'){
    const p=m.reportedPattern||{};
    return ['Reported readings',
      field(m.proxy||'Measure','proxyReading',p.proxyReading)+
      field('Outcome','outcome',p.outcome,['',m.outcome,...m.protectedOutcomes.map(o=>o.name)])+
      field('Outcome reading','outcomeReading',p.outcomeReading)+field('Population','population',p.population)+
      field('Time window','horizon',p.horizon)+field('Compared with','comparator',p.comparator)+field('Source','source',p.source)];
  }
  if(kind==='target')return ['Measure and action',
    field('Title','title',m.title)+field('Date','date',m.date)+
    field('Measure','proxy',m.proxy)+field('Action','action',m.action)+
    field('Use this measure to','mode',m.mode,['optimise','monitor'])+
    field('Pressure to monitor','optimisationPressure',m.optimisationPressure)+
    field('Trade-off','tradeOff',m.tradeOff)+field('Decision rule','decisionRule',m.decisionRule)];
  if(kind==='intent')return ['Intended route',field('How should the action help?','mechanism',m.intendedTheory?.mechanism)];
  const add=kind==='add',th=add?{}:m.failureTheories[i];
  return [add?'Add a failure theory':th.id,
    (add?field('Short name, e.g. poor-fit','id'):'')+
    field('How could the action backfire?','mechanism',th.mechanism)+
    field('Outcome at risk','harmedOutcome',th.harmedOutcome,['',m.outcome,...m.protectedOutcomes.map(x=>x.name)])+
    field('Paired guardrail','guardrail',th.guardrail)+
    field('Basis','basis',add?'speculative-concern':th.basis||'',['','speculative-concern','reasoned-mechanism'])+
    field('Supporting observation','support',th.support)+field('What would weaken this concern?','weakenWith',th.weakenWith)];
}

export function huntViews(app,stage,panel){
  const picks=new Set();
  // Keep the original controls in the stage for copy, keyboard editing and undo.
  for(const node of stage.querySelectorAll('#verdict,.author-verdict-wrap')){
    node.slot=node.id==='verdict'?'answer':'judgement';
    panel.append(node);
  }
  return {
    tabs:[['review','Pressure test'],['watch','Try guardrails'],['report','Report']],
    graphic:view=>view==='report',
    reset(){picks.clear()},
    render(view,m){
      const content=view==='watch'?watch(m,picks):view==='review'?review(m,app.selected()):'';
      return warnings(m.warnings)+content;
    },
    act(key,i,{go,edit}){
      const model=app.model();
      if(['target','intent','risk','add','outcomes','pattern'].includes(key)){
        return edit(editFields(model,key,i),(text,values)=>reviseHunt(text,key,i,values),
          values=>{if(key==='add')app.selectTheory(values.id.trim())});
      }
      if(key==='clear')picks.clear();
      if(key==='gauge')picks.has(i)?picks.delete(i):picks.add(i);
      if(key==='inspect'||key==='choose'){
        app.selectTheory(model.failureTheories[i].id);
        if(key==='inspect')go('review');
      }
      if(key==='receipt'){
        go('report');
        app.focusReceipt();
      }
    },
  };
}
