import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {compareExperiments} from '../experiment-model.js';
import {festivalNote,festivalTests} from '../experiment-festival.js';
import {planFollowUp} from '../stopping-model.js';
import {stoppingBrief} from '../stopping-handoff.js';
import {blocks} from '../../assets/figure-fence.js';
import {outcome} from '../../volvelle/metric-decision.js';

const source=readFileSync(new URL('../linked/index.html',import.meta.url),'utf8')
 .match(/<textarea[^>]*>([\s\S]*?)<\/textarea>/)[1];
const quick={name:'Quick',n:10,accuracy:.8,secondAccuracy:.8,setup:10,perUnit:2,days:1};
const slow={name:'Longer',n:40,accuracy:.9,secondAccuracy:.9,setup:5,perUnit:3,days:4};
const model=(tests=[quick,slow],dayCost=10,text=source)=>compareExperiments({'':text},{tests,dayCost});
const confirmed={independentGivenOutcome:true};
const quote=m=>planFollowUp(m,confirmed);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' ≠ '+b);

test('a conditional second test pays its fee only on the branch that needs it',()=>{
 const m=model();
 const p=quote(m),[a,b]=p.rows;
 assert.deepEqual(p.leaders,['Quick']);
 near(p.gain,59.6);near(p.oneShot,18);near(p.improvement,41.6);
 near(a.cost,85);near(a.delay,27.6);near(a.days,2.76);near(a.maxDays,5);
 near(a.repeatChance,.44);near(a.afterFee,799.6);
 assert.equal(a.branches[0].next,null);assert.equal(a.branches[1].next.name,'Longer');
 near(a.branches[1].bestNet,41.6/.44);
 near(b.extra,0);near(b.net,-6);near(b.maxDays,4);
 const md=stoppingBrief(m,p);
 assert.match(md,/44% chance of a second test/);
 assert.doesNotMatch(md,/\[\[|#busy|volvelle-metrics/);
 const result=outcome(blocks(md)[0].source,false);
 near(result.value,a.afterFee);assert.equal(result.choice,'Test · Quick');
});
test('three real outcomes, one ambiguous survey report and an unhelpful second test for both waitlist reports',()=>{
 const m=model(festivalTests,10,festivalNote);
 const p=quote(m),[a,b]=p.rows;
 near(p.improvement,0);near(a.afterFee,790);near(b.afterFee,783.325);
 near(b.repeatChance,.4375);near(b.cost,145);near(b.delay,44.375);
 assert.deepEqual(b.branches.map(r=>r.next?.name),[undefined,'Waitlist check',undefined]);
 near(b.branches[1].next.signals[0].chance,.576);
 const tree=blocks(stoppingBrief(m,p))[0];
 assert.match(tree.source,/Mixed → Run Waitlist check/);
 near(outcome(tree.source,false).options[2].value,b.afterFee);
});
test('requires an explicit assumption, a different test and a bounded set of joint reports',()=>{
 for(const value of [false,undefined,1,'true'])assert.throws(()=>planFollowUp(model(),{independentGivenOutcome:value}),/report rates/);
 assert.throws(()=>quote(model([quick])),/two distinct/);
 const wide={reports:Array.from({length:100},(_,i)=>'R'+i),
  conditionals:festivalTests[0].conditionals.map(r=>({...r,probabilities:Array(100).fill(.01)}))};
 assert.throws(()=>quote(model(festivalTests.map(t=>({...t,...wide})),1,festivalNote)),/fewer reports/);
});
test('stop on ties, do not act on impossible reports, never buy perfect evidence twice',()=>{
 const free={setup:0,perUnit:0,days:0};
 const blank={...quick,...free,accuracy:1,secondAccuracy:0};
 const coin={...slow,...free,accuracy:.5,secondAccuracy:.5};
 const tie=quote(model([blank,coin]));
 assert.equal(tie.action,'tie');assert.equal(tie.rows[0].branches[0].next,null);
 assert.equal(tie.rows[0].branches[1],null);
 const perfect={...quick,...free,accuracy:1,secondAccuracy:1};
 const p=quote(model([perfect,slow]));
 near(p.gain,260);near(p.rows[0].extra,0);
 const loss=quote(model([quick,slow],1000));assert.equal(loss.action,'act');near(loss.gain,0);
 const equal=quote(model([quick,{...slow,name:'Late'},{...slow,days:2,setup:25}]));
 const selected=equal.rows[0].branches[1];
 assert.deepEqual(selected.leaders,['Longer','Late']);
 assert.equal(selected.next.name,'Longer');
});

// Independent check. Enumerate whole strategies using joint probabilities
// in the original population, without posteriors or information values.
function direct({choice:c,tests},first){
 const states=c.outcomes??[{payoff:c.x,p:c.p},{payoff:c.y,p:1-c.p}];
 const mass=weights=>weights.reduce((sum,w)=>sum+w,0);
 const terminal=w=>Math.max(c.fallback*mass(w),mass(w.map((x,i)=>x*states[i].payoff)));
 function enumerate(test,prior,respond){
  const rates=test.conditionals?.map(row=>row.probabilities)??
   [[test.accuracy,1-test.accuracy],[1-test.secondAccuracy,test.secondAccuracy]];
  return mass(rates[0].map((_,j)=>respond(prior.map((p,i)=>p*rates[i][j]))))-test.total*mass(prior);
 }
 return enumerate(first,states.map(s=>s.p),w=>Math.max(terminal(w),
  ...tests.filter(t=>t!==first).map(t=>enumerate(t,w,terminal))));
}
test('joint payoff enumeration agrees for 242 asymmetric cost and report choices',()=>{
 for(let i=0;i<=10;i++)for(let j=0;j<=10;j++){
  const tests=[quick,{...slow,accuracy:i/10,secondAccuracy:j/10},{...slow,name:'Third',accuracy:j/10,secondAccuracy:i/10,days:1}];
  for(const m of [model(tests,i),model(festivalTests,i+j,festivalNote.replace('-1600 £',(-1000-j*200)+' £'))]){
   const p=quote(m);
   m.tests.forEach((test,k)=>near(p.rows[k].afterFee,direct(m,test)));
   assert.ok(p.gain<=m.evpi+1e-8&&p.improvement>=0);
  }
 }
});
test('study command reproduces a plan from notes, refuses missing consent and writes standalone Markdown',()=>{
 const req={kind:'followup',notes:{'':festivalNote},tests:festivalTests,dayCost:10};
 const run=(r,...flags)=>spawnSync(process.execPath,['dev/decision-study.mjs',...flags],{input:JSON.stringify(r),encoding:'utf8'});
 assert.equal(run(req).status,2);
 Object.assign(req,confirmed);
 const out=run(req);assert.equal(out.status,0,out.stderr);
 const {markdown,plan}=JSON.parse(out.stdout);
 assert.equal(run(req,'--markdown').stdout,markdown);
 assert.equal(plan.rows[1].branches[1].next.name,'Waitlist check');
});
