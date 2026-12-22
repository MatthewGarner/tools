/* A figure carries the writer's words. What the tool works out goes to the writer as notes, and reaches the
   figure only when the source says “verdict: auto”. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tools,specimen,render,check,estimate} from './api.js';
import {fences,parse as diagram,render as draw} from './diagrams/index.js';
import {examples} from './diagrams/examples.js';

const opts={today:'2027-01-05',width:720,article:true};
const plain=s=>s.replace(/<title>.*?<\/title>/gs,'');
const words=svg=>[...plain(svg).matchAll(/<text\b[^>]*>(.*?)<\/text>/gs)].map(m=>m[1].replace(/<[^>]+>/g,'')).join(' ').replaceAll('&lt;','<').replaceAll('&gt;','>').replace(/\s+/g,'');
const label=svg=>(svg.match(/^<svg\b[^>]*\baria-label="([^"]*)"/)?.[1]||'').replaceAll('&lt;','<').replace(/\s+/g,'');
const squash=s=>s.replace(/\s+/g,'');
const strip=f=>({...f,source:f.source.split('\n').filter(l=>!/^verdict\s*:/i.test(l)).join('\n')});
const say=(f,value)=>({...strip(f),source:'verdict: '+value+'\n'+strip(f).source});
// Timeline's native views word the same finding as “Decision clock: …”.
const shows=(tool,text,message)=>text.includes(squash(message))||(tool==='timeline'&&text.includes('Decisionclock:'));
const line=out=>out.notes.find(n=>n.code==='verdict');
// Paths opens on Ripple, which has no line; Brief does.
// Case has no computed line: its verdict is always the author's.
const computed=tools.filter(tool=>tool!=='case');

for(const tool of computed)test(tool+' keeps its computed line out of the figure until the source asks for it',()=>{
 const f={...strip(specimen(tool)),...(tool==='paths'&&{view:'brief'})};
 for(const article of [true,false]){
  const bare=render(f,{...opts,article}),auto=render(say(f,'auto'),{...opts,article});
  const found=line(bare);
  assert.ok(found?.message,'the writer is still told');
  assert.equal(found.inFigure,false);
  assert.ok(!shows(tool,words(bare.svg),found.message),'not drawn');
  assert.ok(!shows(tool,label(bare.svg),found.message),'not read aloud');
  assert.equal(line(auto).inFigure,true);
  assert.equal(line(auto).message,found.message);
  assert.ok(shows(tool,words(auto.svg)+label(auto.svg),found.message),'published on request: '+found.message);
 }
});

for(const tool of computed)test(tool+' publishes the writer’s own line, and the notes stay with the writer',()=>{
 const f={...strip(specimen(tool)),...(tool==='paths'&&{view:'brief'})},mine='We review this in March.';
 const own=render(say(f,mine),opts);
 const found=line(render(f,opts));
 assert.ok(words(own.svg).includes(squash(mine)));
 assert.ok(!(words(own.svg)+label(own.svg)).includes(squash(found.message)));
 assert.equal(line(own).message,found.message);
 assert.ok(!('inFigure' in line(own)),'there is nothing to swap while the writer’s line has that place');
 const off=render(say(f,'off'),opts);
 assert.equal(words(off.svg),words(render(f,opts).svg),'“off” and no setting draw the same figure');
 assert.equal(line(off).inFigure,false);
});

test('check and render give the same notes, apart from warnings and diagnostics',()=>{
 for(const tool of tools){
  const f=specimen(tool),a=check(f,opts),b=render(f,opts);
  assert.deepEqual(a.notes,b.notes);
  for(const n of a.notes){
   assert.match(n.code,/^(verdict|condition|plan|risk)$/);
   assert.ok(!a.diagnostics.some(d=>d.message===n.message));
  }
 }
});

test('a Roadmap says which answer to an open bet the plan cannot survive, at the line it affects',()=>{
 const source='NOW\nCore: Trial [doing] [bet: trial]\nNEXT\nCore: Rollout [if trial]\nLATER\nCore: Launch [needs: Rollout]';
 const {notes,svg}=render({tool:'roadmap',source},opts);
 const found=notes.filter(n=>n.code==='condition');
 assert.deepEqual(found,[{code:'condition',message:'If the trial bet does not pay off, Launch loses Rollout, which it needs.',line:6}]);
 assert.ok(!words(svg).includes(squash(found[0].message)));
});

test('a small diagram takes the writer’s footnote or none',()=>{
 for(const language of fences){
  const body=examples[language],paint=source=>words(draw(diagram(language,source),720,'light',estimate));
  const add=value=>{const [first,...rest]=body.split('\n');return /^\s*title\s*:/.test(first)?[first,'note: '+value,...rest].join('\n'):'note: '+value+'\n'+body};
  assert.ok(paint(add('Read this from the left.')).includes('Readthisfromtheleft.'),language+' own words');
  assert.ok(!paint(add('off')).includes('note:'),language);
  assert.ok(paint(add('off')).length<=paint(body).length,language+' off');
 }
});
