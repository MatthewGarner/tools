import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,analyse,limit} from '../../volvelle/buses-model.js';
import {settings,readSettings} from '../../volvelle/buses-note.js';
import {assess,nextInput,serviceNote} from '../service/assessment.js';
import {readServiceParams,serviceParams,readServiceSettings,serviceSettings} from '../service/robustness.js';
import {demandNote,reason,binding} from '../service/check-note.js';

const base=Object.freeze({busy:260,quiet:60,east:140,chance:65});
const quieter=Object.freeze({...base,chance:25});
const east=Object.freeze({...base,east:105});
const run=(fields={})=>assess({...defaults,estimates:[quieter,east],...fields});

test('the same split must work every time, even when individual minima need fewer departures',()=>{
 assert.equal(run({estimates:[quieter]}).study.minimum.total,4);
 assert.equal(run({estimates:[east]}).study.minimum.total,4);
 const m=run(),s=m.study;
 assert.equal(m.minimum.total,4,'the base calculation is still independent');
 assert.equal(s.sameFleet,undefined);
 assert.deepEqual([s.minimum.west,s.minimum.east,s.minimum.mean,s.minimum.regret],[2,3,184,45]);
 assert.deepEqual(s.minimum.results.map(r=>[r.plan.mean,r.plan.odds,r.target]),[[219,100,219],[195,100,180],[184,65,184]]);
 assert.equal(s.minimum.target,180,'the smallest average need not bind the whole target');
 assert.match(binding(m),/Estimate A.*180 rides.*25%.*60%.*quiet/);
 assert.equal(s.bound.target,148);
 assert.deepEqual(s.selected.results.map(r=>r.plan.meets),[true,false,true]);
 assert.equal(run({estimates:[east,quieter]}).study.minimum.west,2);
 assert.deepEqual(assess({...defaults}).study,undefined);
 assert.equal(assess({...defaults,estimates:[]}).study,undefined);
});

test('captured demand stays fixed as the base changes, while shared service inputs remain live',()=>{
 const m=run();
 const next=assess(nextInput(m.input,{busy:350,quiet:70,east:160,chance:0,seats:60,westGain:12,eastGain:5}));
 assert.deepEqual(next.input.estimates,[quieter,east]);
 assert.deepEqual(next.study.selected.results.map(r=>[r.chance,r.plan.loop.busy.demand,r.plan.line.quiet.demand]),
  [[0,326,150],[25,236,130],[65,236,95]]);
 for(const r of next.study.selected.results)assert.equal(r.plan.line.capacity,120);
 const selected=assess(nextInput(next.input,{total:7,west:1}));
 assert.deepEqual(selected.study.minimum,next.study.minimum);
 assert.equal(selected.study.sameFleet.total,7);
});

test('impossible waits, zero demand, no coverage and exact reliability thresholds remain separate',()=>{
 const forced=run({wait:10});
 assert.equal(forced.study.shown,undefined);
 assert.match(reason(forced),/24 departures/);
 assert.equal(binding(forced),'');
 const zero=run({estimates:[{busy:0,quiet:0,east:0,chance:0}],westGain:0,eastGain:0});
 assert.equal(zero.study.minimum,undefined);
 assert.equal(zero.study.bound.target,0);
 assert.match(binding(zero),/one-ride target fails in Estimate A/);
 const one=run({coverage:0,target:1,odds:0});
 assert.equal(one.study.minimum.total,1);
 assert.equal(one.study.minimum.wait,null);
 assert.match(reason(one),/no service/);
 const tied=run({estimates:[quieter],odds:25});
 assert.equal(tied.study.selected.results[1].target,155);
 assert.equal(run({estimates:[quieter],odds:26}).study.selected.results[1].target,140);
 const no=run({target:600});
 assert.equal(no.study.bound.target,250);
 assert.equal(run({target:251}).study.minimum,undefined);
 assert.equal(run({target:250}).study.minimum.total,12);
});

// Independent enumeration tests the displayed fallback and tie breaks.
// Regret is against wait-eligible plans in the same market, never a
// different estimate or a day to which that estimate assigns zero chance.
function brute(v){
 const estimates=[v,...v.estimates];
 const candidates=[];
 const cases=estimates.map(e=>analyse({...v,...e}).all);
 for(let i=0;i<cases[0].length;i++){
  const plans=cases.map(rows=>rows[i]);
  const {total,west,service}=plans[0];
  if(!plans[0].access)continue;
  const losses=plans.flatMap((p,j)=>{
   const allowed=cases[j].filter(q=>q.total===total&&q.access);
   const loss=key=>Math.max(...allowed.map(row=>row[key]))-p[key];
   return [estimates[j].chance>0?loss('busy'):0,estimates[j].chance<100?loss('quiet'):0];
  });
  function fits(target){
   return plans.every((p,j)=>{
    const chance=estimates[j].chance;
    const mean=p.busy*chance+p.quiet*(100-chance);
    const hit=(p.busy>=target?chance:0)+(p.quiet>=target?100-chance:0);
    return mean>=100*target&&hit>=v.odds;
   });
  }
  let low=0,high=total*v.seats+1;
  while(high-low>1){
   const mid=Math.floor((low+high)/2);
   if(fits(mid))low=mid;
   else high=mid;
  }
  candidates.push({total,west,service,regret:Math.max(...losses),mean:Math.min(...plans.map(p=>p.mean)),target:low});
 }
 function best(rows){
  // Filter one criterion at a time so equalities are resolved explicitly.
  for(const [key,pick] of [['total',Math.min],['regret',Math.min],['mean',Math.max],['service',Math.max],['west',Math.min]]){
   const n=pick(...rows.map(p=>p[key]));
   rows=rows.filter(p=>p[key]===n);
  }
  return rows[0];
 }
 const feasible=candidates.filter(p=>p.target>=v.target);
 const minimum=best(feasible);
 const smaller=candidates.filter(p=>!minimum||p.total<minimum.total);
 const target=Math.max(...smaller.map(p=>p.target));
 return {minimum,sameFleet:best(feasible.filter(p=>p.total===v.total)),bound:best(smaller.filter(p=>p.target===target))};
}
test('all 90 schedules agree with independent chance, ceiling and worst-day checks across demand profiles',()=>{
 for(let i=0;i<96;i++){
  const total=i%limit+1;
  const v={...defaults,total,west:Math.floor(total/2),chance:[0,1,65,100][i%4],
   odds:[100,0,60,1,45][i%5],wait:10+(i*11)%111,coverage:i%3?1:0,seats:1+(i*17)%200,
   target:1+(i*43)%410,westGain:i%20,eastGain:i%9,
   estimates:[{busy:100+i*5,quiet:i,east:639-i*6,chance:[0,75,100][i%3]},
    {busy:900-i*3,quiet:14+i*2,east:3+i*4,chance:[100,0,5][i%3]}]};
  const s=assess(v).study;
  for(const [key,want] of Object.entries(brute(v))){
   if(!want)assert.equal(s[key],undefined);
   else for(const field of Object.keys(want))assert.equal(s[key][field],want[field],key+' '+field+' trial '+i);
  }
 }
});

test('both notes and the fragment preserve one authoritative set of inputs and the exact pair',()=>{
 for(const m of [run(),run({target:600,other:3}),run({wait:10}),run({coverage:0,estimates:[quieter,east,{...base,chance:0}]})]){
  for(const text of [serviceSettings(m.input),serviceNote(m),demandNote(m)]){
   const altered=text.replace('| Base | 260','| Base | 50').replaceAll('\n','\r\n');
   const reopened=assess(readServiceSettings(altered));
   assert.deepEqual(reopened.input,m.input);
   assert.equal(demandNote(reopened),demandNote(m));
   assert.equal(serviceNote(reopened),serviceNote(m));
   assert.equal(String(serviceParams(reopened.input)),String(serviceParams(m.input)));
  }
  assert.deepEqual(readServiceParams(serviceParams(m.input)),m.input);
  assert.doesNotMatch(demandNote(m),/NaN|Infinity|undefined/);
 }
 const plain=assess(defaults);
 assert.equal(serviceSettings(plain.input),settings(plain.input));
 assert.deepEqual(readServiceSettings(serviceNote(plain)),readSettings(serviceNote(plain)));
});

test('malformed estimates fail before they can change a service limit or hide a case',()=>{
 const text=demandNote(run());
 for(const input of [text+text,text.replace('260, 60, 140, 25','1, 2, 3, 4'),
  text.replace('Estimate A (West','Estimate C (West'),text.replace('Estimate B (West','Estimate A (West'),
  text.replace('260, 60, 140, 25','260, 60, 105, 65'),text.replace('260, 60, 140, 25','260, 60, 2.5, 5')
 ])assert.throws(()=>readServiceSettings(input));
 for(const estimates of [null,{},[quieter,quieter],[quieter,east,base,{...base,east:10}],
  [{...base,target:1}],[{...base,chance:110}],[{...base,east:-1}],[{busy:100,quiet:20,east:2}]]){
  assert.throws(()=>run({estimates}));
 }
 const params=serviceParams(run().input);
 params.append('estimate','20,35,1,50');
 assert.throws(()=>readServiceParams(params),/quiet day/);
});
