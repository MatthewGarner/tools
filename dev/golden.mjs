/* Golden-output harness: renders fixed models through render.js and writes/compares
   exact SVG strings. Usage: node dev/golden.mjs capture|compare|verify [tool-prefix]
   - compare: byte-identical check, warns if dev/golden has uncommitted changes
   - verify : compare AND assert dev/golden is fully committed (pre-merge gate) */
import {goldenFigures} from './golden-figures.mjs';
import {writeFileSync, readFileSync, readdirSync, mkdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const mode = process.argv[2];   // capture | compare | verify (compare + assert committed)
const prefix = process.argv[3]; // optional hyphen-delimited prefix, e.g. `timeline`
if(!['capture', 'compare', 'verify'].includes(mode) || process.argv.length > 4){
  console.error('Usage: node dev/golden.mjs capture|compare|verify [tool-prefix]');
  process.exit(1);
}

/* Select fixture families before importing or rendering them: an unrelated
   renderer failure must not block a focused run. Keep the final name filter too,
   since callers can narrow further (for example chapter-grid-light). */
const selected = family => !prefix || family === prefix ||
  family.startsWith(prefix + '-') || prefix.startsWith(family + '-');

const variants = await goldenFigures(selected);

/* filenames under dev/golden with uncommitted changes (modified/deleted/untracked),
   or null if git can't be run. cwd-independent (worktree-safe) — resolves the
   repo root from this file, not process.cwd(). */
function dirtyGoldens(){
  const root = fileURLToPath(new URL('..', import.meta.url));
  const r = spawnSync('git', ['-C', root, 'status', '--porcelain', '--', 'dev/golden'], {encoding: 'utf8'});
  if(r.error || r.status !== 0 || typeof r.stdout !== 'string') return null;
  return r.stdout.split('\n').filter(Boolean).map(l => l.slice(3).replace(/^dev\/golden\//, ''));
}

const entries = Object.entries(variants).filter(([name]) => !prefix || name.startsWith(prefix + '-'));
if(!entries.length){
  console.error('No golden fixtures match prefix: ' + JSON.stringify(prefix));
  process.exit(1);
}
mkdirSync(new URL('./golden/', import.meta.url), {recursive: true});
let fails = 0;
// A deck may lose a page after reflow. Old sheets on disk are not evidence
// for the current renderer. Only the full run knows all generated names.
if(!prefix){
  for(const file of readdirSync(new URL('./golden/', import.meta.url))){
    if(file.endsWith('.svg') && !Object.hasOwn(variants,file.slice(0,-4))){
      console.error('STALE golden fixture: ' + file);
      fails++;
    }
  }
}
for(const [k, svg] of entries){
  // Do not let an intentional fixture refresh bless illegible export labels.
  const small = [...svg.matchAll(/\bfont-size="([\d.]+)(?:px)?"/g)].find(m => Number(m[1]) < 12);
  if(small){
    console.error('UNREADABLE ' + k + ': ' + small[1] + 'px label');
    fails++;
    continue;
  }
  const file = new URL('./golden/' + k + '.svg', import.meta.url);
  if(mode === 'capture'){
    writeFileSync(file, svg);
    console.log('captured ' + k + ' (' + svg.length + ' chars)');
  } else {
    const want = readFileSync(file, 'utf8');
    if(want === svg) console.log('IDENTICAL ' + k);
    else { console.log('DIFFERS ' + k + ' (' + want.length + ' -> ' + svg.length + ')'); fails++; }
  }
}

/* uncommitted-golden guard (the why-map incident): a `capture` writes to
   dev/golden, so `compare` can pass "IDENTICAL" against edits you never
   committed — a false green that only CI (clean checkout) would catch, and only
   post-merge. `compare` warns loudly at the tail (where the eye lands after the
   IDENTICAL wall); `verify` hard-fails, and is what the pre-merge runner invokes. */
if(mode === 'compare' || mode === 'verify'){
  const dirty = dirtyGoldens();
  if(dirty === null){
    if(mode === 'verify'){ console.error('\ngolden verify: could not run git to check for uncommitted goldens — failing closed.'); process.exit(1); }
    // compare: don't break the dev loop over a missing/again git
  } else if(dirty.length){
    console.error('\nWARNING: ' + dirty.length + ' golden file(s) uncommitted (' + dirty.join(', ') +
      ') — an "IDENTICAL" pass compared against your working-tree edits, NOT committed state.' +
      '\nCommit or revert them before merging (a delegating tool’s goldens shift when a shared renderer changes).');
    if(mode === 'verify') fails++;
  }
}
process.exit(fails ? 1 : 0);
