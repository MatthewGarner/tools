import {needsChoices,nextNeeds} from '../needs-menu.js';
import {audienceModel} from './model.js';
import {SCHEMES} from '../../assets/schemes.js';
import {PALETTE_NAMES,STATUS_LABEL} from '../parse.js';
import {values,axisSpec,layouts,audienceViews,groups} from './settings.js';
import {esc,option,select,btn,ib,icon} from './ui.js';

export const field=(label,name,value='',attrs='')=>`<label class="field"><span>${label}</span><input name="${name}" value="${esc(value)}" ${attrs}></label>`;
const choose=(name,label,dict,current)=>select(name,label,Object.entries(dict).map(([k,v])=>option(k,v,current)).join(''));

export function settingsForm(s,m){
  const v=values(m);
  const colors=PALETTE_NAMES.map(name=>{
    const [paper,ink,accent]=SCHEMES[name][0];
    return `<label class="swatch"><input type="radio" name="palette" value="${name}" ${name===m.palette?'checked':''}>
      <span><i style="background:${paper};color:${ink};border-left:7px solid ${accent}">Aa</i>${esc(name)}</span></label>`;
  }).join('');
  return `<div class="configure">
    <div>
      ${field('Title','title',m.title)}
      ${field('Headline','headline',m.headline,'placeholder="What should this audience remember?"')}
      ${field('Horizons','horizons',axisSpec(s.p.text,m),'required list="periods"')}
      <datalist id="periods"><option>Now, Next, Later</option><option>monthly from Jan 2027 x6</option><option>quarterly from Q1 2027 x4, Later</option></datalist>
      <small>Use 2–8 names or a range like “quarterly from Q1 2027 x4, Later”. Work stays in its column when you rename horizons.</small>
      <div class="fields">${field('Work limit per horizon','wip',m.wip||'off','required pattern="([0-9]+|off)" title="Whole number or off"')}${field('Date on page','date',v.date,'placeholder="Today or off"')}</div>
      ${field('Comparison story','story',m.story,'placeholder="Why the plan changed"')}
      ${field('Verdict','verdict',v.verdict,'placeholder="Automatic, custom text or off"')}
    </div>
    <div>
      <fieldset><legend>Colour scheme</legend><div class="swatches">${colors}</div></fieldset>
      <div class="hexes">${['accent','paper','ink'].map(name=>field(name,name,m[name],'placeholder="Auto" pattern="#[0-9a-fA-F]{6}" title="Use a six-digit hex colour or leave blank"')).join('')}</div>
      ${choose('font','Typography',{'Chapter':'Chapter · serif headings','DM Sans':'DM Sans'},m.font)}
      ${choose('cover','Planner header',{none:'Plain',coast:'Coast illustration',image:'Your own image'},s.cover||'none')}
      <label class="field" id="upload" ${s.cover==='image'?'':'hidden'}><span>Choose an image up to 2 MB</span><input type="file" name="art" accept="image/png,image/jpeg,image/webp"></label>
      <small>Header artwork stays in this browser. Shared plans and slide decks use the selected typography and colours.</small>
    </div>
  </div>`;
}

export function audiences(s,m){
  return `<p>Choose how to tell the story. Each view uses the latest plan.</p>
    ${audienceViews(m,s).map(({name,settings:v,titles},j)=>`<div class="audienceRow">
      ${btn('aud:'+j,`<span>${esc(name)}<small>${layouts[v.style]}${v.style==='register'?' · by '+groups[v.group].toLowerCase():''}${v.style==='focus'&&v.focus?' · '+esc(v.focus):''} · ${titles?'Titles only':'Full detail'}</small></span>${icon('right')}`,'record')}
      ${j>=4?ib('forget:'+(j-4),'x','Remove '+name):''}</div>`).join('')}
    ${btn('packs',icon('download')+' Export multiple decks','outline wide')}
    ${s.present?'':field('Save the current '+layouts[m.style||'grid']+' settings as','name','','required maxlength="60" placeholder="e.g. Monthly partner update"')+
      '<small>Saved locally with the headline, focus, grouping, detail and appearance. No copy of the work is created.</small>'}`;
}

function choices(m,i,p){
  const visible=audienceModel(m,p);
  return needsChoices(visible,visible.items[m.items.indexOf(i)]);
}

export function selectedNeeds(m,i,p,d){
  const {rows,unresolved}=choices(m,i,p);
  const checked=new Set(d.getAll('need'));
  let refs=i.needRefs.slice();
  for(const row of rows){
    if(!row.reason&&row.on!==checked.has(String(row.index)))refs=nextNeeds(refs,row,row.on);
  }
  for(const [n,row] of unresolved.entries())if(!checked.has('u'+n))refs=refs.filter(v=>v!==row.ref);
  return refs;
}

function prerequisites(m,i,p){
  const {rows,unresolved}=choices(m,i,p);
  const box=(id,label,sub,on,disabled=false)=>`<label class="tick" data-search="${esc((label+' '+sub).toLowerCase())}"><input type="checkbox" name="need" value="${id}" ${on?'checked':''} ${disabled?'disabled':''}><span>${esc(label)}<small>${esc(sub)}</small></span></label>`;
  return `<div class="needs">${rows.length>8?field('Find a prerequisite','filterNeeds','','type="search"'):''}
    ${unresolved.map((u,n)=>box('u'+n,u.ref,'Unresolved · untick to remove',true)).join('')}
    ${rows.map(row=>box(row.index,row.title,[row.key,row.sub,row.reason].filter(Boolean).join(' · '),row.on,!!row.reason)).join('')}</div>`;
}

export function initiative(i,m,p){
  const outcomes=i.bet?choose('outcome','Record outcome for '+esc(i.bet.name),{'':'Unresolved',won:'Won',lost:'Lost'},i.bet.outcome||''):'';
  const conditions=Object.values(m.bets).filter(b=>b.itemIndex!==m.items.indexOf(i)).flatMap(b=>
    ['if','unless'].map(when=>when+' '+b.display));
  const branch=i.cond?i.cond.when+' '+i.cond.name:'';
  if(branch&&!conditions.includes(branch))conditions.push(branch);
  const conditional=conditions.length?select('condition','Depends on a bet',option('','Always in scope',branch)+conditions.map(v=>option(v,v,branch)).join('')):'';

  const span=m.timeAxis&&i.h<m.datedCount?field('Duration in columns','span',i.span,`type="number" min="1" max="${m.datedCount-i.h}" required`):'';
  return field('Initiative','title',i.title,'required')+
    `<div class="fields">${field('Workstream','lane',i.lane)}${field('Owner','owner',i.owner)}</div>
    <div class="fields">${choose('status','Status',{'':'Not started',...STATUS_LABEL},i.status||'')}${span}</div>
    ${field('Commentary on the roadmap','note',i.note)}
    ${outcomes}${conditional}
    <details><summary>Dependencies and fixed date</summary>
      ${prerequisites(m,i,p)}
      ${field('Fixed date','fixed',i.fixed?.iso,'placeholder="YYYY-MM-DD"')}
    </details>`;
}
