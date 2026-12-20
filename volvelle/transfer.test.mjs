import {test} from 'node:test';
import assert from 'node:assert/strict';
import {visit,destination,volvelleURL} from '../assets/volvelle-link.js';
import {decodeHash} from '../assets/series.js';
import {fromState,toolState,tools} from './library.js';
import {specimen} from './catalog.js';
import {nativeFigure,nativeEdit,changedLines,sameModel} from './transfer.js';

test('only authored model fields cross the bridge for every native tool',async()=>{
 for(const tool of tools){
  const f=specimen(tool);
  const url=await volvelleURL(tool,{...toolState(f),e:1,x:'earlier link',planning:{},answers:['a'],b:2});
  const [,id,hash]=url.split('#')[1].split('/');
  assert.equal(id,tool);
  const payload=await decodeHash(hash);
  assert.deepEqual(Object.keys(payload).sort(),['why','bets'].includes(tool)?['t','v']:tool==='paths'?['t','view']:['t']);
  assert.ok(sameModel(f,nativeEdit(f,fromState(tool,payload))));
  assert.equal(payload.t,f.source);
 }
 await assert.rejects(volvelleURL('why',{t:'  '}),/Add source/);
 assert.throws(()=>fromState('constructor',{t:'hello'}),/supported/);
});

test('a visit only matches that exact figure in its original draft and position',()=>{
 const f={...specimen('why'),id:'discovery'},doc={id:'sample',figures:[f,specimen('map')]};
 const trip=visit(doc,0);
 const reopened=JSON.parse(JSON.stringify(doc));
 assert.equal(destination([reopened],trip).figure,reopened.figures[0]);
 assert.equal(destination([doc],null),null);
 assert.equal(destination([doc],{...trip,tool:'map'}),null);
 assert.equal(destination([{...doc,id:'copy'}],trip),null);
 assert.equal(destination([{...doc,figures:[...doc.figures].reverse()}],trip),null);
 reopened.figures[0].caption+=' Changed';
 assert.equal(destination([reopened],trip),null);
});

test('a returned edit preserves narrative, stable IDs, connections and the selected Ripple view',()=>{
 const f={...specimen('paths'),id:'pilot',from:'discovery'};
 const state={t:f.source+'\n// recorded in the tool',view:'ripple'};
 assert.deepEqual(nativeEdit(f,fromState('paths',state)),{...f,source:state.t});
 assert.equal(nativeEdit(f,fromState('paths',{t:f.source})).view,undefined);
 assert.throws(()=>nativeEdit(f,fromState('case',state)),/same tool/);
});

test('forecast settings are explicit and disappear on returning to Timeline',async()=>{
 const f=specimen('timeline'),state={t:f.source,view:'forecast',level:90,target:20900};
 const url=await volvelleURL('timeline',state);
 const next=nativeEdit(f,fromState('timeline',await decodeHash(url.split('/').at(-1))));
 assert.deepEqual(toolState(next),{...state,e:0});
 assert.ok(!sameModel(f,next));
 assert.deepEqual(nativeEdit(next,fromState('timeline',{t:f.source})),f);
});

test('review includes all changed lines, including blank lines and deletions',()=>{
 assert.deepEqual(changedLines('a\nb\nc','a\n\nx\nc'),{line:2,removed:['b'],added:['','x']});
 assert.deepEqual(changedLines('a\na','a'),{line:2,removed:['a'],added:[]});
 assert.deepEqual(changedLines('',''),{line:2,removed:[],added:[]});
});

test('Markdown-only layout overrides travel without changing untouched source',()=>{
 const f={...specimen('roadmap'),view:'register'};
 const model=toolState(nativeFigure(f));
 assert.match(model.t,/^style: register$/m);
 assert.equal(nativeEdit(f,fromState('roadmap',model)),f);
 const changed=nativeEdit(f,fromState('roadmap',{t:model.t.replace('style: register','style: board')}));
 assert.equal(changed.view,undefined);
 assert.match(changed.source,/^style: board$/m);
});
