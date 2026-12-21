import {esc,name,number,ink,plan,canTry,questionState,ripple,rippleSvg,status,itemNote,backwards} from './ripple.js';
import {observeFigure} from './reader-size.js';
import {faces,isNumberLabel} from './typography.js';

export const action=(cmd,label,on,cls='')=>`<button type="button" data-path="${cmd}" class="${cls}" ${on==null?'':'aria-pressed="'+on+'"'}>${esc(label)}</button>`;
export const fact=(key,value)=>value?`<div><dt>${esc(key)}</dt><dd class="${isNumberLabel(value)?'p-number':''}">${esc(value)}</dd></div>`:'';
export const newState=()=>({page:'ripple',answers:new Map(),wants:new Map(),focus:'',evidence:false});
export function evidence(d){
 return `<dl class="p-facts">${fact('Owner',d.owner)+fact('Answer by',d.answerBy)+fact('Opens when',d.when?.source)+
 fact('Signal',d.signal)+fact('Latest reading',d.reading||'No reading yet')+fact('How to learn',d.learn)+fact('Threshold',d.enough)+
 fact('Assumption',d.assumption?.raw)+fact('Recorded answer',d.answer?.raw)}</dl>`;
}
export function picker(r){
 return r.d?`<label class="p-choose">Question <select aria-label="Choose question" data-path-select="pick">
 ${r.result.decisions.map((d,k)=>`<option value="${k}" ${k===r.index?'selected':''}>${number(k)} · ${esc(d.name)} · ${esc(questionState(d,r.active))}</option>`).join('')}
 </select></label>`:'';
}
function ledger(r,edit){
 const groups=r.m.periods.map(()=>[]);
 for(const row of r.rows)groups[row.item.periodIndex]?.push(row);
 return `<div class="p-ledger">${r.m.periods.map((period,k)=>`<section data-period="${k}"><div class="p-period">${esc(period.name)}</div>
  ${groups[k].map(({item,i,before,after})=>{
   const caption=`<strong>${esc(item.title)}</strong><span>${esc(itemNote(item))}</span>`;
   return `<div class="p-task ${before!==after?'p-moved':''}" data-work="${i}">
    ${edit?`<button class="p-grip" data-path="move:${i}" draggable="true" aria-label="Move ${esc(item.title)}" title="Drag to reorder or click to change period">⠿</button>
    <button class="p-item" data-path="item:${i}" aria-label="Edit ${esc(item.title)}">${caption}</button>`:`<div>${caption}</div>`}
    <div class="p-status">${before!==after?'<del>'+esc(before)+'</del> → ':''}${esc(after)}</div></div>`;
  }).join('')||'<p>No work in this period.</p>'}</section>`).join('')}</div>`;
}
function branches(r,s,ctx,edit,canRevise){
 const d=r.d,i=r.index;
 const changed=r.rows.filter(t=>t.before!==t.after);
 const next=r.result.decisions.findIndex((q,j)=>i!==j&&canTry(q)&&!r.active.has(q.key));
 return `<div class="p-tools">
 ${picker(r)}
 ${edit?`<div>${action('settings','Plan settings')+action('addDecision','+ Question')+action('addItem','+ Work')}</div>`:''}</div>
 ${d?rippleSvg(r,{...ctx,ledger:false,controls:true,edit}):'<p>Add a question to compare possible answers.</p>'}
 ${d?`<div class="p-actions">
 ${canTry(d)?`<div class="p-choice">${['','yes','no'].map((v,j)=>action('try:'+v,['As planned','Try yes','Try no'][j],(r.active.get(d.key)||'')===v)).join('')}</div>`:''}
 <div>${action('evidence',s.evidence?'Hide evidence':'Evidence',s.evidence)}
 ${edit?action('decision:'+i,'Edit question')+(r.p.decisions[i].availability==='active'&&!d.cycle?action('record:'+i,d.answer?'Edit answer':'Record answer'):'' ):canRevise?action('revise','Edit question'):''}</div></div>
 ${s.evidence?evidence(d)+(edit?action('line:'+d.srcLine,'Jump to source →'):''):''}`:''}
 <div class="p-summary" role="status">
 <strong>${r.active.size?`${r.delta} ${r.delta===1?'item changes':'items change'} in this rehearsal`:'The authored plan'}</strong>
 ${next>=0&&r.active.size?action('pick:'+next,'Next · '+r.result.decisions[next].name+' →'):''}
 </div>
 ${changed.length?`<p class="p-changes">${changed.slice(0,3).map(({item,after})=>esc(item.title)+' → '+esc(after)).join('　·　')}${changed.length>3?'　+ '+(changed.length-3)+' more':''}</p>`:''}
 ${r.active.size?`<div class="p-answerlist">${r.result.decisions.map((q,j)=>r.active.has(q.key)?action('pick:'+j,q.name+' · '+r.active.get(q.key),j===i):'').join('')}${action('reset','Reset answers')}</div>`:''}
 ${ledger(r,edit)}
 <p class="p-note">${edit?'Select a question or work item to edit the source. ':''}Trial answers stay out of the source and exports.</p>`;
}
function reverse(r,s,edit){
 const solution=backwards(r,s.wants);
 if(solution.error)return `<div class="p-copy"><h3>Work backwards</h3><p>${esc(solution.error)}</p>${edit?action('line:0','Edit source'):''}</div>`;
 const {fits,total,matches,repairs}=solution;
 return `<div class="p-copy">
 <h3>What would have to be true?</h3>
 <p>Choose the work to keep or avoid. Recorded answers and completed work stay fixed.</p>
 ${r.p.items.map((item,i)=>{
  const locked=item.status==='done'||!item.condition;
  return `<div class="p-task"><div><strong>${esc(item.title)}</strong><span>${esc(item.period)} · ${esc(itemNote(item))}</span></div>
  ${locked?esc(status(item)):`<div class="p-choice" role="group" aria-label="${esc(item.title)}">${['','keep','avoid'].map((v,j)=>action('want:'+i+':'+v,['Either','Keep','Avoid'][j],(s.wants.get(i)||'')===v)).join('')}</div>`}</div>`;
 }).join('')}
 <div class="p-summary"><strong role="status"><span class="p-number">${fits.length} of ${total}</span> plans fit</strong>${s.wants.size?action('clear','Clear requests'):''}</div>
 ${!fits.length?`<p>No match. Release at least ${repairs[0].length} ${repairs[0].length===1?'request':'requests'}.</p>
 ${repairs.map((indices,j)=>action('relax:'+j,'Release '+indices.map(i=>r.p.items[i].title).join(' + '))).join('')}`:
 `<p>Each row is a possible set of answers. The plan count groups identical work. No probabilities are implied.</p>
 ${matches.map((a,j)=>`<div class="p-match"><div><small>Plan ${number(a.group)}</small>
 <strong>${esc(a.contextLabels.join(' · ')||'No open questions')}</strong></div>
 <div>${action('play:'+j,'Try in Ripple →')+ (edit?action('prepare:'+j,'Review for Roadmap'):'')}</div></div>`).join('')}`}
 </div>`;
}

// The read-only mount needs a figure, a mount point and an ephemeral session.
// Editor actions and author-only projections are injected by the studio.
export function mount(host,model,s,options={}){
 const {author,context,closed=false,poster}=options;
 const edit=!!author;
 const ctx={...context,width:host.clientWidth||800};
 const r=ripple(model,s.answers,s.focus);
 s.answers=r.active;
 const colors=ink(r.m,ctx.dark);
 const {sans,serif,number:digits}=faces(model.type,model.m);
 const style=Object.entries({...colors,body:sans,display:serif,number:digits}).map(([k,v])=>'--px-'+k+':'+v).join(';');
 const tabs=edit?{ripple:'Ripple',back:'Work backwards',learn:'Learning',figures:'Figures',roadmap:'Roadmap'}:{ripple:'Ripple',back:'Work backwards'};
 let body='';
 if(closed){
  body=`<div class="p-tools p-intro"><small>Conditional plan</small>${action('open','Explore outcomes →')}</div>`+
   (poster?'<div class="p-native">'+poster+'</div>':options.ripplePoster||rippleSvg(ripple(model),ctx));
 }else{
  const page=s.page;
  body=`<div class="p-tabs" role="group" aria-label="Conditional plan views">${Object.entries(tabs).map(([key,title])=>action('page:'+key,title,page===key)).join('')}${edit?`<select class="p-more" aria-label="More views" data-path-select="page"><option disabled ${['back','ripple'].includes(page)?'selected':''} value="">More</option>${Object.keys(tabs).slice(2).map(k=>`<option value="${k}" ${k===page?'selected':''}>${tabs[k]}</option>`).join('')}</select>`:action('close','Close ×')}</div>`;
  const warnings=model.warnings||r.p.warnings;
  if(warnings.length)body+=`<details class="p-warnings"><summary>${warnings.length} source warnings</summary>${warnings.map(w=>edit?action('line:'+Math.max(0,w.line-1||0),w.message):'<p>'+esc(w.message)+'</p>').join('')}</details>`;
  body+=page==='ripple'?branches(r,s,ctx,edit,options.onRevise):page==='back'?reverse(r,s,edit):author.render(page,r,s,ctx);
 }
 host.innerHTML=`<div class="paths-ui" style="${style}">${body}</div>`;
 if(closed&&options.picker)host.querySelector('.p-intro small').replaceWith(options.picker);
 const go=cmd=>{
  const [op,arg,val]=cmd.split(':'),n=Number(arg);
  if(op==='close'&&options.onClose)return options.onClose();
  if(op==='revise'&&options.onRevise)return options.onRevise(r.d.key);
  if(op==='page')s.page=arg;
  else if(op==='open'||op==='close'){options.closed=op==='close';s.page='ripple';if(options.closed){s.answers.clear();s.wants.clear();s.focus=''}}
  else if(op==='pick')s.focus=r.result.decisions[n].key;
  else if(op==='evidence')s.evidence=!s.evidence;
  else if(op==='reset'){s.answers.clear();s.focus=''}
  else if(op==='try'){
   if(!canTry(r.d))return;
   s.focus=r.d.key;
   if(arg)s.answers.set(r.d.key,arg);else s.answers.delete(r.d.key);
  }else if(op==='clear')s.wants.clear();
  else if(op==='want'){if(val)s.wants.set(n,val);else s.wants.delete(n)}
  else if(op==='relax')for(const k of backwards(r,s.wants).repairs[n])s.wants.delete(k);
  else if(op==='play'||op==='prepare'){
   const a=backwards(r,s.wants).matches[n];
   if(op==='prepare')return author.act('prepare',n,r,s,a);
   s.answers=a.active;s.page='ripple';s.focus='';
  }else if(op==='rename'&&edit){
   const svg=host.querySelector('.paths-ui>svg');
   if(!svg)return;
   const form=document.createElement('form');
   form.className='p-inline';
   form.innerHTML=`<label>Question<input required name="question" value="${esc(name(r.d))}"></label>
   <div><button type="submit">Apply</button><button type="button" data-path="cancel">Cancel</button></div><p role="alert"></p>`;
   form.onsubmit=e=>{
    e.preventDefault();
    try{author.rename(n,form.elements.question.value)}
    catch(err){form.querySelector('p').textContent=err.message}
   };
   form.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();go('cancel')}};
   svg.replaceWith(form);form.elements.question.select();return;
  }else if(op!=='cancel')return author?.act(op,n,r,s,arg);
  s.open=!options.closed;

  mount(host,model,s,options);
  const focusCmd=op==='play'?'page:ripple':op==='open'?'page:ripple':op==='close'?'open':cmd;
  const target=op==='pick'?host.querySelector('[data-path-select=pick]'):host.querySelector('button[data-path="'+focusCmd+'"]');
  target?.focus({preventScroll:true});
  if(op==='play'||op==='open'||op==='close'||op==='pick')host.scrollIntoView({block:'start'});
 };
 if(edit&&s.page==='ripple'){
  const list=host.querySelector('.p-ledger');
  let moving=null,mark=null;
  const finish=()=>{mark?.classList.remove('p-drop');moving=null;mark=null};
  list.ondragstart=e=>{
   const grip=e.target.closest('.p-grip');
   if(!grip)return;
   moving=Number(grip.closest('[data-work]').dataset.work);
   e.dataTransfer.setData('text/plain',r.rows[moving].item.title);e.dataTransfer.effectAllowed='move';
  };
  list.ondragover=e=>{
   if(moving===null)return;
   const row=e.target.closest('[data-work],.p-period');
   if(!row)return;
   e.preventDefault();mark?.classList.remove('p-drop');mark=row;mark.classList.add('p-drop');
  };
  list.ondragend=finish;
  list.ondrop=e=>{
   if(moving===null||!mark)return;
   e.preventDefault();
   const before=mark.dataset.work;
   author.move(moving,Number(mark.closest('[data-period]').dataset.period),before==null?null:Number(before));
   finish();
  };
 }
 host.onclick=e=>{
  const el=e.target.closest('[data-path],[data-select-decision],[data-toggle-decision-group]');
  if(!el)return;
  if(el.dataset.path)go(el.dataset.path);
  else if(edit){
   const key=el.dataset.decisionKey||el.closest('[data-decision-key]')?.dataset.decisionKey;
   if(key)go('node:'+key);else if(el.dataset.stateGroup)go('toggle:'+el.dataset.stateGroup);
  }
 };
 host.onchange=e=>{if(e.target.matches('[data-path-select]'))go(e.target.dataset.pathSelect+':'+e.target.value)};
 host.onkeydown=e=>{
  const el=e.target.closest('g[data-path],[data-select-decision],[data-toggle-decision-group]');
  if(el&&['Enter',' '].includes(e.key)){e.preventDefault();host.onclick({target:el})}
 };
}
export function reader(host,f,day,render){
 const model=plan(f.source,day),s=newState();
 const canvas=document.createElement('canvas').getContext('2d');
 const measure=(t,font)=>{canvas.font=font;return canvas.measureText(t).width};
 return observeFigure(host,f,(shown,ctx)=>render(shown,{...ctx,measure,today:day,article:true}),
  ({svg,view},picker,ctx)=>{
   mount(host,model,s,{closed:!s.open,context:{...ctx,measure},picker,poster:view==='ripple'?null:svg,ripplePoster:view==='ripple'?svg:null});
  });
}
