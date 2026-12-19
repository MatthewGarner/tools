// Studio-only controls. Reader exports never import this module or the editor.
import {action as b,evidence,fact,picker} from './path-reader.js';
import {esc,name,number} from './ripple.js';
import {views,renderFigure,setting} from './library.js';
import {planViews} from '../paths/workbench.js';
import {field} from '../assets/workbench-ui.js';
import {parse} from '../paths/parse.js';
import {clearAnswer,applyOps,setCloseOutField,reviseDecision} from '../paths/edit-targets.js';
import {learningAgendaProjection} from '../paths/learning-agenda.js';
import {projectLearningCloseOut,CLOSE_OUT_FIELDS,CLOSE_OUT_FIELD_PROPERTIES,BASIS_KINDS,CARRY_FORWARD_KINDS} from '../paths/learning-closeout.js';
import {renderLearningAgendaReceipt} from '../paths/render-learning-agenda.js';
import {renderLearningCloseOut} from '../paths/render-learning-closeout.js';
import {inspectRoadmapProjection,roadmapProjectionChoices,deliveryAssignment,buildRoadmapProjection,projectionAcceptance} from '../paths/handoff-roadmap.js';
import {chartColors} from '../assets/accent.js';

const decisionActions=(d,i)=>b('decision:'+i,'Edit question')+
 (d.availability==='active'&&!d.cycle?b('record:'+i,d.answer?'Edit answer':'Record answer'):'')+
 (d.answer?b('unrecord:'+i,'Remove answer'):'')+b('line:'+d.srcLine,'Show in source');
const receiptLabels={'basis-kind':'Basis','carry-forward':'Carry forward','decision-use':'How this informed the decision',claim:'Claim',scope:'Scope','review-by':'Review by · YYYY-MM-DD','reconsider-if':'Reconsider if','next-check':'Next check'};
function learning(r){
 const d=r.p.decisions[r.index];
 if(!d)return `<div class="p-copy">Add a question to begin. ${b('addDecision','+ Question')}</div>`;
 const a=learningAgendaProjection(r.m,r.p).entries.find(t=>t.key===d.key);
 const receipt=projectLearningCloseOut(d,r.p.today);
 const history=receipt?.events.map(e=>`<details><summary>${esc(e.kind+' · '+e.effect)}</summary>
 <dl class="p-facts">${['priorClaim','priorScope','newObservation','newScope','relation','reviewedOn','reason','retiredOn'].map(key=>fact(key,e[key])).join('')}</dl></details>`).join('');
 return `<div class="p-tools">${picker({...r,result:r.p,active:new Map()})}${b('addDecision','+ Question')}</div>
 <div class="p-copy">
 <small>${esc(a.currentState.sentence)}</small><h3>${esc(name(d))}</h3>
 <p>${esc(a.nextAction)}</p>${evidence(d)}
 <div class="p-links">${decisionActions(d,r.index)}</div>
 <h4>Learning & close-out</h4>
 ${receipt?`<p>${esc([receipt.record,receipt.carryForward,receipt.currency].join(' · '))}</p>
 <dl class="p-facts">${CLOSE_OUT_FIELDS.map(k=>fact(receiptLabels[k],d.closeOut[CLOSE_OUT_FIELD_PROPERTIES[k]])).join('')}</dl>
 ${history}${receipt.warnings.map(w=>'<p>'+esc(w.message)+'</p>').join('')}`:
 '<p>Capture what you learned, where it applies and what would change your mind.</p>'}
 ${d.answer||d.reading||receipt?b('closeout:'+r.index,receipt?'Edit close-out':'Add close-out'):'<p>Add a reading or record an answer first.</p>'}
 <h4>Export this question</h4>
 <div class="p-links">${b('agendaSvg','Agenda SVG')+b('agendaPng','Agenda PNG')+
 (receipt?b('receiptSvg','Close-out SVG')+b('receiptPng','Close-out PNG'):'')}</div></div>`;
}
export function receiptImage(r,close,context){
 const d=r.p.decisions[r.index];
 const c={...context,colors:chartColors(r.m,context),today:r.p.today,selectedKey:d.key,intent:'native'};
 return close?renderLearningCloseOut(r.m,d,projectLearningCloseOut(d,r.p.today),{...c,width:900}):
 renderLearningAgendaReceipt(learningAgendaProjection(r.m,r.p),{...c,width:760});
}
const category=(title,entries,render)=>entries.length?`<h4>${title}</h4>${entries.map(render).join('')}`:'';
function delivery(r,s){
 const worlds=roadmapProjectionChoices(r.m,r.day);
 const label=t=>esc((r.m.decisionByName[t.key]?.name||t.key)+' · '+t.direction);
 if(!worlds.ok)return `<div class="p-copy"><h3>Roadmap</h3><p>${esc(worlds.reason)}</p>${b('line:0','Edit source')}</div>`;
 const choice=worlds.choices.find(c=>c.inspected.ok&&c.inspected.fingerprint===s.projection);
 const receipt=choice?.inspected.receipt;
 const copy=worlds.choices.map(({inspected},j)=>{
  const text=inspected.ok?[...inspected.receipt.known,...inspected.receipt.assumed].map(label).join('  /  ')||'Current answered plan':esc(inspected.reason);
  return `<button class="p-outcome" data-path="outcome:${j}" aria-pressed="${choice?.inspected===inspected}" ${inspected.ok?'':'disabled'}>${number(j)}　${text}</button>`;
 }).join('');
 return `<div class="p-copy"><h3>Choose one delivery outcome</h3><p>A new Roadmap keeps only the work in this outcome. The original Paths plan stays here.</p>
 ${s.problem?'<p>'+esc(s.problem)+'</p>':''}${copy}
 ${receipt?`<h4>Included work</h4><p>${choice.inspected.candidate.includedItems.map(t=>esc(t.title)).join(' · ')||'None'}</p>
 ${category('Recorded in Paths',receipt.known,t=>'<p>'+label(t)+' · '+esc(t.date)+'</p>')}
 ${category('Accept each assumption for this copy',receipt.assumed,(t,i)=>`<label class="p-check"><input type="checkbox" data-path-select="accept" value="${i}" ${s.accepted.has(i)?'checked':''}>${label(t)} · ${esc(t.date)}</label>`)}
 ${category('Outside this outcome',receipt.omitted,t=>'<p>'+esc(t.key+' · '+(t.reason?.kind||'not needed'))+'</p>')}
 <button class="p-create" data-path="create" ${receipt.assumed.every((_,i)=>s.accepted.has(i))?'':'disabled'}>Create Roadmap copy →</button>`:''}
 </div>`;
}
export function closeOutSource(text,d,fields){
 for(const key of CLOSE_OUT_FIELDS){
  const value=fields[key]?.trim()||'';
  if((d.closeOut?.[CLOSE_OUT_FIELD_PROPERTIES[key]]||'')===value)continue;
  const ops=setCloseOutField(text,d.srcLine,key,value);
  if(!ops)throw Error('Check the '+key+' value.');
  text=applyOps(text,ops);
 }
 return text;
}
// Move the authored line intact, including unrecognised tags and comments.
// Insertion addresses refer to the document before the removal.
export function moveWork(source,index,periodIndex,before=null){
 const m=parse(source),p=m.periods[periodIndex],item=m.items[index];
 if(!p||!item)throw Error('Select an existing period and item.');
 const anchor=before==null?null:m.items[before];
 if(before!=null&&anchor?.periodIndex!==periodIndex)throw Error('This destination has changed.');
 const from=item.srcLine,to=anchor?.srcLine??((p.items.at(-1)?.srcLine??p.srcLine)+1);
 const lines=source.split('\n'),[raw]=lines.splice(from,1);
 const line=to-Number(from<to);
 lines.splice(line,0,raw);
 const next=lines.join('\n'),after=parse(next);
 const moved=after.items.find(t=>t.srcLine===line);
 if(moved?.periodIndex!==periodIndex||moved.raw!==item.raw||after.items.length!==m.items.length||
    after.periods.length!==m.periods.length||after.decisions.length!==m.decisions.length)
  throw Error('This move would change the plan structure. Edit the line in Source.');
 return next;
}
function authorForm(op,n,r,api){
 const d=r.p.decisions[n];
 function open([title,content,save='Apply changes'],commit,_options,line){
  const pre=api.figure.source;
  const el=api.dialog(title,`<form class="p-form">${content}
    <div class="p-submit"><button type="button" data-do="close">Cancel</button><button class="primary">${esc(save)}</button></div></form>`);
  const form=el.querySelector('form');
  const raw=form.querySelector('[data-act=raw]');
  if(raw)raw.onclick=()=>{el.close();api.line(line)};
  form.onsubmit=e=>{
   e.preventDefault();e.stopPropagation();
   try{
    if(pre!==api.figure.source)throw Error('This figure changed. Open the editor again.');
    const text=commit(pre,Object.fromEntries(new FormData(form)));
    api.write(text);el.close();
   }catch(err){el.querySelector('#issue').textContent=err.message}
  };
  const first=form.querySelector('input,select');
  first?.focus({preventScroll:true});
  el.scrollTop=0;
 }
 if(op==='move'){
  const item=r.m.items[n];
  return open(['Move work',`<p>${esc(item.title)}</p><label>Move to the end of<select name="period">
   ${r.m.periods.map((t,k)=>`<option value="${k}" ${item.periodIndex===k?'selected':''}>${esc(t.name)}</option>`).join('')}
  </select></label>`,'Move work'],(text,{period})=>moveWork(text,n,+period));
 }
 if(op==='closeout'){
  const html=CLOSE_OUT_FIELDS.map(key=>field(receiptLabels[key],key,d.closeOut?.[CLOSE_OUT_FIELD_PROPERTIES[key]],
   key==='basis-kind'?['',...BASIS_KINDS]:key==='carry-forward'?['',...CARRY_FORWARD_KINDS]:null)).join('');
  return open(['Learning close-out',html],(t,data)=>closeOutSource(t,d,data));
 }
 if(op==='unrecord')return open(['Remove recorded answer?',`<p>This reopens “${esc(name(d))}”. Keep the reading and any authored learning history.</p>`,'Remove answer'],t=>{
  const ops=clearAnswer(t,d.srcLine);
  if(!ops)throw Error('Check the answer in Source.');
  return applyOps(t,ops);
 });
 // Reuse the shipped, validated forms including their full set of fields.
 const app=planViews({projected:()=>r.p,model:()=>r.m,today:r.p.today});
 app.act(op,n,{edit:open});
}
export function authorFor(api){
 const f=api.figure;
 return {
  render(page,r,s,ctx){
   if(page==='learn')return learning(r);
   if(page==='roadmap')return delivery(r,s);
   const {svg,view}=renderFigure(f,{...ctx,selectedKey:r.d?.key,expandedGroups:s.expanded,live:true});
   const width=Number(svg.match(/viewBox="0 0 ([\d.]+)/)?.[1])||ctx.width;
   const zoom=width>ctx.width+2;
   return `<div class="p-tools"><label class="p-choose">Figure <select data-path-select="style" aria-label="Figure layout">
    ${Object.entries(views.paths).map(([k,v])=>`<option ${view===k?'selected':''} value="${k}">${v}</option>`).join('')}</select></label>
    ${picker({...r,result:r.p,active:new Map()})}</div>
    ${zoom?`<div class="p-links">${b('zoom',s.fit?'Actual size':'Fit to width')}<span>Scroll to see the full figure.</span></div>`:''}
    <div class="p-native"><div style="min-width:${s.fit?0:width}px">${svg}</div></div>
    ${r.d?'<div class="p-links">'+decisionActions(r.p.decisions[r.index],r.index)+'</div>':''}`;
  },
  move(n,k,before){
   try{api.write(moveWork(f.source,n,k,before))}
   catch(err){api.message(err.message)}
  },
  rename(n,value){api.write(reviseDecision(f.source,api.model.m.decisions[n],{question:value}))},
  act(op,n,r,s,arg){
   if(['record','decision','unrecord','closeout'].includes(op))s.focus=r.p.decisions[n].key;
   if(op==='line')return api.line(n);
   if(op==='style')return api.write(setting(f.source,'style',arg,'paths'));
   if(op==='zoom'){s.fit=!s.fit;return api.draw()}
   if(op==='toggle'){
    s.expanded??=new Set();
    if(s.expanded.has(arg))s.expanded.delete(arg);else s.expanded.add(arg);
    return api.draw();
   }
   if(op==='node'){s.focus=arg;return api.draw()}
   if(['decision','item','move','record','settings','addDecision','addItem','closeout','unrecord'].includes(op))return authorForm(op,n,r,api);
   if(/^(agenda|receipt)(Svg|Png)$/.test(op))return api.image(r,op);
   if(op==='prepare'||op==='outcome'){
    let inspected;
    if(op==='prepare'){
     const answers=deliveryAssignment(r.m,arg.answers);
     inspected=answers&&inspectRoadmapProjection(r.m,r.day,answers);
    }else inspected=roadmapProjectionChoices(r.m,r.day).choices[n].inspected;
    s.projection=inspected?.ok?inspected.fingerprint:null;
    s.problem=inspected?.ok?'':inspected?.reason||'Choose one exact outcome.';
    s.accepted=new Set();s.page='roadmap';return api.draw(true);
   }
   if(op==='accept'||op==='create'){
    const worlds=roadmapProjectionChoices(r.m,r.day);
    const choice=worlds.choices?.find(c=>c.inspected.ok&&c.inspected.fingerprint===s.projection);
    if(!choice)return api.draw();
    if(op==='accept'){
     if(s.accepted.has(n))s.accepted.delete(n);else s.accepted.add(n);
     return api.draw(false,n);
    }
    const acceptance=projectionAcceptance(choice.inspected);
    acceptance.assumed=acceptance.assumed.filter((_,i)=>s.accepted.has(i));
    const out=buildRoadmapProjection(r.m,r.day,choice.answers,acceptance);
    if(out.ok)return api.create(out.text);
    s.problem=out.reason;return api.draw();
   }
  },
 };
}
