import test from 'node:test';
import assert from 'node:assert/strict';
import {markdownBlock} from '../assets/markdown-block.js';
import {calculationsIn} from './metric-decision.js';
import {prepareRanges,sensitivityNotes} from './decision-ranges.js';
import {example,launch,change} from './launch-model.js';
import {parse} from './diagrams/model.js';

const chance={id:'renewal',row:'Chance',expected:0.6,low:.2,high:.8};
const setup={id:'setup',row:'Setup',low:36000,high:60000};
const conversion={id:'members',row:'Conversion',low:.04,high:.12};
const notes=Object.freeze({'':example});

test('an input driving two branches changes both and the alternative can take the lead',()=>{
 const catalogue=sensitivityNotes(notes);
 assert.equal(catalogue.inputs.filter(v=>v.id==='setup').length,1);
 const report=sensitivityNotes(notes,{ranges:[chance,setup,conversion]});
 assert.equal(report.baseline.gap,19200);
 assert.deepEqual(report.rows.map(r=>[r.input.row,r.span,r.changes]),[
  ['Conversion',67200,true],['Chance',43200,true],['Setup',24000,false]]);
 const low=report.rows[1].cases[0];
 assert.equal(low.result.choice,'Wait');
 assert.equal(low.result.gap,-9600);
 assert.equal(Math.round(low.result.testGain),1840);
 assert.deepEqual(report.rows[2].cases.map(r=>r.result.gap),[31200,7200]);
 const chart=parse('volvelle-sensitivity',report.markdown.split('\n').slice(1,-1).join('\n'));
 assert.equal(chart.rows[2].cases[0].label,'£36,000');
 assert.equal(sensitivityNotes(notes,{ranges:[chance],option:'Wait'}).baseline.gap,-19200);
 assert.equal(sensitivityNotes(notes,{ranges:[chance]}).baseline.gap,19200);
});

test('the closest rival can change, a tie stays visible and a local source in another note remains private',()=>{
 const pricing=markdownBlock('volvelle-metrics','id: price\nPrice = 12 £');
 const bill=markdownBlock('volvelle-decision','title: Buy?\ncurrency: £\nWhich?\n  Fixed: 10\n  Linked: 12 live [[Private sources/Costs#price]]\n  Third: 8');
 const notes={'Private sources/Costs':pricing,Plan:bill};
 const range={id:'price',note:'Private sources/Costs',row:'Price',low:2,high:10};
 const out=sensitivityNotes(notes,{note:'Plan',ranges:[range]});
 assert.deepEqual(out.rows[0].cases.map(c=>c.result.rivals),[['Third'],['Linked']]);
 assert.deepEqual(out.rows[0].cases.map(c=>c.result.gap),[2,0]);
 assert.match(out.rows[0].cases[1].result.choice,/^Tie/);
 assert.doesNotMatch(out.markdown,/Private|Costs|price|\[\[/);
 assert.throws(()=>sensitivityNotes({Plan:bill},{note:'Plan'}),/Missing/);
});

test('pinned values, ambiguous inputs and impossible trials cannot enter a sensitivity chart',()=>{
 const pinned={'':change(launch(example),{pin:true})};
 assert.deepEqual(sensitivityNotes(pinned).pinned,['#renewal']);
 assert.throws(()=>sensitivityNotes(pinned,{ranges:[chance]}),/Pinned/);
 assert.throws(()=>sensitivityNotes(notes,{ranges:[{...chance,expected:.4}]}),/changed/);
 assert.throws(()=>sensitivityNotes(notes,{ranges:[{...chance,high:1.1}]}),/probability/);
 assert.throws(()=>sensitivityNotes(notes,{ranges:[chance,chance]}),/one range/);
 assert.throws(()=>sensitivityNotes(notes,{ranges:[{...conversion,low:.12}]}),/below/);
 assert.throws(()=>sensitivityNotes(notes,{ranges:[chance],option:'Try'}),/option/);
 assert.throws(()=>sensitivityNotes(notes,{ranges:Array(9).fill(chance)}),/eight/);
 const double=example+'\n'+markdownBlock('volvelle-decision','Second?\n  Fixed: 0\n  Launch: 100 live [[#strong]]');
 assert.throws(()=>sensitivityNotes({'':double}),/title/);
 assert.equal(sensitivityNotes({'':double},{title:'Launch or wait?'}).title,'Launch or wait?');
});

test('earlier comparisons expire on a change to their model even when its result is unchanged',()=>{
 const docs=new Map([['',calculationsIn(example)]]);
 const study=prepareRanges(docs);
 const irrelevant=new Map(docs).set('Unrelated',[]);
 assert.equal(study.current(irrelevant),true);
 const same=change(launch(example),{readers:5000,conversion:16});
 assert.equal(launch(same).members,launch(example).members);
 assert.equal(study.current(new Map([['',calculationsIn(same)]])),false);
});
