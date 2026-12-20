import {test} from 'node:test';
import assert from 'node:assert/strict';
import {addNotes,notePath,connections,editText,collectFigures} from './local-notes.js';
import {previewMode} from './link-mode.js';
import {calculationsIn,resolveCalculations} from './metric-decision.js';
import {markdownBlock} from '../assets/markdown-block.js';

const resolve=notes=>resolveCalculations(new Map([...notes].map(([k,v])=>[k,calculationsIn(v)])));
const metric=text=>markdownBlock('volvelle-metrics',text);
const decision=markdownBlock('volvelle-decision',`title: Weekend cover
Weekend?
  Book cover: -500
    Demand
      Busy (p=30% live [[Rates#rate]]): 2000
      Quiet (p=rest): 100
  Rotate: 250`);
const input='\uFEFF---\r\ntitle: Break\r\n---\n\n'+decision.replaceAll('\n','\r\n')+'\nPersonal text';
const cost='// live [[Rates#rate]]\nid: rate\nBusy share = 0.6';
const rates=metric('id: rate\n  Share = .4 live [[Ops/Survey#rate]]  ');

test('only exact supplied paths participate and adding a batch is atomic',()=>{
 const base=new Map([['Ops/Survey',metric(cost)]]);
 assert.equal(notePath(' Ops/Survey.md '),'Ops/Survey');
 for(const name of ['','.md','./Ops','../Ops','/Ops','a//b','Team#yes','[Ops]','Test | id','https://example.com']){
  assert.throws(()=>notePath(name),/Use a name/);
 }
 assert.throws(()=>addNotes(base,[{name:'Staff',text:'a'},{name:'Ops/Survey.md',text:'b'}]),/distinct/);
 assert.throws(()=>addNotes(base,[{name:'Staff',text:'a'},{name:'Staff.md',text:'b'}]),/distinct/);
 assert.throws(()=>addNotes(base,Array.from({length:32},(_,i)=>({name:'Test'+i,text:'abc'}))),/32/);
 assert.equal(base.size,1);
 const data=addNotes(base,[{name:'Survey.md',text:metric(cost.replace('0.6','0.2'))},{name:'Rates.md',text:rates}]);
 assert.equal(resolve(data).at(-1).result.value,.6);
 assert.equal(resolve(data).at(-1).model.rows.get('Share').target.path,'Ops/Survey');
});

test('collect a portable local graph without unrelated figures, source paths or prose',()=>{
 const notes=new Map([
  ['Personal',metric('id: private\nTotal = 99')],
  ['Reply',input+'\n'+metric('id: rate\nReview = 0.15 pinned [[Rates#rate]]')],
  ['Rates',rates+'\n'+metric('id: unused\nSecret = 5')],
  ['Ops/Survey','Personal text\n'+metric(cost)]
 ]);
 const entries=resolve(notes);
 const {users}=connections(entries);
 assert.deepEqual(users.get(entries[3]).map(x=>[x.entry.path,x.ref.mode]),[['Reply','live'],['Reply','pinned']]);
 const bundle=collectFigures(entries,'Reply');
 assert.equal(bundle.count,4);
 assert.deepEqual(bundle.notes,['Reply','Rates','Ops/Survey']);
 assert.doesNotMatch(bundle.markdown,/Personal text|Secret|Ops\/Survey|private/);
 // A literal path in an authored source comment is not a real reference.
 assert.match(bundle.markdown,/\/\/ live \[\[Rates#rate\]\]/);
 const portable=resolve(new Map([['One note',bundle.markdown]]));
 assert.deepEqual(portable.slice(1).map(e=>e.model.id),['rate','rate-2','rate-3']);
 assert.equal(portable[0].now.choice,'Book cover');
 assert.equal(portable[1].result.value,.15);
 assert.equal(portable[1].model.rows.get('Review').latest,.6);
 assert.equal(portable[0].before.choice,'Rotate');
 const changed=resolve(new Map([['One note',bundle.markdown.replace('0.6','0.1')]]));
 assert.equal(changed[0].now.choice,'Rotate');
 assert.equal(changed[1].result.value,.15);
 assert.ok(changed.every(e=>!e.error&&!e.unverified));
});

test('do not export broken live inputs, unlocatable pins or ambiguous sources as connected',()=>{
 for(const [note,linked] of [[decision,''],[decision.replace('live','pinned'),''],[decision,metric(cost)+'\n'+metric(cost)],[decision,metric('id: rate\nCost = 12 £')]]){
  const entries=resolve(new Map([['Note',note],['Rates',linked]]));
  assert.throws(()=>collectFigures(entries,'Note'),/Resolve|matching source/);
 }
});

test('pin switches one declared link, preserving source bytes, fallback, notes and downstream effects',()=>{
 const notes=new Map([['Rates',rates],['Decision',input],['Ops/Survey',metric(cost)]]);
 const entries=resolve(notes),[rate,choice]=entries;
 const trial=previewMode(notes,entries,rate,rate.model.rows.get('Share'));
 assert.deepEqual(trial.impact.map(e=>e.after.value),[.4,.4*2000+.6*100-500]);
 assert.equal(trial.markdown,rates.replace('.4 live','.4 pinned'));
 const pin=previewMode(notes,entries,choice,choice.refs[0]);
 assert.equal(pin.markdown,input.replace('30% live','30% pinned'));
 assert.equal(pin.impact[0].before.choice,'Book cover');
 assert.equal(pin.impact[0].after.choice,'Rotate');
 assert.equal(notes.get('Decision'),input);
 notes.set('Decision',pin.markdown);
 assert.throws(()=>previewMode(notes,entries,choice,choice.refs[0]),/changed/);
 const updated=resolve(notes);
 assert.equal(previewMode(notes,updated,updated[1],updated[1].refs[0]).markdown,input);
});

test('a combined note must be small enough to reopen',()=>{
 const graph=Array.from({length:32},(_,i)=>metric('id: user'+i+'\nRate = 0.2 live [[Ops/Survey#rate]]'));
 const entries=resolve(new Map([['Active',graph.join('\n')],['Ops/Survey',metric(cost)]]));
 assert.throws(()=>collectFigures(entries,'Active'),/32/);
});

test('manual edits keep line endings outside the edited range',()=>{
 const raw='\uFEFF---\r\ntitle: Example\r\n---\r\n\nLiving text\nLater\r\n';
 const shown=raw.replaceAll('\r\n','\n');
 for(const [before,after] of [['Living','New'],[': Example',''],['','Text'],['Later','Last line'],['Living text','A\nB']])
  assert.equal(editText(raw,shown.replace(before,after)),raw.replace(before,after.replace('\n','\r\n')));
 assert.equal(editText(raw,shown),raw);
 assert.equal(editText(raw,shown+'extra'),raw+'extra');
});
