import {esc,option,select,btn,ib,icon,smallTitle} from './ui.js';
import {moveList,months} from './plan.js';
import {authoredSource,itemBy,parse,frozen,dateLabel,changes,review,revise,period} from './model.js';

import {settingsForm,audiences,initiative,field} from './forms.js';
import {STARTER} from '../starter.js';
const notes=(label,name,value='',attrs='')=>`<label class="field"><span>${label}</span><textarea rows="3" name="${name}" maxlength="500" ${attrs}>${esc(value)}</textarea></label>`;

export function dialog(title,body,submit,act){
  return `<form data-form="${act||''}">
    <div class="split modalTop"><h2 id="modal-title">${esc(title)}</h2>${ib('close','close','Close')}</div>
    ${body}<p class="error" role="alert"></p>
    ${submit?`<div class="flow modalBottom">${btn('close','Cancel','outline')}<button class="solid" type="submit">${submit}</button></div>`:''}</form>`;
}

export function formFor(type,arg,s,m,r,fromLink){
  const i=itemBy(m,arg);
  switch(type){
    case 'custom':return dialog('Customise roadmap',settingsForm(s,m),'Apply settings','custom');
    case 'audience':return dialog('Audience views',audiences(s,m),s.present?'':'Save view','audience');
    case 'newPlan':case 'source':{
      const fresh=type==='newPlan';
      return dialog(fresh?'Start your own':'Edit source',`<p>${fresh?'Use this outline or paste a roadmap. This starts a new history. You can undo the switch.':'Preview updates as you type. Apply saves one undoable revision.'}</p>
      <div class="sourceTabs toggle"><button type="button" aria-pressed="true" data-pane="write">Edit</button><button type="button" aria-pressed="false" data-pane="look">Preview</button></div>
      <div class="split srcActions"><div class="flow"><button type="button" class="outline" data-source-mode hidden>Plain text</button>
      <button type="button" data-local-undo>Undo</button>${btn('convert','Convert Markdown','outline')}</div>
      <small class="srcCount"></small></div>
      <div class="sourceStage"><div>
      <div class="editorBox" aria-label="Roadmap source editor"></div>
      <textarea class="source"  name="text" spellcheck="false" aria-label="Roadmap source" required>${esc(fresh?STARTER:authoredSource(s.p))}</textarea>
      </div><div class="srcPreview" aria-label="Live preview"></div></div>
      <div class="srcWarnings" role="status"></div>
      <small id="conversion"></small><details><summary>Source guide</summary>
        <p>Use a heading for each occupied horizon. Add a workstream before the title, then tags, a duration, commentary and a link.</p>
        <pre>horizons: quarterly from Q1 2027 x4, Later
wip: 5
Q1 2027
Core: Trial [key: T] [owner: Ali] [bet: trial] x2
Q3 2027
Core: Scale [needs: T] [if trial] -- Expand access
Later
Core: Alternative [unless trial]</pre>
        <p>Use [doing], [done], [risk], [blocked] or [fixed: 2027-01-31]. Add a link after the note with → written as -&gt;. Editing the source can change protected work.</p>
      </details>`,fresh?'Start plan':'Apply source',type);
    }
    case 'add':return dialog('Add initiative',field('Initiative','title','','required maxlength="60"')+
      `<div class="fields">${field('Workstream','lane',m.items[0].lane,'maxlength="35"')}${field('Key','key','','placeholder="Optional" maxlength="32"')}</div>`+
      select('start','Start horizon',months(m,m.horizons.length-1))+field('Owner','owner','','maxlength="45"')+
      '<small>Select an initiative to edit its status, duration and dependencies.</small>','Add to plan','add');
    case 'facts':{
      const f=s.p.facts[arg];
      return dialog(i.title,initiative(i,m,s.p)+
        notes('Why this matters','why',f.why)+notes('Evidence or assumption','evidence',f.evidence)+
        `<div class="fields">${field('Review by','review',f.review,'type="date"')}${field('Decision lead (days)','lead',f.lead,'type="number" min="0" max="365"')}</div>
        <small>Lead time counts back from the first day of a dated column. Zero means unspecified.</small>
        <div class="flow">${btn('inspect:'+arg,'Open in planner','link')}${btn('trail:'+arg,'Item history','link')}</div>`,'Save details','facts:'+arg);
    }
    case 'protect':return dialog('Protect work',`<p>Pin work to its current horizon. Fixed dates, completed work and work in progress stay protected.</p>
      ${m.items.map(j=>`<label class="tick"><input name="pin" type="checkbox" value="${j.key}" ${frozen(j)?'disabled checked':s.p.pins.includes(j.key)?'checked':''}>${esc(j.title)}<small>${esc(m.horizons[j.h])}</small></label>`).join('')}`,'Save protections','protect');
    case 'accept':{
      const count=Object.keys(r.moves).length+r.remove.length;
      const suggested=s.mode==='bundle'?'Combine requests from '+s.authors.join(' and '):s.mode==='minimum'?'Keep only the work needed for the chosen deliveries':s.mode==='remove'?'Remove '+r.i.title+' and dependent work':r.i.title+' to '+m.horizons[r.moves[r.i.key]??r.i.h];
      const shifts=Object.entries(r.moves).map(([k,h])=>h-itemBy(m,k).h);
      const delayed=shifts.filter(n=>n>0);
      const after=parse(revise(s.p.text,r));
      const deadlines=review(after,s.p.facts).decisions.filter(({i,date,late})=>late&&r.moves[i.key]<itemBy(m,i.key).h);
      const cost=delayed.length?'<p>'+delayed.length+' moved later. Longest delay is '+Math.max(...delayed)+' '+period(m)+(Math.max(...delayed)===1?'':'s')+'.</p>':'';
      const alerts=deadlines.map(({i,date})=>`<p class="callout bad">${icon('clock')} ${esc(i.title)} needed a decision by ${dateLabel(date)} for the stated lead time. Confirm this before committing.</p>`).join('');
      return dialog('Review changes',`<p>${count} ${count===1?'initiative changes':'initiatives change'} in one undoable revision.</p>
        ${moveList(m,r.moves,r.remove)}${cost}${alerts}${notes('Decision and reason','reason',suggested,'required')}
        <small>This updates the plan, adds a snapshot and checks existing proposals again.</small>`,'Apply to plan','accept');
    }
    case 'trail':{
      let previous;
      const lines=[];
      for(const v of s.history){
        const now=parse(v.text),j=itemBy(now,arg),before=previous&&itemBy(previous,arg);
        if(j||before){
          const change=previous&&changes(previous,now).find(a=>a.i.key===arg);
          lines.push(`<article class="fact"><small>${dateLabel(v.at)} · ${esc(arg)}</small><strong>${esc(j?.title||before.title)} · ${esc(j?now.horizons[j.h]:'Removed')}</strong>
          ${j?esc(j.owner||'No owner'):''}${change?' · '+esc(change.what):''}<p>${esc(v.reason)}</p></article>`);
        }
        previous=now;
      }
      return dialog('Initiative history',lines.reverse().join('')+(i?btn('inspect:'+arg,'See in plan','solid'):''));
    }
    case 'proposal':{
      const p=s.proposals[arg];
      return dialog(p?'Edit proposal':'New proposal',
        field('Your name','author',p?.author,'required maxlength="50"')+notes('What matters to you?','note',p?.note)+
        '<p>Choose only the dates you want to request or protect. Leave the rest open.</p>'+
        m.items.map(j=>select('t_'+j.key,j.title,option('','No request',p?.targets[j.key]??'')+months(m,p?.targets[j.key]),'vote')).join(''),
        'Save proposal','proposal:'+(arg??''));
    }
    case 'openPlan':return dialog('Open a shared copy','<p>Paste a Roadmap link to open an independent copy. Share your changes before closing.</p>'+notes('Plan link or code','url','','required'),'Open plan','openPlan').replace('maxlength="500"','maxlength="32000"');
    case 'import':return dialog('Import proposal',notes('Paste a proposal link from this version of the plan','url','','required'),'Import','import').replace('maxlength="500"','maxlength="32000"');
    case 'snapshot':return dialog('Take a snapshot',notes('What should we remember?','reason','','required'),'Save snapshot','snapshot');
    case 'file':return dialog('Plan options',`<div class="mobileOnly">${btn('undo','Undo','outline')}${btn('redo','Redo','outline')}${btn('theme','Theme','outline')}</div><div class="menu">
      ${fromLink?btn('returnLocal',icon('back')+' Return to local plan'):''}
      ${btn('native:work',icon('book')+' Your work')}
      ${fromLink?'':btn('native:save',icon('copy')+' Save Roadmap copy')+btn('native:template',icon('plus')+' Save Roadmap template')}
      ${btn('library',icon('history')+' Planning archives')}
      ${btn('newPlan',icon('plus')+' Start your own')}${btn('openPlan',icon('share')+' Open shared plan')}
      ${btn('custom',icon('tune')+' Customise roadmap')}${btn('audience',icon('users')+' Audience views')}
      ${btn('source',icon('code')+' Edit source')}${btn('saveSource',icon('download')+' Download Roadmap source')}${btn('protect',icon('pin')+' Protect work')}${btn('snapshot',icon('history')+' Take a snapshot')}
      ${btn('export',icon('present')+' Export slide deck')}${btn('report',icon('download')+' Download decision record')}${btn('backup',icon('download')+' Download backup')}
      ${btn('restore',icon('book')+' Restore backup')}</div>
      <p>${fromLink?'You’re editing a separate copy. Share before leaving to keep changes.':'Roadmap copies and templates contain the source. Use Planning archives or Download backup to keep private notes, views, proposals and history.'}</p>
      <details><summary>Planning assumptions</summary><p>The limit counts concurrent initiatives, including each horizon of a span and both sides of an open bet. Work can start in the same horizon as its prerequisites. A fixed date or work in progress locks that horizon.</p><p>The search compares the number of other moves, the longest delay and the total shift. It shows up to three alternatives within a search budget of up to 10,000 schedules. It does not estimate effort or guarantee delivery. The smallest plan keeps the dependencies of the deliveries you select.</p></details>`);
  }
}
