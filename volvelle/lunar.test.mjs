import test from 'node:test';
import assert from 'node:assert/strict';
import {ageAt,lunarDay,month,nearestDay,shortTurn,wrap} from './lunar.js';

test('the paper dial maps each printed day to its own mark, including the short last step',()=>{
 for(let d=0;d<30;d++){
  const radians=d*2*Math.PI/month;
  assert.equal(nearestDay(ageAt(Math.sin(radians),-Math.cos(radians))),d);
 }
 assert.equal(ageAt(0,0),null);
 assert.equal(nearestDay(ageAt(-.02,-1)),0);
 assert.equal(nearestDay(ageAt(-.10,-1)),29);
});

test('a turn stays continuous through the half day at the top of the dial',()=>{
 assert.equal(ageAt(1,0),month/4);
 assert.equal(shortTurn(29,0),.5);
 assert.equal(shortTurn(0,29),-.5);
 assert.equal(shortTurn(5,27),-7.5);
 assert.equal(nearestDay(wrap(-.26)),29);
 assert.equal(nearestDay(wrap(-.24)),0);
 for(const age of [-59,-.01,0,14.75,29,29.49,59.6]){
  const next=wrap(age+.05);
  assert.ok(Math.abs(shortTurn(age,next)-.05)<1e-10);
  assert.ok(Math.abs(shortTurn(next,age)+.05)<1e-10);
 }
});

test('a new moon opens into a mirrored crescent on the return half of the turn',()=>{
 assert.equal(lunarDay(0).lit,'');
 assert.equal(lunarDay(0).percent,0);
 assert.equal(lunarDay(month/4).percent,50);
 assert.equal(lunarDay(month/2).percent,100);
 assert.equal(lunarDay(month*3/4).percent,50);
 assert.equal(lunarDay(5).name,'Waxing crescent');
 assert.equal(lunarDay(5).percent,26);
 assert.equal(lunarDay(24).name,'Waning crescent');
 for(let d=1;d<=14;d++){
  assert.equal(lunarDay(d).percent,lunarDay(month-d).percent);
  assert.ok(lunarDay(d).percent>lunarDay(d-1).percent);
  assert.match(lunarDay(d).lit,/A38 38 0 0 1 /);
  assert.match(lunarDay(month-d).lit,/A38 38 0 0 0 /);
 }
});
