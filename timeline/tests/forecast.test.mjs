import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mergeBias} from '../mergebias.js';
import {EXAMPLES} from '../examples.js';
import {gallery} from '../examples.js';
import {forecast,rankChanges,recovery,project,chance,laneChances,scope,label,dateAt,initialTarget,parseDate,byId,movable,limitations,differences} from '../forecast/forecast.js';
import {range} from '../forecast/chart.js';

const base=forecast(gallery),target=initialTarget(base);
const id=label=>base.model.items.find(i=>i.label===label).srcLine;
const ranking=rankChanges(base,{},target,80);

test('headline and inverse agree with Timeline, including the first qualifying calendar day',()=>{
  for(const src of [gallery,...EXAMPLES.map(e=>e.src)]){
    const f=forecast(src),stats=mergeBias(f.model,f.today);
    if(stats?.d80!=null)assert.equal(dateAt(f,80),stats.d80);
    for(const l of [50,80,95]){
      const d=dateAt(f,l);assert.ok(chance(f,d-1)<l/100&&chance(f,d)>=l/100);
    }
  }
  assert.equal(target,parseDate('2027-03-12'));
  assert.equal(dateAt(base,80),parseDate('2027-03-21'));
  assert.equal(base.clocks[0].day,parseDate('2027-02-12'));
});
test('linked changes propagate, original facts, comments and deadline buffers survive',()=>{
  const move=id('Lighting installed'),follow=id('Gallery installation');
  const next=project(base,{[move]:7});
  assert.equal(byId(next,follow).p50,byId(base,follow).p50+7);
  assert.equal(byId(next,follow).deadline.day,target-3);
  assert.equal(byId(next,move).started,byId(base,move).started);
  assert.equal(byId(next,move).note,byId(base,move).note);
  assert.deepEqual(differences(base,next).map(r=>r.type),['Changed','Downstream']);
  assert.equal(base.text,gallery);
  assert.throws(()=>project(base,{[id('Opening night')]:-7}));
  assert.throws(()=>project(base,{[follow]:-28}));
  assert.equal(project(base,{}),base);
});
test('a scenario recomputes every step, respects locks and never promises the target if it falls short',()=>{
  const result=recovery(base,{},target,79,ranking);
  assert.equal(ranking[0].id,id('Safety inspection'));
  assert.equal(result.meets,true);assert.equal(result.steps.length,4);
  assert.equal(chance(project(base,result.moves),target),result.score);
  const locked=recovery(base,{},target,80,ranking,[id('Safety inspection')]);
  assert.equal(locked.meets,false);assert.ok(!locked.steps.some(a=>a.id===id('Safety inspection')));
});
test('month estimates stay month estimates across year boundaries',()=>{
  const f=forecast(EXAMPLES.find(a=>a.name==='Office move').src);
  const item=f.model.items.find(i=>i.label==='Move-in day');
  const earlier=byId(project(f,{[item.srcLine]:-1}),item.srcLine);
  assert.equal(earlier.rawDates,'2026-12 .. 2027-01');
  assert.equal(range(earlier),'Dec 2026 – Jan 2027');
  assert.equal(rankChanges(f,{},initialTarget(f),80)[0].step,1);
});
test('fixed, completed, single, stale or unplaced estimates cannot manufacture a probability',()=>{
  for(const line of ['Fixed 2028-01-01 [fixed]','Done 2026-01-02 [done]','Point 2028-01-01','Old 2024-01-01 .. 2024-01-02','TBC [after: Missing] [takes: 1w]']){
    const f=forecast('today: 2026-12-15\n'+line);
    assert.equal(chance(f,target),null);assert.equal(dateAt(f,80),null);
    assert.ok(limitations(f).length);
  }
});
test('parallel streams worked out from a common dependency are read together; one with written dates leaves a lower bound',()=>{
  const f=forecast('today: 2026-12-15\nTeam: Source 2027-01-12 .. 2027-01-25\nA: One [after: Source] [takes: 1w..2w]\nB: Two [after: Source] [takes: 2w..6w]');
  assert.equal(f.stats.sharedWork,false);assert.equal(f.stats.linked,true);
  assert.equal(f.stats.lanes.length,2);
  assert.doesNotMatch(limitations(f).join(' '),/lower bound/);
  const written=forecast(f.text.replace('Two [after: Source] [takes: 2w..6w]','Two 2027-02-01 .. 2027-03-01 [after: Source]'));
  assert.equal(written.stats.sharedWork,true);
  assert.match(limitations(written).join(' '),/lower bound/);
});
test('each workstream shows its chance of finishing by the date, and they multiply to the headline',()=>{
  for(const day of [target,parseDate('2027-03-20')]){
    const lanes=laneChances(base,day);
    assert.equal(lanes.length,4);
    assert.ok(Math.abs(lanes.reduce((p,l)=>p*l.p,1)-chance(base,day))<1e-12);
    for(const l of lanes)assert.ok(l.p>=chance(base,day));
  }
  assert.deepEqual(laneChances(base,target).map(l=>[l.name,Math.round(100*l.p)]),[['Exhibition',91],['Collections',91],['Visitor services',87],['Building',76]]);
  const one=forecast('today: 2027-01-01\nWork: Build 2027-02-01 .. 2027-03-01');
  for(const day of [parseDate('2027-02-01'),parseDate('2027-02-20')])assert.equal(laneChances(one,day)[0].p,chance(one,day));
});
test('recovery considers moves shorter than a week when that is all the estimate allows',()=>{
  const f=forecast('title: Five-day launch\ntoday: 2027-01-01\nTest 2027-01-05 .. 2027-01-08\nRelease 2027-01-05 [fixed]');
  const day=parseDate('2027-01-05'),test=f.model.items[0].srcLine,ranked=rankChanges(f,{},day,80);
  assert.equal(ranked[0].gain,null,'the weekly comparison stays strictly weekly');
  const route=recovery(f,{},day,80,ranked);
  assert.equal(route.meets,true);
  assert.deepEqual(route.steps.map(s=>[s.id,s.amount]),[[test,3]]);
  assert.equal(route.score,chance(project(f,{[test]:-3}),day),'agrees with the manual projection');
  assert.ok(route.score>=.8&&chance(project(f,{[test]:-2}),day)<.8,'the smallest final step that reaches the threshold');
  assert.equal(recovery(f,{},day,80,ranked,[test]).steps.length,0,'a locked estimate never moves');
  for(let k=1;k<=6;k++){
    const g=forecast(`today: 2027-01-01\nTest ${['2027-01-0'+(2+k)]} .. 2027-01-20\nRelease 2027-01-25 [fixed]`);
    const d=parseDate('2027-01-20'),r=rankChanges(g,{},d,99),path=recovery(g,{},d,99,r);
    assert.equal(r[0].reach,k);
    assert.ok(path.steps.length&&path.steps.every(s=>s.amount<=k),'no step beyond the permitted range');
    assert.ok(Object.values(path.moves).every(v=>v>=-k),'nor the moves together');
    assert.equal(path.score,chance(project(g,path.moves),d));
  }
});
test('the cover names work left out of the combined chance',async()=>{
  const {brief,windowFor}=await import('../forecast/chart.js'),{scopePage}=await import('../forecast/pages.js');
  const c={bg:'#fff',ink:'#000',muted:'#666',border:'#ccc',accent:'#235'},measure=(t,font)=>t.length*parseFloat(font)*.5;
  const f=forecast('title: Spring release\ntoday: 2027-01-01\nProduct: Checks 2027-03-01 .. 2027-03-02\nEvent: Launch 2027-03-04 [fixed]\nOperations: Deployment 2027-05-01');
  const sc=scope(f),day=parseDate('2027-03-04');
  assert.equal(sc.line,'1 of 2 workstreams modelled');
  assert.equal(sc.left[0],'A single date, so no range to model: Operations (Deployment, 1 May 2027)');
  assert.match(limitations(f)[0],/^Left out of the combined chance: Operations/);
  const svg=brief(f,f,windowFor(f,day),day,80,c,measure);
  assert.match(svg,/1 of 2 workstreams modelled/);assert.match(svg,/Left out: Operations/);
  assert.equal(scopePage(f,c,measure),null,'a short list fits the cover');
  const covered=forecast('today: 2026-12-15\nTeam: Source 2027-01-12 .. 2027-01-25\nLater: Build [after: Source] [takes: 1w..2w]');
  assert.equal(scope(covered).line,'1 of 2 workstreams modelled · 1 counted through a dependency');
  const odd=forecast('today: 2026-12-15\nA: Real 2027-01-12 .. 2027-01-25\nB: Waiting [after: Nowhere] [takes: 1w]\nC: Prep [before: Gate by 1w] [takes: 1w]\nGate 2027-03-01 [fixed]');
  assert.deepEqual(scope(odd).names.sort(),['Prep','Waiting']);
  assert.equal(scope(odd).line,'1 workstream modelled · 2 milestones left out','milestones are not counted as workstreams');
  const unnamed=forecast('today: 2027-01-01\nA: Build 2027-02-01 .. 2027-03-01\nDeploy 2027-05-01');
  assert.deepEqual(scope(unnamed).left,['A single date, so no range to model: Deploy, 1 May 2027']);
  // a list that fits exactly stays whole on the cover, with no continuation page
  const edge=forecast('today: 2027-01-01\nA: Build 2027-02-01 .. 2027-03-01\n'+'Operations'.repeat(11)+'abcd: Deploy 2027-05-01');
  const whole=brief(edge,edge,windowFor(edge,day),day,80,c,measure);
  assert.equal(measure('Left out: '+scope(edge).names[0],'28px'),1736);
  assert.match(whole,new RegExp('Left out: '+'Operations'.repeat(11)+'abcd<'));assert.equal(scopePage(edge,c,measure),null);
  const many=forecast('today: 2027-01-01\nMain: Build 2027-02-01 .. 2027-03-01\n'+Array.from({length:30},(_,k)=>`Site ${k}: Readiness review ${k} 2027-04-0${1+k%9}`).join('\n'));
  const long=brief(many,many,windowFor(many,day),day,80,c,measure);
  assert.match(long,/1 of 31 workstreams modelled/);assert.match(long,/Left out: 30 workstreams, listed after this summary</);
  const page=scopePage(many,c,measure);
  assert.match(page,/What the forecast leaves out/);assert.match(page,/A single date, so no range to model/);assert.match(page,/Site 0 \(Readiness review 0, 1 Apr 2027\)/);
  assert.match(page,/Site 29 \(/,'every name is listed');assert.doesNotMatch(page,/more|Register/);
  const huge=forecast('today: 2027-01-01\nMain: Build 2027-02-01 .. 2027-03-01\n'+Array.from({length:60},(_,k)=>`Site ${k}: Review ${k} 2027-04-0${1+k%9}`).join('\n'));
  assert.match(scopePage(huge,c,measure),/and 22 more</);
});
test('every repeated name reads apart, unplaced milestones included',()=>{
  const f=forecast('today: 2027-01-01\nA: Build 2027-02-01 .. 2027-03-01\nB: Review [after: Missing] [takes: 1w]\nC: Review [after: Nope] [takes: 1w]\nReview · A 2027-02-01 .. 2027-02-10\nA: Review 2027-02-01 .. 2027-02-10\nB: Review 2027-02-01 .. 2027-02-10');
  const names=[...f.model.items,...f.model.unplaced].map(i=>label(f,i));
  assert.equal(new Set(names).size,names.length,names.join(' | '));
  assert.deepEqual(scope(f).names,['Review · B (1)','Review · C']);
});
