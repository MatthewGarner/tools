import {scanFences} from '../assets/figure-fence.js';
import {workshopSource} from '../assets/workshop-brief.js';
import {parse,validDate} from '../case/parse.js';
import {decisionTrial} from '../volvelle/metric-decision.js';
import {amount} from '../volvelle/decision-record.js';

// This recognises an editable handoff format. It cannot authenticate the
// facilitator or anonymise a sentence. Keep a separate human privacy review.
const limits={
 'Group estimates':'Group judgement only. Agreement does not establish accuracy.',
 'Offline estimates':'Facilitator’s account. No individual answers were collected here.'
};
const marker=' Open question or disagreement — ';
const invalid=()=>{throw Error('Use one reviewed finding from Group estimates. Copy Markdown in the workshop, without extra notes, links or participant details.')};
export function readFinding(text){
 if(typeof text!=='string'||text.length>16000)invalid();
 const raw=text.trim();
 let blocks;
 try{({blocks}=scanFences(raw))}catch{invalid()}
 const [block]=blocks;
 if(blocks.length!==1||block.index!==0||block.after!==raw.length||block.info.trim()!=='volvelle case')invalid();
 const {source}=block.figure;
 const model=parse(source);
 const match=/^(Group estimates|Offline estimates) · (\d{4}-\d\d-\d\d)$/.exec(model.title);
 const [claim]=model.claims;
 if(!match||!validDate(match[2])||model.warnings.length||model.claims.length!==1||
    claim.id!=='workshop'||claim.basis!=='judgement'||model.status!=='open')invalid();
 const [,method,prepared]=match;
 const qualification=limits[method];
 if(claim.qualification!==qualification&&!claim.qualification.startsWith(qualification+marker))invalid();
 const concern=claim.qualification.slice((qualification+marker).length);
 const subject=claim.label,finding=claim.detail;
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
 return {method,prepared,subject,finding,qualification:qualification+' This summary cannot establish consensus.',concern};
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
