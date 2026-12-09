/* Read per-suite seconds from a GitHub Actions run and print a CI_SECONDS literal
   plus the packing it would give. Writes nothing.  Usage: node dev/ci-timings.mjs <run id> */
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {ALL_SUITES, packSuites} from './pw/shards.mjs';

export function parseSuiteSeconds(text){
  const out = {};
  for(const m of text.matchAll(/PASS (\S+\.mjs) \((\d+)s\)/g)) out[m[1]] = Number(m[2]);
  return out;
}

const gh = (...args) => execFileSync('gh', args, {encoding: 'utf8', maxBuffer: 256 * 1024 * 1024});

if(process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href){
  const run = process.argv[2];
  if(!/^\d+$/.test(run || '')){ console.error('Usage: node dev/ci-timings.mjs <run id>'); process.exit(2); }
  const repo = JSON.parse(gh('repo', 'view', '--json', 'nameWithOwner')).nameWithOwner;
  const jobs = JSON.parse(gh('run', 'view', run, '--json', 'jobs')).jobs;
  const seconds = {};
  for(const job of jobs) Object.assign(seconds, parseSuiteSeconds(gh('api', `repos/${repo}/actions/jobs/${job.databaseId}/logs`)));
  const missing = ALL_SUITES.filter(s => !(s in seconds));
  if(missing.length){ console.error('Run ' + run + ' has no timing for: ' + missing.join(', ')); process.exit(1); }
  const sorted = ALL_SUITES.slice().sort((a, b) => seconds[b] - seconds[a] || (a < b ? -1 : 1));
  console.log('export const CI_SECONDS = {\n' + sorted.map(s => `  '${s}': ${seconds[s]},`).join('\n') + '\n};\n');
  console.log('Packing:');
  for(const job of packSuites(ALL_SUITES, seconds))
    console.log(job.reduce((n, s) => n + seconds[s], 0) + 's  ' + job.join(', '));
}
