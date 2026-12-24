/* Read timings and assertion counts from a full GitHub Actions run and print fresh literals for
   dev/pw/shards.mjs (CI_SECONDS, TOOL_SECONDS) and dev/pw/tool-floors.json, plus the packing they
   would give. Writes nothing.  Usage: node dev/ci-timings.mjs <run id> [owner/repo] */
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {ALL_SUITES, TOOL_SECONDS, suiteUnits, unitName, packUnits} from './pw/shards.mjs';
import {FILTER_TOOLS} from './test-plan.mjs';

/* Parts of a split suite add up; several parts may touch the shared checks, so keep the most. */
export function parseRun(text){
  const seconds = {}, toolSeconds = {}, counts = {};
  for(const m of text.matchAll(/PASS (\S+\.mjs)(?: \[\d+\/\d+\])? \((\d+)s\)/g)) seconds[m[1]] = (seconds[m[1]] ?? 0) + Number(m[2]);
  for(const m of text.matchAll(/Tool (assertion counts|seconds) (\S+\.mjs)(?: \[\d+\/\d+\])? (\{.*\})/g)){
    const into = (m[1] === 'seconds' ? toolSeconds : counts)[m[2]] ??= {};
    for(const [tool, n] of Object.entries(JSON.parse(m[3]))) into[tool] = Math.max(into[tool] ?? 0, n);
  }
  return {seconds, toolSeconds, counts};
}

const gh = (...args) => execFileSync('gh', args, {encoding: 'utf8', maxBuffer: 256 * 1024 * 1024});

if(process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href){
  const run = process.argv[2];
  if(!/^\d+$/.test(run || '')){ console.error('Usage: node dev/ci-timings.mjs <run id>'); process.exit(2); }
  const repo = process.argv[3] ?? JSON.parse(gh('repo', 'view', '--json', 'nameWithOwner')).nameWithOwner;
  const jobs = JSON.parse(gh('api', `repos/${repo}/actions/runs/${run}/jobs?per_page=100`)).jobs;
  const text = jobs.map(job => gh('api', `repos/${repo}/actions/jobs/${job.id}/logs`)).join('\n');
  if(/ FAIL \S+\.mjs/.test(text)){ console.error('Run ' + run + ' had a failure or a re-run, so its times are incomplete. Use another.'); process.exit(1); }
  const {seconds, toolSeconds, counts} = parseRun(text);
  const missing = ALL_SUITES.filter(s => !(s in seconds));
  if(missing.length){ console.error('Run ' + run + ' has no timing for: ' + missing.join(', ')); process.exit(1); }
  const split = Object.keys(TOOL_SECONDS);
  const ordered = (suite, from, value) => Object.fromEntries([...FILTER_TOOLS[suite], 'shared'].map(t => [t, value(from[suite][t])]));
  const times = Object.fromEntries(split.map(s => [s, ordered(s, toolSeconds, Math.round)]));
  const floors = Object.fromEntries(split.map(s => [s, ordered(s, counts, n => Math.floor(n * .9))]));
  const literal = object => Object.entries(object).map(([k, v]) => `  '${k}': ${JSON.stringify(v)},`).join('\n');
  const sorted = ALL_SUITES.slice().sort((a, b) => seconds[b] - seconds[a] || (a < b ? -1 : 1));
  console.log('export const CI_SECONDS = {\n' + literal(Object.fromEntries(sorted.map(s => [s, seconds[s]]))) + '\n};\n');
  console.log('export const TOOL_SECONDS = {\n' + literal(times) + '\n};\n');
  console.log('dev/pw/tool-floors.json\n{\n' + Object.entries(floors).map(([k, v]) => `  "${k}": ${JSON.stringify(v)}`).join(',\n') + '\n}\n');
  console.log('Packing:');
  const units = ALL_SUITES.flatMap(s => suiteUnits(s, [], {seconds, toolSeconds: times, supported: FILTER_TOOLS[s]}));
  for(const job of packUnits(units))
    console.log(Math.round(job.reduce((n, u) => n + u.seconds, 0)) + 's  ' + job.map(unitName).join(', '));
}
