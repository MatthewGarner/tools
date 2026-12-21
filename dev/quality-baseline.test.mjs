import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {blocks,render} from '../volvelle/api.js';
import {compare} from './quality-baseline.mjs';

const samples=()=>[97,100,103].map(frame=>({frame,interaction:50}));
const fixture=()=>({
 conditions:{runs:3,width:390,chromium:'test',webkit:'test'},
 chromium:{map:samples(),linked:samples()},
 webkit:{map:samples(),linked:samples()}
});

test('flag sustained startup and interaction slowdowns separately from noise',()=>{
 const current=fixture();
 current.chromium.map[2].frame=900; // One outlier leaves the median alone.
 for(const row of current.chromium.linked)row.frame+=18; // Below 20%.
 for(const row of current.webkit.map)row.interaction+=15; // Below one frame.
 assert.equal(compare(fixture(),current).some(row=>row.review),false);
 for(const row of current.webkit.linked){row.frame+=60;row.interaction+=25}
 const flagged=compare(fixture(),current).filter(row=>row.review);
 assert.deepEqual(flagged.map(r=>[r.engine,r.journey,r.measure,r.delta]),[
  ['webkit','linked','frame',60],['webkit','linked','interaction',25]
 ]);
});

test('refuse incomparable or incomplete evidence',()=>{
 const prior=fixture();
 prior.conditions.width=1280;
 assert.throws(()=>compare(prior,fixture()),/conditions changed/);
 delete prior.webkit.map[0].interaction;
 prior.conditions.width=390;
 assert.throws(()=>compare(prior,fixture()),/Invalid timing samples for webkit map interaction/);
 prior.webkit.map.pop();
 assert.throws(()=>compare(prior,fixture()),/Invalid timing samples/);
});

test('the narrow fixtures draw the difficult cases, including a real threshold near zero',()=>{
 const fixtures=blocks(readFileSync(new URL('./quality-baseline.md',import.meta.url),'utf8'));
 assert.deepEqual(fixtures.map(f=>f.tool),['map','tree','roadmap']);
 const drawings=fixtures.map(f=>{
  const {svg,diagnostics}=render(f,{width:260,article:true,today:'2027-01-05'});
  assert.deepEqual(diagnostics,[],f.tool);
  return Array.from(svg.matchAll(/<text [^>]*>(.*?)<\/text>/g),m=>m[1]).join('').replaceAll(/\s/g,'');
 });
 assert.match(drawings[0],/OvernightReplacementCoachAvailability/);
 // -12500 + 12345678p + 300(1-p) = 0. Rounding to 0.00 made the flip impossible.
 assert.match(drawings[1],/departure\)&lt;0\.00099/);
 assert.match(drawings[2],/caféandwaitingroom/);
});
