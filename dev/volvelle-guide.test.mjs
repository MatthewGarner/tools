import test from 'node:test';
import assert from 'node:assert/strict';
import {coverNote} from '../decisions/linked/examples.js';
import {tools,blocks,fence} from '../volvelle/v1.js';
import {initial,commands,experiment,lessons,guideMarkdown,referenceFor} from '../volvelle/guide-data.js';
import {editMarkdown} from './volvelle-package/edit.js';
import {readFileSync} from 'node:fs';
import {allFigures,additions} from '../volvelle/gallery-index.js';
import {fences,names,parse,readSource} from '../volvelle/diagrams/index.js';
import {calculationTypes} from '../volvelle/metric-info.js';
import {loadGuide} from '../volvelle/guide-preview.js';
import {typeKeys,typography} from '../volvelle/typography.js';

test('every styling guide shows working portable directives for all type roles',()=>{
 for(const file of ['../DSL.md','../volvelle/REFERENCE.md','../volvelle/guide.html',
  '../volvelle/diagrams.html','../volvelle/diagrams/README.md',
  'volvelle-markdown/README.md','volvelle-package/AGENTS-API.md']){
  const doc=readFileSync(new URL(file,import.meta.url),'utf8');
  // The core syntax paragraph is hidden for calculation and standalone lessons.
  const shared=doc.replace(/<p id="coreRules">.*?<\/p>/,'');
  const lines=shared.match(/\/\/ volvelle\.[a-z-]+-font: [\p{L}\d -]+/gu)||[];
  const {warnings,...type}=typography(lines.join('\n'));
  assert.deepEqual(warnings,[],file);
  assert.deepEqual(Object.keys(type).sort(),typeKeys.toSorted(),file);
 }
});

test('the guide covers every gallery entry and every Markdown grammar once',()=>{
 const grammars=[...tools,...Object.keys(names),...calculationTypes].sort();
 assert.deepEqual([...allFigures].sort(),grammars);
 assert.deepEqual(Object.keys(lessons).sort(),grammars);
 for(const tool of grammars){
  const info=referenceFor(tool);
  assert.ok(info.question&&info.hint&&info.context&&info.reference,tool);
  assert.equal(!!commands(tool),tools.includes(tool),tool+' CLI support');
  const sample=initial(tool);
  assert.equal(experiment({...sample,source:sample.source+'\n'+sample.source}),null,tool+' has ambiguous edits');
 }
});

test('the Markdown grammar table lists every standalone diagram and its examples still parse',()=>{
 const doc=readFileSync(new URL('../volvelle/diagrams/README.md',import.meta.url),'utf8');
 assert.deepEqual([...doc.matchAll(/^\| `(volvelle-\w+)` \|/gm)].map(m=>m[1]),fences);
 for(const [block,info] of doc.matchAll(/^```(volvelle-\w+)\n[\s\S]*?^```$/gm)){
  assert.ok(fences.includes(info),info);
  const source=readSource(info,block);
  const {family}=parse(info,source);
  // These two reference sections intentionally show alternative trials.
  if(!['sensitivity','frontier'].includes(family))assert.equal(source.trim(),initial(family).source.trim());
 }
});

test('every standalone exercise redraws and copies a real single-word fence',async()=>{
 for(const [tool,name] of Object.entries(names)){
  assert.equal(referenceFor(tool).name,name);
  const sample=Object.freeze(initial(tool)),revised=experiment(sample);
  const api=await loadGuide(tool);
  const draw=f=>api.render(f,{width:320,dark:true}).svg;
  assert.match(draw(sample),/^<svg/,tool);
  assert.notEqual(draw(sample),draw(revised),tool+' should teach a visible change');
  const comment='// Example note\n';
  const markdown=guideMarkdown({...revised,source:comment+revised.source});
  assert.equal(readSource('volvelle-'+tool,markdown),comment+revised.source,tool);
  assert.equal(experiment(revised),null);
 }
});

test('each linked calculation has a separate worked example in Tools',()=>{
 const home=readFileSync(new URL('../home/index.html',import.meta.url),'utf8');
 assert.match(home,/href="\/decisions\/"/,'worked decisions must be reachable without entering Volvelle');
 for(const tool of calculationTypes){
  const route=additions[tool][3];
  assert.match(route,/^\/decisions\/[\w-]+\/$/,tool);
  const page=readFileSync(new URL('..'+route+'index.html',import.meta.url),'utf8');
  assert.match(page,/<title>[^<]+ · Tools<\/title>/);
  assert.match(page,/href="\/decisions\/"/);
 }
});

test('linked guide examples match the prefilled pages and recalculate in one note',async()=>{
 for(const tool of calculationTypes){
  const prefilled=tool==='decision'?coverNote.trimEnd():
   readFileSync(new URL('..'+additions[tool][3]+'index.html',import.meta.url),'utf8').match(/<textarea id="source"[^>]*>([\s\S]+?)<\/textarea>/)[1];
  const sample=Object.freeze(initial(tool)),revised=experiment(sample);
  assert.equal(guideMarkdown(sample),prefilled);
  const api=await loadGuide(tool);
  const values=figure=>api.calculations(guideMarkdown(figure)).map(entry=>{
   assert.ok(!entry.error&&!entry.result?.issue&&!entry.unverified,tool);
   return entry.now?.choice??entry.result.value;
  });
  if(tool==='metrics'){
   assert.deepEqual(values(sample),[48,6,-2]);
   assert.deepEqual(values(revised),[40,-2,-2]);
  }else{
   assert.deepEqual(values(sample),[.6,'Book cover']);
   assert.deepEqual(values(revised),[.3,'Rotate']);
  }
  assert.equal(experiment(revised),null);
  assert.throws(()=>api.calculations('No figure here.'),/Include a volvelle/);
  if(tool==='metrics')assert.throws(()=>api.calculations(initial('decision').source),/Linked decision/);
 }
});

test('the language guide offers a real change in each v1 family',async()=>{
 for(const tool of tools){
  const api=await loadGuide(tool);
  const sample=Object.freeze(initial(tool)),revised=experiment(sample);
  const draw=f=>api.render(f,{width:390,article:true,today:'2027-01-05'});
  const before=draw(sample),after=draw(revised);
  assert.deepEqual(after.diagnostics,[],tool);
  assert.ok(after.svg!==before.svg,tool+' must teach a visible change');
  assert.deepEqual(blocks(guideMarkdown(revised)),[revised]);
  assert.equal(experiment(revised),null);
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

test('getting started offers the current manual plugin, browser reader and package',()=>{
 const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
 const {id,version,name}=JSON.parse(read('dev/volvelle-markdown/manifest.json'));
 const page=read('volvelle/notes.html');
 for(const file of ['Volvelle-Obsidian-'+version+'.zip','Volvelle-browser-'+version+'.zip','tools-lab-volvelle-'+version+'.tgz'])
  assert.ok(page.includes('https://github.com/MatthewGarner/tools/releases/download/volvelle-v'+version+'/'+file),file);
 assert.ok(page.includes('.obsidian/plugins/'+id+'/manifest.json'));
 assert.ok(page.includes(name));
 assert.match(page,/Reading view/);
});
