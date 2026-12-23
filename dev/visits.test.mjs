/* Page-visit counts. What leaves the browser is the promise on /privacy/, so it is pinned here. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import vm from 'node:vm';

const ROOT = new URL('..', import.meta.url).pathname;
const read = file => readFileSync(ROOT + file, 'utf8');
const source = read('assets/visits.js');

function visit(href, {saved = {}, gpc} = {}){
  const added = [], store = new Map(Object.entries(saved));
  const window = {};
  vm.runInNewContext(source, {
    window, location: new URL(href), navigator: {globalPrivacyControl: gpc},
    localStorage: {getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k)},
    document: {createElement: () => ({dataset: {}}), head: {append: node => added.push(node)}},
  });
  const queue = [...(window.vaq || [])].map(args => [...args]);
  return {added, store, views: queue.filter(([name]) => name === 'pageview').map(([, data]) => data.path), beforeSend: queue.find(([name]) => name === 'beforeSend')?.[1]};
}

test('a visit sends the page address without the work held in its query or fragment', () => {
  const {added, views, beforeSend} = visit('https://tools.matthewgarner.me/rank/?work=secret#s=secret');
  assert.deepEqual(views, ['/rank/']);
  assert.equal(added.length, 1);
  assert.equal(added[0].src, '/_vercel/insights/script.js');
  assert.equal(added[0].dataset.disableAutoTrack, '1', 'edits that rewrite the address are not visits');
  assert.equal(beforeSend({type: 'pageview', url: 'https://tools.matthewgarner.me/rank/?work=secret#s=secret'}).url, 'https://tools.matthewgarner.me/rank/');
});

test('Energy pages are told apart from Tools pages', () => {
  assert.deepEqual(visit('https://energy.matthewgarner.me/').views, ['/energy/']);
  assert.deepEqual(visit('https://energy.matthewgarner.me/risk/#s=x').views, ['/energy/risk/']);
});

test('nothing loads when switched off, under Global Privacy Control, or away from the live addresses', () => {
  for(const [href, options] of [
    ['https://tools.matthewgarner.me/', {saved: {'mg:visits': 'off'}}], ['https://tools.matthewgarner.me/', {gpc: true}],
    ['https://tools-git-x.vercel.app/', {}], ['http://127.0.0.1:8000/', {}],
  ]){
    const {added, views} = visit(href, options);
    assert.deepEqual([added.length, views.length], [0, 0], href + JSON.stringify(options));
  }
});

test('switching off mid-visit stops anything still waiting to be sent', () => {
  const {store, beforeSend} = visit('https://tools.matthewgarner.me/');
  store.set('mg:visits', 'off');
  assert.equal(beforeSend({type: 'pageview', url: 'https://tools.matthewgarner.me/'}), null);
});

test('only page footers load the counter: no embeds, packages, article previews or 404', () => {
  const files = execFileSync('git', ['grep', '-lF', '--untracked', '/assets/visits.js'], {cwd: ROOT, encoding: 'utf8'}).trim().split('\n');
  const loaders = files.filter(file => !/^(dev\/(visits\.test|sync-identity|package-lab)\.mjs|(home|energy)\/sw\.js|assets\/visits-switch\.js)$/.test(file));
  assert.ok(loaders.length > 60);
  for(const file of loaders){
    assert.match(file, /\.html$/, file);
    assert.doesNotMatch(file, /^(embed|dev)\/|^404\.html$|^volvelle\/article\.html$/, file);
    assert.match(read(file), /href="\/privacy\/"/, file + ' links to the privacy page');
  }
});
