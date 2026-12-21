import assert from 'node:assert/strict';
import test from 'node:test';
import {STARTER} from '../starter.js';
import {cleanPlan,read,counts,review,withKeys} from '../planning/model.js';
import {source,example} from './fixtures/planning-example.js';
import {configure,editItem,reframe,sameRevision,values} from '../planning/settings.js';

test('automatic identifiers are stable, distinct and stay out of notes and durations',()=>{
  const text='horizons: monthly from May 2027 x4\nMay 2027\nA [key: RM-1]\nB x2 -- On two devices\nC [owner: Eli]';
  const keyed=withKeys(text,['RM-2']);
  const items=read(keyed).items;
  assert.deepEqual(items.map(i=>i.key),['RM-1','RM-3','RM-4']);
  assert.equal(items[1].note,'On two devices');
  assert.equal(items[1].span,2);
  assert.equal(withKeys(keyed),keyed);
});

test('changing audience leaves the proposal valid but rescheduling or changing capacity does not',()=>{
  const base=cleanPlan(example);
  const style=configure(source,{style:'register',palette:'ember',group:'owner',font:'DM Sans',headline:'Open decisions'});
  const styled=configure(style,{'display-font':'Georgia','body-font':'Arial','number-font':'Courier New'});
  const remembered=values(read(styled));
  assert.equal(remembered['number-font'],'Courier New');
  assert.equal(configure(style,remembered),styled);
  const presented=cleanPlan({...example,text:styled});
  assert.equal(sameRevision(base,presented),true);
  assert.equal(sameRevision(base,{...base,pins:['LIB']}),false);
  assert.equal(sameRevision(base,{...base,text:configure(style,{wip:10})}),false);
  assert.equal(sameRevision(base,{...base,text:style.replace('Gift subscriptions','Gift cards')}),false);
  assert.deepEqual(counts(read(style)),counts(read(source)));
});

test('reframing overlapping dates is positional and cannot silently drop work',()=>{
  const initial=withKeys(STARTER);
  const q=reframe(initial,read(initial),'quarterly from Q1 2027 x4, Later');
  const later=reframe(q,read(q),'quarterly from Q2 2027 x4, Later');
  assert.deepEqual(counts(read(later)),[1,1,1,0,0]);
  assert.throws(()=>reframe(q,read(q),'Now, Next'),/outside/);
  assert.throws(()=>reframe(source,read(source),'Now, Next, Later, Q4, Q5, Q6'),/spans/);
  assert.throws(()=>reframe(initial,read(initial),'quarterly from Q2 2027 x9'),/distinct/);
});

test('an audience preset can be reapplied after delivery work changes',()=>{
  const settings=values(read(configure(source,{style:'focus',focus:'Apr 2027',palette:'ocean'})));
  const later=source.replace('Library sign-in','Library login');
  const applied=read(configure(later,settings));
  assert.equal(applied.focus,'Apr 2027');
  assert.equal(applied.palette,'ocean');
  assert.equal(applied.items.find(i=>i.key==='LIB').title,'Library login');
});

test('an in-view rename preserves title-based prerequisites, notes and status',()=>{
  const text=withKeys('Now\nCore: Old [risk] -- Note\nNext\nLaunch [needs: Old]');
  const m=read(text);
  const fields={title:'New',lane:'Services',owner:'Dev',status:'done',needs:'',note:'Note'};
  const result=read(editItem(text,m,m.items[0],k=>fields[k]||''));
  assert.equal(result.items[1].needs[0].title,'New');
  assert.equal(result.items[0].status,'done');
  assert.equal(result.items[0].note,'Note');
  assert.equal(result.items[0].owner,'Dev');
});

test('more than six open bets preserves the plan without enumerating every outcome',()=>{
  const rows=Array.from({length:12},(_,j)=>'Trial '+j+' [bet: trial'+j+']');
  const plan=read(withKeys('Now\n'+rows.join('\n')));
  assert.equal(plan.items.length,12);
  const {always,worlds}=review(plan,{});
  assert.deepEqual(always,[]);
  assert.equal(worlds.length,0);
});
