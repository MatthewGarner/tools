import {describeLinks,previewReference} from './reference-review.js';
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

test('trace repeated names and jump to individual lines without exposing unrelated prose',()=>{
 const prior=metric('id: budget\nRate = 0.05 pinned [[Rates#rate]]');
 const notes={Choice:input+'\n'+prior,Rates:rates,'Ops/Survey':metric(cost)};
 const [live,pin,rate,base]=describeLinks(notes);
 assert.deepEqual(base.users,[{figure:2,input:0}]);
 assert.deepEqual(rate.users,[{figure:0,input:0},{figure:1,input:0}]);
 assert.equal(live.inputs[0].target,2);
 assert.equal(live.inputs[0].probability,true);
 assert.equal(live.inputs[0].saved,.3);
 assert.equal(live.inputs[0].latest,.6);
 assert.equal(live.inputs[0].current,.6);
 assert.match(notes.Choice.split('\n')[live.inputs[0].line-1],/Busy/);
 assert.equal(pin.block,1);
 assert.equal(pin.inputs[0].mode,'pinned');
 assert.equal(pin.inputs[0].current,.05);
 assert.equal(pin.inputs[0].latest,.6);
 assert.doesNotMatch(JSON.stringify(describeLinks(notes)),/Personal text|\/\/ live/);
 const missing=describeLinks({Choice:notes.Choice});
 assert.match(missing[0].inputs[0].issue,/Missing/);
 assert.equal(missing[0].value,undefined);
 assert.equal(missing[1].value,.05);
});

test('repair one reference inside indented CRLF Markdown and preview consumers, leaving pins fixed',()=>{
 const current='  '+rates.replaceAll('\n','\r\n  ');
 const review=metric('id: budget\nRate = 0.05 pinned [[Rates#rate]]');
 const notes={Choice:input+'\n'+review,Rates:'Keep [[Ops/Survey#rate]] here\r\n'+current+'\r\nEnd','Ops/Poll':metric(cost)};
 const change={note:'Rates',block:0,input:0,expectedSource:calculationsIn(rates)[0].source,replacement:'Ops/Poll#rate'};
 const draft=previewReference(notes,change);
 assert.equal(draft.markdown,notes.Rates.replace('live [[Ops/Survey','live [[Ops/Poll'));
 assert.match(draft.before,/\.4 live/);
 assert.equal(draft.noteLine,4);
 assert.deepEqual(draft.impact.map(row=>row.mode),['source','live','pinned']);
 assert.ok(draft.impact[1].before.issue);
 assert.equal(draft.impact[1].after.choice,'Book cover');
 assert.equal(draft.impact[2].after.value,.05);
 assert.throws(()=>previewReference({...notes,Rates:draft.markdown},change),/moved or changed/);
 assert.throws(()=>previewReference(notes,{...change,input:1}),/linked input/);
 assert.throws(()=>previewReference(notes,{...change,replacement:'Rates#rate'}),/Circular/);
 assert.throws(()=>previewReference(notes,{...change,replacement:'Missing#rate'}),/Missing/);
 assert.throws(()=>previewReference({...notes,'Ops/Poll':metric('id: rate\nCost = 42 hours')},change),/Unit mismatch/);
 assert.throws(()=>previewReference({...notes,'Ops/Poll':metric(cost)+'\n'+metric(cost)},change),/ambiguous/i);
 assert.throws(()=>previewReference({...notes,'Ops/Poll':metric(cost.replace('0.6','1.1'))},change),/decimal probability/);
});

test('a repair can address one of two broken inputs on a line and never changes the saved probability',()=>{
 const text=decision.replace('): 2000','): 2000 live [[Old#gain]]');
 const notes={Choice:text,New:metric(cost)+'\n'+metric('id: gain\nValue = 2500 £')};
 const args={note:'Choice',block:0,input:1,expectedSource:calculationsIn(text)[0].source,replacement:'New#gain'};
 const first=previewReference(notes,args);
 assert.equal(first.markdown,text.replace('Old#gain','New#gain'));
 assert.ok(first.impact[0].after.issue);
 const next=previewReference({...notes,Choice:first.markdown},{...args,expectedSource:calculationsIn(first.markdown)[0].source,input:0,replacement:'New#rate'});
 assert.equal(next.markdown,first.markdown.replace('Rates#rate','New#rate'));
 assert.equal(next.impact[0].after.choice,'Book cover');
 assert.equal(next.impact[0].after.value,1040);
 assert.throws(()=>previewReference(notes,{...args,replacement:'New#rate'}),/received/);
});

test('pins retain the original value even when their latest comparison is repaired',()=>{
 const txt=decision.replace('live','pinned'),notes={Choice:txt,Poll:metric(cost)};
 const args={note:'Choice',block:0,input:0,expectedSource:calculationsIn(txt)[0].source,replacement:'Poll#rate'};
 const result=previewReference(notes,args);
 assert.equal(result.mode,'pinned');
 assert.equal(result.markdown,txt.replace('Rates#rate','Poll#rate'));
 assert.equal(result.impact[0].before.choice,'Rotate');
 assert.deepEqual(result.impact[0].before,result.impact[0].after);
 assert.throws(()=>previewReference(notes,{...args,replacement:'New#foo]]\nRate = 1'}),/local path/);
});

test('a malformed duplicate must not be presented as a unique go-to source',()=>{
 const notes={Choice:input,Rates:rates+'\n'+metric('id: rate\nBad value')};
 const [choice,first]=describeLinks(notes);
 assert.match(first.issue,/Duplicate/);
 assert.equal(choice.inputs[0].target,undefined);
 assert.equal(first.users.length,0);
});
