/* The CI suite catalogue (dev/pw/shards.mjs) must cover EXACTLY the suites the local
   gate runs (the `verify` chain in dev/pw/package.json). Without this guard a new
   suite added to `verify` but forgotten in the catalogue runs on the laptop yet silently
   never runs in CI — a hole in the post-merge gate. This is the same drift class the
   repo already guards for tool-dirs, the renderer/injection corpus and the scaffold.
   Runs in the fast node job, so it fails at test time, not in production. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';
import {ALL_SUITES, SUITE_SECONDS, CI_SECONDS, TOOL_SECONDS, PART_SECONDS, MAX_CI_JOBS, WEBKIT_SUITES, SOLO, jobSeconds, suiteUnits, unitName, packUnits} from './pw/shards.mjs';
import {FILTER_TOOLS} from './test-plan.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync(join(here, 'pw', 'package.json'), 'utf8'));
/* the canonical suite list = every `node X.mjs` the `verify` chain invokes */
const verifySuites = [...pkg.scripts.verify.matchAll(/node\s+(\S+\.mjs)/g)].map(m => m[1]);

test('the catalogue covers exactly the verify chain — no suite skips CI, none is a phantom', () => {
  assert.deepEqual([...ALL_SUITES].sort(), [...verifySuites].sort(),
    'dev/pw/shards.mjs and package.json "verify" have drifted — a suite runs locally but not in CI, or vice versa');
});

test('no suite is listed twice', () => {
  assert.equal(new Set(ALL_SUITES).size, ALL_SUITES.length, 'a suite is duplicated in the catalogue');
});

test('every catalogue suite file exists', () => {
  for(const s of ALL_SUITES) assert.ok(existsSync(join(here, 'pw', s)), 'missing suite file: ' + s);
});

test('SUITE_SECONDS has a duration hint for every verify suite (the --jobs pool schedules longest-first)', () => {
  for(const s of verifySuites)
    assert.ok(typeof SUITE_SECONDS[s] === 'number', 'dev/pw/shards.mjs SUITE_SECONDS is missing a hint for ' + s +
      ' — add its approx LOCAL seconds so the local --jobs pool orders it');
  for(const k of Object.keys(SUITE_SECONDS))
    assert.ok(verifySuites.includes(k), 'SUITE_SECONDS names a non-suite: ' + k);
});

test('CI_SECONDS has a positive number for every suite and names no non-suite', () => {
  for(const s of ALL_SUITES)
    assert.ok(typeof CI_SECONDS[s] === 'number' && CI_SECONDS[s] > 0, 'CI_SECONDS is missing a measured time for ' + s);
  for(const k of Object.keys(CI_SECONDS)) assert.ok(ALL_SUITES.includes(k), 'CI_SECONDS names a non-suite: ' + k);
});

const unitsOf = (suites = ALL_SUITES, tools = []) => suites.flatMap(s => suiteUnits(s, tools, {supported: FILTER_TOOLS[s]}));

test('a split suite drives every tool exactly once, and its shared checks exactly once', () => {
  assert.ok(Object.keys(TOOL_SECONDS).length);
  for(const suite of Object.keys(TOOL_SECONDS)){
    const parts = unitsOf([suite]);
    assert.ok(parts.length > 1, suite + ' is timed per tool but no longer splits');
    assert.deepEqual(parts.flatMap(u => u.tools).sort(), [...FILTER_TOOLS[suite]].sort(), suite);
    assert.equal(parts.filter(u => u.shared).length, 1, suite);
    assert.equal(new Set(parts.map(unitName)).size, parts.length, suite);
  }
});

test('every tool of a split suite has an assertion floor, close to the whole suite\'s old one', () => {
  const floors = JSON.parse(readFileSync(join(here, 'pw', 'tool-floors.json'), 'utf8'));
  assert.deepEqual(Object.keys(floors).sort(), Object.keys(TOOL_SECONDS).sort());
  for(const [suite, byTool] of Object.entries(floors)){
    assert.deepEqual(Object.keys(byTool).sort(), [...FILTER_TOOLS[suite], 'shared'].sort(), suite);
    assert.ok(FILTER_TOOLS[suite].every(t => byTool[t] > 0), suite);
  }
});

test('a tool-scoped plan splits only the chosen tools and never claims the shared checks', () => {
  const units = unitsOf(ALL_SUITES, ['roadmap', 'rank']);
  assert.ok(units.every(u => !u.shared));
  for(const suite of Object.keys(FILTER_TOOLS)){
    const chosen = FILTER_TOOLS[suite].filter(t => ['roadmap', 'rank'].includes(t));
    assert.deepEqual(units.filter(u => u.suite === suite).flatMap(u => u.tools ?? []).sort(), chosen.sort(), suite);
  }
});

test('every unit lands in exactly one job, within MAX_CI_JOBS', () => {
  const units = unitsOf(), jobs = packUnits(units);
  assert.deepEqual(jobs.flat().map(unitName).sort(), units.map(unitName).sort());
  assert.ok(jobs.length <= MAX_CI_JOBS, jobs.length + ' jobs exceeds ' + MAX_CI_JOBS);
  assert.ok(jobs.every(j => j.length));
});

test('no job is planned to take much longer than the longest single piece (the drift guard)', () => {
  const units = unitsOf(), pace = Math.max(PART_SECONDS, ...units.map(u => u.seconds));
  for(const job of packUnits(units)){
    const planned = jobSeconds(job);
    assert.ok(planned <= pace * 1.15, unitName(job[0]) + ' job plans ' + Math.round(planned) + 's against ' + pace + 's');
  }
});

test('work that measures live timing is planned alone, and a job waits for it first', () => {
  for(const [suite, tools] of Object.entries(SOLO)){
    const solo = unitsOf([suite]).filter(u => u.solo);
    assert.equal(solo.length, 1, suite);
    if(tools !== 'all') assert.deepEqual(solo[0].tools, tools, suite);
  }
  assert.ok(unitsOf().filter(u => u.solo).length === Object.keys(SOLO).length);
  const unit = (seconds, solo = false) => ({seconds, solo});
  assert.equal(jobSeconds([unit(60, true), unit(30), unit(30), unit(30)]), 90);
  assert.equal(jobSeconds([unit(100), unit(20)]), 100);
});

test('packing is deterministic, and a subset packs only that subset', () => {
  const units = unitsOf();
  assert.deepEqual(packUnits([...units].reverse()), packUnits(units));
  const sub = unitsOf(['signal.mjs', 'case.mjs']);
  assert.deepEqual(packUnits(sub).flat().map(unitName).sort(), ['case.mjs', 'signal.mjs']);
  assert.deepEqual(packUnits([]), []);
});

test('an unknown suite or an untimed tool throws', () => {
  assert.throws(() => suiteUnits('nope.mjs'), /nope\.mjs/);
  assert.throws(() => suiteUnits('x.mjs', [], {seconds: {'x.mjs': 9}, toolSeconds: {'x.mjs': {a: 1}}, supported: ['a', 'b']}), /for b in x\.mjs/);
});

test('the webkit suite has a job to itself, beside the portable reader checks', () => {
  const jobs = packUnits(unitsOf()).filter(j => j.some(u => WEBKIT_SUITES.includes(u.suite)));
  assert.deepEqual(jobs.map(j => j.map(unitName)), [WEBKIT_SUITES]);
});

test('ci-timings reads suites, parts and per-tool figures from timestamped log text', async () => {
  const {parseRun} = await import('./ci-timings.mjs');
  const log = [
    '2026-12-09T20:49:49.1766174Z PASS webkit.mjs (83s)',
    '2026-12-09T20:49:50.0000000Z some other output (12s)',
    '2026-12-09T20:50:01.5000000Z PASS smoke.mjs [1/2] (50s)',
    '2026-12-09T20:50:01.5000000Z Tool assertion counts smoke.mjs [1/2] {"rank":20,"shared":10}',
    '2026-12-09T20:50:01.5000000Z Tool seconds smoke.mjs [1/2] {"rank":44.4,"shared":3}',
    'PASS smoke.mjs [2/2] (49s)',
    'Tool assertion counts smoke.mjs [2/2] {"tree":9,"shared":0}',
    'Tool seconds smoke.mjs [2/2] {"tree":40,"shared":1}',
  ].join('\n');
  assert.deepEqual(parseRun(log), {
    seconds: {'webkit.mjs': 83, 'smoke.mjs': 99},
    toolSeconds: {'smoke.mjs': {rank: 44.4, tree: 40, shared: 3}},
    counts: {'smoke.mjs': {rank: 20, tree: 9, shared: 10}},
  });
});
