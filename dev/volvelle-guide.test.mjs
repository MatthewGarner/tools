import test from 'node:test';
import assert from 'node:assert/strict';
import {tools,blocks,load,fence} from '../volvelle/v1.js';
import {initial,commands,experiment,lessons} from '../volvelle/guide-data.js';
import {editMarkdown} from './volvelle-package/edit.js';

test('the language guide offers a real change in each v1 family',async()=>{
 assert.deepEqual(Object.keys(lessons),tools);
 for(const tool of tools){
  const api=await load(tool);
  const sample=Object.freeze(initial(tool)),revised=experiment(sample);
  const draw=f=>api.render(f,{width:390,article:true,today:'2027-01-05'});
  const before=draw(sample),after=draw(revised);
  assert.deepEqual(after.diagnostics,[],tool);
  assert.ok(after.svg!==before.svg,tool+' must teach a visible change');
  assert.deepEqual(blocks(fence(revised)),[revised]);
  assert.equal(experiment(revised),null);
  assert.equal(experiment({...sample,source:sample.source+'\n'+sample.source}),null,'Never guess which line of an edited draft to replace');
 }
});

test('guide commands address a stable ID and keep private edits outside the shell',()=>{
 for(const tool of tools){
  const f=initial(tool);
  const source=f.source+'\n// A note only this writer knows';
  const document='# Before\n\n'+fence({...f,source})+'\n\nAfter';
  const [describe,check,edit,svg]=commands(tool).split('\n');
  assert.equal(describe,'volvelle describe '+tool);
  assert.equal(check,'volvelle check --figure '+f.id+' < note.md');
  assert.equal(edit,"volvelle edit --figure "+f.id+" --set 'title=Pilot review' < note.md > review.md");
  assert.equal(svg,'volvelle svg --figure '+f.id+' --article --width 660 < review.md > figure.svg');
  const {markdown,report}=editMarkdown(document,f.id,[['title','Pilot review']],{expectedSource:source});
  assert.deepEqual(report.warnings,[],tool);
  assert.equal(markdown,document.replace(/^title: .*$/m,'title: Pilot review'));
 }
 assert.throws(()=>commands('no such family'));
});
