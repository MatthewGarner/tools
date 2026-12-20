import {test} from 'node:test';
import assert from 'node:assert/strict';
import {trialMarkdown,writableInputs} from './input-review.js';
import {example,launch} from './launch-model.js';
import {calculationsIn} from './metric-decision.js';
import {markdownBlock} from '../assets/markdown-block.js';

const rows=calculationsIn(example);
const start={note:'Launch',id:'members',row:'Conversion',value:.04,expectedSource:rows[0].source};
const change=(notes={Launch:example},patch={})=>trialMarkdown(notes,{...start,...patch});

test('one change previews two margins and one decision once, including the test and work',()=>{
 const x=change();
 assert.equal(x.markdown,example.replace('Conversion = 0.08','Conversion = 0.04'));
 assert.equal(x.before,'Conversion = 0.08');
 assert.equal(x.after,'Conversion = 0.04');
 assert.equal(x.noteLine,6);
 assert.deepEqual(x.impact.map(e=>e.id),['members','strong','weak',undefined]);
 const [members,strong,weak,decision]=x.impact;
 assert.equal(members.after.value,400);
 assert.equal(strong.after.value,0);
 assert.equal(weak.after.value,-36000);
 assert.equal(decision.before.choice,'Launch');
 assert.equal(decision.after.choice,'Wait');
 assert.equal(decision.after.plan[0],'Keep the waiting list');
 assert.equal(Math.round(decision.before.testGain),-80);
 assert.equal(decision.after.testGain,-2000);
 assert.deepEqual(decision.after.options.map(x=>x.value),[-14400,0]);
 assert.equal(launch(x.markdown).decision.now.choice,decision.after.choice);
});

test('a shared note supplies live and pinned inputs while unrelated notes stay private',()=>{
 const source='id: readers\n// Leave = 10\nCount = 10 people';
 const notes={
  'Ops/Readers':markdownBlock('volvelle-metrics',source),
  Plan:example.replace('Readers = 10000 people','Readers = 10000 people live [[Ops/Readers#readers]]'),
  Pinned:example.replace('Readers = 10000 people','Readers = 10000 people pinned [[Ops/Readers#readers]]'),
  Private:example
 };
 const preview=change(notes,{note:'Ops/Readers',id:'readers',row:'Count',value:12500,expectedSource:source});
 assert.equal(preview.markdown,notes['Ops/Readers'].replace('Count = 10','Count = 12500'));
 assert.deepEqual(preview.impact.map(o=>o.mode),['source','live','pinned','live','live','live']);
 assert.equal(preview.impact[2].after.value,800);
 assert.equal(preview.impact.at(-1).after.choice,'Launch');
 assert.equal(preview.impact.at(-1).after.value,36000);
 assert.doesNotMatch(JSON.stringify(preview),/Private/);
});

test('preserve front matter, matching examples in fences, CRLF, indentation, explicit units and trailing bytes',()=>{
 const source='id: members\n// 1 = 6\n  Conversion   =  -.5  perDay ';
 const block='  ~~~volvelle-metrics\r\n  '+source.replaceAll('\n','\r\n  ')+'\r\n  ~~~';
 const note='---\r\ntitle: Reading\r\n---\r\n````md\r\n'+block+'\r\n````\r\n'+block+'\r\n  end';
 const x=change({Launch:note},{value:0.00000001,expectedSource:source});
 assert.equal(x.markdown,note.slice(0,note.lastIndexOf('-.5'))+note.slice(note.lastIndexOf('-.5')).replace('-.5','0.00000001'));
 assert.equal(x.markdown.split('\r\n')[x.noteLine-1],'  '+x.after);
});

test('reject stale or duplicate inputs, interpretations, and drafts that invalidate a consumer',()=>{
 for(const notes of [{Launch:example+'\n'+example},{Launch:example.replace('10000','6000')},{Elsewhere:example}])
  assert.throws(()=>change(notes),/changed|unique/);
 for(const patch of [{expectedSource:undefined},{row:'Members'},{value:NaN},{value:'1'},{value:.08},{value:Infinity}])
  assert.throws(()=>change(undefined,patch));
 assert.deepEqual(writableInputs(launch(example).entries[2]).map(r=>r.name),['Margin']);
 assert.throws(()=>change(undefined,{id:'renewal',row:'Chance',expectedSource:rows[4].source,value:2}),/Launch or wait.*probability/);
 const denominator=rows[0].source.replace(' * ',' / ');
 assert.throws(()=>change({Launch:example.replace(rows[0].source,denominator)},{expectedSource:denominator,value:0}),/divide by zero/);
});

test('a live path wins over a direct pin to the same calculation',()=>{
 const notes={Launch:example.replace('Members = 800 people live','Members = 800 people pinned')};
 assert.equal(change(notes).impact.at(-1).mode,'live');
 const only={Launch:example.replaceAll('Members = 800 people live','Members = 800 people pinned')};
 assert.deepEqual(change(only).impact.map(e=>e.mode),['source','pinned','pinned']);
});
