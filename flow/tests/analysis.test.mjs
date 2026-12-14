import {test} from 'node:test';
import assert from 'node:assert/strict';
import {analyse, createAnalysis} from '../analysis.js';

const p = {demandPerWeek: 1, itemDays: 4, team: 4, wipLimit: 4, cov: 'low'};

function harness(){
  const jobs = [];
  const read = createAnalysis({refresh(){}, spawn({message, failure}){
    return {postMessage({reqId, payload}){
      jobs.push({payload, failure, reply: () => message({reqId, result: analyse(payload)}),
        reject: () => message({reqId, error: 'model failure'})});
    }};
  }});
  return {read, jobs};
}

test('a drag coalesces behind one worker and never displays the previous demand', () => {
  const {read, jobs} = harness();
  const next = {...p, demandPerWeek: 2};
  assert.equal(read(p, 0).sweep, undefined);
  read(next, 0);
  assert.equal(jobs.length, 1);
  jobs[0].reply();
  assert.equal(read(next, 0).sweep, undefined);
  jobs[1].reply();
  const current = read(next, 0);
  assert.deepEqual(current, analyse({p: next, backlog: 0}));
  assert.equal(read(next, 0), current);
  assert.equal(jobs.length, 2);
});

test('sweep survives changes to selected WIP and backlog, even during the first calculation', () => {
  const {read, jobs} = harness();
  const next = {...p, wipLimit: 2};
  read(p, null);
  read(next, 4);
  jobs[0].reply();
  const waiting = read(next, 4);
  assert.equal(waiting.sweep?.length, 20);
  assert.equal(waiting.triage, undefined);
  assert.equal(jobs[1].payload.sweep, waiting.sweep);
  jobs[1].reply();
  const current = read(next, 4);
  assert.ok(current.triage);
  assert.equal(read(next, null).sweep, current.sweep);
  assert.equal(read(next, 4), current);
  assert.equal(jobs.length, 2);
});

test('a click before a reply computes a fresh export, and the late reply cannot overwrite it', () => {
  const {read, jobs} = harness();
  const next = {...p, team: 2};
  read(p, 0);
  const exported = read(next, 5, true);
  jobs[0].reply();
  assert.equal(read(next, 5), exported);
  assert.deepEqual(exported, analyse({p: next, backlog: 5}));
});

test('a worker failure computes inline, while a model failure waits for a new input', () => {
  const {read, jobs} = harness();
  read(p, 0);
  jobs[0].reject();
  assert.ok(read(p, 0).failed);
  assert.equal(jobs.length, 1);
  read(p, 1);
  jobs[1].failure();
  assert.deepEqual(read(p, 1), analyse({p, backlog: 1}));
  assert.ok(read(p, 2).triage);
  assert.equal(jobs.length, 2);
});
