import test from 'node:test';
import assert from 'node:assert/strict';
import {tools,check,specimen,estimate,render,withBrand,readBrand,change,blocks,fence,withBriefBrand,connect,links} from './api.js';
import {restorable} from './brief-style.js';
import {styleSets,readStyle,writeStyle} from './brand.js';
import {load} from './v1.js';

const brand=Object.freeze({palette:'tide',paper:'#fbffff',ink:'#142231',accent:'#743041',
 'display-font':'Avenir Next','body-font':'Segoe UI','number-font':'Value Face'});
const opts={article:true,today:'2027-01-05',width:342};
test('a brief style preserves reviewed, stale and missing references independently',()=>{
 const figures=connect(connect(['why','map','paths'].map(specimen),0,2),1,2);
 figures[0].source+='\n// Decision changed after the last review';
 figures[2].from+=',missing@aa112233';
 for(const f of figures)Object.freeze(f);
 const next=withBriefBrand(figures,brand);
 assert.deepEqual(links(next).map(e=>e.status),['review','reviewed','missing']);
 assert.deepEqual(links(next),links(figures));
 assert.notEqual(next[2].from,figures[2].from);
 for(const [i,f] of next.entries()){
  assert.deepEqual(readBrand(f),brand);
  assert.equal(withBrand(f,readBrand(figures[i])).source,figures[i].source);
 }
 const edits=next.map(figure=>({figure,next:{...figure}}));
 next[1].body='Edited prose';
 assert.ok(restorable(next.toReversed(),edits));
 assert.ok(!restorable(next.slice(1),edits));
 next[2].from='other';
 assert.ok(!restorable(next,edits));
 next[2].from=edits[2].next.from;
 next[0].source+='\n// Later edit';
 assert.ok(!restorable(next,edits));
});
for(const tool of tools)test('brand settings travel with '+tool+' and restore the original model',async()=>{
 const engine=await load(tool);
 // Why and Wardley set a number only in the tool's own line, so ask for it.
 const source=specimen(tool);
 const original=Object.freeze({...source,...(['why','wardley'].includes(tool)&&{source:'verdict: auto\n'+source.source}),id:'draft'});
 const figure=withBrand(original,brand);
 assert.deepEqual(figure,engine.withBrand(original,brand));
 assert.deepEqual(engine.readBrand(figure),brand);
 assert.deepEqual(withBrand(figure,brand),figure);
 // The brand comments sit above the source, so a note's line moves with it.
 const facts=f=>{const c=check(f,opts);return {...c,notes:c.notes.map(({line,...note})=>note)}};
 assert.deepEqual(facts(figure),facts(original));
 assert.equal(blocks(fence(figure))[0].source,figure.source);
 const measured=new Set();
 const {svg}=engine.render(figure,{...opts,measure:(s,f)=>{measured.add(f);return estimate(s,f)}});
 for(const name of ['Avenir Next','Segoe UI','Value Face']){
  assert.ok([...measured].some(f=>f.includes(name)),'measures '+name);
  assert.ok(svg.includes('font-family="\''+name+'\','),'uses '+name);
 }
 assert.ok(svg.includes('#fbffff'));
 const reset=engine.withBrand(figure,readBrand(original));
 assert.deepEqual(reset,original);
 assert.equal(render(reset,opts).svg,render(original,opts).svg);
});

test('invalid local names cannot inject markup, CSS, font lists or other source lines',()=>{
 const f=specimen('why');
 for(const name of ['<svg>','Georgia,sans-serif','x";color:red','https://host/font','a\nb','x'.repeat(65),'A\u202eB']){
  assert.throws(()=>withBrand(f,{'display-font':name}));
  assert.throws(()=>change(f,'body-font',name));
  if(!name.includes('\n')){
   const raw={...f,source:'// volvelle.display-font: '+name+'\n'+f.source};
   assert.ok(check(raw).diagnostics.some(d=>d.line===1&&d.message.includes('local font')));
   assert.equal(render(raw,opts).svg,render({...f,source:'// comment\n'+f.source},opts).svg);
  }
 }
 for(const b of [null,[],{brand:'x'},{ink:'#fff'},{accent:'red'},{palette:'toString'},{'body-font':43},JSON.parse('{"__proto__":"a"}')])
  assert.throws(()=>withBrand(f,b));
 assert.equal(readBrand(withBrand(f,{'display-font':'游明朝'}))['display-font'],'游明朝');
});

test('one override reaches both layouts and leaves the native setting, CRLF, prose and comments intact',()=>{
 const f=change(specimen('roadmap'),'font','DM Sans');
 f.source='// Cover\r\n'+f.source.replaceAll('\n','\r\n');
 const next=change(f,'display-font','Book Face');
 for(const article of [true,false]){
  const svg=render(next,{...opts,article}).svg;
  assert.match(svg,/font-family="(?:&#39;|')Book Face(?:&#39;|'),/);
 }
 assert.deepEqual(change(next,'display-font',''),f);
 assert.deepEqual(withBrand(withBrand(f,brand),{}),f);
});
test('a payoff named Ink is never interpreted as an override',()=>{
 const f={tool:'tree',source:'Print it?\n  Ink: 30\n  Paper: 15'};
 assert.deepEqual(readBrand(f),{});
 assert.deepEqual(withBrand(withBrand(f,brand),{}),f);
});

test('an exported drawing also fits the fallback on a device without the brand font',()=>{
 const f=specimen('case');
 const measure=(text,font)=>font.includes('Thin Face')?text.length:estimate(text,font);
 const branded=withBrand(f,{'display-font':'Thin Face','body-font':'Thin Face'});
 const strip=svg=>svg.replaceAll("'Thin Face',",'').replace(/data-line="\d+"/g,'');
 assert.equal(strip(render(branded,{...opts,measure}).svg),strip(render(f,{...opts,measure}).svg));
 assert.ok(estimate('ill ill','500 16px monospace')>65);
});

test('portable styles travel without model text and reject untrusted settings',()=>{
 for(const profile of [brand,...Object.values(styleSets)]){
  const json=writeStyle(profile);
  assert.deepEqual(readStyle(json),profile);
  for(const tool of tools){
   const original=specimen(tool);
   assert.deepEqual(readBrand(withBrand(original,readStyle(json))),profile);
  }
 }
 for(const value of ['null','{','{}',' '.repeat(4097),JSON.stringify({format:'volvelle-style/1',brand:{source:'private'}})]){
  assert.throws(()=>readStyle(value));
 }
});
