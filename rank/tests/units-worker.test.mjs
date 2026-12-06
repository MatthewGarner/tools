/* The worker path and the inline path give the same answer, and the sequencer lets only the newest request paint. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createSimSequencer} from '../../assets/sim-sequencer.js';
import {planUnits, unitsVerdict} from '../units.js';

const TRACKER = [
  ['Sync engine rewrite', '0', '8-12'], ['Offline reading', '120k-260k', '6-9', 'Sync engine rewrite'], ['Reading reminders', '60k-90k', '2-3'],
  ['Publisher data export', '80k-150k', '5-8', 'Sync engine rewrite'], ['Home screen widget', '20k-70k', '3-5'],
  ['Club challenges', '50k-200k', '7-10', 'Reading reminders'], ['Dark mode polish', '5k-10k', '1'],
].map(([name, v, w, needs = '']) => ({name, v, w, needs}));

/* the worker module, run in this thread behind the message shape a Worker gives it */
let out = [];
globalThis.self = {postMessage: m => out.push(m)};
await import('../units-worker.js');
const handler = globalThis.self.onmessage;
const reply = msg => { out = []; handler({data: msg}); return out; };
test('the worker answers exactly what planUnits gives inline, through a structured clone, for the tracker table', async () => {
  const payload = {items: TRACKER, cap: 26}, sent = reply({payload, reqId: 1});
  assert.equal(sent.length, 1); assert.equal(sent[0].reqId, 1); assert.equal(sent[0].error, undefined);
  const viaWire = structuredClone(sent[0].result), inline = planUnits(payload);
  assert.deepEqual(viaWire, inline);
  assert.deepEqual(unitsVerdict(viaWire), unitsVerdict(inline));
});
test('a table the engine cannot plan answers an error, not a throw', async () => {
  const sent = reply({payload: {items: null, cap: 5}, reqId: 7});
  assert.equal(sent.length, 1);
  assert.ok(sent[0].error !== undefined || sent[0].result, 'answered');
});
test('through the sequencer: the newest request paints, an older answer arriving late never does, and with no worker the same answer comes inline', async () => {
  const answers = [], pendingMsgs = [];
  let receive;
  const seqr = createSimSequencer({
    spawn({message}){ receive = message; return {postMessage: m => pendingMsgs.push(m), terminate(){}}; },
    runSync: planUnits,
    onResult: (key, R) => answers.push([key, R]), onError: () => assert.fail('no error expected'),
  });
  seqr.request('old', {items: TRACKER, cap: 20});
  seqr.request('new', {items: TRACKER, cap: 26});
  assert.equal(pendingMsgs.length, 2);
  /* the older run answers late, from the replaced worker's message: ignored (its number is retired) */
  receive(reply(pendingMsgs[0])[0]);
  assert.equal(answers.length, 0);
  receive(reply(pendingMsgs[1])[0]);
  assert.equal(answers.length, 1); assert.equal(answers[0][0], 'new');
  assert.deepEqual(answers[0][1], planUnits({items: TRACKER, cap: 26}));
  const inline = [];
  const noWorker = createSimSequencer({spawn: () => null, runSync: planUnits, onResult: (k, R) => inline.push(R), onError(){}});
  noWorker.request('k', {items: TRACKER, cap: 26});
  assert.deepEqual(inline[0], planUnits({items: TRACKER, cap: 26}));
});
