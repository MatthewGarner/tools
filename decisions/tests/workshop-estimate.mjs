import {test} from 'node:test';
import assert from 'node:assert/strict';
import {coverNote} from '../linked/examples.js';
import {registerBrief} from '../../premortem/brief.js';
import {rankingBrief} from '../../duel/brief.js';
import {groupBrief} from '../../gauge/brief.js';
import {workshopSource} from '../../assets/workshop-brief.js';
import {markdownBlock} from '../../assets/markdown-block.js';
import {calculationsIn,resolveCalculations} from '../../volvelle/metric-decision.js';
import {recordDecision,records,reviewDecision} from '../../volvelle/decision-record.js';
import {readFinding,checkPoints,probabilities} from '../workshop-estimate.js';

const note=coverNote.trimEnd().replaceAll('\n','\r\n');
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

const reviewed=({method,choices},extra={},index=0)=>
 markdownBlock('volvelle case',workshopSource(method,{...choices[index],...extra},prepared));

test('a premortem keeps its risk and action count without applying a likelihood or carrying the register',()=>{
 const entries=[{kind:'risk',text:'Cover cancels',p:[12.5,40],impact:[1,2],votes:4,
  actions:[{text:'Private action',owner:'Private owner'}]},
  {kind:'risk',text:'Private risk',p:[10,null],actions:[]},
  {kind:'opportunity',text:'Success',essential:true,actions:[]}];
 const risk=registerBrief({entries});
 const handoff=reviewed(risk,{note:'No trained reserve.',first:'Private option',reconsider:'Private plan'});
 const receipt=readFinding(handoff);
 assert.match(receipt.finding,/12.5–40%.*1 action/);
 assert.match(receipt.qualification,/judgement/);
 assert.match(readFinding(reviewed(registerBrief({entries},true))).qualification,/Illustrative example/);
 assert.match(readFinding(reviewed(risk,{},1)).finding,/Unscored/);
 const workshop={...receipt,response:'Train a reserve.'};
 const saved=recordDecision(note,entry,{...choice,workshop});
 assert.match(saved,/- Risk · Cover cancels/);
 assert.doesNotMatch(saved,/private|votes|What if/i);
 const [record]=records(saved,entry);
 assert.deepEqual(record.workshop,workshop);
 assert.equal(record.criterion,choice.criterion);
 assert.equal(record.inputs[0].then,'60%');
 assert.equal(record.before.value,entry.now.value);
 for(const invalid of [reviewed(registerBrief({entries,mode:'success'})),handoff.replace('Premortem','Group estimates'),
  handoff.replace('12.5–40%','40–12.5%'),handoff.replace('12.5–40%','10–130%'),handoff.replace('1 action recorded.','Private owner')])
  assert.throws(()=>readFinding(invalid),/reviewed finding/);
 assert.throws(()=>recordDecision(note,entry,{...choice,workshop:{...workshop,stress:'80%'}}),/scenarios/);
});

test('a provisional ranking retains incomplete, tied or circular comparisons as context for a separate choice',()=>{
 const items=['Rotate','Private option','Private fallback'];
 const duels=[{a:0,b:1,w:0,tag:'Private criterion'}];
 const initial=readFinding(reviewed(rankingBrief({items,duels})));
 assert.match(initial.finding,/Adjacent positions remain unresolved/);
 assert.match(initial.qualification,/1 pairwise comparison\./);
 duels.push({a:1,b:2,w:1},{a:0,b:2,w:2});
 const handoff=reviewed(rankingBrief({items,duels}));
 const settled=rankingBrief({items,duels:[{a:0,b:1,w:0},{a:1,b:2,w:1}]});
 assert.match(readFinding(reviewed(settled,{},2)).finding,/losses -1.*Direct comparisons support/);
 const otherLoop=rankingBrief({items:[...items,'Elsewhere'],duels:[...duels,{a:3,b:2,w:3}]});
 assert.match(readFinding(reviewed(otherLoop)).finding,/Other options form a loop/);
 const receipt=readFinding(handoff);
 assert.match(receipt.finding,/tied score.*in a loop/);
 assert.match(receipt.qualification,/3 pairwise comparisons/);
 assert.equal(receipt.concern,'');
 const workshop={...receipt,concern:'The priorities conflict.',response:'Compare again on service quality alone.'};
 const saved=recordDecision(note,entry,{...choice,workshop});
 assert.match(saved,/- Option · Rotate/);
 const older=saved.replace('- Option · Rotate','- Contender · Rotate');
 assert.deepEqual(records(older,entry)[0].workshop,workshop);
 assert.doesNotMatch(saved,/private|What if/i);
 const [record]=records(saved,entry);
 assert.deepEqual(record.workshop,workshop);
 assert.equal(record.action.label,'Book cover');
 assert.equal(record.before.value,entry.now.value);
 for(const invalid of [handoff.replace('Pairwise ranking','Priority ranking'),handoff.replace('Provisional rank','Winner'),
  handoff.replace('3 pairwise','0 pairwise'),handoff.replace('1 of 3','4 of 3'),handoff.replace('A separate decision is still needed.','Approved.')])
  assert.throws(()=>readFinding(invalid),/reviewed finding/);
 for(const patch of [{response:''},{concern:''},{stress:'50%'}])
  assert.throws(()=>recordDecision(note,entry,{...choice,workshop:{...workshop,...patch}}));
});
