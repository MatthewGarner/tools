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

test('Timeline names the deadline before comparing the odds as written',()=>{
 const svg=inline({tool:'timeline',source:`today: 2026-12-18
Discovery 2026-12-16 .. 2026-12-29 [before: Review]
Review 2027-01-08 [fixed]`},342);
 assert.match(svg,/finish by 8 Jan 2027 \(the day of Review\).*As written/s);
});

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
 for(const label of ['Delivery projection from Conditional plan','Known · fit = yes','Assumed · demand = no','Today · 5 Jan'])assert.ok(projected.includes(label),label);
 assert.doesNotMatch(inline(change(projection,'date','off')),/Today · /);
 assert.doesNotMatch(inline(change(f,'view','register')),/data-volvelle-layout="article"/);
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
 assert.match(forecast,/data-volvelle-layout="article"/);
 assert.match(forecast,/Chance of finishing/);
 assert.match(forecast,/90% confidence/);
 assert.match(forecast,/19 Mar 2027/);
 assert.doesNotMatch(inline(change(f,'view','register')),/data-volvelle-layout="article"/);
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
 assert.doesNotMatch(inline(change(sample,'view','quadrant')),/data-volvelle-layout="article"/);
});

// The screen reader's description can contain dates and labels even when
// there is no corresponding visible text. Check each surface independently.
// A highlighted value is a tspan inside the same visible line.
const labels=svg=>[...svg.matchAll(/<text [^>]*>(.*?)<\/text>/g)].map(m=>m[1].replace(/<\/?tspan\b[^>]*>/g,''));
const alt=svg=>svg.match(/aria-label="([^"]*)"/)[1];

test('a conditional bet names both its gate and the bet it opens',()=>{
 const f={tool:'roadmap',source:`NOW
Core: Recruit [bet: pilot]
NEXT
Core: Invite [if pilot] [bet: club]
LATER
Core: Expand [if club]`};
 for(const width of [260,375,960]){
  const svg=inline(f,width);
  const row=svg.split('data-item-title="Invite"')[1].split('data-line=')[0];
  assert.match(labels(row).join(' '),/if pilot/);
  assert.match(labels(row).join(' '),/bet: club/);
  assert.match(alt(svg),/if pilot/);
 }
 const closed=inline({...f,source:f.source.replace('bet: pilot','bet: pilot lost')});
 const dropped=closed.split('data-item-title="Invite"')[1].split('data-line=')[0];
 assert.match(labels(dropped).join(' '),/club · never ran/);
 assert.match(labels(dropped).join(' '),/pilot did not pay off/);
});

test('a dense calendar keeps its years and undated boundary even when months have no work',()=>{
 const f={tool:'roadmap',source:`verdict: off
horizons: monthly from Nov 2026 x8, Later, On request
JAN 2027
Core: Invite x3
ON REQUEST
Core: Train`};
 for(const width of [260,320,375,660,1120]){
  const svg=inline(f,width);
  for(const surface of [labels(svg).join(' '),alt(svg)]){
   assert.match(surface,/2026/);
   assert.match(surface,/2027/);
   assert.match(surface,/On request/);
  }
 }
});

test('a calendar run and a fixed date break between facts before breaking within them',()=>{
 const f={tool:'roadmap',source:`horizons: monthly from Nov 2026 x8, Later, On request
NOV 2026
Core: Invite [bet: pilot]
JAN 2027
Core: Extend x2 [if pilot] [bet: group]
FEB 2027
Core: Replace [unless pilot] [fixed: 2027-02-22]`};
 for(const width of [260,320,660]){
  const text=labels(inline(f,width));
  for(const fact of ['Runs Jan 2027 — Feb 2027','Fixed 22 Feb 2027'])assert.ok(text.some(s=>s.includes(fact)),fact);
 }
});

test('a forecast says how it treats shared work, separates a bound from the rounded percentage and keeps dates whole',()=>{
 const linked={tool:'timeline',view:'forecast',target:parseDate('2027-01-15'),level:95,source:`today: 2026-12-28
Core: Trial 2026-12-30 .. 2026-12-31
Feedback: Findings [after: Trial] [takes: 1d..2d]
Safety: Report [after: Trial] [takes: 1d..2d]`};
 for(const width of [260,580,960])for(const surface of [labels(inline(linked,width)).join(' '),alt(inline(linked,width))]){
  assert.match(surface,/Includes shared dependencies/);assert.doesNotMatch(surface,/Lower bound|≥/);
 }
 // a finish written as dates does not follow the work it waits on, so the chance is a bound
 const f={...linked,source:linked.source.replace('Report [after: Trial] [takes: 1d..2d]','Report 2027-01-01 .. 2027-01-02 [after: Trial]')};
 for(const width of [260,580,960]){
  const svg=inline(f,width);
  for(const surface of [labels(svg).join(' '),alt(svg)]){
   assert.match(surface,/Lower bound/);
   assert.match(surface,/&gt;99%/);
   assert.doesNotMatch(surface,/≥\s*&gt;/);
  }
  /* 95% by simulation: 0.90 by 1 January in each stream (0.82 for both), 0.98 by 2 January (0.96 for both) */
  assert.ok(labels(svg).some(s=>s.includes('2 Jan 2027')));
 }
});

test('a decision due today remains visible across a year boundary',()=>{
 const f={tool:'timeline',source:`today: 2026-12-31
Team: Meeting 2027-01-04 [fixed] [lead: 4d]`};
 const svg=inline(f);
 for(const surface of [labels(svg).join(' '),alt(svg)]){
  assert.match(surface,/due today/i);
  assert.match(surface,/31 Dec 2026/);
  assert.match(surface,/4 Jan 2027/);
 }
});

test('a month-based field does not turn its midpoint dates into day-level commitments',()=>{
 for(const width of [260,660]){
  const svg=inline({tool:'timeline',source:`today: 2027-01-01
Start 2027-01 [done]
Review 2027-03 [fixed]`},width);
  const words=labels(svg).join(' ');
  assert.match(words,/Done · Jan/);
  assert.match(words,/Fixed · Mar/);
  assert.doesNotMatch(words,/15 (?:Jan|Mar)/);
 }
 const mixed=inline({tool:'timeline',source:`today: 2027-01-01
Meeting 2027-01-08 [fixed]
Publish 2027-03 [fixed]`});
 assert.match(labels(mixed).join(' '),/8 Jan/);
 assert.doesNotMatch(labels(mixed).join(' '),/15 Mar/);
});

test('a wide typeface can stagger even the final two date ticks at the narrowest width',()=>{
 const f={tool:'timeline',source:'today: 2027-06-01\nStart 2026-11-30 [done]\nEnd 2027-11-30 [fixed]'};
 const {svg}=render(f,{width:260,article:true,measure:s=>s.length*10.6});
 const ticks=[...svg.matchAll(/<text [^>]* y="([\d.]+)"[^>]*>30 Nov 202[67]<\/text>/g)];
 assert.equal(ticks.length,2);
 assert.ok(+ticks[1][1]-ticks[0][1]>=12);
});

test('an unplaced milestone never acquires a date or vanishes behind an empty field',()=>{
 for(const placed of ['', '\nTeam: Publish 2027-02-14 [fixed]']){
  const svg=inline({tool:'timeline',source:'Core: Meet the reviewers [after: Unknown] [takes: 1d..3d]'+placed});
  for(const surface of [labels(svg).join(' '),alt(svg)]){
   assert.match(surface,/Not placed/);
   assert.match(surface,/Meet the reviewers/);
  }
  assert.equal(svg.match(/data-line=/g)?.length||0,placed?1:0);
 }
});

test('a contradictory start stays readable without drawing a false duration',()=>{
 const f={tool:'timeline',source:'today: 2027-01-05\nInvite 2027-02-20 .. 2027-03-01 [started: 2027-02-10]'};
 const svg=inline(f);
 assert.match(labels(svg).join(' '),/Check start · 10 Feb 2027/);
 assert.match(alt(svg),/Actual start is after today/);
 assert.doesNotMatch(svg.split('data-line="1"')[1].split('</g>')[0],/v10m0 -5H/);
});

test('an excluded portfolio never prints a zero stake or a pretend chance of loss',()=>{
 const f={tool:'bets',source:`Library
  Lending: stake 5, odds 120%, payoff 20`};
 const svg=inline(f);
 assert.match(labels(svg).join(' '),/No bets scored/);
 assert.match(alt(svg),/Excluded from the simulation/);
 assert.doesNotMatch(alt(svg),/chance of loss/);
 // One scored bet alone is deliberately not a concentration finding.
 const partial=inline({...f,source:'verdict: auto\n'+f.source+'\n  Trial: stake 4, odds 75%, payoff 20\n  Backup: stake 1, odds 50%, payoff 2'});
 assert.match(alt(partial),/80% of scored stake/);
});

test('wide outcomes keep each percentile beside its amount at note width',()=>{
 const f={tool:'bets',source:`Library
  Lending: stake 245000, odds 50%, payoff 999999`};
 for(const width of [260,320,660]){
  const svg=inline(f,width);
  assert.ok(labels(svg).some(s=>s.includes('P50 '+p50Text(inspect(f).p.portfolio))));
 }
});

test('a tiny stake in large units keeps enough precision for the headline',()=>{
 const svg=inline({tool:'bets',source:`unit: £m
Core
  Reading groups: stake 0.0005, odds 70%, payoff 0.001`});
 assert.match(labels(svg).join(' '),/Total stake 0.0005/);
});

test('a dominant bet cannot claim all the stake while another is funded',()=>{
 const svg=inline({tool:'bets',source:`verdict: auto
Core
  Lending: stake 245000, odds 50%, payoff 999999
  Support: stake 0.02, odds 25%, payoff 0.21`});
 for(const surface of [labels(svg).join(' '),alt(svg)])assert.match(surface,/over 99% of total stake/);
});

test('a decision brief preserves qualifications, option context and reference limits in its accessible name',()=>{
 const f={tool:'case',source:`title: The library
question: Should we lend tools?
constraints: Members only
reconsider: Stop if the desk closes

claim demand: Readers return
  basis: assumption
  detail: Check monthly
  qualification: One site
  assumptions: A staffed desk
  url: /timeline/

claim branches: Consider both alternatives
  basis: judgement
  url: /paths/#trialmodel

option trial: Lending
  requires: Staff cover
  downside: Breakages
review later: After the pilot
  decision: Start again`};
 for(const width of [260,620,960]){
  const svg=inline(f,width);
  for(const surface of [labels(svg).join(' '),alt(svg)]){
   for(const detail of ['Should we lend tools?', 'Check monthly', 'One site', 'A staffed desk', 'Timeline', 'No saved model',
    'Conditional plan', 'Unverified model',
    'Lending', 'Staff cover', 'Breakages', 'Members only', 'Stop if the desk closes'])assert.ok(surface.includes(detail),detail);
   assert.doesNotMatch(surface,/Start again|trialmodel/);
  }
 }
});
