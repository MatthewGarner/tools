import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {groupBrief} from '../../gauge/brief.js';
import {workshopSource} from '../../assets/workshop-brief.js';
import {markdownBlock} from '../../assets/markdown-block.js';
import {calculationsIn,resolveCalculations} from '../../volvelle/metric-decision.js';
import {recordDecision,records,reviewDecision} from '../../volvelle/decision-record.js';
import {readFinding,checkPoints,probabilities} from '../workshop-estimate.js';

const note=readFileSync(new URL('../linked/index.html',import.meta.url),'utf8')
 .match(/<textarea[^>]*>([\s\S]*?)<\/textarea>/)[1].replaceAll('\n','\r\n');
const decision=text=>resolveCalculations(new Map([['Plan',calculationsIn(text)]]))[1];
const entry=decision(note);
const questions=[{type:'prob',text:'Will it be busy?'},{type:'prob',text:'Private question'}];
const answers=[13,89,42].map((n,i)=>({who:'private-'+i,name:'Private '+i,values:[n,45]}));
const prepared='2026-12-20';
function brief(rows,extra={},second){
 const {method,choices}=groupBrief({questions},rows,second);
 return markdownBlock('volvelle case',workshopSource(method,{...choices[0],...extra},prepared));
}
const choice={made:'2026-12-21',review:'2026-12-30',reason:'Recent data is comparable.',criterion:'A cancellation',action:'Book cover'};

test('the receiving record selects one reviewed finding and keeps disagreement without individual rows or proposed actions',()=>{
 const text=brief(answers.slice(0,2),{note:'Seasonality',question:'Private plan',first:'Private option',needsA:'Private action'});
 const receipt=readFinding(text.replaceAll('\n','\r\n'));
 assert.equal(receipt.subject,'Will it be busy?');assert.equal(receipt.concern,'Seasonality');
 assert.match(receipt.finding,/2 responses.*diverged/);
 assert.doesNotMatch(JSON.stringify(receipt),/private|13%|89%|45%/i);
 assert.match(readFinding(brief(answers.slice(0,1))).finding,/Too few/);
 assert.match(readFinding(brief(answers,{},[{who:'private-0',values:[52,null]}])).finding,/Round 2.*2 carried over/);
 const offline=readFinding(brief(undefined,{detail:'Estimates differed.'}));
 assert.match(offline.qualification,/Facilitator/);
 assert.equal(offline.concern,'');
});

test('reject broad, edited or unsafe input instead of extracting an arbitrary claim',()=>{
 const source=brief(answers);
 for(const text of [source+source,'Private text\n'+source,source.replace('open','decided'),
  source.replace('judgement','observation'),source.replace('detail:','detail: [[Other]]'),
  source.replace('detail:','detail: https://example.invalid/'),source.replace('workshop:','someone:'),
  source.replace('2026-12-20','2026-02-31'),source.replace('detail:','url: /case/\n  detail:')])
  assert.throws(()=>readFinding(text),/reviewed finding/);
});

test('owner scenarios vary matching live probabilities together and leave the recorded input unchanged',()=>{
 const other='  Extra\n    High (p=40% live [[#busy]]): 1200\n    Low (p=rest): 0\n  Rotate';
 const multiple=decision(note.replace('  Rotate',other));
 assert.equal(probabilities(multiple).length,1);
 const {points,summary}=checkPoints(multiple,0,20,80);
 assert.deepEqual(points.map(p=>p.choice),['Rotate','Book cover']);
 assert.match(summary,/Busy probability.*High probability.*20% → Rotate.*80% → Book cover/);
 assert.deepEqual(multiple.refs.map(r=>r.current),[.6,.6]);
 const pin=decision(note.replace(' live ', ' pinned '));
 assert.equal(probabilities(pin).length,0);
 assert.throws(()=>checkPoints(pin,0,10,90),/live/);
 for(const values of [[-1,50],[30,101],[30,20],[50,50],[null,80]])assert.throws(()=>checkPoints(entry,0,...values));
});

test('workshop judgement stays with its own frozen choice through later review and forecast scoring',()=>{
 const workshop={...readFinding(brief(answers.slice(0,2),{note:'Holidays'})),response:'Check comparable weeks.',
  stress:checkPoints(entry,0,20,80).summary};
 const saved=recordDecision(note,entry,{...choice,workshop,chance:'60',event:'More than 50 orders'});
 assert.ok(saved.startsWith(note));
 assert.doesNotMatch(saved.slice(note.length),/private|13%|89%|45%|\/gauge\//i);
 const revised=saved.replace('6 days','2 days'),next=decision(revised);
 const [record]=records(revised,next);
 assert.deepEqual(record.workshop,workshop);
 assert.equal(record.before.choice,'Book cover');assert.equal(next.now.choice,'Rotate');
 assert.equal(record.inputs[0].then,'60%');
 const reviewed=reviewDecision(revised,next,record,{when:'2026-12-31',evidence:'20 orders',reflection:'Use holiday data.',judgement:'No',status:'no'});
 const both=records(recordDecision(reviewed,next,choice),next);
 assert.equal(both[0].prediction.row.status,'no');
 assert.deepEqual(both[0].workshop,workshop);
 assert.equal(both[1].workshop,undefined);
 assert.doesNotMatch(reviewed.replaceAll('\r\n',''),/[\r\n]/);
 for(const change of [{response:''},{concern:''},{response:'/gauge/#session'},{prepared:'2027-01-01'}])
  assert.throws(()=>recordDecision(note,entry,{...choice,workshop:{...workshop,...change}}));
});
