import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from '../parse.js';
import {project} from '../project.js';
import {rehearse,solve} from '../explore.js';
import {recordAnswer,reviseDecision,newDecision,planSettings,reviseItem} from '../edit-targets.js';
const lantern=readFileSync(new URL('../app.js',import.meta.url),'utf8').match(/const LANTERN = `([\s\S]*?)`;/)[1];

test('a rehearsal cannot replace an answer or write through an assumption',()=>{
  const m=parse(lantern),day='2026-08-10';
  const {result,active}=rehearse(m,day,new Map([['groups','yes'],['reminders','no']]));
  assert.equal(active.has('reminders'),false);
  assert.equal(result.items[0].status,'done');
  assert.equal(result.items[3].itemState,'limbo');
  assert.equal(m.decisionByName.groups.answer,null);
  assert.equal(project(m,day).items[3].itemState,'waiting');
});
test('questions that never open cannot retain a hidden choice, and equivalent plans keep their answers',()=>{
  const m=parse(`decision pilot:
  question: Do shops want a pilot?
decision stock:
  question: Can we get stock?
  when: pilot
NOW
  Labs: Pack samples [if pilot and stock]`);
  const day='2026-12-18';
  const {active}=rehearse(m,day,new Map([['pilot','no'],['stock','yes']]));
  assert.deepEqual([...active],[['pilot','no']]);
  const p=project(m,day),sol=solve(p,new Map());
  assert.equal(sol.total,2);
  assert.equal(sol.fits.flatMap(f=>f.assignments).length,4);
  assert.equal(solve(p,new Map([[0,'keep']])).fits[0].assignments.length,1);
});
test('all suggested changes solve their conflict, with no smaller repair',()=>{
  const p=project(parse(lantern),'2026-08-10');
  for(let code=0;code<81;code++){
    const picks=new Map();
    [2,3,4,6].forEach((idx,j)=>{
      const v=Math.floor(code/3**j)%3;
      if(v)picks.set(idx,v===1?'keep':'avoid');
    });
    const {fits,repairs}=solve(p,picks);
    if(!fits.length)assert.ok(repairs.length);
    for(const set of repairs){
      const relaxed=new Map(picks);
      for(const i of set)relaxed.delete(i);
      assert.ok(solve(p,relaxed).fits.length);
      for(const i of set)assert.equal(solve(p,new Map([...relaxed,[i,picks.get(i)]])).fits.length,0);
    }
  }
});
test('invalid conditions and the plan cap produce explicit limits',()=>{
  const day='2026-12-18';
  const broken=parse(lantern.replace('if groups and not pricing','if unknown'));
  assert.match(solve(project(broken,day),new Map()).error,/Repair/);
  const many=parse(Array.from({length:7},(_,i)=>`decision choice-${i}:\n  question: Try ${i}?`).join('\n'));
  const p=project(many,day);
  assert.equal(p.worlds.refused,true);
  assert.equal(solve(p,new Map()).error,p.worlds.reason);
});

test('editing decision fields keeps close-out and other answers intact',()=>{
  const m=parse(lantern);
  const next=reviseDecision(lantern,m.decisionByName.groups,{owner:'Community',reading:'0',learn:'Interview a cohort','answer-by':'2026-10-31',assume:'no 2026-08-12'});
  const d=parse(next).decisionByName.groups;
  assert.equal(d.owner,'Community');
  assert.equal(d.assumption.direction,'no');
  assert.equal(d.answer,null);
  assert.equal(d.reading,'0');
  assert.deepEqual(parse(next).decisionByName.reminders,m.decisionByName.reminders);
  assert.throws(()=>reviseDecision(lantern,m.decisionByName.groups,{owner:'Test','answer-by':'wrong'}));
});
test('only active questions can record a real answer, independent of temporary choices',()=>{
  const p=project(parse(lantern),'2026-08-10');
  const d=p.decisions.find(d=>d.key==='groups');
  const fields={direction:'no',date:'2026-08-09',target:'3',actual:'2',receipt:'Experiment G'};
  const answer=parse(recordAnswer(lantern,d,fields)).decisionByName.groups.answer;
  for(const [k,v] of Object.entries(fields))assert.equal(answer[k],v);
  assert.throws(()=>recordAnswer(lantern,d,{direction:''}));
  assert.throws(()=>recordAnswer(lantern,{...d,availability:'dormant'},fields));
  assert.throws(()=>recordAnswer(lantern,d,{...fields,date:'2026-02-30'}));
});

test('a new conditional plan can be authored from an empty document',()=>{
  const settings={title:'Garden',date:'off',today:'2026-04-03',verdict:'Wait for the pilot'};
  const plan=planSettings('',settings);
  const text=newDecision(plan,{name:'pilot',question:'Will the seeds grow?',owner:'Nursery',signal:'Sprouts per tray','answer-by':'2026-04-10'});
  assert.throws(()=>newDecision(text,{name:'Pilot',question:'Duplicate?'}));
  const item={period:'NOW',title:'Plant out',lane:'Garden',status:'risk',condition:'if pilot',note:'After frost',url:'https://example.com'};
  const next=reviseItem(text,null,item);
  const after=reviseItem(next,null,{...item,title:'Order replacements',condition:'unless pilot'});
  const m=parse(after);
  assert.equal(m.periods.length,1);
  assert.equal(m.decisions[0].owner,'Nursery');
  assert.equal(m.items[1].condition.original,'unless pilot');
  assert.equal(m.items[0].url,item.url);
  assert.equal(m.today,settings.today);
  assert.equal(m.dateStr,'off');
  assert.equal(m.warnings.length,0);
  assert.throws(()=>reviseItem(next,null,{...item,condition:'if missing'}));
  assert.throws(()=>reviseItem(next,null,{...item,lane:'title'}));
  assert.throws(()=>planSettings(next,{...settings,today:'bad-date'}));
});

test('changing work preserves comments and other items and refuses to erase unrecognised tags',()=>{
  const text='decision pilot:\n  question: Ready?\nNOW\n  Grow: Plant [if pilot] // comment\n  Grow: Help [typo]';
  const fields={title:'Plant now',lane:'Grow',status:'done',condition:'if pilot',note:'',url:''};
  const m=parse(text);
  assert.equal(reviseItem(text,m.items[0],fields),text.replace('Plant','Plant now [done]'));
  assert.throws(()=>reviseItem(text,m.items[1],fields));
});
