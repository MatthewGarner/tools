import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {HANDOFF_CONTRACTS, HANDOFF_SOURCE_MANIFEST, REQUIRED_CONTRACT_FIELDS, contractValidationErrors} from './handoff-contracts.mjs';
import {parse as parseMap} from '../map/parse.js';
import {resolve as resolveMap} from '../map/zones.js';
import {readout as mapReadout} from '../map/readout.js';
import {readFigure} from '../decisions/figure-entry.js';
import {gaugeHandoff} from '../map/handoff.js';
import {parse as parseGauge} from '../gauge/parse.js';
import {sessionStats} from '../gauge/engine.js';
import {fermiHandoff} from '../gauge/handoff.js';
import {unpackScen} from '../fermi/state.js';
import {parse as parseTimeline, parseDate} from '../timeline/parse.js';
import {premortemHandoff} from '../timeline/handoff.js';
import {toLink, fromLink} from '../premortem/links.js';
import {parse as parseRoadmap} from '../roadmap/parse.js';
import {roadmapToPathsStarter} from '../roadmap/handoff-paths.js';
import {parse as parsePaths} from '../paths/parse.js';
import {inspectRoadmapProjection, projectionAcceptance, buildRoadmapProjection} from '../paths/handoff-roadmap.js';

import {parse as parseBrief} from '../case/parse.js';
import {workshopSource} from '../assets/workshop-brief.js';
import {groupBrief} from '../gauge/brief.js';
import {rankingBrief} from '../duel/brief.js';
import {registerBrief} from '../premortem/brief.js';
import {priorityBrief} from '../rank/brief.js';
import {simulate} from '../rank/engine.js';
import {planUnits} from '../rank/units.js';

function assertDeepFrozen(value, seen = new Set()){
  if(value == null || typeof value !== 'object' || seen.has(value)) return;
  seen.add(value); assert.equal(Object.isFrozen(value), true);
  for(const key of Reflect.ownKeys(value)) assertDeepFrozen(value[key], seen);
}

test('every visible handoff has one complete, immutable contract and real test evidence', () => {
  assert.equal(new Set(HANDOFF_CONTRACTS.map(contract => contract.id)).size, HANDOFF_CONTRACTS.length);
  assertDeepFrozen(HANDOFF_CONTRACTS);
  for(const contract of HANDOFF_CONTRACTS){
    for(const field of REQUIRED_CONTRACT_FIELDS) assert.ok(contract[field], `${contract.id} needs ${field}`);
    assert.deepEqual(contractValidationErrors(contract), [], contract.id);
    assert.ok(readFileSync(new URL('../' + contract.evidence, import.meta.url), 'utf8').length > 0,
      `${contract.id} evidence must remain present`);
  }
});

function attribute(tag, name){
  return tag.match(new RegExp(`\\b${name}="([^"]+)"`))?.[1] || null;
}

function discoveredVisibleHandoffs(){
  const root = new URL('../', import.meta.url);
  const found = [];
  for(const entry of readdirSync(root)){
    const html = new URL(`../${entry}/index.html`, import.meta.url);
    try{
      const source = readFileSync(html, 'utf8');
      for(const tag of source.matchAll(/<button\b[^>]*>/g)){
        const contractId = attribute(tag[0], 'data-handoff-contract');
        if(contractId) found.push({contractId, sourceActionId: attribute(tag[0], 'id'), sourceFile: `${entry}/index.html`});
      }
    }catch{}
    const app = new URL(`../${entry}/app.js`, import.meta.url);
    try{
      const source = readFileSync(app, 'utf8');
      for(const match of source.matchAll(/([A-Za-z_$][\w$]*)\.id = '([^']+)';[^\n]*?\1\.dataset\.handoffContract = '([^']+)'/g)){
        found.push({contractId: match[3], sourceActionId: match[2], sourceFile: `${entry}/app.js`});
      }
    }catch{}
  }
  return found.sort((a, b) => a.contractId.localeCompare(b.contractId));
}

/* Discover egress from executable source, not from an attribute which a future
 * author could omit. `handoffHref()` is the shared URL-local handoff route;
 * Timeline deliberately uses its target's codec then assigns location.href.
 * Either form is a cross-tool egress that must earn exactly one contract. */
function discoveredHandoffEgresses(){
  const root = new URL('../', import.meta.url);
  const found = [];
  for(const entry of readdirSync(root)){
    const files = [`${entry}/app.js`, ...(entry === 'gauge' ? ['gauge/session.js'] : [])];
    for(const file of files){
      let source;
      try{ source = readFileSync(new URL('../' + file, import.meta.url), 'utf8'); }catch{ continue; }
      // Decisions uses a one-shot channel so the document never enters the link.
      for(const match of source.matchAll(/\bopenDecision\(\s*['"](tree|map)['"]/g)){
        assert.equal(entry,match[1]);
        found.push({source:entry,target:'decisions/linked',sourceFile:file});
      }
      for(const match of source.matchAll(/handoffHref\(\s*['"]\/([a-z0-9-]+)\//g))
        found.push({source:entry, target:match[1], sourceFile:file});
      for(const match of source.matchAll(/location\.href\s*=\s*['"]\/([a-z0-9-]+)\//g))
        found.push({source:entry, target:match[1], sourceFile:file});
    }
  }
  return found.sort((a, b) => `${a.source}\0${a.target}\0${a.sourceFile}`
    .localeCompare(`${b.source}\0${b.target}\0${b.sourceFile}`));
}

function routeEndpoints(route){
  const match = /^\/([a-z-]+)\/ → \/([a-z-]+|decisions\/linked)\/$/.exec(route || '');
  return match ? {source:match[1], target:match[2]} : null;
}

test('the independently discovered source controls bind every active UI handoff to exactly one contract', () => {
  assertDeepFrozen(HANDOFF_SOURCE_MANIFEST);
  const expected = HANDOFF_SOURCE_MANIFEST.map(({contractId, sourceActionId, sourceFile}) =>
    ({contractId, sourceActionId, sourceFile})).sort((a, b) => a.contractId.localeCompare(b.contractId));
  assert.deepEqual(discoveredVisibleHandoffs(), expected,
    'every marked source control must have one manifest entry, and vice versa');
  assert.deepEqual(HANDOFF_SOURCE_MANIFEST.map(entry => entry.contractId).sort(),
    HANDOFF_CONTRACTS.map(contract => contract.id).sort(),
    'every contract needs one visible source control, and every source control needs one contract');
  for(const entry of HANDOFF_SOURCE_MANIFEST){
    const source = readFileSync(new URL('../' + entry.launchFile, import.meta.url), 'utf8');
    assert.ok(source.includes(entry.launchMarker),
      `${entry.contractId}: ${entry.launchFile} no longer contains ${entry.launchMarker}`);
  }
});

test('actual cross-tool egress is one-to-one with the contract routes', () => {
  const expected = HANDOFF_CONTRACTS.map(contract => ({...routeEndpoints(contract.route)}))
    .map(endpoint => ({...endpoint, sourceFile: endpoint.source === 'gauge'
      ? 'gauge/session.js' : `${endpoint.source}/app.js`}))
    .sort((a, b) => `${a.source}\0${a.target}\0${a.sourceFile}`
      .localeCompare(`${b.source}\0${b.target}\0${b.sourceFile}`));
  assert.deepEqual(discoveredHandoffEgresses(), expected,
    'a newly authored handoffHref/direct cross-tool navigation must add a contract before it can ship');
});

test('Map to Gauge keeps propositions as room priors, not evidence', () => {
  const map = parseMap('preset: assumptions\nDaily use @ 20,80');
  const target = parseGauge(gaugeHandoff(map, mapReadout(map, resolveMap(map))));
  assert.equal(target.questions[0].text, 'Daily use');
  assert.equal(target.questions[0].type, 'prob');
});

test('Gauge to Fermi lands review-needed, with no invented formula', () => {
  const gauge = parseGauge('Weeks to migrate :: range weeks');
  const target = unpackScen(fermiHandoff(gauge, sessionStats(gauge, [
    {values:[[4, 8]]},
    {values:[[5, 9]]},
  ])));
  assert.equal(target.f, '');
  assert.equal(target.vars.get('weeks_to_migrate').base.status, 'needs-restatement');
  assert.equal(target.vars.get('weeks_to_migrate').base.pooling, 'median-endpoints');
});

test('Timeline to Premortem is a separate, target-codec draft', async () => {
  const source = parseTimeline('title: Lantern launch\nApp: Cut 2026-09 .. 2026-10\nMarketing: Review 2026-10 .. 2026-11');
  const draft = premortemHandoff(source, parseDate('2026-08-01'));
  const target = await fromLink(await toLink(draft));
  assert.equal(target.id === 'handoff', false);
  assert.match(target.question, /slipped\. Why\?$/);
});

test('Roadmap to Paths never invents decision fields', () => {
  const source = parseRoadmap('title: Lantern\nNow\nCore: Pilot [bet: price]\nNext\nCore: Expansion [if price]');
  const target = parsePaths(roadmapToPathsStarter(source));
  assert.equal(target.decisions.length, 1);
  assert.deepEqual(target.warnings.map(warning => warning.code),
    ['missing-question', 'missing-signal', 'missing-owner', 'missing-due-date']);
  assert.equal(target.decisions[0].learn, null);
  assert.equal(target.decisions[0].enough, null);
});

test('Paths to Roadmap needs an exact, accepted basis and removes branch syntax', () => {
  const source = parsePaths(`title: Lantern\ndecision price:\n  question: Is price viable?\n  signal: pilot\n  owner: Alex\n  answer-by: 2026-08-10\nNow\n  Core: Foundation\nNext\n  Growth: Expansion [if price]`);
  const inspected = inspectRoadmapProjection(source, '2026-08-12', {price:'yes'});
  assert.equal(inspected.ok, true);
  assert.equal(buildRoadmapProjection(source, '2026-08-12', {price:'yes'}).code, 'assumptions-not-accepted');
  const target = parseRoadmap(buildRoadmapProjection(source, '2026-08-12', {price:'yes'}, projectionAcceptance(inspected)).text);
  assert.equal(target.basis.assumed[0].key, 'price');
  assert.equal(target.items.some(item => item.cond), false);
});

function review({method, choices}, index=0){
  const note='One concern remains.';
  const src=workshopSource(method,{...choices[index],note},'2026-12-20');
  const model=parseBrief(src);
  assert.deepEqual(model.warnings,[]);
  assert.equal(model.status,'open');
  assert.equal(model.decision,'');
  assert.equal(model.claims.length,1);
  const [claim]=model.claims;
  assert.equal(claim.basis,'judgement');
  assert.equal(claim.label,choices[index].label);
  assert.equal(claim.detail,choices[index].detail);
  assert.ok(claim.qualification.endsWith(note));
  assert.doesNotMatch(src,/private|\/gauge\/|who:|https:/i);
  return claim;
}

test('group result keeps disagreement and carry-forward without individual replies or labels',()=>{
  const options=['private 1','private 2'];
  const model={questions:[
    {type:'prob',text:'Ready?'},{type:'rank',text:'Preference?',options},
    {type:'chips',text:'Priority?',options},{type:'range',text:'Duration?',unit:'days'},
    {type:'prob',text:'private empty question'},
  ]};
  const first=[
    {who:'private-a',name:'private name',values:[20,[1,2],[50,50],[8,12]]},
    {who:'private-b',values:[80,[2,1],[10,90],[2,4]]},
    {who:'private-c',values:[50,null,[10,90],[2,8]]},
  ];
  const receipt=groupBrief(model,first,[{who:'private-a',values:[70,null]}],2);
  assert.equal(receipt.choices.length,4);
  assert.doesNotMatch(JSON.stringify(receipt),/private/);
  assert.match(review(receipt).detail,/Median 50%. Spread 60.*Round 2 .*Median 70%. Spread 30.*2 carried/);
  assert.match(review(receipt,1).detail,/orders differ/);
  assert.match(review(receipt,2).detail,/any option: 2.*Tied first choices: 1/);
  assert.match(review(receipt,3).detail,/width 4 days.*No value/);
  const pair=review(groupBrief(model,first.slice(0,2),null,2));
  assert.match(pair.detail,/Estimates diverged.*not been revealed/);
  assert.doesNotMatch(pair.detail,/20|80|50|60/,'two figures must not reconstruct both replies');
  assert.match(review(groupBrief(model,first.slice(0,1))).detail,/Too few/);
  assert.equal(groupBrief(model,[]).choices.length,0);
});

test('offline estimates require a human account, never an example or fabricated result',()=>{
  const receipt=groupBrief({questions:[{text:'Capacity?'}]});
  assert.equal(receipt.manual,true);
  assert.throws(()=>review(receipt),/finding/);
  receipt.choices[0].detail='Estimates differed by a week.';
  assert.match(review(receipt).qualification,/No individual answers/);
});

test('pairwise rank carries ties and circular evidence, skipping superseded votes',()=>{
  const items=['Search','private item','Borrow'];
  const duels=[{a:0,b:1,w:1,sup:true}];
  assert.deepEqual(rankingBrief({items,duels}).choices,[]);
  duels.push({a:0,b:1,w:0,tag:'private reason'},{a:1,b:2,w:1},{a:0,b:2,w:2});
  const claim=review(rankingBrief({items,duels}));
  assert.match(claim.detail,/Provisional rank 1 of 3.*tied score.*in a loop/);
  assert.match(claim.qualification,/3 pairwise/);
});

test('one register finding excludes identities, notes and votes, keeping risks separate from opportunities',()=>{
  const entries=[
    {kind:'risk',text:'Miss a delivery',p:[10,20],impact:[1,2],actions:[{owner:'private owner'}]},
    {kind:'risk',text:'Lose a partner',p:[50,null],actions:[]},
    {kind:'opportunity',text:'Reach new readers',essential:true,actions:[]},
    {kind:'fact',text:'private note'},
  ];
  const risks=registerBrief({entries});
  assert.equal(risks.choices.length,2);
  assert.match(review(risks).detail,/10–20%.*1 action/);
  assert.match(review(risks,1).detail,/Unscored/);
  const success=registerBrief({entries,mode:'success'});
  assert.equal(success.choices.length,1);
  assert.match(review(success).detail,/Must make true/);
});

test('review text cannot add a field or hide commentary and room tokens',()=>{
  for(const note of ['More\nstatus: decided','abc // hidden','see https://example.test/gauge/#secret'])
    assert.throws(()=>workshopSource('Test',{label:'Question',detail:'Findings',qualification:'Caveat',note},'2026-12-20'));
});

test('a workshop can set out options and a review trigger without inventing a commitment or a past review',()=>{
  const choice = rankingBrief({items:['Loan','private other'],duels:[{a:0,b:1,w:0}]}).choices[0];
  const plan = {...choice, note:'New members may disagree.', question:'How should people borrow?',
    first:'Add a desk',needsA:'Weekend cover',second:'Self-service',needsB:'Working scanners',
    reconsider:'Queues exceed five minutes',by:'2027-04-01'};
  const source = item=>workshopSource('Pairwise ranking',item,'2026-12-20');
  const m = parseBrief(source(plan));
  assert.deepEqual(m.warnings,[]);
  assert.equal(m.status,'open');
  assert.equal(m.decision,'');
  assert.equal(m.question,plan.question);
  assert.equal(m.reviewBy,plan.by);
  assert.equal(m.reconsider,plan.reconsider);
  assert.deepEqual(m.reviews,[]);
  assert.deepEqual(m.options.map(o=>[o.label,o.requires]),[[plan.first,plan.needsA],[plan.second,plan.needsB]]);
  assert.ok(m.claims[0].qualification.endsWith(plan.note));
  assert.doesNotMatch(source(plan),/private/);
  assert.throws(()=>source({...plan,first:''}),/Name the option/);
  assert.throws(()=>source({...plan,by:'2027-02-29'}),/calendar date/);
  assert.throws(()=>source({...plan,reconsider:'check -> /case/'}),/links/);
  for(const key of ['question','first','second','needsA','needsB','reconsider','by']){
    for(const payload of ['detail\nstatus: decided','/gauge/?x=1#secret','/premortem/#register','/duel/#data','/rank/#secret'])
      assert.throws(()=>source({...plan,[key]:payload}));
  }
});

test('Rank exports only one current model result, including tied ranks and incomplete searches',()=>{
  const claimFor=receipt=>{
    const src=workshopSource(receipt.method,receipt.choices[0],'2026-12-20');
    const m=parseBrief(src);
    assert.doesNotMatch(src,/private|https?:/i);
    assert.deepEqual(m.warnings,[]);
    assert.equal(m.status,'open');
    assert.equal(m.decision,'');
    assert.equal(m.claims[0].basis,'model');
    return m.claims[0];
  };
  const scores={k:1,ww:0,sw:0,criteria:[{w:1,name:'private criterion'}],
    items:['private name','private item'].map(name=>({name,s:[4],e:1}))};
  const ranking=simulate(scores);
  scores.items[0].name='Trial';
  const rank=claimFor(priorityBrief(ranking,scores));
  assert.equal(rank.label,'Trial');
  assert.match(rank.detail,/top 1 of 2 in 50%.*Median rank 1.*1 to 2/);
  assert.match(rank.qualification,/weights fixed.*Ties share/);
  const plan=planUnits({cap:6,items:[{name:'Desk',v:'200',w:'6',needs:'private need'},{name:'private item',v:'1',w:'6'}]});
  const detail=claimFor(priorityBrief(plan));
  assert.equal(detail.label,'Desk');
  assert.match(detail.detail,/central plan for 6 weeks.*8,000 simulated plans/);
  assert.match(detail.qualification,/input warnings/);
  plan.plan.cutShort=9;plan.plan.exact=false;
  assert.match(claimFor(priorityBrief(plan)).qualification,/central search stopped early.*early in 9 runs/);
});

test('Decisions keeps a tree calculation and a map judgement distinct',()=>{
  const tree=readFigure({kind:'tree',source:'Pick\n  Go: 125\n  Wait: 20',input:0});
  assert.match(tree.markdown,/Go: 125 live \[\[#estimate\]\]/);
  const map=readFigure({kind:'map',title:'Assumptions',items:['More people will try it']});
  assert.match(map.context,/More people will try it/);
  assert.doesNotMatch(map.context,/volvelle-|live|p=/);
});
