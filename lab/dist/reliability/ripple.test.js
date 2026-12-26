import test from 'node:test';
import assert from 'node:assert/strict';
import {example,liveState} from './engine.js';
import {hops} from './hops.js';

const graph=example('bess'),at=failed=>liveState(graph,failed).states;
const felt=(from,to)=>Object.fromEntries(hops(graph,at(from),at(to)));

test('a failure of the shared clock reaches every node, one dependency at a time',()=>{
  assert.deepEqual(felt([],['clock']),{clock:0,'feed-a':1,'feed-b':1,data:2,decision:3,command:4,response:5});
});
test('a failure the other feed covers goes no further than itself',()=>{
  assert.deepEqual(felt([],['feed-a']),{'feed-a':0});
});
test('the ANY gate goes down with its last input and comes back with its first',()=>{
  assert.equal(felt(['feed-a'],['feed-a','feed-b']).data,1);
  assert.deepEqual(felt(['clock'],[]),{clock:0,'feed-a':1,'feed-b':1,data:2,decision:3,command:4,response:5});
});
test('restoring a component still cut off upstream changes nothing on the map',()=>{
  assert.deepEqual(felt(['clock','feed-a'],['clock']),{});
});
