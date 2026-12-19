import test from 'node:test';
import assert from 'node:assert/strict';
import {tools,check,specimen,estimate,render,withBrand,readBrand,change,blocks,fence} from './api.js';
import {load} from './v1.js';

const brand=Object.freeze({palette:'tide',paper:'#fbffff',ink:'#142231',accent:'#743041',
 'display-font':'Avenir Next','body-font':'Segoe UI'});
const opts={article:true,today:'2027-01-05',width:342};
for(const tool of tools)test('brand settings travel with '+tool+' and restore the original model',async()=>{
 const engine=await load(tool);
 const original=Object.freeze({...specimen(tool),id:'draft'});
 const figure=withBrand(original,brand);
 assert.deepEqual(figure,engine.withBrand(original,brand));
 assert.deepEqual(engine.readBrand(figure),brand);
 assert.deepEqual(withBrand(figure,brand),figure);
 assert.deepEqual(check(figure,opts),check(original,opts));
 assert.equal(blocks(fence(figure))[0].source,figure.source);
 const measured=new Set();
 const {svg}=engine.render(figure,{...opts,measure:(s,f)=>{measured.add(f);return estimate(s,f)}});
 for(const name of ['Avenir Next','Segoe UI']){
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
   const raw={...f,source:'// atlas.display-font: '+name+'\n'+f.source};
   assert.ok(check(raw).diagnostics.some(d=>d.line===1&&d.message.includes('local font')));
   assert.equal(render(raw,opts).svg,render({...f,source:'// comment\n'+f.source},opts).svg);
  }
 }
 for(const b of [null,[],{brand:'x'},{ink:'#fff'},{accent:'red'},{palette:'toString'},{'body-font':43},JSON.parse('{"__proto__":"a"}')])
  assert.throws(()=>withBrand(f,b));
 assert.equal(readBrand(withBrand(f,{'display-font':'游明朝'}))['display-font'],'游明朝');
});

test('a local type override leaves native wide settings, CRLF, prose and comments intact',()=>{
 const f=change(specimen('roadmap'),'font','DM Sans');
 f.source='// Cover\r\n'+f.source.replaceAll('\n','\r\n');
 const next=change(f,'display-font','Georgia');
 assert.ok(render(next,opts).svg.includes("'Georgia'"));
 assert.equal(render(next,{...opts,article:false}).svg.includes("'Georgia'"),false);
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
