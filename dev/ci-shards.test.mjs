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
import {ALL_SUITES, SUITE_SECONDS, CI_SECONDS, MAX_CI_JOBS, WEBKIT_SUITES, packSuites} from './pw/shards.mjs';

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

const load = job => job.reduce((n, s) => n + CI_SECONDS[s], 0);

test('packSuites puts every suite in exactly one job, within MAX_CI_JOBS', () => {
  const jobs = packSuites(ALL_SUITES);
  assert.deepEqual(jobs.flat().sort(), [...ALL_SUITES].sort());
  assert.ok(jobs.length <= MAX_CI_JOBS, jobs.length + ' jobs exceeds ' + MAX_CI_JOBS);
  assert.ok(jobs.every(j => j.length));
});

test('the heaviest job is within 10% of the longest single suite (the drift guard)', () => {
  const longest = Math.max(...ALL_SUITES.map(s => CI_SECONDS[s]));
  const heaviest = Math.max(...packSuites(ALL_SUITES).map(load));
  assert.ok(heaviest <= longest * 1.1, 'heaviest job ' + heaviest + 's > 1.1 x longest suite ' + longest + 's');
});

test('packing is deterministic, and a subset packs only that subset', () => {
  const shuffled = [...ALL_SUITES].reverse().sort((a, b) => (a.length * 7 % 5) - (b.length * 7 % 5));
  assert.deepEqual(packSuites(shuffled), packSuites(ALL_SUITES));
  const sub = ['layout.mjs', 'smoke.mjs', 'case.mjs'];
  assert.deepEqual(packSuites(sub).flat().sort(), [...sub].sort());
  assert.deepEqual(packSuites([]), []);
});

test('an unknown suite throws', () => {
  assert.throws(() => packSuites(['layout.mjs', 'nope.mjs']), /nope\.mjs/);
});

test('exactly one job contains the webkit suite', () => {
  const jobs = packSuites(ALL_SUITES).filter(j => j.some(s => WEBKIT_SUITES.includes(s)));
  assert.equal(jobs.length, 1);
});

test('parseSuiteSeconds reads PASS lines from timestamped log text', async () => {
  const {parseSuiteSeconds} = await import('./ci-timings.mjs');
  const log = [
    '2026-12-09T20:49:49.1766174Z PASS webkit.mjs (83s)',
    '2026-12-09T20:49:50.0000000Z some other output (12s)',
    '2026-12-09T20:50:01.5000000Z PASS tool-shell-pages-4.mjs (50s)',
    'PASS check.mjs (49s)',
  ].join('\n');
  assert.deepEqual(parseSuiteSeconds(log), {'webkit.mjs': 83, 'tool-shell-pages-4.mjs': 50, 'check.mjs': 49});
});
