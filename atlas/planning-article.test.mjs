import test from 'node:test';
import assert from 'node:assert/strict';
import {render,specimen,change,inspect} from './api.js';
import {parseDate} from '../timeline/parse.js';
import {lossText,p50Text} from '../bets/format.js';

function inline(f,width=320){
 const ctx={width,today:'2027-01-05'};
 const {svg,view,diagnostics}=render(f,{...ctx,article:true});
 const native=render(f,ctx);
 assert.equal(view,native.view);
 assert.deepEqual(diagnostics,native.diagnostics);
 assert.doesNotMatch(svg,/NaN|Infinity|="undefined"/);
 return svg;
}

test('an inline roadmap keeps spans, branch conditions and unambiguous editing targets',()=>{
 const f={tool:'roadmap',source:`title: Test & see
horizons: monthly from Jan 2027 x3
JAN 2027
Core: Ask "A" x2 [bet: opt] -- With a note
FEB 2027
Core: Read [if opt]
MAR 2027
Core: Go [unless opt]`};
 for(const width of [320,660]){
  const svg=inline(f,width);
  assert.match(svg,/data-item-title="Ask &quot;A&quot;"/);
  assert.match(svg,/With a note/);
  assert.match(svg,/if opt/);
  assert.match(svg,/unless opt/);
  const widths=[...svg.matchAll(/<g data-line="\d+"[^>]*><rect [^>]* width="([\d.]+)"/g)].map(m=>Number(m[1]));
  assert.equal(widths.length,3);
  assert.ok(widths[0]>widths[1]*2);
  assert.ok(Math.abs(widths[1]-widths[2])<.01);
 }
 assert.doesNotMatch(inline(change(f,'verdict','off')),/plan forks/);
 const projection={...f,source:'basis: paths "Pilot"; answered fit=yes@2027-01-02; assumed demand=no@2027-01-04\n'+f.source};
 const projected=inline(projection);
 for(const label of ['Delivery projection from Paths','Known · fit = yes','Assumed · demand = no','Today · 5 Jan'])assert.ok(projected.includes(label),label);
 assert.doesNotMatch(inline(change(projection,'date','off')),/Today · /);
 assert.doesNotMatch(inline(change(f,'view','register')),/data-atlas-layout="article"/);
});

test('inline Timeline respects authored clocks, deadlines, verdicts and forecast parameters',()=>{
 const f={tool:'timeline',source:`title: Tentative
today: 2027-03-01
verdict: off
Alpha: Customer study 2027-03-12 .. 2027-03-15 [before: Release] // Ask again
Beta: Release 2027-03-21 [fixed] [lead: 4d]`};
 const svg=inline(f);
 for(const part of ['P50 12 Mar','P90 15 Mar','Ask again','to finish by 21 Mar 2027','Decide by 17 Mar 2027','4 days lead'])assert.ok(svg.includes(part),part);
 assert.match(inline(change(f,'verdict','Keep the review date')),/Keep the review date/);
 const forecast=inline({...f,view:'forecast',level:90,target:parseDate('2027-03-19')},660);
 assert.equal(forecast.match(/<svg /g).length,1);
 assert.match(forecast,/data-atlas-layout="article"/);
 assert.match(forecast,/Chance of finishing/);
 assert.match(forecast,/90% confidence/);
 assert.match(forecast,/19 Mar 2027/);
 assert.doesNotMatch(inline(change(f,'view','register')),/data-atlas-layout="article"/);
});

test('the allocation drawing keeps split medians, shared stress and unscored bets distinct',()=>{
 const f={tool:'bets',source:`unit: £k
Test
  Flip: stake 4, odds 50%, payoff 10
    kill: Miss review [by 2027-11-12]
  Invalid: stake 4, odds 50%, payoff 10-1`};
 const svg=inline(f);
 const {p}=inspect(f);
 assert.ok(p.portfolio.split);
 assert.ok(svg.includes(p50Text(p.portfolio)));
 for(const part of ['£k','2027-11-12','Invalid','Excluded from the simulation'])assert.ok(svg.includes(part),part);
 const sample=specimen('bets'),board=inline(sample,660);
 const {scenarios}=inspect(sample).p;
 for(const key of ['independent','shared']){
  const group=board.split('data-condition="'+key+'"')[1].split('</g>')[0];
  assert.ok(group.includes(lossText(scenarios[key])));
 }
 assert.doesNotMatch(inline(change(sample,'view','quadrant')),/data-atlas-layout="article"/);
});
