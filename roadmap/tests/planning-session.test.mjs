import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reframe,editItem} from '../planning/settings.js';
import {resume,packetFor} from '../planning/session.js';
import {authoredSource,parse,reconnect,cleanPlan} from '../planning/model.js';

test('native whitespace, comments, spans and tag-shaped notes survive private planning edits',()=>{
  const text='title: Quarterly review\n//  Notes\nhorizons: quarterly from Q1 2027 x4\nQ1 2027\n  One:  A  trial   x2  -- [key: RM-2] -> https://example.invalid/\nQ3 2027\n   Release   \n';
  const {p}=resume(text);
  assert.equal(authoredSource(p),text);
  assert.equal(parse(p.text).items[0].span,2);
});

test('private evidence follows stable work through native insertion and reorder, never by row number',()=>{
  const text='title: Release\nNow\nOne\nTwo\nNext\nThree [key: ID]';
  const prev=resume(text);
  prev.p.facts['RM-1'].why='Confirm usage';
  prev.p.pins=['RM-1','ID'];
  const updated='title: Release\nNow\nNew\nTwo\nNext\nThree [key: ID]\nOne';
  const next=resume(updated,prev);
  const k=title=>parse(next.p.text).items.find(i=>i.title===title).key;
  assert.equal(authoredSource(next.p),updated);
  assert.equal(next.p.facts[k('One')].why,'Confirm usage');
  assert.equal(next.p.facts[k('New')].why,'');
  assert.deepEqual(next.p.pins.sort(),['ID','RM-1']);
  const other=resume(updated.replace('Release','A separate plan'),prev);
  assert.deepEqual(other.p.pins,[]);
  assert.equal(other.history.length,1);
  const real=reconnect(text.replace('One','New [key: RM-1]'),prev.p);
  assert.equal(real.facts['RM-1'].why,'');
  assert.match(authoredSource(real),/New \[key: RM-1\]/);
});

test('untrusted planner packets validate their model and requested work',()=>{
  const {p}=resume('Now\nOne\nNext\nTwo');
  assert.throws(()=>packetFor({v:2,p}));
  assert.throws(()=>packetFor({v:1,p,request:{author:'Jo',note:'',targets:{missing:1}}}));
  assert.deepEqual(packetFor({v:1,p}).p,p);
});

test('private keys survive a rename or lane change and are not recycled after removal',()=>{
  const start=resume('Now\nWeb: Pilot\nTwo\nNext\nThree');
  start.p.facts['RM-1'].why='Check uptake';
  start.p.pins=['RM-1'];
  const renamed=resume('Now\nWeb: Pilot extension\nTwo\nNext\nThree',start);
  const moved=resume('Now\nTwo\nNext\nApp: Pilot extension\nThree',renamed);
  assert.equal(moved.p.facts['RM-1'].why,'Check uptake');
  assert.deepEqual(moved.p.pins,['RM-1']);
  const removed=resume('Now\nTwo\nNext\nThree',moved);
  const added=resume('Now\nNew\nTwo\nNext\nThree',removed);
  assert.equal(parse(added.p.text).items[0].key,'RM-4');
  assert.deepEqual(added.p.pins,[]);
});

test('a generated key must not disguise a heading and change the saved plan',()=>{
  const {p}=resume('Now\nAlpha\nBeta\nNext\nGamma');
  assert.throws(()=>cleanPlan({...p,text:p.text.replace('Alpha','Next')}),/changes the roadmap/);
});

test('implicit periods can become a calendar and a tracker reference keeps its spelling',()=>{
  const {p}=resume('Now\nAlpha [key: team:A]\nNext\nBeta [needs: team:A]');
  const text=reframe(p.text,parse(p.text),'quarterly from Q1 2027 x4');
  const m=parse(text),i=m.items[0];
  assert.equal(m.horizons[1],'Q2 2027');
  const renamed=editItem(text,m,i,k=>k==='title'?'Trial':i[k]||'');
  assert.match(renamed,/\[needs: team:A\]/);
});
