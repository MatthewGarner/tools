import {typeKeys, typeDirective, setTypeface} from '../../assets/typography.js';
import {parse, parseHorizonSpec} from '../parse.js';
import {setConfigKey, setStyle, renameKeepingNeeds, setLane, setNote, addStatus, clearStatus, setSpan, validators, resolveBet, setCondition, clearCondition} from '../edit-targets.js';
import {setOwner, setFixed, setNeeds, validateFixed, validateOwner} from '../edit-links.js';
import {read} from './model.js';

export const layouts={grid:'Time grid',board:'Horizons',focus:'Spotlight',register:'Register'};
export const groups={lane:'Lane',owner:'Owner',outcome:'Outcome',status:'Status'};
export const appearance=['style','focus','group','headline','date','story','verdict','palette','accent','paper','ink','font','column'];
export function values(m){
  return {...Object.fromEntries(typeKeys.map(k=>[k,m.type?.[k]||''])),...Object.fromEntries(appearance.map(k=>[k,m[k]||''])),date:m.dateStr||'',style:m.style||'grid'};
}

export function audienceViews(m,s){
  const common={...values(m),group:'lane',focus:''};
  return [
    {name:'Leadership',settings:{...common,style:'focus'},titles:true},
    {name:'Delivery team',settings:{...common,style:'grid'},titles:false},
    {name:'Portfolio',settings:{...common,style:'board'},titles:true},
    {name:'Owner review',settings:{...common,style:'register',group:'owner'},titles:false},
    ...s.views
  ];
}

// Display preferences must not silently invalidate a returned proposal.
export function sameRevision(a,b){
  // Below the first header column: is a lane, so its setting is cleared by name rather than matched on any line.
  const decorative=new RegExp('^\\s*('+appearance.filter(k=>k!=='column').join('|')+')\\s*:', 'i');
  // A recipient may have received the source without the author's private notes.
  // Scheduling depends on the actual work, capacity and protections.
  const project=p=>JSON.stringify({pins:p.pins,text:setConfigKey(p.text,'column','').split(/\r?\n/).filter(l=>!decorative.test(l)&&!typeDirective.test(l)).join('\n')});
  return project(a)===project(b);
}

export const axisSpec=(text,m)=>text.split(/\r?\n/).findLast(l=>/^\s*horizons\s*:/i.test(l))?.split(':').slice(1).join(':').trim()||m.horizons.join(', ');
export function reframe(text,m,spec){
  const next=parse('horizons: '+spec);
  const gen=parseHorizonSpec(spec);
  const intended=gen?Number(spec.match(/x\s*(\d+)/i)?.[1]):next.horizons.length;
  if(!spec||next.warnings.length||intended<2||intended>8||new Set(next.horizons.map(h=>h.toLowerCase())).size!==next.horizons.length)
    throw Error('Enter 2–8 distinct names or a monthly or quarterly range with 2–8 dates and up to two undated columns.');
  const labels=m.horizons.map(h=>h.toLowerCase());
  if(m.items.some(i=>i.h>=next.horizons.length || (i.span>1 && (!next.timeAxis||i.h+i.span>next.datedCount))))
    throw Error('This would leave work outside the plan. Move those items or shorten their spans first.');
  // Map from the original section names in one pass, including overlapping ranges.
  const configured=setConfigKey(text,'horizons',spec);
  const lines=configured.split(/\r?\n/).map(l=>{
    const h=labels.indexOf(l.trim().replace(/:$/,'').toLowerCase());
    return h<0?l:next.horizons[h]||'';
  });
  let out=lines.join('\n');
  if(m.focus)out=setConfigKey(out,'focus',next.horizons[labels.indexOf(m.focus.toLowerCase())]||'');
  const changed=read(out);
  if(changed.items.length!==m.items.length||changed.items.some((i,j)=>i.key!==m.items[j].key||i.h!==m.items[j].h||i.title!==m.items[j].title))
    throw Error('A horizon name conflicts with a source line. Choose another name or use Edit source.');
  return out;
}

export function configure(text,settings){
  const m=parse(text);
  const old={...values(m),title:m.title,wip:m.wip||'off'};
  for(const [key,value] of Object.entries(settings)){
    if(!Object.hasOwn(old,key)||String(old[key])===String(value))continue;
    if(/[\r\n]/.test(value))throw Error('Keep each setting on a single line.');
    if(typeKeys.includes(key))text=setTypeface(text,key,value);
    else if(key==='style')text=setStyle(text,value);
    else text=setConfigKey(text,key,key==='group'&&value==='lane'?'':value);
  }
  return text;
}

export function editItem(text,m,i,get,needs=i.needRefs){
  const n=i.srcLine, title=get('title'),owner=get('owner'),fixed=get('fixed'),note=get('note'),lane=get('lane');
  if(!validateOwner(owner)||!validateFixed(fixed))throw Error('Check the owner and fixed date. Use a date such as 2027-04-30.');
  if(!validators.title(title)||title.includes(' -> ')||/[[\]:]/.test(lane))throw Error('Check the title and workstream.');
  if(title!==i.title){
    const raw=text.split(/\r?\n/)[n],start=raw.indexOf(i.title,i.lane?raw.indexOf(':')+1:0);
    if(start<0)throw Error('Use Edit source to rename this initiative.');
    text=renameKeepingNeeds(text,parse(text),n,raw.slice(0,start)+title+raw.slice(start+i.title.length),title);
  }
  if(lane!==(i.lane||''))text=setLane(text,n,lane);
  if(note!==(i.note||'')){
    if(!validators.note(note))throw Error('Use plain text in commentary.');
    text=setNote(text,n,note);
  }
  if(owner!==(i.owner||''))text=setOwner(text,n,owner);
  if(fixed!==(i.fixed?.iso||''))text=setFixed(text,n,fixed);
  if(get('status')!==(i.status||''))text=addStatus(clearStatus(text,n),n,get('status'));
  if(get('span')&&Number(get('span'))!==i.span)text=setSpan(text,n,Number(get('span')));
  if(i.bet&&get('outcome')!==(i.bet.outcome||''))text=resolveBet(text,n,get('outcome')||null);
  const branch=get('condition');
  if(branch!==(i.cond?i.cond.when+' '+i.cond.name:'')){
    const [when,...parts]=branch.split(' '),name=parts.join(' ');
    if(branch&&!Object.hasOwn(m.bets,name.toLowerCase()))throw Error('Choose a defined bet.');
    text=branch?setCondition(text,n,name,when):clearCondition(text,n);
  }
  if(JSON.stringify(needs)!==JSON.stringify(i.needRefs))text=setNeeds(text,n,needs);
  const result=read(text).items.find(j=>j.key===i.key);
  if(!result||result.title!==title||(result.lane||'')!==lane)throw Error('This edit conflicts with Roadmap syntax. Use Edit source.');
  return text;
}
