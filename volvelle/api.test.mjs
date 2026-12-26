import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {encodeHash} from '../assets/series.js';
import {example,lanternIds} from './catalog.js';
import {readDocument,tools,specimen,check,render,format,describe,change,connect,adopt,links,blocks,parseFence,readBrief,readSource,markdown,fence,cleanDraft,toolState} from './api.js';

const run=(input,...args)=>spawnSync(process.execPath,[fileURLToPath(new URL('volvelle.mjs',import.meta.url)),...args],{input,encoding:'utf8'});
const lantern=()=>[1,2,3].reduce((figures,n)=>connect(figures,n-1,n),lanternIds.map(specimen));
test('public schema, source and view contracts cover every gallery figure',async()=>{
 const schema=JSON.parse(readFileSync(new URL('volvelle-1.schema.json',import.meta.url)));
 assert.deepEqual(schema.$defs.figure.properties.tool.enum,tools);
 for(const tool of tools){
  const f=specimen(tool);
  assert.deepEqual(check(f).diagnostics,[]);
  const attrs={id:'sample',tool,source:f.source,...f.view?{view:f.view}:{}};
  assert.deepEqual(blocks(fence(attrs)),[attrs]);
  const {svg}=render(f,{dark:true,width:380});
  assert.match(svg,/<svg.*?viewBox/);
  assert.doesNotMatch(svg,/NaN|Infinity|="undefined"/);
  assert.ok(describe(tool).settings.includes('palette'));
  assert.throws(()=>change(f,'title','Title\nanother node'));
  assert.throws(()=>change(f,'toString','unsafe'));
  const link='https://example.org/'+tool+'/#'+await encodeHash(toolState(f));
  assert.equal((await readSource(link)).source,f.source);
 }
});
test('all nine examples fit the Obsidian column using their original view and projection',()=>{
 for(const tool of tools){
  const f=specimen(tool),width=660;
  const native=render(f,{width}),inline=render(f,{width,article:true});
  assert.equal(inline.view,native.view);
  assert.deepEqual(inline.diagnostics,native.diagnostics);
  const span=svg=>Number(svg.match(/viewBox="0 0 ([\d.]+)/)[1]);
  assert.ok(span(inline.svg)<=width,tool);
  if(!['map','paths'].includes(tool)){
   assert.match(inline.svg,/data-volvelle-layout="article"/,tool);
   assert.doesNotMatch(native.svg,/data-volvelle-layout="article"/,tool);
  }
 }
});
test('the inline case keeps the decision separate from unresolved work, evidence and later reviews',()=>{
 const f=specimen('case');
 const source='theme: light\nfont: dm-sans\naccent: #234567\n'+f.source.replace('Approve','Approve <only> & fund');
 const draw=(view,dark=false)=>render({tool:'case',source,view},{width:342,dark,article:true}).svg;
 const brief=draw('brief');
 assert.equal(brief,draw('brief',true));
 assert.match(brief,/data-accent="#234567"/);
 assert.doesNotMatch(brief,/Instrument Serif|<only>|Keep the pilot private/);
 assert.match(brief,/Approve &lt;only&gt; &amp; fund/);
 for(const field of ['Still unresolved','A wider launch','Observation','One cohort','Assumption','Review by 2027-02-26'])assert.ok(brief.includes(field),field);
 assert.match(draw('review'),/Keep the pilot private/);
 assert.match(draw('compare'),/Preserve the current/);
});
test('article maps preserve the authored axes, grid, unplaced items and verdict without changing the wide rendering',()=>{
 const source=['title: Is <this> "safe"?','x: Evidence (none -> strong)','y: Importance',
  'zones: grid 2x2','zone 1,2: Explore','palette: sage','verdict: off',
  'A & B @ 5,85','Second @ 5,85','Unsorted'].join('\n');
 const figure=Object.freeze({tool:'map',source});
 const wide=render(figure,{width:660}).svg;
 assert.doesNotMatch(wide,/data-map-layout="article"/);
 for(const width of [320,660,1000])for(const dark of [false,true]){
  const {svg,warnings}=render(figure,{article:true,width,dark});
  assert.deepEqual(warnings,[]);
  assert.ok(svg.includes('viewBox="0 0 '+width+' '));
  for(const part of ['&lt;this&gt; &quot;safe&quot;','Evidence','Importance','Explore','none – strong','M01','A &amp; B','M02','Second','M03','Unsorted','Unplaced','stroke-dasharray'])
   assert.ok(svg.includes(part),part);
  assert.doesNotMatch(svg,/<this>|NaN|undefined|items are in/);
  assert.equal(svg.match(/data-line=/g).length,2);
 }
 assert.equal(render(figure,{width:660}).svg,wide);
 assert.match(render({...figure,source:source.replace('verdict: off','verdict: Ask & learn')},{article:true}).svg,/Ask &amp; learn/);
});
test('forecast, external views and stable scoped SVG IDs survive a round trip',async()=>{
 const f={tool:'timeline',source:specimen('timeline').source,view:'forecast',level:95,target:20874};
 const link='https://example.org/timeline/#'+await encodeHash(toolState(f));
 assert.deepEqual(await readSource(link),f);
 assert.deepEqual(blocks(fence(f)),[f]);
 const svg=render(f,{prefix:'first'}).svg;
 assert.match(svg,/id="first-/);
 assert.doesNotMatch(svg,/\bid="(?!first-)|url\(#(?!first-)/);
 const board=change(specimen('bets'),'view','quadrant');
 assert.equal(check(board).view,'quadrant');
 assert.equal(check(change(f,'view','field')).view,'field');
});
test('legacy and Volvelle Markdown support nested examples without treating them as figures',()=>{
 const ticks=String.fromCharCode(96).repeat(3);
 const old=ticks+'dsl tool=why view=map\noutcome: Retention\n'+ticks;
 assert.equal(blocks(old)[0].view,'map');
 assert.equal(blocks(ticks+'`md\n'+old+'\n'+ticks+'`').length,0);
 assert.equal(parseFence('js'),null);
 for(const info of ['volvelle constructor','volvelle why view=unknown','volvelle paths id=foo id=bar','volvelle why onload=oops','volvelle paths level=90'])
  assert.throws(()=>parseFence(info));
 assert.throws(()=>blocks(ticks+'volvelle paths\nsource'),/Close/);
 const warn=check({tool:'paths',source:'style: unknown'}).diagnostics[0];
 assert.equal(warn.line,1);assert.equal(warn.code,'invalid-style');
});
test('connected edits require explicit review, survive reordering and only change a selected field',()=>{
 const figures=lantern(),raw=markdown({...example,figures,brief:true});
 const {figures:again}=readBrief(raw);
 assert.deepEqual(again,figures);
 assert.ok(links([...again].reverse()).every(e=>e.status==='reviewed'));
 assert.throws(()=>connect(figures,3,0),/same figure/);
 assert.throws(()=>cleanDraft({format,brief:true,figures:[figures[0],figures[0]]}),/Duplicate/);
 assert.equal(links(again.slice(1))[0].status,'missing');
 again[0]=change(again[0],'line.5.label','Reading with friends');
 assert.equal(links(again)[0].status,'review');
 const next=adopt(again[0],again[1],0,0);
 assert.equal(next,figures[1].source.replace('Readers want company','Reading with friends'));
 assert.equal(adopt(again[1],again[2],0,0),figures[2].source.replace('Compare the pilot and solo cohorts','Offer a private pilot'));
 assert.equal(links(connect(again,0,1))[0].status,'reviewed');
});
test('document CLI edits a named source and surfaces stale decisions without rewriting references',()=>{
 const figures=lantern(),raw=markdown({...example,figures,brief:true});
 const r=run(raw,'document','--figure','paths','--set','decision.lift.owner=Product','--markdown');
 assert.equal(r.status,1,r.stderr);
 assert.equal(JSON.parse(r.stderr).connections[2].status,'review');
 assert.equal(r.stdout,raw.replace('owner: Discovery','owner: Product')+'\n');
 assert.equal(run(raw,'document','--set','title=Wrong','--json').status,2);
 const moved=change(figures[3],'line.7.title','Start with ten readers');
 assert.match(moved.source,/Start with ten readers \[doing\] \[bet: circles\]/);
});

test('native comparisons use a supplied baseline without attaching it to the shared source',()=>{
 for(const tool of ['why','roadmap','wardley','timeline','bets']){
  let f=specimen(tool);
  if(tool==='timeline')f=change(f,'view','review');
  const before=fence(f),baseline={label:'January baseline',source:f.source};
  const r=render(f,{baseline});
  assert.deepEqual(r.warnings,[]);
  assert.match(r.svg,/January baseline/i);
  assert.doesNotMatch(render(f).svg,/January baseline/i);
  assert.equal(fence(f),before);
 }
});

test('a CLI link or file can be pasted back into the studio with the same lens and captions',async()=>{
 const md=markdown({...example,brief:true,figures:lantern()});
 const link=run(md,'document','--link');
 assert.equal(link.status,0,link.stderr);
 const {figures,meta}=await readDocument('https://example.org'+link.stdout);
 assert.equal(markdown({...meta,figures}),md);
 assert.deepEqual((await readDocument(link.stdout)).figures,figures);
 assert.equal(run(link.stdout,'document','--markdown').stdout,md+'\n');
});
