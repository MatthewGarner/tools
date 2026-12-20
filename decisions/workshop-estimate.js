import {scanFences} from '../assets/figure-fence.js';
import {workshopSource,workshopSubject,dissentMarker} from '../assets/workshop-brief.js';
import {parse,validDate} from '../case/parse.js';
import {decisionTrial} from '../volvelle/metric-decision.js';
import {amount} from '../volvelle/decision-record.js';

// This recognises an editable handoff format. It cannot authenticate the
// facilitator or anonymise a sentence. Keep a separate human privacy review.
const limits={
 'Group estimates':'Group judgement only. Agreement does not establish accuracy.',
 'Offline estimates':'Facilitator’s account. No individual answers were collected here.'
};
const invalid=()=>{throw Error('Use one reviewed finding from Group estimates, a premortem risk or a pairwise ranking. Copy Markdown without extra notes, links or participant details.')};

// These are the short, fixed summaries from registerBrief and rankingBrief.
// Validate their shape. An open opportunity or computed priority cannot
// supply a risk or a pairwise comparison. Numbers here always stay in prose.
function riskLimit(detail,qualification){
 const risk=/^(?:Unscored risk|Risk with an estimated likelihood of ([\d.e+-]+)–([\d.e+-]+)%)\. (\d+) (actions?) recorded\.$/.exec(detail);
 const limits=/^(Illustrative example\. )?A possible failure raised in a premortem\. Its likelihood is a judgement\.$/.exec(qualification);
 if(!risk||!limits||risk[4]!==('1'===risk[3]?'action':'actions'))invalid();
 if(!risk[1])return qualification;
 const low=Number(risk[1]),high=Number(risk[2]);
 if(!(0<=low&&low<=high&&high<=100)||String(low)!==risk[1]||String(high)!==risk[2])invalid();
 return (limits[1]||'')+'The 90% range is a workshop judgement. Decision probabilities stay unchanged.';
}

function rankingLimit(detail,qualification){
 const count=/^A priority judgement from ([1-9]\d*) pairwise (comparisons?)\. A separate decision is still needed\.$/.exec(qualification);
 const rank=/^Provisional rank ([1-9]\d*) of ([1-9]\d*)( \(tied score\))?\. Wins minus losses (-?\d+)\.(.*)$/.exec(detail);
 if(!count||!rank||count[2]!==('1'===count[1]?'comparison':'comparisons'))invalid();
 const played=Number(count[1]),size=Number(rank[2]);
 if(!Number.isSafeInteger(size)||!Number.isSafeInteger(played)||Number(rank[1])>size||
  Math.abs(Number(rank[4]))>played)invalid();
 const support=rank[5].replace(/ (?:This option is in a loop|Other options form a loop)\.$/,'');
 if(rank[3]?support:![' Direct comparisons support adjacent positions.',' Adjacent positions remain unresolved.'].includes(support))invalid();
 return qualification+' A ranking gives no probability of success.';
}

function limitation(method,detail,qualification){
 switch(workshopSubject(method)){
  case 'Risk': return riskLimit(detail,qualification);
  case 'Contender': return rankingLimit(detail,qualification);
  case 'Question':
   if(qualification!==limits[method])invalid();
   return qualification+' This summary cannot establish consensus.';
  default: invalid();
 }
}
export function readFinding(text){
 if(typeof text!=='string'||text.length>16000)invalid();
 const raw=text.trim();
 let blocks;
 try{({blocks}=scanFences(raw))}catch{invalid()}
 const [block]=blocks;
 if(blocks.length!==1||block.index!==0||block.after!==raw.length||block.info.trim()!=='volvelle case')invalid();
 const {source}=block.figure;
 const model=parse(source);
 const match=/^([^·]+) · (\d{4}-\d\d-\d\d)$/.exec(model.title);
 const [claim]=model.claims;
 if(!match||!validDate(match[2])||model.warnings.length||model.claims.length!==1||
    claim.id!=='workshop'||claim.basis!=='judgement'||model.status!=='open')invalid();
 const [,method,prepared]=match;
 const [qualification]=claim.qualification.split(dissentMarker,1);
 const concern=claim.qualification.slice(qualification.length+dissentMarker.length);
 const subject=claim.label,finding=claim.detail;
 const limit=limitation(method,finding,qualification);
 const first=model.options.find(o=>o.id==='a'),second=model.options.find(o=>o.id==='b');
 // Accept optional planning lines only in their original places. Never
 // transfer the suggested options, dates, actions or extra parts of a brief.
 let expected;
 try{
  expected=workshopSource(method,{label:subject,detail:finding,qualification,note:concern,
   question:model.question,reconsider:model.reconsider,by:model.reviewBy,
   first:first?.label,needsA:first?.requires,second:second?.label,needsB:second?.requires},prepared);
 }catch{invalid()}
 if(expected!==source||/https?:|www\.|\[\[|\]\]|@|[\p{Cf}]/iu.test(source))invalid();
 return {method,prepared,subject,finding,qualification:limit,concern};
}

// A scenario is the decision owner's input, independent of the workshop
// summary. Follow the selected probability wherever that live output is
// used. Pinned probabilities and every other measurement remain unchanged.
const same=(entry,a,b)=>b.prob&&b.mode==='live'&&a.id===b.id&&(a.note||entry.path)===(b.note||entry.path);
export function probabilities(entry){
 return entry.refs.filter((ref,i,all)=>ref.prob&&ref.mode==='live'&&
  all.findIndex(other=>same(entry,ref,other))===i);
}
export function checkPoints(entry,index,low,high){
 const selected=probabilities(entry)[index];
 if(!selected||!entry.now||entry.unverified)throw Error('Choose a verified live probability.');
 if(![low,high].every(n=>Number.isFinite(n)&&n>=0&&n<=100)||low>=high)
  throw Error('Enter two percentages from 0 to 100, with the lower one first.');
 const uses=ref=>same(entry,selected,ref);
 const title=entry.refs.filter(uses).map(r=>r.name).join(' and ');
 const trial=decisionTrial(entry);
 const points=[low,high].map(percent=>{
  const {now}=trial(ref=>uses(ref)?percent/100:ref.current);
  return {percent,choice:now.choice,value:now.value};
 });
 const outcomes=points.map(r=>r.percent+'% → '+r.choice+' ('+amount(r.value,entry.currency)+')');
 const summary='Author’s scenarios for '+title+' · '+outcomes.join(' · ')+'.';
 return {points,summary};
}
