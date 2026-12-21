import {scanFences} from '../assets/figure-fence.js';
import {markdownBlock} from '../assets/markdown-block.js';
import {parse} from '../tree/parse.js';
import {evaluate,findByLine,parentOf,flipAlong} from '../tree/engine.js';
import {calculate,decimal,metric,validReference,claimedID} from './metrics.js';

import {analyseDecision,instructions} from './decision-options.js';
import {calculationInfo} from './metric-info.js';

export function calculationsIn(markdown){
 return calculationBlocks(scanFences(markdown,calculationInfo));
}
export function calculationBlocks({blocks,lines}){
 return blocks.map(({figure,start})=>{
  if(figure.tool!=='decision')return figure;
  // Keep a saved objective in its original position for source navigation,
  // but never offer a dated snapshot as another live decision to edit.
  let at=start;
  while(at&&!lines[at-1].text.trim())at--;
  const recorded=/^\*\*Decision\*\* · \d{4}-\d\d-\d\d · Review on \d{4}-\d\d-\d\d$/.test(lines[at-1]?.text);
  return recorded?{...figure,recorded:true}:figure;
 });
}

const fail=message=>{throw Error(message)};
const linked=/(\(p=|:\s*)(-?(?:\d+(?:\.\d+)?|\.\d+)%?)\s+(live|pinned) \[\[([^\[\]#|]*)#([\w-]+)\]\]/g;
const lines=source=>source.replace(/\r\n?/g,'\n').split('\n');

// Only the annotated number is substituted. The ordinary tree parser and
// evaluator then own the entire decision, including branch costs and ties.
function plain(source,refs){
 const body=lines(source);
 for(const ref of refs.toReversed()){
  const row=body[ref.i];
  body[ref.i]=row.slice(0,ref.start)+(ref.current===undefined?ref.literal:decimal(ref.current))+row.slice(ref.end);
 }
 return body.join('\n');
}

// Objectives are part of the decision block. Keep the empty line in
// the tree projection so literal edits and references keep their offsets.
function decisionTree(source){
 let goal;
 const tree=lines(source).map(line=>{
  const m=/^(min|max):\s*(.*)$/.exec(line);
  if(!m)return line;
  const unit=m[2].trim();
  if(goal||!/^([\p{L}]{1,24}|[£$€])$/u.test(unit))fail('Give a single objective such as min: hours or max: people.');
  goal={min:m[1]==='min',currency:unit,objective:true};
  return '';
 }).join('\n');
 if(goal&&/^\s*currency\s*:/im.test(tree))fail('Choose either an objective or a currency.');
 return Object.assign(parse(tree),goal);
}
function linkedTree(source,allowDraft=false){
 const settings=instructions(source);
 source=settings.tree;
 const refs=[];
 for(const [i,line] of lines(source).entries()){
  if(line.trimStart().startsWith('//'))continue;
  const bad=message=>fail('Line '+(i+1)+' · '+message);
  // The ordinary parser reads the first probability. A second one could
  // have the same saved literal but never affect the decision when updated.
  if((line.match(/\(p=/gi)||[]).length>1)bad('Give this branch a single probability.');
  const rest=line.replace(linked,(match,prefix,literal,mode,note,id,index)=>{
   const start=index+prefix.length,end=index+match.length,prob=prefix==='(p=';
   if(!validReference(note,id))bad('Use a local note path and figure ID.');
   if(prob?line[end]!==')':line.slice(end).trim()||literal.endsWith('%'))
    bad('Link a fixed probability inside (p=…) or a fixed payoff at the end of a line.');
   refs.push({i,start,end,mode,note,id,prob,literal});
   return prefix+literal;
  });
  if(rest.includes('[[')||rest.includes(']]'))bad('Use a number, live or pinned, then [[Note#figure]].');
 }
 const saved=plain(source,refs),model=decisionTree(saved),root=model.root;
 if(model.warnings.length)fail(model.warnings[0]);
 if(root?.kind!=='decision'||root.children.length<2)fail('Start with a choice between at least two options.');
 if(new Set(root.children.map(c=>c.label)).size!==root.children.length)fail('Give the options different names.');
 const names=new Map();
 function walk(node,path){
  if(!node.implicit)names.set(node,[...path,node.label].join(' › '));
  for(const range of [node.value,node.p])if(range&&range!=='rest'&&(range.hi!==range.lo||!Number.isFinite(range.lo)))
   fail('Use fixed, finite amounts and probabilities in a linked decision. Use a regular tree for ranges.');
  if(node.kind==='chance'){
   let total=0,remainder=false;
   for(const c of node.children)if(c.p==='rest')remainder=true;else total+=c.p.lo;
   if(remainder?total>1:Math.abs(total-1)>1e-12)fail('Probabilities under “'+node.label+'” must add to 100%.');
  }
  for(const child of node.children)walk(child,node===root?[]:[...path,node.label]);
 }
 walk(root,[]);
 if(!refs.length&&!allowDraft&&!model.objective)fail('Link a fixed number, for example (p=30% live [[#demand]]), or use a regular tree.');
 for(const ref of refs){
  const node=findByLine(model,ref.i),parent=parentOf(root,node);
  if(!node||(ref.prob?node.pRaw:node.valueRaw)!==ref.literal)fail('Line '+(ref.i+1)+' · Attach a link to one fixed number.');
  if(ref.prob&&(parent?.kind!=='chance'||parent.children.length!==2||!parent.children.some(c=>c.p==='rest')))
   fail('Give a linked probability one sibling with p=rest.');
  ref.name=names.get(node)+(ref.prob?' probability':' payoff');
  ref.unit=ref.prob?'1':model.currency;
  ref.saved=(ref.prob?node.p:node.value).lo;
 }
 return {saved,refs,settings,title:model.title||root.label,currency:model.currency};
}

// A first link needs a comparison with the saved values. Only the link
// preview accepts this intermediate state. The reader still requires a link.
export function decisionDraft(entry){
 if(entry.tool!=='decision'||!entry.error)return;
 try{
  const {saved,refs,title,currency,settings}=linkedTree(entry.source,true);
  if(refs.length)return;
  const now=outcome(saved,false);
  return {title,currency,min:!!now.model.min,refs,before:now,now,...analyseDecision(settings,now,false)};
 }catch{
  // Leave an invalid decision with the reader’s error.
 }
}

// A host can follow these exact paths. Invalid blocks never request a note.
export function references({tool,source}){
 if(tool==='decision')return linkedTree(source).refs;
 return [...metric(source).rows.values()].filter(r=>r.mode);
}

// Compare only the two branches in question. A distant third option or a
// shared setup cost must never erase a real difference. Leave authored
// literals exact. For computed results allow the same bounded round-off
// as cancellation at zero (e.g. 0.8 × 1 + (1 − 0.8) × 6 versus 2).
const tolerance=scale=>Math.min(1e-8,32*Number.EPSILON*scale);
function leads(branch,leader,stats){
 const a=stats.get(branch).mean,b=stats.get(leader).mean;
 if(a===b)return true;
 if(branch.kind==='leaf'&&leader.kind==='leaf')return false;
 return Math.abs(a-b)<=tolerance(Math.max(Math.abs(a),Math.abs(b)));
}

export function followUpChoices(node,{policy,stats}){
 const leader=policy.get(node);
 return node.children.filter(c=>leads(c,leader,stats));
}

export function outcome(source,scanFlips=true){
 const model=decisionTree(source),{root}=model;
 if(model.warnings.length)fail(model.warnings[0]);
 const result=evaluate(model,{scanFlips});
 const mean=n=>result.stats.get(n).mean;
 // At a break-even probability such as 1/3, cancellation of positive
 // and negative terms can leave a tiny residue and activate a whole plan.
 // Measure round-off against the cancelling terms, never against the size
 // of an unrelated branch or a large, common cost.
 function net(c,base=0){
  const value=mean(c)+base;
  if(!Number.isFinite(value))fail('Check the magnitude of the payoffs.');
  let scale=Math.abs(base);
  while(c.kind==='decision'){
   scale=Math.max(scale,Math.abs(c.value?.lo||0));c=result.policy.get(c);
  }
  scale=Math.max(scale,Math.abs(c.value?.lo||0));
  if(c.kind==='chance')for(const child of c.children)
   scale=Math.max(scale,Math.abs(mean(child)*result.effectiveProbability.get(child)));
  return Math.abs(value)<=tolerance(scale)?0:value;
 }
 // Select before adding the common cost. Adding even 10 to two adjacent
 // fixed amounts can round them to the same number.
 const scores=root.children.map(c=>net(c));
 const best=model.min?Math.min:Math.max;
 const optimum=best(...scores);
 const leader=root.children[scores.indexOf(optimum)];
 // Use a single value for a tie so the sensitivity chart shows zero gap.
 const fixed=root.children.filter(c=>c.kind==='leaf'&&leads(c,leader,result.stats));
 const score=fixed.length?best(...fixed.map(mean)):optimum;
 const base=root.value?.lo||0;
 const value=net(root.children[scores.indexOf(score)],base);
 const options=root.children.map((c,i)=>{
  const best=scores[i]===score||(c.kind!=='leaf'&&leads(c,leader,result.stats));
  return {label:c.label,value:best?value:net(c,base),best};
 });
 const winners=options.filter(o=>o.best).map(o=>o.label);
 return {model,result,options,value,winners,choice:winners.length===1?winners[0]:'Tie · '+winners.join(' / ')};
}

// Range trials use the same parser, policy and tie handling as a saved edit.
// Only the verified numeric inputs vary. A second branch scan here would
// explore independent probabilities even where several share one source.
export function decisionTrial(entry){
 const settings=instructions(entry.source);
 return value=>{
  const refs=entry.refs.map(ref=>{
   if(ref.mode==='pinned')return ref;
   const current=value(ref);
   if(ref.prob&&(current<0||current>1))fail('Use a decimal probability from 0 to 1.');
   return {...ref,current};
  });
  const now=outcome(plain(settings.tree,refs),false);
  return {now,...analyseDecision(settings,now,false)};
 };
}

// The saved literal is both the baseline for comparison and the offline
// fallback. A pin is never replaced, even when the latest result is valid.
function decide(record,targets,known,keep){
 const {path,source}=record;
 const {saved,refs,title,currency,settings}=linkedTree(source);
 const refKey=ref=>JSON.stringify([ref.note||path,ref.id]);
 for(const ref of refs){
  const target=targets.get(refKey(ref)),out=target?.result;
  const key=JSON.stringify([ref.note||path,ref.id,ref.unit]);
  const issue=!target?'Missing or ambiguous source. Check the note path and ID.':
   target.error||out.issue||(out.unit!==ref.unit?
    'Expected '+(ref.prob?'a unitless ratio':ref.unit)+', received '+out.unit+'.':
    ref.prob&&(out.value<0||out.value>1)?'Use a decimal probability from 0 to 1.':'');
  if(target){
   target.usedBy.push({path,id:title,name:ref.name,mode:ref.mode});
   ref.measure=target.model?.root;
  }
  ref.issue=issue;
  if(!issue)ref.latest=out.value;
  if(ref.mode==='live'){
   ref.retained=!!issue&&known.has(key);
   ref.current=ref.latest??known.get(key)??ref.saved;
   if(!issue||ref.retained)keep.set(key,ref.current);
  }else ref.current=ref.saved;
 }
 const unverified=refs.some(r=>r.mode==='live'&&r.issue);
 const resolved=plain(settings.tree,refs);
 const before=outcome(saved),now=saved===resolved?before:outcome(resolved);
 // With multiple links the same source may drive more than one branch.
 // Never imply that varying a single branch captures the combined change.
 const thresholds=refs.length===1&&refs[0].prob?
  flipAlong(now.model,{kind:'prob',line:refs[0].i},{lo:0,hi:1}).boundaries:[];
 return {...record,title,currency,...(now.model.min?{min:true}:{}),refs,unverified,before,now,thresholds,resolved,...analyseDecision(settings,now,unverified)};
}

// Metrics may depend on other metrics. Decisions consume their outputs but
// never publish their recommendations as numbers. No implicit feedback loops.
export function resolveCalculations(documents,session={}){
 const metrics=new Map(),records=[];
 for(const [path,blocks] of documents){
  const sources=[];
  for(const {tool,source,recorded} of blocks){
   if(tool==='metrics')sources.push(source);
   records.push({path,tool,source,...(recorded&&{recorded:true})});
  }
  metrics.set(path,sources);
 }
 const entries=calculate(metrics,session.metrics??=new Map()),targets=new Map();
 for(const entry of entries){
  const id=claimedID(entry);
  if(!id)continue;
  const key=JSON.stringify([entry.path,id]);
  targets.set(key,targets.has(key)?null:entry);
 }
 const known=session.decisions||new Map(),keep=session.decisions=new Map();
 let next=0;
 return records.map(record=>{
  if(record.tool==='metrics')return {...entries[next++],tool:'metrics'};
  try{
   if(record.recorded&&record.source.includes('[['))fail('A decision record must contain a fixed copy without links.');
   return decide(record,targets,known,keep);
  }
  catch(error){return {...record,error:error.message}}
 });
}

export function standaloneDecision(entry){
 if(!entry.now||entry.unverified)fail('Resolve unverified inputs before copying this decision.');
 return markdownBlock(entry.now.model.objective?'volvelle-decision':'volvelle tree',entry.resolved.trimEnd());
}

// Replace one explicit reference only, even if the same target supplies
// two different inputs on the same line. A host separately guards the note.
export function repairReference(entry,ref,replacement){
 const [note,id,...extra]=replacement.split('#');
 if(!id||extra.length||!validReference(note,id))fail('Use a local path and ID, for example Team/Rota#hours.');
 const body=lines(entry.source),line=body[ref.i],old='[['+ref.note+'#'+ref.id+']]';
 const end=ref.end??line.trimEnd().length;
 if(line.slice(end-old.length,end)!==old)fail('The reference has changed. Reopen this calculation.');
 body[ref.i]=line.slice(0,end-old.length)+'[['+replacement+']]'+line.slice(end);
 const next=body.join('\n');
 if(next===lines(entry.source).join('\n'))fail('Enter the new note path or figure ID.');
 references({...entry,source:next});
 return next;
}
