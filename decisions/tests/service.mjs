import test from 'node:test';
import assert from 'node:assert/strict';
import {analyse,defaults,limit} from '../../volvelle/buses-model.js';
import {readSettings,readValues,settings} from '../../volvelle/buses-note.js';
import {assess,nextInput,serviceNote,advice,limitsText,crossover,working} from '../service/assessment.js';

const run=(changes={})=>assess({...defaults,...changes});

test('compare the same day twice, preserving the actual pair across demand edits and swaps',()=>{
 const m=run();
 assert.deepEqual(m.pair.days,[
  {key:'busy',chance:65,from:200,to:190,delta:-10},
  {key:'quiet',chance:35,from:140,to:170,delta:30}
 ]);
 const score=({pair:p})=>[p.more,p.same,p.fewer,p.delta];
 assert.deepEqual(score(m),[35,0,65,4]);
 assert.equal(working(m.pair),'65% × (-10) + 35% × 30 = +4 rides.');
 assert.match(crossover(m.pair),/tie at 75%/);
 assert.match(crossover(run({busy:222,quiet:71,east:143}).pair),/between 82% and 83%/);
 const changed=assess(nextInput(m.input,{chance:90}));
 assert.deepEqual(score(changed),[10,0,90,-6]);
 assert.equal(changed.input.other,1);
 const swap=assess(nextInput(changed.input,{west:1}));
 assert.deepEqual(score(swap),[90,0,10,6]);
 assert.equal(swap.input.other,2);
 assert.deepEqual(score(run({chance:100,other:1})),[0,0,100,-10]);
 assert.deepEqual(score(run({chance:0,other:1})),[100,0,0,30]);
 assert.deepEqual(score(run({other:3})),[0,65,35,-14]);
 assert.equal(nextInput(m.input,{total:5}).other,undefined);
});

test('at the minimum total keep the lowest-regret choice feasible and retain the same reference for lost rides',()=>{
 const trial=run({chance:90});
 assert.deepEqual([trial.minimum.total,trial.minimum.west,trial.reliable.west],[4,2,1]);
 assert.equal(trial.input.other,1);
 assert.match(limitsText(trial),/6 rides on average.*30 to 10 rides/);
 const strict=run({chance:90,target:193});
 assert.equal(strict.robust.west,1);
 assert.equal(strict.robust.meets,false);
 assert.equal(strict.reliable.west,2);
 assert.equal(strict.reliable.regret,30);
 assert.match(advice(strict),/Only 2 West \/ 2 East/);
 assert.equal(run({wait:60}).reliable.regret,0);
 const tie=run({chance:75});
 assert.equal(tie.minimum.west,1);
 assert.equal(tie.reliable.west,1);
 assert.equal(run({coverage:0,target:40}).reliable.total,1);
});

test('the best mean alone can significantly overstate an achievable whole target',()=>{
 const m=run({target:600,odds:100});
 assert.equal(m.proof.ceiling,380);
 assert.match(advice(m),/170 rides.*430 rides short/);
 assert.match(limitsText(m),/quiet day.*250 rides/);
 assert.deepEqual(m.changes.map(c=>c.patch),[{target:250}]);
 assert.deepEqual(run({target:300,odds:100}).changes.map(c=>c.patch),[{target:250},{odds:65}]);
 assert.deepEqual(run({wait:10}).changes.map(c=>c.patch),[{wait:20}]);
 const seats=run({target:301,busy:900,quiet:900,east:850,wait:20,seats:20});
 assert.deepEqual(seats.changes.map(c=>c.patch),[{target:240},{seats:26}]);
 assert.deepEqual(seats.changes.map(c=>c.plan.total),[12,12]);
});

test('combined changes preserve reliability, minimise wait relaxation and then maximise target',()=>{
 const patch=changes=>run(changes).changes.map(c=>c.patch);
 assert.deepEqual(patch({wait:10,target:600}),[{wait:20,target:350}]);
 assert.deepEqual(patch({wait:10,target:600,quiet:0,east:0,westGain:0,odds:90}),[{odds:65,wait:20,target:169}]);
 const none=run({busy:0,quiet:0,east:0,westGain:0,wait:10});
 assert.equal(none.minimum,undefined);
 assert.deepEqual(none.changes,[]);
 assert.match(limitsText(none),/no split averages one ride/);
});

// An option can only be called a minimum if the very next tighter
// integer fails. Also check the extreme end of *every* permitted lever,
// so a missing suggestion cannot make the test pass vacuously.
test('each single-setting proposal is complete, sufficient and tight across varied targets',()=>{
 for(let i=0;i<80;i++){
  const input={...defaults,chance:[0,1,45,100,72][i%5],target:1+i*43,
   odds:[100,0,45,87][i%4],seats:1+i*17%200,coverage:i%3===0?0:1,wait:10+i*11%111,
   busy:350+i*13,quiet:i*3,east:i*7,westGain:i%50,eastGain:i%31};
  const m=assess(input);
  assert.equal(m.all.length,limit*(limit+3)/2);
  assert.equal(m.pair.more+m.pair.same+m.pair.fewer,100);
  assert.equal(m.pair.delta,Number((m.pair.alternative.mean-m.selected.mean).toFixed(2)));
  if(m.minimum){
   const options=m.all.filter(p=>p.total===m.minimum.total&&p.meets);
   assert.equal(m.reliable.regret,Math.min(...options.map(p=>p.regret)));
   assert.equal(m.minimum.mean,Math.max(...options.map(p=>p.mean)));
   assert.equal(m.changes.length,0);
   continue;
  }
  const ends={target:1,odds:0,wait:120,seats:200};
  const possible=Object.keys(ends).filter(key=>analyse({...input,[key]:ends[key]}).minimum);
  const offers=m.changes.map(c=>Object.keys(c.patch)).filter(keys=>keys.length===1).flat();
  assert.deepEqual(offers,possible);
  for(const {patch,plan} of m.changes){
   assert.deepEqual(analyse({...input,...patch}).minimum,plan);
   if(Object.keys(patch).length===1){
    const [[key,value]]=Object.entries(patch);
    assert.equal(analyse({...input,[key]:value+Math.sign(input[key]-value)}).minimum,undefined);
   }
  }
 }
});

test('explicit comparisons reopen exactly from a URL or a single authoritative note block',()=>{
 for(const changes of [{other:3},{other:0,target:600,odds:100},{total:12,west:9,other:12,coverage:0}]){
  const m=run(changes),text=serviceNote(m);
  const fromURL=readValues(new URLSearchParams(m.input));
  assert.equal(serviceNote(assess(fromURL)),text);
  const edited=text.replace(/\| Average .+/, '| Average | 0 | 0 |');
  assert.equal(serviceNote(assess(readSettings(edited))),text);
  assert.deepEqual(readSettings(settings(m.input)),m.input);
 }
 assert.throws(()=>run({other:2}),/different alternative/);
 assert.throws(()=>run({other:6}),/total departures/);
 assert.throws(()=>readSettings(settings(defaults)+'\nAlternative West departures = 1.2'),/whole number/);
 assert.equal(run(readSettings(settings(defaults))).input.other,1);
});
