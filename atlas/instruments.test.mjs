import test from 'node:test';
import assert from 'node:assert/strict';
import {fixedContext} from '../dev/embed-interface.mjs';
import {parseDate,fmtDay} from '../timeline/parse.js';
import {dateAt} from '../timeline/forecast/forecast.js';
import {score} from '../timeline/forecast/chart.js';
import {instruments} from './instruments.js';

const {tree,timeline,bets,wardley,case:decision}=instruments;

for(const [tool,native] of Object.entries(instruments))test(tool+' retains metadata and escapes authored text in every layout',()=>{
 const source=native.setting(native.source,'title','<example> & more');
 const f=Object.freeze({tool,source,heading:'Heading',caption:'Caption',id:'pilot'});
 for(const id of Object.keys(native.views)){
  const changed=native.setView(f,id),model=native.inspect(changed);
  assert.equal(model.view,id);
  assert.equal(changed.heading,f.heading);
  assert.equal(changed.caption,f.caption);
  assert.equal(changed.id,f.id);
  if(tool==='timeline'&&id==='review')assert.match(model.warnings.join(' '),/baseline/);
  else assert.deepEqual(model.warnings,[]);
  for(const width of [390,960])for(const dark of [true,false]){
   const svg=native.render(changed,fixedContext({dark,width}),model);
   assert.match(svg,/^<svg [^>]*viewBox="0 0 [\d.]+ [\d.]+"/);
   assert.match(svg,/&lt;example&gt;/);
   assert.doesNotMatch(svg,/<example>|data-edit=|NaN|Infinity|undefined/);
   if(width===390)assert.match(svg,/^<svg [^>]*viewBox="0 0 390 /);
  }
 }
});

test('a setting edit cannot consume a payoff, bet, ignored key, milestone or historical review',()=>{
 for(const [native,key,value,body] of [
  [tree,'title','Choices','Root\n  Title: 12\n  B: 0'],
  [bets,'unit','£','Team\n  Unit: stake 20, odds 50%, payoff 60'],
  [wardley,'title','Landscape','anchor: Reader\ntitle: Ignored after content'],
  [timeline,'style','decisions','Style: Feedback 2027-01-10 .. 2027-01-12'],
  [decision,'decision','Fund a pilot','review scope: History\n  decision: Keep']
 ]){
  const source=native.setting(key+': old // keep\n'+body,key,value);
  assert.equal(source,key+': '+value+' // keep\n'+body);
  assert.equal(native.inspect({source}).m[key],value);
 }
});

test('forecast dates, inverse confidence and exhaustive milestones survive both layout sizes',()=>{
 const f=timeline.setView({source:timeline.source,target:parseDate('2027-02-23'),level:95},'forecast');
 assert.equal(f.source,timeline.source);
 const {p}=timeline.inspect(f,'2030-11-03');
 assert.equal(p.today,parseDate('2027-01-05'));
 assert.equal(p.target,f.target);
 for(const width of [390,960]){
  const svg=timeline.render(f,fixedContext({width}));
  assert.ok(svg.includes(score(p,f.target)));
  assert.ok(svg.includes('95% confidence by '+fmtDay(dateAt(p,95))));
  assert.match(svg,/Retention analysis/);
  assert.match(svg,/Invitation audit/);
  assert.match(svg,/Review meeting/);
 }
 const register=timeline.setView(f,'register');
 assert.deepEqual(register,{source:timeline.source.replace('style: field','style: register')});
});

test('an expired forecast uses the supplied day and keeps the dated field without claiming a chance',()=>{
 const f={source:'Report 2027-01-15 .. 2027-01-16',view:'forecast'};
 const asOf='2027-02-01';
 assert.match(timeline.inspect(f,asOf).warnings.join(' '),/middle dates have passed/);
 const svg=timeline.render(f,{...fixedContext(),today:asOf});
 assert.match(svg,/Report/);
 assert.doesNotMatch(svg,/confidence by/);
});

test('a decision tree reports engine warnings as well as parser diagnostics',()=>{
 const f={source:'currency: pounds\nChoose\n  Run: -4\n    Outcome\n      Paid (p=80%): 14\n      Free (p=60%): 0\n  Wait: 0'};
 const {m,p,warnings}=tree.inspect(f);
 assert.equal(p.policy.get(m.root).label,'Run');
 assert.match(warnings.join(' '),/line 1: currency/);
 assert.match(warnings.join(' '),/probabilities sum to 1\.40/);
});

test('both portfolio lenses retain the same independent and shared simulation results',()=>{
 const f=bets.setView({source:bets.source},'quadrant');
 assert.equal(f.source,bets.source);
 const {p}=bets.inspect(f);
 assert.ok(p.scenarios.shared.pLoss>p.scenarios.independent.pLoss);
 assert.deepEqual(p.scenarios,bets.inspect(bets.setView(f,'board')).p.scenarios);
 const bad=bets.inspect({source:'Team\n  Trial: stake 10, odds 120%, payoff 40'});
 assert.match(bad.warnings[0],/^line 2: Odds.*excluded/);
});

test('Wardley keeps undeclared dependency warnings and renders the ghost',()=>{
 const f={source:'anchor: Reader\nReader -> Missing'};
 assert.match(wardley.inspect(f).warnings.join(' '),/line 2: undeclared.*ghost/);
 assert.match(wardley.render(f,fixedContext()),/Missing/);
});

test('Case respects the authored theme and separates authorisation from the review',()=>{
 const f=decision.setView({source:decision.setting(decision.source,'theme','dark')},'review');
 const svg=decision.render(f,fixedContext({dark:false}));
 assert.equal(svg,decision.render(f,fixedContext({dark:true})));
 assert.match(svg,/Approve £12,000/);
 assert.match(svg,/Keep the pilot private/);
 assert.match(svg,/wider launch needs a separate decision/);
});
