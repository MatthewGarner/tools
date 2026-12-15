import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mergeBias} from '../mergebias.js';
import {EXAMPLES} from '../examples.js';
import {gallery} from '../examples.js';
import {forecast,rankChanges,recovery,project,chance,dateAt,initialTarget,parseDate,byId,movable,limitations,differences} from '../forecast/forecast.js';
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
  assert.equal(dateAt(base,80),parseDate('2027-03-20'));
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
  const result=recovery(base,{},target,80,ranking);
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
test('parallel streams with a common dependency are marked as a lower bound',()=>{
  const f=forecast('today: 2026-12-15\nTeam: Source 2027-01-12 .. 2027-01-25\nA: One [after: Source] [takes: 1w..2w]\nB: Two [after: Source] [takes: 2w..6w]');
  assert.equal(f.stats.sharedWork,true);
  assert.equal(f.stats.lanes.length,2);
  assert.match(limitations(f).join(' '),/lower bound/);
});
