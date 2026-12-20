import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reviewProposal} from '../proposal.js';
import {previewReference,trialMarkdown} from '../../dev/volvelle-package/calculate.js';

const body='id: demand\nCount = 12 people';
const notes={
 Counts:'Numbers\r\n~~~volvelle-metrics\r\n'+body.replaceAll('\n','\r\n')+'\r\n~~~\r\n',
 Next:'~~~volvelle-metrics\nid: users\nUsers = 10 people\n~~~'
};
const trial={note:'Counts',id:'demand',row:'Count',value:25,expectedSource:body};
const first={note:'Next',block:0,literal:0,mode:'live',replacement:'Counts#demand',expectedSource:'id: users\nUsers = 10 people'};
const propose=(change,copy=notes)=>reviewProposal(copy,JSON.stringify({notes:copy,change}));

test('Tools recalculates local CLI requests and preserves link modes, prose and line endings',()=>{
 for(const mode of ['live','pinned']){
  const change={...first,mode};
  const draft=propose(change);
  assert.deepEqual(draft,previewReference(notes,change));
  const copy={...notes,Next:draft.markdown};
  const result=propose(trial,copy);
  assert.deepEqual(result,trialMarkdown(copy,trial));
  assert.equal(result.markdown,notes.Counts.replace('12 people','25 people'));
  assert.equal(result.impact.length,2);
  assert.equal(result.impact[1].after.value,mode==='live'?25:10);
 }
});
test('a proposed change requires the same open copies and exactly one operation',()=>{
 const raw=JSON.stringify({notes,change:trial});
 for(const current of [{Counts:notes.Counts},{...notes,Extra:''},{...notes,Next:notes.Next+' '},{...notes,Counts:notes.Counts.replaceAll('\r','')}])
  assert.throws(()=>reviewProposal(current,raw),/different notes/);
 for(const input of ['',null,42,[],{notes},{notes,change:[trial]},{notes,change:trial,markdown:'forged'},{notes,change:{...first,...trial}}])
  assert.throws(()=>reviewProposal(notes,JSON.stringify(input)));
 assert.throws(()=>propose({...trial,expectedSource:'before edit'}),/changed/);
 assert.throws(()=>propose({...first,note:'Missing'}),/target note/);
 assert.throws(()=>propose({...trial,row:'Count',value:'25'}),/finite/);
 assert.throws(()=>propose({...first,mode:'follow'}),/live or pinned/);
});
