import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {checkMarkdown,editMarkdown} from './edit.js';
import {blocks} from '../../volvelle/v1.js';
import {change,check,connect,fence,render,specimen,tools} from '../../volvelle/api.js';

const day={today:'2027-03-01'};
const example=readFileSync(new URL('example/strategy.md',import.meta.url),'utf8');
const assign=['decision.refill.owner','Front desk'];
const run=(input,...args)=>spawnSync(process.execPath,[fileURLToPath(new URL('cli.mjs',import.meta.url)),...args],{input,encoding:'utf8'});

test('Volvelle trees share the full DSL and can be edited beside native DSL blocks',()=>{
 const f={tool:'tree',id:'staff',source:[
  'title: Weekend cover','currency: £','// Include handover time','Hire?',
  '  Book cover: -500','    Demand','      Busy (p=0.4-0.6): 2000','      Quiet (p=rest): 100',
  '  Wait: 100','  Rotate: 250'
 ].join('\n')};
 const current=fence(f);
 assert.ok(current.startsWith('```volvelle tree id=staff\n'));
 assert.deepEqual(blocks(current),[f]);
 const native=fence({...f,id:'other'}).replace('```volvelle tree','```dsl tool=tree');
 assert.deepEqual(blocks(native),[{...f,id:'other'}]);
 const note=['# Decision',native,current,'Keep this.'].join('\n\n').replaceAll('\n','\r\n');
 const result=editMarkdown(note,'staff',[['title','Weekend rota']],{expectedSource:f.source});
 assert.equal(result.markdown,note.replace('id=staff\r\ntitle: Weekend cover','id=staff\r\ntitle: Weekend rota'));
 assert.deepEqual(result.report.warnings,[]);
 assert.throws(()=>editMarkdown(result.markdown,'staff',[['title','Stale']],{expectedSource:f.source}),/changed/);
 assert.deepEqual(blocks(current.replace('volvelle tree','volvelle-tree')),[f]);
 assert.deepEqual(blocks('```volvelle-docs\nunrelated\n```'),[]);
 assert.throws(()=>fence(f,{language:'html'}),/language/);
 for(const tool of tools){
  const {source}=specimen(tool);
  assert.deepEqual(blocks(fence({tool,source},{language:'volvelle'})),[{tool,source}]);
 }
});

test('editing by ID leaves all other Markdown bytes intact, including nested fence examples',()=>{
 const sample=example.slice(example.indexOf('```'),example.lastIndexOf('```')+3);
 const lead=['\uFEFF---','note: |','  ```volvelle paths id=waitlist','  ```','---','',
  '````md',sample,'````','<!--',sample,'-->','# Summary','- [ ] Review 🐦',fence({...specimen('why'),id:'other'})].join('\n');
 const block=sample.replace('```volvelle paths id=waitlist view=ripple','~~~~  dsl tool=paths \tid=waitlist  view=ripple  ')
  .replace('```','~~~~~ \t').replace('owner: Product','owner: Product  // ask at kickoff')
  .replace(/^/gm,'  ').replace(/^  $/gm,'').replaceAll('\n','\r\n');
 const text=lead+'\n'+block+'\r\n> Continue here.\n\n**End**  ';
 const doc=checkMarkdown(text,day);
 assert.equal(doc.format,'volvelle/1');
 assert.deepEqual(doc.figures.map(({figure})=>figure.id),['other','waitlist']);
 const {figure,line}=doc.figures[1];
 assert.equal(line,lead.split('\n').length+1);
 assert.match(figure.source,/^  owner: Product  \/\/ ask at kickoff$/m);
 const result=editMarkdown(text,'waitlist',[assign,['title','Revised']],{...day,expectedSource:figure.source});
 assert.equal(result.markdown,text.replace('Product  // ask','Front desk  // ask')
  .replace('title: Pottery workshop pilot\r\n','title: Revised\r\n'));
 assert.deepEqual(checkMarkdown(result.markdown,day).figures[1].figure,result.figure);
 assert.deepEqual(result.report,check(result.figure,day));
});

test('every tool uses the native editor and native diagnostics',()=>{
 for(const tool of tools){
  const f={...specimen(tool),id:'sample'};
  const text='\uFEFF'+fence(f);
  const result=editMarkdown(text,'sample',[['title','Revised']],day);
  const expected=change(f,'title','Revised');
  assert.equal(result.markdown,'\uFEFF'+fence(expected),tool);
  assert.deepEqual(result.report,check(expected,day),tool);
 }
});

test('view edits preserve unchanged metadata and drop superseded forecast options',()=>{
 const why='~~~volvelle why   id=one  \t\n'+specimen('why').source+'\n~~~';
 const added=editMarkdown(why,'one',[['view','map']],day);
 assert.equal(added.markdown,why.replace('id=one','id=one view=map'));
 assert.equal(editMarkdown(added.markdown,'one',[['view','ost']],day).markdown,added.markdown.replace('view=map','view=ost'));
 const input='```volvelle timeline  target=21000\tid=dates   view=forecast level=080\n'+specimen('timeline').source+'\n```';
 const rename=editMarkdown(input,'dates',[['title','Next trial']],day);
 assert.equal(rename.markdown.split('\n')[0],input.split('\n')[0]);
 const switched=editMarkdown(input,'dates',[['view','register']],day);
 assert.equal(switched.markdown.split('\n')[0],'```volvelle timeline\tid=dates');
 assert.equal(switched.report.view,'register');
 assert.deepEqual(checkMarkdown(switched.markdown,day).figures[0].figure,switched.figure);
});

test('linked figures are marked for review without cascading a rewrite',()=>{
 const items=connect([specimen('why'),specimen('map')],0,1);
 const text=items.map(fence).join('\n');
 assert.equal(checkMarkdown(text).connections[0].status,'reviewed');
 const revised=editMarkdown(text,items[0].id,[['title','New goal']]);
 assert.equal(revised.connections[0].status,'review');
 assert.ok(revised.markdown.endsWith(fence(items[1])));
});

test('unknown, stale or ambiguous source, invalid changes and incomplete fences are rejected',()=>{
 const edit=(text,changes=[assign],opts={})=>editMarkdown(text,'waitlist',changes,opts);
 assert.throws(()=>edit(example+example),/Duplicate/);
 assert.throws(()=>edit('plain text'),/Unknown figure/);
 assert.throws(()=>edit(example.slice(0,example.lastIndexOf('```'))),/Unclosed/);
 assert.throws(()=>edit(example,[assign],{expectedSource:'earlier'}),/Source changed/);
 assert.throws(()=>edit(example,[]),/pair/);
 assert.throws(()=>edit(example,[['title']]),/pair/);
 assert.throws(()=>edit(example,[assign,['unknown','value']]),/Unknown/);
 assert.throws(()=>edit(example,[['title','New\nline']]),/single line/);
 assert.throws(()=>edit(example,[['accent','oops']]),/accent/);
});

test('CLI separates JSON, Markdown, SVG and errors without adding a trailing line',()=>{
 const text=example.trimEnd().replaceAll('\n','\r\n');
 const inspect=run(text,'check','--figure','waitlist');
 assert.equal(inspect.status,0,inspect.stderr);
 assert.equal(JSON.parse(inspect.stdout).figure.id,'waitlist');
 const edit=run(text,'edit','--figure','waitlist','--set',assign.join('='));
 assert.equal(edit.status,0,edit.stderr);
 assert.equal(edit.stderr,'');
 assert.equal(edit.stdout,text.replace('owner: Product','owner: Front desk'));
 const svg=run(edit.stdout,'svg','--figure','waitlist','--dark','--width','390','--today',day.today);
 assert.equal(svg.status,0,svg.stderr);
 assert.equal(svg.stdout,render(checkMarkdown(edit.stdout).figures[0].figure,{...day,width:390,dark:true}).svg);
 const warnings=run(text.replace('id=waitlist','id=waitlist from=missing'),'check');
 assert.equal(warnings.status,1);
 assert.equal(JSON.parse(warnings.stdout).connections[0].status,'missing');
 for(const args of [
  ['edit','--figure','waitlist','--set',assign.join('='),'--set','view=oops'],
  ['svg','--figure','missing'],['check','--today','2027-02-30']
 ]){
  const bad=run(text,...args);
  assert.equal(bad.status,2);
  assert.equal(bad.stdout,'');
  assert.ok(JSON.parse(bad.stderr).error);
 }
});

test('line edits refer to the original model even when a new header shifts every point',()=>{
 const model={...specimen('map'),id:'risk'};
 const changes=[['palette','ocean'],['body-font','Courier New'],['number-font','Value Face'],['line.4.x','73']];
 const result=editMarkdown(fence(model),'risk',changes);
 assert.match(result.figure.source,/Invites feel welcome @ 73,79/);
 assert.match(result.figure.source,/Readers want company @ 19,88/);
 assert.match(result.figure.source,/^palette: ocean$/m);
 assert.match(result.figure.source,/^\/\/ volvelle\.body-font: Courier New$/m);
 assert.match(result.figure.source,/^\/\/ volvelle\.number-font: Value Face$/m);
 const svg=run(fence(result.figure),'svg','--figure','risk','--article','--width','375');
 assert.equal(svg.status,0);
 assert.match(svg.stdout,/data-map-layout="article"/);
 assert.match(svg.stdout,/Courier New/);
 assert.match(svg.stdout,/Value Face/);
});

test('agents can discover the editable fields before reading any private source',()=>{
 const result=run('','describe','paths');
 assert.equal(result.status,0);
 const schema=JSON.parse(result.stdout);
 assert.ok(schema.decisionFields.includes('owner'));
 assert.equal(schema.views.ripple,'Ripple');
});

test('v1 and the agent find the same live fence among comments and indented examples',()=>{
 const lines=['<!--','```volvelle why id=hidden','outcome: Comment','```','-->','  ~~~volvelle why id=actual','  outcome: Renewal','  ~~~'];
 const text=lines.join('\r\n');
 assert.deepEqual(blocks(text),[{tool:'why',id:'actual',source:'outcome: Renewal'}]);
 const result=editMarkdown(text,'actual',[['title','Focus']]);
 assert.deepEqual(blocks(result.markdown),[result.figure]);
 const tricky={tool:'why',source:'outcome: Quote\n  ```\n  It stays inside'};
 assert.deepEqual(blocks(fence(tricky)),[tricky]);
});

test('a block Volvelle cannot read is named by line and leaves the other figures checked',()=>{
 const a='```volvelle tree id=a\nD\n  A: 10\n  B: 5\n```\n';
 for(const [info,message] of [['volvelle gauge id=g','Unknown diagram type “gauge”.'],['volvelle tre id=g','Unknown diagram type “tre”.'],
  ['volvelle tree view=nope','Unknown tree view “nope”.'],['volvelle tree colour=red','Invalid figure attribute “colour=red”.']]){
  const note=a+'\n```'+info+'\nQ :: prob\n```\n',doc=checkMarkdown(note);
  assert.deepEqual(doc.figures.map(f=>f.figure.id),['a'],info);
  assert.deepEqual(doc.unread,[{line:7,message}],info);
  assert.throws(()=>editMarkdown(note,'a',[['title','New']]),{message:'Line 7: '+message});
  const all=run(note,'check'),one=run(note,'check','--figure','a');
  assert.equal(all.status,1,info);assert.deepEqual(JSON.parse(all.stdout).unread,doc.unread);
  assert.equal(one.status,0,one.stderr);assert.equal(JSON.parse(one.stdout).figure.id,'a');
  assert.match(run(note,'svg','--figure','a').stdout,/^<svg/);
  const missing=run(note,'check','--figure','g');
  assert.equal(missing.status,2);assert.equal(JSON.parse(missing.stderr).error,'Unknown figure “g”. Line 7: '+message);
 }
 const only=run('```volvelle tre\nD\n```\n','check');
 assert.equal(only.status,2);assert.equal(JSON.parse(only.stderr).error,'Line 1: Unknown diagram type “tre”.');
 assert.ok(!('unread' in checkMarkdown(a)),'a clean note keeps its shape');
});
