import test from 'node:test';
import assert from 'node:assert/strict';
import {tools as registered,specimen,describe,render,check,change} from './api.js';
import {apiVersion,format,tools,load,blocks,fence} from './v1.js';

test('v1 discovers every family and keeps each loader isolated',async()=>{
 assert.equal(apiVersion,1);
 assert.equal(format,'volvelle/1');
 assert.deepEqual(tools,registered);
 for(const name of ['constructor','toString','./why','WHY','',null])
  await assert.rejects(load(name),/Unknown diagram/);
 const [first,second]=await Promise.all([load('why'),load('why')]);
 assert.equal(first,second);
 assert.throws(()=>first.render(specimen('paths')),/why figure/);
 assert.throws(()=>first.change(specimen('tree'),'title','Test'),/why figure/);
 first.describe().settings.pop();
 assert.deepEqual(first.describe(),describe('why'));
});

for(const tool of registered)test(tool+' loads the native renderer, settings, views and diagnostics',async()=>{
 const api=await load(tool);
 const f=Object.freeze(specimen(tool)),opts={today:'2027-01-05',width:390,dark:true};
 assert.deepEqual(api.describe(),describe(tool));
 assert.deepEqual(api.change(f,'title','Edited'),change(f,'title','Edited'));
 for(const view of [null,...Object.keys(api.describe().views)]){
  const figure=view?api.change(f,'view',view):f;
  if(view)assert.deepEqual(figure,change(f,'view',view));
  assert.deepEqual(api.check(figure,opts),check(figure,opts));
  assert.deepEqual(api.render(figure,opts),render(figure,opts));
 }
});

test('forecast metadata is editable without writing view state into Timeline DSL',async()=>{
 const api=await load('timeline'),f=specimen('timeline');
 assert.deepEqual(api.describe().forecastFields,['level','target']);
 assert.throws(()=>api.change(f,'level','90'),/Forecast/);
 const forecast=api.change(f,'view','forecast');
 const revised=api.change(api.change(forecast,'level','90'),'target','2027-03-01');
 assert.deepEqual(blocks(fence(revised)),[{tool:'timeline',view:'forecast',source:f.source,level:90,target:Date.UTC(2027,2,1)/86400000}]);
 assert.deepEqual(api.change(api.change(revised,'level',''),'target',''),forecast);
 assert.throws(()=>api.change(forecast,'level','81'),/level/);
 assert.throws(()=>api.change(forecast,'target','2027-02-29'),/calendar/);
});
