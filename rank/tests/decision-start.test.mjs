import {test} from 'node:test';
import assert from 'node:assert/strict';
import {simulate,readLinkItems,flipAnalysis,flipCopy,parsePaste} from '../engine.js';
import {readUnitsLink,planUnits} from '../units.js';
import {parse} from '../../volvelle/diagrams/model.js';
import {start,ratingsFigure,planFigure,offerSummary} from '../decision-start.js';

function offers(){
  const s=start('offers');
  return {criteria:s.c.map(([name,w])=>({name,w})),items:readLinkItems(s.i,3),ratings:true,k:s.k,sw:s.s,ww:s.w};
}
function figure(block){
  const [,info,body]=block.trim().match(/^```(volvelle-\w+)\n([\s\S]+)\n```$/);
  return parse(info,body);
}

test('offers rank by the authored preferences with one place and a fixed divisor',()=>{
  const state=offers(),r=simulate(state);
  assert.equal(r.k,1);
  assert.equal(offerSummary(state,r).headline,'Design studio leads.');
  const m=figure(ratingsFigure(state.criteria,state.items));
  assert.deepEqual(m.leaders,['Design studio']);
  assert.deepEqual(m.rows.map(r=>r.score),r.baseScore.map(s=>s/10));
  state.criteria[0].w=1;
  assert.equal(offerSummary(state,simulate(state)).headline,'Remote team leads.');
  const fixed=parsePaste('A,10,10,10\nB,7,7,7',['Growth','Flexibility','Team'],true);
  assert.equal(fixed.items[1].e,1);
  const varying=simulate({...state,items:fixed.items,sw:1});
  assert.equal(varying.stats[0].ptop,1,'a varying effort divisor would reverse some trials');
});
test('the stated crossing is a tie, the change beyond it is a switch',()=>{
  const state=offers(),flip=flipAnalysis(state);
  assert.equal(flip.easiest.newWeight,4);
  state.criteria[0].w=4;
  const {baseScore}=simulate(state);
  assert.equal(baseScore[0],baseScore[2]);
  assert.match(flipCopy(flip,50).text,/tie|level/);
});
test('preserve the table alone if a matrix would round weights or reinterpret a name',()=>{
  const s=offers();
  s.criteria[0].w=6;
  assert.equal(ratingsFigure(s.criteria,s.items),'');
  s.criteria[0].w=5;
  for(const label of ['','title: role','veto: name','// note','Remote team','x\nRole','a | b','x = 3','a'.repeat(240)]){
    s.items[0].name=label;
    assert.equal(ratingsFigure(s.criteria,s.items),'',label);
  }
});
test('capacity allocates only selected work, respects dependencies and follows a tighter limit',()=>{
  const {units}=readUnitsLink(start('capacity'));
  const result=planUnits(units),m=figure(planFigure(result));
  assert.equal(m.resources[0].used,12);
  assert.deepEqual(m.rows.map(r=>r.name),['Faster check-in','Booking system','Online reservations']);
  const tighter=figure(planFigure(planUnits({...units,cap:10})));
  assert.equal(tighter.resources[0].used,10);
  assert.ok(tighter.rows.some(r=>r.name==='Reminder texts'));
});
