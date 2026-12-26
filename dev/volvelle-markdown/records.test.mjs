import {test} from 'node:test';
import assert from 'node:assert/strict';
import {portfolio,changeBet,reviewPortfolio} from './bets-model.js';
import {briefSections,changeBrief,reviewBrief} from './case-model.js';
import {parse} from '../../case/parse.js';

const allocations=[
 'unit: £','Now','\tA: odds 30 - 50%, PAYOFF 1,000.20–2,500, stake 12.030 \t// keep',
 '\t\tkill: See https://example.org by 2027-02-01   // source',
 'Later','  A: stake 0, odds 0%, payoff 10 // no spending'
].join('\n');

test('bet edits preserve neighbouring amounts, comments, unit and date for duplicate names in separate groups',()=>{
 assert.deepEqual(portfolio(allocations).items.map(r=>r.title),['3 · Now › A','6 · Later › A']);
 const result=changeBet(allocations,3,{name:'$&',odds:'0.125–80%',kill:'Check https://example.net',payoff:'1,000.20–2,500'});
 assert.equal(result.source,allocations.replace('A:',()=>'$&:').replace('30 - 50%','0.125–80%').replace('See https://example.org','Check https://example.net'));
 const next=changeBet(allocations,3,{payoff:'1,020.75 - 3,000',stake:'4.000001',by:''});
 assert.equal(next.source,allocations.replace('1,000.20–2,500','1,020.75 - 3,000').replace('12.030','4.000001').replace(' by 2027-02-01',''));
 const later=changeBet(allocations,6,{odds:'100',kill:'No volunteers',by:'2028-02-29'});
 assert.equal(later.source,allocations.replace('odds 0%','odds 100%')+'\n    kill: No volunteers by 2028-02-29');
 assert.equal(changeBet(later.source,6,{odds:'0',kill:'',by:''}).source,allocations);
 assert.equal(changeBet(allocations,3,{kill:'',by:''}).source,allocations.replace('kill: See https://example.org by 2027-02-01   ',''));
});

test('reject malformed bets and prevent text from changing surrounding grammar',()=>{
 for(const patch of [{odds:'101%'},{odds:'40.1-40'},{stake:'1%'},{stake:'12,34'},{payoff:'-1'},{name:'new:'},
  {name:'first\nnext'},{kill:'fewer // hidden'},{kill:'New by 2030-02-01',by:''},{by:'2027-01'},{kill:''}])
  assert.throws(()=>changeBet(allocations,3,patch),undefined,JSON.stringify(patch));
 assert.throws(()=>changeBet(allocations,2,{name:'B'}));
 const typed=changeBet('unit: £k\nG\n  A: stake 2k to 5k, odds 20 to 40%, payoff 9',3,{stake:'3k-6k',odds:'25 to 45'});
 assert.equal(typed.source,'unit: £k\nG\n  A: stake 3k-6k, odds 25 to 45%, payoff 9');
 const repeated='One\n  A: odds 10%, stake 1, payoff 2, odds 10%';
 assert.throws(()=>changeBet(repeated,2,{odds:'20'}));
 assert.match(portfolio(repeated).warnings[0],/line 2: Odds/);
 assert.match(portfolio(changeBet(allocations,3,{by:'2027-02-29'}).source).warnings[0],/calendar date/);
});

test('compare the portfolio in both outcome scenarios without treating a stop condition as a win',()=>{
 const base='Group\n  A: stake 1, odds 0%, payoff 4\n  B: stake 1, odds 0%, payoff 4';
 const stop=changeBet(base,2,{kill:'No volunteers'}).source;
 assert.match(reviewPortfolio(base,stop),/Independent bets · 100% → 100%.*Bets move together · 100% → 100%/);
 // The 40,000 seeded runs give 49% with one shared draw. Preserve the
 // engine's reported result even when the theoretical value is 50%.
 assert.match(reviewPortfolio(base,base.replaceAll('0%','50%')),/Independent bets · 100% → 25%.*Bets move together · 100% → 49%/);
 assert.match(reviewPortfolio(base,base+'\n  C'),/Excluded from runs · 1/);
});

const brief=[
 'question: Start a pilot?','status: decided','decision: Earlier','Decision: Link -> /tree/#x',
 'Decision: Fund a pilot   // signed','unresolved: Expansion','Review by: 2027-02-20','verdict: Check the pilot first',
 'option wait: Hold off // note','  Costs: Extra time\t// check','  risk: Low uptake',
 'claim return: Readers will return','  basis: Assumption  // no data','  url: https://example.org',
 'review follow-up: First review','  date: 2027-01-05','  decision: Continue','  previous: /tree/#x','// preserve  '
].join('\n');

test('a scope edit targets only the authoritative declaration, preserving earlier decisions, links, aliases and comments',()=>{
 const changed=changeBrief(brief,'scope',{decision:'Recruit ten',unresolved:'Trial length'});
 assert.equal(changed.source,brief.replace('Fund a pilot','Recruit ten').replace('Expansion','Trial length'));
 assert.match(reviewBrief(brief,changed.source),/authorised scope.*remains open/);
 assert.equal(changeBrief(brief,'follow',{'review-by':'2027-02-28'}).source,brief.replace('2027-02-20','2027-02-28'));
 assert.equal(changeBrief(brief,'option:wait',{requires:'$&',label:'Delay'}).source,brief.replace('Extra time',()=>'$&').replace('Hold off','Delay'));
 const claim=changeBrief(brief,'claim:return',{basis:'observation',qualification:'One group'});
 assert.match(claim.source,/basis: observation  \/\/ no data\n  url: https:\/\/example.org/);
 assert.match(reviewBrief(brief,claim.source),/assumption → observation/);
 assert.equal(parse(claim.source).claims[0].qualification,'One group');
});

test('an appended review keeps the old record exact and gets a fresh ID even with repeated submissions',()=>{
 const entry={label:'Second check',date:'2027-02-26',change:'More readers',implication:'Test retention',decision:'Wait'};
 const result=changeBrief(brief,'review',entry).source;
 assert.ok(result.startsWith(brief+'\n\nreview follow-up-2: Second check'));
 const parsed=parse(result);
 assert.equal(parsed.decision,'Fund a pilot');
 assert.equal(parsed.unresolved,'Expansion');
 assert.equal(parsed.reviews.at(-1).decision,'Wait');
 assert.deepEqual(parsed.reviews[0],parse(brief).reviews[0]);
 assert.match(reviewBrief(brief,result),/original decision stays/);
 assert.match(reviewBrief(brief,result.replace('Continue','Stop')),/earlier review changes/);
 assert.equal(parse(changeBrief(result,'review',entry).source).reviews.at(-1).id,'follow-up-3');
 for(const patch of [{date:'2027-02-29'},{change:''},{label:'A\nB'},{implication:'A // B'}])
  assert.throws(()=>changeBrief(brief,'review',{...entry,...patch}));
});

test('ambiguous fields stay available in source and edits cannot author a new link by accident',()=>{
 const long=brief.replace('Extra time','Extra time\n    and money');
 const dual=brief.replace('Extra time','Extra time\n  needs: money');
 for(const source of [long,dual]){
  assert.throws(()=>changeBrief(source,'option:wait',{requires:'Money'}),/Edit source/);
  assert.equal(changeBrief(source,'option:wait',{downside:'Slow'}).source,source.replace('Low uptake','Slow'));
 }
 for(const decision of ['Link -> /map/#a','Done\nstatus: decided','OK // hidden'])
  assert.throws(()=>changeBrief(brief,'scope',{decision}));
 assert.equal(briefSections(parse('// no brief')).length,0);
 assert.throws(()=>changeBrief(brief,'claim:other',{label:'Unknown'}));
});
