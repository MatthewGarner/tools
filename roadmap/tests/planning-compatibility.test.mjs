import test from 'node:test';
import assert from 'node:assert/strict';
import {parse,read,identify,cleanPlan,audienceModel,authoredSource,revise} from '../planning/model.js';
import {renderChapter} from '../chapter-paint.js';
import {roadmapToMarkdown} from '../markdown.js';
import {editItem} from '../planning/settings.js';
import {readFileSync} from 'node:fs';

test('ordinary Roadmap examples keep the same visible source, item count and keyless slides',()=>{
  const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
  const examples=[...app.matchAll(/src:\s*`([^`]+)`/g)];
  assert.ok(examples.length>=3);
  for(const [,text] of examples){
    const p=cleanPlan(identify({text}));
    assert.equal(authoredSource(p),text);
    assert.equal(roadmapToMarkdown(audienceModel(read(p.text),p)),roadmapToMarkdown(parse(text)));
    assert.doesNotMatch(renderChapter(audienceModel(read(p.text),p)),/RM-\d+/);
  }
});

test('real tracker keys survive moves, internal IDs never become fake tracker links',()=>{
  const text='links: https://example.invalid/t/\nNow\nInvestigate\nFix [key: LAN-101/b]\nNext\nTest [key: team:test] [needs: LAN-101/b]\nLater\nRelease [key: RM-1]';
  const p=cleanPlan(identify({text}));
  const model=read(p.text);
  const next=cleanPlan({...p,text:revise(p.text,{moves:{[model.items[0].key]:2,[model.items[2].key]:2}})});
  const visible=audienceModel(read(next.text),next);
  const keys=visible.items.map(i=>i.key).filter(Boolean).sort();
  assert.deepEqual(keys,['LAN-101/b','RM-1','team:test']);
  assert.equal(visible.items.find(i=>i.title==='Investigate').link,null);
  assert.ok(visible.items.find(i=>i.title==='Test').link);
  assert.doesNotMatch(authoredSource(next),/RM-2/);
  assert.equal(authoredSource(p),text);
});

test('recording an outcome and changing a condition update the actual source',()=>{
  let text='Now\nTrial [key: A] [bet: fit]\nNext\nLaunch [key: B] [if fit]';
  const update=(n,values)=>{
    const m=read(text), i=m.items[n], fields={title:i.title,...values};
    text=editItem(text,m,i,k=>fields[k]||'');
  };
  update(0,{outcome:'lost'});assert.equal(read(text).items[1].worldState,'dropped');
  update(1,{condition:'unless fit'});assert.equal(read(text).items[1].worldState,null);
  update(0,{});assert.equal(read(text).items[1].worldState,'cond');
  update(1,{});assert.equal(read(text).items[1].cond,null);
});
