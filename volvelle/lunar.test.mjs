import test from 'node:test';
import assert from 'node:assert/strict';
import {dayAt,lunarDay,month} from './lunar.js';

test('the paper dial maps each printed day to its own mark, including the short last step',()=>{
 for(let d=0;d<30;d++){
  const radians=d*2*Math.PI/month;
  assert.equal(dayAt(Math.sin(radians),-Math.cos(radians)),d);
 }
 assert.equal(dayAt(0,0),null);
 assert.equal(dayAt(-.02,-1),0);
 assert.equal(dayAt(-.10,-1),29);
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
