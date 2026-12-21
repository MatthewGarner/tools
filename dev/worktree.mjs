import {cpSync, existsSync, mkdirSync, readFileSync, symlinkSync} from 'node:fs';
import {execFileSync, spawnSync} from 'node:child_process';
import {dirname, join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const REPO = dirname(ROOT);

export function validateName(name){
  if(typeof name !== 'string' || name === 'main' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name))
    throw new Error('worktree name must be lowercase kebab-case and cannot be main');
  return name;
}

export const branchFor = name => `worktree-${validateName(name)}`;

export function parseWorktreeList(text){
  for(const block of text.trim().split('\n\n')){
    const lines = block.split('\n');
    const worktree = lines.find(line => line.startsWith('worktree '))?.slice('worktree '.length);
    if(worktree && lines.includes('branch refs/heads/main')) return worktree;
  }
  throw new Error('could not find the primary checkout on branch main');
}

export const trackedChanges = status => status.split('\n').filter(line => line && !line.startsWith('??') && !line.startsWith('!!'));

function git(cwd, args){
  return execFileSync('git', ['-C', cwd, ...args], {encoding: 'utf8'}).trim();
}

function branchExists(cwd, branch){
  return spawnSync('git', ['-C', cwd, 'show-ref', '--verify', '--quiet', `refs/heads/${branch}`]).status === 0;
}

function copyIfPresent(from, to){
  if(!existsSync(from)) return false;
  cpSync(from, to, {recursive: true, errorOnExist: true});
  return true;
}

function linkIfPresent(from, to){
  if(!existsSync(from)) return false;
  symlinkSync(from, to);
  return true;
}

// Resolve an immutable commit before creating anything. A clean local main
// may still have obsolete product rules, dependencies and development scripts.
function githubRuns(cwd, slug, sha){
  const args = ['run','list','--repo',slug,'--workflow','verify.yml','--event','push',
    '--branch','main','--commit',sha,'--limit','1','--json','headSha,conclusion'];
  return JSON.parse(execFileSync('gh',args,{cwd,encoding:'utf8'}));
}

export function resolveBase(repo, {base, verification, warn=console.warn}={}){
  const rev = ref => git(repo, ['rev-parse','--verify','--end-of-options',ref+'^{commit}']);
  if(base){
    const sha = rev(base);
    warn('Explicit base '+sha+'. Remote freshness and CI were not checked.');
    return sha;
  }
  if(!git(repo,['remote']).split('\n').includes('origin')){
    warn('No origin configured. Using local main without remote verification.');
    return rev('refs/heads/main');
  }
  const url = git(repo,['remote','get-url','origin']);
  const slug = url.match(/(?:^|[@/])github\.com[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/);
  try{
    git(repo,['fetch','--no-tags','origin','refs/heads/main:refs/remotes/origin/main']);
    const sha = rev('refs/remotes/origin/main');
    if(verification || slug){
      const [run] = verification ? verification(sha) : githubRuns(repo,slug[1],sha);
      if(run?.headSha!==sha || run.conclusion!=='success')
        throw Error('No successful verify run for origin/main '+sha+' ('+(run?.conclusion||'pending or absent')+').');
    }else warn('Fetched origin/main. GitHub checks are unavailable for this remote.');
    return sha;
  }catch(error){
    throw Error('Could not verify origin/main. For offline or repair work choose --base <ref> explicitly.\n'+error.message);
  }
}

function linkBrowserDeps(primary, destination, warn){
  const source = join(primary,'dev','pw','node_modules'), dir = join(destination,'dev','pw');
  const lock = join(dir,'package-lock.json');
  if(!existsSync(source) || !existsSync(dir)) return;
  // A shared installation can predate the fetched lock even after a fast-forward.
  if(existsSync(lock)){
    const {packages}=JSON.parse(readFileSync(lock,'utf8'));
    for(const [path,expected] of Object.entries(packages)){
      if(!path || expected.optional) continue;
      const file=join(primary,'dev','pw',path,'package.json');
      if(!existsSync(file) || JSON.parse(readFileSync(file,'utf8')).version!==expected.version){
        warn('Skipped mismatched '+path+'. From the new worktree run npm ci --prefix dev/pw.');
        return;
      }
    }
  }
  linkIfPresent(source, join(dir,'node_modules'));
}

export function createWorktree(name, {repo = REPO, base, verification, warn=console.warn} = {}){
  validateName(name);
  const primary = parseWorktreeList(git(repo, ['worktree', 'list', '--porcelain']));
  if(git(primary, ['branch', '--show-current']) !== 'main')
    throw new Error(`primary checkout is not on main: ${primary}`);

  const changes = trackedChanges(git(primary, ['status', '--porcelain']));
  if(changes.length) throw new Error(`primary checkout has tracked changes:\n${changes.join('\n')}`);

  const branch = branchFor(name);
  const destination = join(primary, '.Codex', 'worktrees', name);
  if(existsSync(destination)) throw new Error(`worktree destination already exists: ${destination}`);
  if(branchExists(primary, branch)) throw new Error(`branch already exists: ${branch}`);

  const sha = resolveBase(primary, {base,verification,warn});
  const changed = git(primary,['diff','--name-only','HEAD',sha,'--','AGENTS.md','PRODUCT.md','docs/agent','ARCHITECTURE.md']);
  if(changed) warn('Guidance differs from local main. Read the new checkout before editing: '+changed.split('\n').join(', '));
  if(!git(primary,['ls-tree','--name-only',sha,'--','AGENTS.md'])) throw Error('Base is missing AGENTS.md');
  mkdirSync(dirname(destination), {recursive: true});
  execFileSync('git', ['-C', primary, 'worktree', 'add', '-b', branch, destination, sha], {stdio: 'inherit'});

  copyIfPresent(join(primary, '.vercel'), join(destination, '.vercel'));
  copyIfPresent(join(primary, 'AGENTS.local.md'), join(destination, 'AGENTS.local.md'));
  linkBrowserDeps(primary, destination, warn);

  if(!existsSync(join(destination, 'AGENTS.md')))
    throw new Error(`new worktree is missing tracked AGENTS.md: ${destination}`);

  return {branch, destination, sha};
}

function usage(){
  console.error('usage: npm run worktree -- create <lowercase-kebab-name> [--base <ref>]');
}

function main(){
  const [command, name, ...extra] = process.argv.slice(2);
  if(command !== 'create' || !name || (extra.length && (extra.length!==2 || extra[0]!=='--base' || !extra[1]))){ usage(); process.exitCode = 2; return; }
  try{
    const {branch, destination, sha} = createWorktree(name, {base:extra[1]});
    console.log(`created ${branch} at ${sha}\n${destination}`);
  }catch(error){
    console.error(error.message);
    process.exitCode = 1;
  }
}

if(process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
