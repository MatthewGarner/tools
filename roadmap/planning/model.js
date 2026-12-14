import {parse as parseSource, activeCount, applyWorld, parseFixedDate} from '../parse.js';
import {moveItem} from '../edit.js';
import {roadmapDiff} from '../diff.js';

import {ensureHorizonHeader} from '../edit-targets.js';
import {headCut} from '../edit-targets.js';

export {applyWorld};

// A tracker key can contain any non-space character. Preserve the authored
// spelling for exchange and isolate UI action delimiters and object keys.
export function parse(text){
  const m=parseSource(text);
  for(const i of m.items){
    if(!i.key)continue;
    if(!/^[\w./#-]+$/.test(i.key)||Object.hasOwn(Object.prototype,i.key)||i.key==='prototype'){
      i.tracker=i.key;
      i.key='~'+Array.from(i.key,c=>c.codePointAt(0).toString(16)).join('.');
    }
  }
  return m;
}

// Generated identities let the planner refer to unkeyed work. They are not
// tracker facts and must not create links, metadata or fake ticket numbers.
export function audienceModel(m,p){
  const auto=new Set(p.automatic);
  return {...m,items:m.items.map(i=>auto.has(i.key)?{...i,key:null,link:i.url||null}:
    i.tracker?{...i,key:i.tracker}:i)};
}

export function authoredSource(p){
  if(!p.automatic?.length)return p.text;
  const lines=p.text.split(/\r?\n/),auto=new Set(p.automatic);
  for(const i of parse(p.text).items)if(auto.has(i.key)){
    const [head,tail]=headCut(lines[i.srcLine]);
    lines[i.srcLine]=head.replace(new RegExp(' ?\\[\\s*key\\s*:\\s*'+i.key+'\\s*\\]','i'),'')+tail;
  }
  return lines.join('\n');
}

export function identify(plan,reserved=[]){
  const auto=new Set(plan.automatic||[]);
  const text=withKeys(plan.text,reserved,auto);
  return {...plan,text,automatic:[...auto]};
}

export const itemBy = (m,key) => m.items.find(i=>i.key===key);
export const counts = m => m.horizons.map((_,h)=>activeCount(m,h));
export const frozen = (i,pins=[]) => Boolean(i.fixed || ['doing','done'].includes(i.status) || pins.includes(i.key) || i.worldState==='dropped');
export const stamp = () => new Date().toISOString().slice(0,10);
export const month = (m,h) => m.timeAxis&&h<m.datedCount ? m.horizons[h]?.replace(/ \d{4}$/,'')||'—' : m.horizons[h]||'—';
export const period = m => m.timeAxis && m.datedCount===m.horizons.length ? (/^Q/.test(m.horizons[0])?'quarter':'month') : 'horizon';

// Only generated dates define calendar deadlines. A label like "Next" carries no date.
export function calendarStart(m,h){
  if(!m.timeAxis || h>=m.datedCount)return null;
  const q=/^Q([1-4]) (\d{4})$/.exec(m.horizons[h]);
  if(q)return Date.UTC(+q[2],(+q[1]-1)*3,1);
  const date=parseFixedDate(m.horizons[h]);
  return date?Date.UTC(date.y,date.m-1,1):null;
}
export const dateLabel = s => new Date(s+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
export const active = i => i.worldState!=='dropped'||i.status==='doing';

// Add stable identifiers once on import. Edits, moves and history can then share
// the same identity even when a title changes or a section moves in the source.
function insertIdentity(line,key){
  // Add one reversible suffix, leaving original spacing, tags and notes untouched.
  const [head,tail]=headCut(line);
  return head.replace(/(?:\s+x\d+)?\s*$/i,end=>' [key: '+key+']'+end)+tail;
}

export function withKeys(text,reserved=[],automatic=new Set()){
  const {items}=parse(text), used=new Set([...reserved,...items.map(i=>i.key||''),...items.flatMap(i=>i.needRefs)].map(k=>k.toLowerCase()));
  const lines=text.split(/\r?\n/);
  let next=1;
  for(const i of items)if(!i.key){
    while(used.has('rm-'+next))next++;
    const key='RM-'+next++;
    automatic.add(key);
    lines[i.srcLine]=insertIdentity(lines[i.srcLine],key);
  }
  return lines.join('\n');
}

// Removed identities still participate in revision comparisons.
export function historyKeys(history){
  const keys=new Set();
  for(const {text} of history)
    for(const hit of text.matchAll(/\[\s*key\s*:\s*(RM-\d+)\s*\]/gi))keys.add(hit[1]);
  return [...keys];
}

function unique(items,identity){
  const map=new Map();
  for(const i of items){
    const id=identity(i);
    map.set(id,map.has(id)?null:i);
  }
  return map;
}

// Match unique identities before considering moves or a single rename.
// An unrelated replacement on the same line is insufficient evidence.
export function reconnect(text,prior,reserved=[]){
  const before=parse(prior.text),after=parse(text);
  const auto=new Set(prior.automatic);
  const used=new Set(after.items.flatMap(i=>[i.key||'',...i.needRefs]).map(k=>k.toLowerCase()));
  const old=new Set(before.items.filter(i=>auto.has(i.key)&&!used.has(i.key.toLowerCase())));
  const fresh=new Set(after.items.filter(i=>!i.key));
  const lines=text.split(/\r?\n/),retained=new Set();
  function retain(i,previous){
    lines[i.srcLine]=insertIdentity(lines[i.srcLine],previous.key);
    retained.add(previous.key);
    fresh.delete(i);old.delete(previous);
  }
  for(const identity of [i=>JSON.stringify([i.lane,i.title]),i=>i.title]){
    const prev=unique(old,identity);
    for(const [id,i] of unique(fresh,identity)){
      const previous=prev.get(id);
      if(i&&previous)retain(i,previous);
    }
  }
  if(old.size===1&&fresh.size===1){
    const [a]=old,[b]=fresh;
    const sameContext=a.lane===b.lane&&a.h===b.h&&a.owner===b.owner&&a.note===b.note;
    const related=a.title.includes(b.title)||b.title.includes(a.title)||a.note||a.owner;
    if(sameContext&&related)retain(b,a);
  }
  const keep=key=>!auto.has(key)||retained.has(key);
  const facts=Object.fromEntries(Object.entries(prior.facts).filter(([k])=>keep(k)));
  return cleanPlan(identify({text:lines.join('\n'),automatic:[...retained],facts,pins:prior.pins.filter(keep)},
    [...reserved,...before.items.map(i=>i.key)]));
}

export function read(text){
  if(typeof text!=='string')throw Error('Enter roadmap source.');
  const m=parse(text);
  if(!m.items.length)throw Error('Add at least one initiative under a horizon heading.');
  if(m.items.some(i=>!i.key)||new Set(m.items.map(i=>(i.tracker||i.key).toLowerCase())).size!==m.items.length)
    throw Error('Give each initiative a unique key of up to 32 characters without spaces.');
  // As in Roadmap, warnings remain visible while editing. The planner checks
  // structural constraints again before offering any automatic movement.
  return m;
}

export function cleanPlan({text,facts={},pins=[],automatic=[]}){
  const m=read(text);
  const safe={};
  for(const {key} of m.items){
    const f=facts[key]||{};
    const {why='',evidence='',review='',lead=0}=f;
    if([why,evidence].some(s=>typeof s!=='string'||s.length>500)||!Number.isInteger(lead)||lead<0||lead>365||
        typeof review!=='string'||(review&&(!/^\d{4}-\d\d-\d\d$/.test(review)||!Number.isFinite(Date.parse(review))||new Date(review).toISOString().slice(0,10)!==review)))
      throw Error('Check the review date, lead time and notes for '+key+'.');
    safe[key]={why,evidence,review,lead};
  }
  const generated=new Set(automatic);
  const retained=m.items.filter(i=>generated.has(i.key)&&/^RM-[0-9]+$/.test(i.key)).map(i=>i.key);
  const plan={text,facts:safe,pins:m.items.filter(i=>pins.includes(i.key)).map(i=>i.key),automatic:retained};
  if(retained.length){
    // A private key can make a reserved heading such as "Next" parse as a
    // task. The public document must still describe the same initiatives.
    const external=parse(authoredSource(plan));
    if(external.items.length!==m.items.length||external.items.some((i,n)=>{
      const j=m.items[n];
      return i.h!==j.h||i.srcLine!==j.srcLine||i.title!==j.title||i.lane!==j.lane||i.span!==j.span;
    }))throw Error('This name changes the roadmap when saved. Choose another title or add a tracker key.');
  }
  return plan;
}

// Each source move invalidates line numbers. Resolve keys against the next parsed revision.
export function revise(text,{moves={},remove=[]}){
  let m=parse(text);
  if(remove.length){
    const lines=new Set(m.items.filter(i=>remove.includes(i.key)).map(i=>i.srcLine));
    text=text.split(/\r?\n/).filter((_,n)=>!lines.has(n)).join('\n');
    m=parse(text);
  }
  for(const [key,h] of Object.entries(moves)){
    const it=itemBy(m,key);
    if(it && it.h!==h){
      text=ensureHorizonHeader(text,m,h);
      const next=moveItem(text,m,it.srcLine,{h,lane:it.lane});
      if(!next)throw Error('Could not move '+it.title+'.');
      text=next.text;
      m=parse(text);
    }
  }
  return text;
}

export function requires(m,it){
  const keys=it.needs.map(n=>m.items[n.index].key);
  if(it.cond){
    const bet=m.bets[it.cond.name.toLowerCase()];
    if(bet)keys.push(m.items[bet.itemIndex].key);
  }
  return [...new Set(keys)];
}
export function related(m,keys,downstream=false){
  const set=new Set(keys);
  for(const key of set){
    const i=itemBy(m,key);
    if(!i)continue;
    const next=downstream?m.items.filter(j=>requires(m,j).includes(key)).map(j=>j.key):requires(m,i);
    next.forEach(k=>set.add(k));
  }
  return m.items.filter(i=>set.has(i.key));
}
export function cut(m,pins,keys,minimum){
  const locked=m.items.filter(i=>frozen(i,pins));
  const keep=minimum?related(m,[...keys,...locked.map(i=>i.key)]):[];
  const items=minimum?m.items.filter(i=>!keep.includes(i)):related(m,keys,true);
  const blocked=items.filter(i=>locked.includes(i));
  return {remove:items.map(i=>i.key),keep,blocked};
}

export function review(m,facts,today=stamp()){
  const names=Object.keys(m.bets).filter(k=>!m.bets[k].outcome);
  // Match the live Roadmap range budget. Still allow individual outcomes in Present.
  const worlds=names.length>6?[]:Array.from({length:2**names.length},(_,n)=>applyWorld(m,
    Object.fromEntries(names.map((k,j)=>[k,n&(1<<j)?'won':'lost']))));
  const always=worlds.length?m.items.filter((i,index)=>worlds.every(w=>active(w.items[index]))):[];
  const decisions=[],gaps=[],expired=[];
  for(const i of m.items.filter(i=>active(i)&&i.status!=='done')){
    const f=facts[i.key]||{};
    if(f.review&&f.review<=today)expired.push({i,date:f.review});
    const missing=[!i.owner&&'owner',!f.why&&'purpose',!f.evidence&&'evidence',!f.lead&&'decision lead'].filter(Boolean);
    if(missing.length)gaps.push({i,missing});
    const start=calendarStart(m,i.h);
    if(start!==null&&f.lead&&i.status!=='doing'){
      const date=new Date(start-f.lead*86400000).toISOString().slice(0,10);
      decisions.push({i,date,late:date<today});
    }
  }
  return {worlds,always,decisions:decisions.sort((a,b)=>a.date.localeCompare(b.date)),gaps,expired};
}

export function postponements(history){
  const counts=new Map();
  let before=new Map();
  for(const revision of history){
    const m=parse(revision.text),starts=new Map();
    for(const i of m.items){
      const start=calendarStart(m,i.h);
      if(start===null)continue;
      if(before.get(i.key)<start)counts.set(i.key,(counts.get(i.key)||0)+1);
      starts.set(i.key,start);
    }
    before=starts;
  }
  return counts;
}

export function changes(previous,current){
  const delta=roadmapDiff(previous,current,'Previous plan');
  const rows=[];
  for(const i of current.items){
    const old=itemBy(previous,i.key);
    if(!old){rows.push({i,kind:'Added',what:'Added in '+current.horizons[i.h]});continue;}
    const moved=previous.horizons[old.h]!==current.horizons[i.h];
    const badge=delta.badge(i);
    const facts=[];
    if(moved)facts.push(previous.horizons[old.h]+' → '+current.horizons[i.h]);
    if(old.title!==i.title)facts.push('Was “'+old.title+'”');
    if(old.owner!==i.owner)facts.push((old.owner||'Unassigned')+' → '+(i.owner||'Unassigned'));
    if(i.span!==old.span)facts.push('Span '+old.span+' → '+i.span);
    if(i.status!==old.status)facts.push(({doing:'Started',done:'Delivered',blocked:'Blocked',risk:'At risk'})[i.status]||'Status cleared');
    if(badge&&!facts.length)facts.push(badge.label);
    if(!facts.length&&JSON.stringify([old.bet,old.cond,old.note])!==JSON.stringify([i.bet,i.cond,i.note]))facts.push('Conditions or notes updated');
    if(facts.length)rows.push({i,kind:i.status==='done'&&old.status!=='done'?'Delivered':moved?'Moved':'Updated',what:facts.join(' · ')});
  }
  for(const i of previous.items)if(!itemBy(current,i.key))rows.push({i,kind:'Removed',what:'Previously in '+previous.horizons[i.h]});
  return rows;
}
