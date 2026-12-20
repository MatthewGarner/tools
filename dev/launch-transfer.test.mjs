import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkClubNote} from '../decisions/launch-transfer.js';
import {example,launch,note,record,readingClubSample} from '../volvelle/launch-model.js';

test('a local launch copy carries the complete Markdown, including independent judgements',()=>{
 const draft=example.replaceAll('\n','\r\n');
 const entries=['Launch','Wait','Run the pilot'].map(action=>record(launch(draft),{
  action,date:'2027-01-15',review:'2027-04-15',reason:'Check [[July]] and \n```volvelle-metrics\n after review.'
 }));
 for(const text of [note(example),note(draft,entries),readingClubSample()])
  assert.equal(checkClubNote(text),text);
});

test('a malformed or incomplete invitation cannot silently open a different decision',()=>{
 const sample=readingClubSample();
 for(const bad of [null,'',sample.slice(-125),sample.slice(0,-60),sample+'\0',
  sample.replace('## Working model','## Draft'),
  sample.replace('Month 2 = 75','Month 2 = 200'),
  sample.replace('[[#cohort]]','[[Other#cohort]]'),
  sample.replace('```volvelle tree','```volvelle-metrics'),sample+sample])
  assert.throws(()=>checkClubNote(bad),/complete reading club/);
 assert.throws(()=>checkClubNote('£'.repeat(140000)),/too large/);
});
