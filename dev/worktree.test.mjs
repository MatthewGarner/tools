import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {branchFor, createWorktree, parseWorktreeList, trackedChanges, validateName} from './worktree.mjs';

const git = (cwd, args) => execFileSync('git', ['-C', cwd, ...args], {encoding: 'utf8'});

test('validateName accepts portable worktree names', () => {
  assert.equal(validateName('agent-context'), 'agent-context');
  assert.equal(validateName('p0'), 'p0');
});

test('validateName rejects ambiguous or unsafe worktree names', () => {
  for(const name of ['', 'main', 'Agent-Context', 'agent_context', '../outside', '-agent'])
    assert.throws(() => validateName(name), /worktree name/);
});

test('branchFor reserves the worktree namespace', () => {
  assert.equal(branchFor('agent-context'), 'worktree-agent-context');
});

test('parseWorktreeList finds the primary main checkout', () => {
  const text = [
    'worktree /repo',
    'HEAD abc123',
    'branch refs/heads/main',
    '',
    'worktree /repo/.Codex/worktrees/feature',
    'HEAD def456',
    'branch refs/heads/worktree-feature',
    '',
  ].join('\n');
  assert.equal(parseWorktreeList(text), '/repo');
});

test('trackedChanges ignores untracked files but keeps index and worktree changes', () => {
  const status = ' M assets/page.css\n?? screenshot.png\nA  new-file.js\n';
  assert.deepEqual(trackedChanges(status), [' M assets/page.css', 'A  new-file.js']);
});

test('createWorktree distributes tracked and optional local guidance', () => {
  const repo = mkdtempSync(join(tmpdir(), 'tools-worktree-'));
  try{
    git(repo, ['init']);
    git(repo, ['config', 'user.email', 'test@example.com']);
    git(repo, ['config', 'user.name', 'Test']);
    mkdirSync(join(repo, 'dev', 'pw', 'node_modules'), {recursive: true});
    mkdirSync(join(repo, '.vercel'));
    writeFileSync(join(repo, 'AGENTS.md'), '# tracked guide\n');
    writeFileSync(join(repo, 'CLAUDE.md'), '# compatibility guide\n');
    writeFileSync(join(repo, 'dev', 'pw', 'package.json'), '{}\n');
    writeFileSync(join(repo, '.vercel', 'project.json'), '{}\n');
    writeFileSync(join(repo, 'AGENTS.local.md'), '# private overlay\n');
    git(repo, ['add', 'AGENTS.md', 'CLAUDE.md', 'dev/pw/package.json']);
    git(repo, ['commit', '-m', 'fixture']);
    git(repo, ['branch', '-M', 'main']);

    const {branch, destination} = createWorktree('bootstrap-check', {repo});
    assert.equal(branch, 'worktree-bootstrap-check');
    assert.equal(existsSync(join(destination, 'AGENTS.md')), true);
    assert.equal(existsSync(join(destination, 'CLAUDE.md')), true);
    assert.equal(existsSync(join(destination, 'AGENTS.local.md')), true);
    assert.equal(existsSync(join(destination, '.vercel', 'project.json')), true);
    assert.equal(lstatSync(join(destination, 'dev', 'pw', 'node_modules')).isSymbolicLink(), true);
  } finally {
    rmSync(repo, {recursive: true, force: true});
  }
});

test('root gate command forwards npm arguments to the harness', () => {
  const scripts = JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).scripts;
  assert.equal(scripts.gate, 'npm --prefix dev/pw run gate --');
  assert.equal(scripts['gate:serial'], 'npm --prefix dev/pw run gate -- --jobs 1');
});

// A clean local main can be many releases behind the remote and still have
// a perfectly valid AGENTS.md. Fetch before resolving the branch point.
function fixture(t){
  const folder = mkdtempSync(join(tmpdir(), 'tools-base-'));
  t.after(() => rmSync(folder, {recursive:true, force:true}));
  const remote = join(folder, 'remote'), repo = join(folder, 'local');
  git(folder, ['init', '-b', 'main', remote]);
  git(remote, ['config', 'user.email', 'test@example.com']);
  git(remote, ['config', 'user.name', 'Test']);
  writeFileSync(join(remote, 'AGENTS.md'), 'old');
  mkdirSync(join(remote,'dev','pw'),{recursive:true});
  writeFileSync(join(remote,'dev','pw','package.json'), '{}');
  git(remote, ['add', 'AGENTS.md','dev/pw/package.json']);
  git(remote, ['commit', '-m', 'initial']);
  git(folder, ['clone', remote, repo]);
  const old = git(repo, ['rev-parse','HEAD']).trim();
  writeFileSync(join(remote, 'AGENTS.md'), 'current');
  mkdirSync(join(remote,'dev','pw'), {recursive:true});
  writeFileSync(join(remote,'dev','pw','package-lock.json'), JSON.stringify({
    packages:{'node_modules/playwright':{version:'2.0.0'}}
  }));
  git(remote, ['add','.']);
  git(remote, ['commit', '-m', 'new guidance and browser']);
  const modules = join(repo,'dev','pw','node_modules','playwright');
  mkdirSync(modules, {recursive:true});
  writeFileSync(join(modules,'package.json'), JSON.stringify({version:'1.0.0'}));
  return {repo,remote,old,head:git(remote,['rev-parse','HEAD']).trim()};
}

test('fresh worktree uses remote guidance, reports drift and refuses stale browser dependencies', t => {
  const {repo,old,head} = fixture(t), messages = [];
  const {destination} = createWorktree('updated', {repo, warn:m=>messages.push(m)});
  assert.equal(git(destination,['rev-parse','HEAD']).trim(), head);
  assert.equal(git(repo,['rev-parse','HEAD']).trim(), old, 'never rewrite main');
  assert.equal(readFileSync(join(destination,'AGENTS.md'),'utf8'), 'current');
  assert.match(messages.join(' '), /AGENTS\.md/);
  assert.match(messages.join(' '), /npm ci --prefix dev\/pw/);
  assert.equal(existsSync(join(destination,'dev','pw','node_modules')),false);
});

test('an unreachable origin requires an explicit base and never silently uses stale main', t => {
  const {repo,old} = fixture(t);
  git(repo,['remote','set-url','origin',join(repo,'absent')]);
  assert.throws(()=>createWorktree('offline',{repo}),/--base/);
  assert.equal(existsSync(join(repo,'.Codex','worktrees','offline')),false);
  const {destination} = createWorktree('offline',{repo,base:old,warn:()=>{}});
  assert.equal(git(destination,['rev-parse','HEAD']).trim(),old);
  assert.throws(()=>createWorktree('invalid',{repo,base:'--help'}));
});

test('a successful check for a different revision cannot authorise the fetched tip', t => {
  const {repo,head,old} = fixture(t);
  let queried;
  const evidence = (sha) => { queried=sha; return [{headSha:old,conclusion:'success'}]; };
  assert.throws(()=>createWorktree('stale',{repo, verification:evidence}),/verify/);
  assert.equal(queried,head);
  assert.throws(()=>createWorktree('waiting',{repo, verification:()=>[{headSha:head,conclusion:''}]}),/verify/);
  assert.equal(git(repo,['branch','--list','worktree-*']).trim(),'');
  const {destination} = createWorktree('verified',{repo,verification:()=>[{headSha:head,conclusion:'success'}],warn:()=>{}});
  assert.equal(git(destination,['rev-parse','HEAD']).trim(),head);
});
