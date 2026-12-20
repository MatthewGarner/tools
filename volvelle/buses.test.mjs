import test from 'node:test';
import assert from 'node:assert/strict';
import {analyse,defaults,limit,validate} from './buses-model.js';
import {note,settings,readSettings,readValues,figures,switchChart,proofText} from './buses-note.js';
import {scanFences} from '../assets/figure-fence.js';
import {calculate,metricsIn} from './metrics.js';
import {contenders} from './buses-model.js';
import {parse} from './diagrams/model.js';

const run=changes=>analyse({...defaults,...changes});

test('a split shares one market state and caps each route before taking the average',()=>{
 const m=run();
 assert.deepEqual(m.plans.map(p=>[p.busy,p.quiet,p.mean,p.odds]),[
  [140,140,140,0],[190,170,183,100],[200,140,179,65],[200,100,165,65],[200,60,151,65]
 ]);
 assert.deepEqual(m.selected.loop.busy,{demand:240,rides:100});
 assert.deepEqual(m.selected.line.quiet,{demand:140,rides:100});
 assert.equal(m.selected.wait,60);
 assert.equal(m.best.wait,120);
 assert.equal(m.best.west,1);
 assert.equal(m.plans[4].wait,null);
 assert.equal(m.plans[0].meets,false);
 assert.equal(m.minimum.total,4);
 assert.equal(m.minimum.west,1);
 assert.equal(m.proof.ceiling,143);
});

test('extra service changes potential demand, limited by seats and floored at zero',()=>{
 const m=run({west:1,eastGain:12,quiet:8,seats:40});
 assert.equal(m.selected.line.busy.demand,128);
 assert.equal(m.selected.line.busy.rides,120);
 assert.equal(m.selected.loop.quiet.demand,0);
 assert.equal(m.selected.loop.quiet.rides,0);
 assert.equal(m.selected.quiet,120);
 assert.equal(run({total:7,west:6}).selected.loop.busy.demand,280);
 assert.equal(run({total:7,west:6}).selected.loop.quiet.rides,80);
});

test('a robust split minimises loss against the same possible days and access limits',()=>{
 const m=run({chance:90});
 assert.equal(m.best.west,2);
 assert.equal(m.robust.west,1);
 assert.deepEqual(m.plans.map(p=>p.regret),[null,10,30,70,null]);
 assert.equal(run({chance:100}).plans[2].regret,0);
 assert.equal(run({chance:0}).plans[1].regret,0);
 const strict=run({wait:60});
 assert.deepEqual(strict.plans.map(p=>p.regret),[null,null,0,null,null]);
 assert.equal(strict.minimum.west,2);
 assert.equal(strict.allowed.length,1);
 assert.equal(run({total:1,west:1}).best,undefined);
});

test('removing the access rule compares even the single-route baselines on shared conditions',()=>{
 const m=run({coverage:0,wait:10});
 assert.equal(m.allowed.length,5);
 assert.deepEqual(m.plans.map(r=>r.regret),[60,10,30,70,110]);
 const one=run({coverage:0,target:40});
 assert.equal(one.minimum.total,1);
 assert.equal(one.minimum.west,0);
 assert.equal(one.minimum.wait,null);
 assert.match(proofText(one),/One departure/);
 assert.equal(readSettings(note(one)).coverage,0);
 assert.throws(()=>run({coverage:2}),/whole number/);
});

test('an exact tie in average rides goes to the smaller worst loss',()=>{
 const m=run({chance:75});
 assert.equal(m.plans[1].mean,m.plans[2].mean);
 assert.equal(m.minimum.west,1);
 assert.equal(m.best,m.robust);
});

test('minimum search proves a binding constraint across all totals and handles unreachable requests',()=>{
 const m=run({target:300});
 assert.deepEqual([m.minimum.total,m.minimum.west],[8,5]);
 for(const [edits,reason,kind,expected] of [
  [{target:600},'rides','ceiling',380],
  [{target:300,odds:100},'odds','ceiling',65],
  [{wait:10},'wait','required',24]
 ]){
  const result=run(edits);
  assert.equal(result.minimum,undefined);
  assert.deepEqual(result.proof,{reason,[kind]:expected});
  assert.ok(proofText(result).includes(String(expected)));
 }
 // Distinguish unrounded waits from displayed minutes and compare the
 // inclusive chance and average limits exactly at their boundaries.
 assert.equal(run({wait:39}).minimum.total,8);
 assert.equal(run({wait:40}).minimum.total,6);
 assert.equal(run({target:179,odds:65,wait:60}).minimum.total,4);
 assert.equal(run({target:179,odds:66,wait:60}).minimum.total,5);
});

test('the selected timetable never changes the shared what-if search',()=>{
 const minimum=run().minimum;
 for(let total=1;total<=limit;total++){
  const m=run({total,west:total});
  assert.equal(m.plans.length,total+1);
  assert.ok(m.plans.every((p,i)=>p.west===i&&p.west+p.east===total));
  assert.deepEqual(m.minimum,minimum);
 }
});

test('the portable sources render independently at the smallest, usual and largest service',()=>{
 for(const changes of [{},{west:0,total:1,chance:0},{total:limit,west:limit,chance:100},{target:300,odds:95,west:3,chance:77}]){
  const m=run(changes),text=note(m),source=figures(m);
  assert.deepEqual(readSettings(text.replaceAll('\n','\r\n')),m.input);
  assert.deepEqual(readSettings(settings(m.input)),m.input);
  assert.deepEqual(readValues(new URLSearchParams(m.input)),m.input);
  const {blocks}=scanFences(text,info=>['volvelle-scenarios','volvelle-frontier'].includes(info)?{tool:info}:null);
  assert.equal(blocks.length,2);
  for(const {figure:{tool,source:body}} of blocks){
   const parsed=parse(tool,body);
   assert.equal(body,source[parsed.family]);
   if(parsed.family==='frontier'){
    assert.deepEqual(parsed.rows.map(r=>[r.x,r.y]),m.plans.map(p=>[p.service,p.mean]));
    if(!Object.keys(changes).length)assert.deepEqual(parsed.rows.filter(r=>!r.dominated).map(r=>r.y),[183,179]);
   }else assert.deepEqual(parsed.rows.map(r=>r.value),[m.selected.mean,m.selected.busy,m.selected.quiet]);
  }
  const entries=calculate(new Map([['',metricsIn(text)]]));
  assert.equal(entries.length,1);
  assert.ok(Math.abs(entries[0].result.value-m.selected.mean)<1e-9);
 }
});

test('import accepts only a single complete input block and never treats figure edits as assumptions',()=>{
 const original=note(run());
 assert.equal(readSettings(original.replace('Average = 179','Average = 220')).chance,65);
 assert.equal(readSettings(original.replace('Busy chance (%) = 65','Busy chance (%) = 90')).chance,90);
 assert.throws(()=>readSettings(original+original),/one Saturday/);
 assert.throws(()=>readSettings(original.replace('Total departures = 4','Total departures = 1')),/cannot exceed/);
 assert.throws(()=>readSettings(original.replace('Seats per departure = 50','Seats per departure = 0.2')),/whole number/);
 assert.throws(()=>readSettings(settings(defaults)+'\nWest departures = 1'),/one value/);
 assert.throws(()=>readSettings('No block'),/input block/);
 assert.throws(()=>validate({...defaults,quiet:280}),/quiet day/);
 for(const value of [NaN,Infinity,-1,101,4.5,'42',null])assert.throws(()=>run({chance:value}),/whole number/);
});

test('market thresholds apply the current access limit and preserve even point ties',()=>{
 const chart=run({chance:75});
 const body=switchChart(chart).source;
 assert.ok(note(chart).includes(body));
 assert.deepEqual(parse('volvelle-boundary',body).winners,['1 West / 3 East','2 West / 2 East']);
 assert.equal(switchChart(run({wait:60})).source,undefined);
 assert.match(switchChart(run({wait:60})).why,/only split/);
 assert.match(switchChart(run({wait:20})).why,/No split/);
 assert.deepEqual(contenders([{quiet:0,busy:9},{quiet:2,busy:5},{quiet:3,busy:3},{quiet:1,busy:5}]),
  [{quiet:0,busy:9},{quiet:2,busy:5},{quiet:3,busy:3}]);
 for(let total=1;total<=limit;total++)for(const coverage of [0,1]){
  const {allowed}=run({total,west:0,coverage});
  const eligible=contenders(allowed);
  for(let i=0;i<=100;i++){
   const score=p=>i*p.busy+(100-i)*p.quiet;
   const top=Math.max(...allowed.map(score));
   for(const p of allowed)if(score(p)===top)assert.ok(eligible.includes(p));
  }
 }
});
