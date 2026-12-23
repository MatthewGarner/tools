/* Every shipped page/module/stylesheet must be in the service worker's PRECACHE
   list, or the installed app silently loses offline support for that file the
   day it ships. Walks the same directories the generator does. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {Script} from 'node:vm';
import {toOriginUrl} from './origins.mjs';
import {TOOL_DIRS} from './tool-dirs.mjs';
import {workers} from './gen-sw.mjs';
import {generateWorker, integrity} from './sw-release.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const KEEP = [...TOOL_DIRS, 'volvelle', 'decisions', 'assets', 'explore', 'models', 'backup', 'privacy'];   // was missing 'wardley' — the guard couldn't see the newest tool

function walk(dir, out = []){
  for(const f of readdirSync(join(ROOT, dir))){
    if(f === 'tests' || f === 'node_modules') continue;
    const rel = dir + '/' + f;
    if(statSync(join(ROOT, rel)).isDirectory()) walk(rel, out);
    else if(/\.(js|css|html|png|woff2)$/.test(f) && !f.endsWith('.test.mjs'))
      out.push(('/' + rel).replace('/index.html', '/'));
  }
  return out;
}

test('home/sw.js precaches every shipped file (regenerate the list when this fails)', () => {
  const sw = readFileSync(join(ROOT, 'home/sw.js'), 'utf8');
  const listed = new Set([...sw.matchAll(/'(\/[^']*)'/g)].map(m => m[1]));
  const missing = KEEP.flatMap(d => walk(d)).filter(u => !listed.has(u));
  assert.deepEqual(missing, [], 'missing from PRECACHE: ' + missing.join(', '));
  assert.ok(listed.has('/') && listed.has('/manifest.webmanifest'));
});

/* gen-sw patches sw.js in place, so a merge conflict outside the PRECACHE block
   survives regeneration — shipped broken once (2026-07-06): the regex scan above
   passed while the worker failed evaluation on every page. Actually parse it. */
test('home/sw.js compiles as a script', () => {
  const sw = readFileSync(join(ROOT, 'home/sw.js'), 'utf8');
  assert.ok(!sw.includes('<<<<<<<'), 'home/sw.js contains merge conflict markers');
  new Script(sw, {filename: 'home/sw.js'});   // throws on any syntax error
});

/* the energy origin has its own worker; its PRECACHE lists URLs as served on
   that origin (origins.mjs maps repo paths → origin URLs) */
test('energy/sw.js precaches every energy-origin file (run node dev/gen-sw.mjs)', () => {
  const sw = readFileSync(join(ROOT, 'energy/sw.js'), 'utf8');
  const listed = new Set([...sw.matchAll(/'(\/[^']*)'/g)].map(m => m[1]));
  const files = ['energy', 'assets', 'roadmap/vendor'].flatMap(d => walk(d))
    .map(f => toOriginUrl(f))
    .filter(u => u !== null && u !== '/sw.js');
  const missing = [...new Set(files)].filter(u => !listed.has(u));
  assert.deepEqual(missing, [], 'missing from energy PRECACHE: ' + missing.join(', '));
  assert.ok(listed.has('/') && listed.has('/manifest.webmanifest'));
});

test('energy/sw.js compiles as a script', () => {
  const sw = readFileSync(join(ROOT, 'energy/sw.js'), 'utf8');
  assert.ok(!sw.includes('<<<<<<<'), 'energy/sw.js contains merge conflict markers');
  new Script(sw, {filename: 'energy/sw.js'});
});

/* The URL inventory alone missed edits to existing modules: those must create a
   new release too, and generated workers must never lag behind their content. */
test('both workers describe the current file contents and lifecycle', () => {
  for(const {file, source} of workers()){
    assert.equal(readFileSync(join(ROOT, file), 'utf8'), source,
      file + ' is stale: run node dev/gen-sw.mjs');
  }
});

test('the assistant syntax shipped on both origins pins the current DSL', () => {
  const expected = integrity(readFileSync(join(ROOT, 'DSL.md')));
  for(const {file} of workers()){
    const source = readFileSync(join(ROOT, file), 'utf8');
    const manifest = JSON.parse(source.match(/const INTEGRITY = (\{[\s\S]*?\});/)[1]);
    assert.equal(manifest['/DSL.md'], expected, file + ' has stale assistant syntax');
  }
});

test('fresh installs bound queued downloads, clean up late failures and keep rollbacks atomic', async () => {
  const files = Array.from({length: 49}, (_, i) => ({url: '/asset-' + i + '.js', integrity: integrity(String(i))}));
  const source = generateWorker('tools', files);
  const name = source.match(/const CACHE = '([^']+)'/)[1];
  async function exercise(existing, fail) {
    const batches = [], removed = [];
    let install, pending, active = false;
    const cache = {async addAll(requests) {
      assert.equal(active, false, 'earlier batch must settle first');
      active = true;
      await Promise.resolve();
      active = false;
      batches.push(requests);
      if(fail && (existing || batches.length === 2)) throw Error('missing file');
    }};
    new Script(source).runInNewContext({
      self: {addEventListener(type, fn){ if(type === 'install') install = fn; }},
      caches: {keys:async () => existing ? [name] : [], open:async () => cache,
        delete:async key => removed.push(key)},
      Request: class { constructor(url, init){ this.url = url; Object.assign(this, init); } },
    });
    install({waitUntil(promise){ pending = promise; }});
    if(fail) await assert.rejects(pending, /missing file/);
    else await pending;
    assert.deepEqual(removed, fail && !existing ? [name] : []);
    return batches;
  }
  const staged = await exercise(false, false);
  assert.ok(staged.every(batch => batch.length <= 6));
  assert.deepEqual(staged.flat().map(r => r.url).sort(), files.map(f => f.url).sort());
  for(const request of staged.flat()){
    assert.equal(request.integrity, files.find(f => f.url === request.url).integrity);
    assert.equal(request.priority, 'low');
  }
  assert.equal((await exercise(false, true)).length, 2);
  const rollback = await exercise(true, true);
  assert.equal(rollback.length, 1);
  assert.equal(rollback[0].length, files.length);
});

test('release identity changes when bytes at an existing URL change', () => {
  const release = text => generateWorker('tools', [{url: '/app.js', integrity: integrity(text)}]);
  const cache = text => release(text).match(/const CACHE = '([^']+)'/)[1];
  assert.notEqual(cache('export const value = 1'), cache('export const value = 2'));
  assert.equal(cache('export const value = 1'), cache('export const value = 1'));
});

/* A response still streaming out of cache storage is cut off when the worker's heap is
   collected: the page's module requests are cancelled and its script never runs. Measured on
   CI runners on 2026-12-11 with a collection forced during each fetch: 48 of 48 runs stalled
   with the cached response passed straight through (and with the response held, or the event
   kept alive); 0 of 24 once the body was read into memory first. So the worker answers only
   with bytes it already holds. A missing entry is still an error, never a network repair. */
function workerFetch(cache){
  const source = generateWorker('tools', [{url: '/app.js', integrity: integrity('x')}]);
  const listeners = {};
  new Script(source).runInNewContext({
    self: {addEventListener: (type, fn) => { listeners[type] = fn; }},
    caches: {open: async () => cache},
    location: {origin: 'https://example.test'},
    URL, Response, Promise, Object,
  });
  return path => {
    let answer;
    listeners.fetch({request: {method: 'GET', mode: 'cors', url: 'https://example.test' + path}, respondWith: promise => { answer = promise; }});
    return answer;
  };
}

test('the worker answers a cached request with a body already read into memory', async () => {
  const cached = new Response('export const value = 1', {status: 200, statusText: 'OK', headers: {'content-type': 'text/javascript', 'x-kept': 'yes'}});
  const response = await workerFetch({match: async path => path === '/app.js' ? cached : undefined})('/app.js?v=1');
  assert.notEqual(response, cached, 'the cached response is not passed straight through');
  assert.equal(cached.bodyUsed, true, 'the cached body was read before the worker answered');
  assert.equal(await response.text(), 'export const value = 1');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'text/javascript');
  assert.equal(response.headers.get('x-kept'), 'yes');
});

test('the worker still answers a missing cache entry with an error', async () => {
  const response = await workerFetch({match: async () => undefined})('/app.js');
  assert.equal(response.type, 'error');
});
