import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGuard, LIMITS} from '../../api/gauge/_guard.js';
import {getKv} from '../../api/gauge/_kv.js';

process.env.GAUGE_KV = 'memory';
const double = () => ({headers: {}, setHeader(k, v){ this.headers[k] = v; },
  status(c){ this.code = c; return this; }, json(b){ this.body = b; return this; }});

test('each address and kind of request has its own allowance, renewed every minute', () => {
  let t = 0;
  const over = createGuard(() => t);
  for(let i = 0; i < LIMITS.control; i++) assert.equal(over('control', 'a'), false);
  assert.equal(over('control', 'a'), true);
  assert.equal(over('control', 'b'), false);
  assert.equal(over('read', 'a'), false);
  t = 60000;
  assert.equal(over('control', 'a'), false);
});

test('every endpoint refuses a flood before it touches the database', async () => {
  const kv = getKv(), pipeline = kv.pipeline;
  let calls = 0;
  kv.pipeline = cmds => { calls++; return pipeline(cmds); };
  try{
    for(const [path, method, kind] of [['index.js', 'POST', 'write'], ['[id]/index.js', 'GET', 'read'],
      ['[id]/response.js', 'PUT', 'write'], ['[id]/reveal.js', 'POST', 'control'],
      ['[id]/round2.js', 'POST', 'control'], ['[id]/end.js', 'POST', 'control']]){
      const {default: handler} = await import('../../api/gauge/' + path);
      const send = async () => {
        const res = double();
        await handler({method, headers: {'x-real-ip': path}, query: {id: 'a'.repeat(32)}, body: {key: 'b'.repeat(32)}}, res);
        return res;
      };
      for(let i = 0; i < LIMITS[kind]; i++) await send();
      const before = calls, res = await send();
      assert.equal(res.code, 429, path);
      assert.equal(res.headers['Retry-After'], '60', path);
      assert.equal(calls, before, path);
    }
  }finally{ kv.pipeline = pipeline; }
});
