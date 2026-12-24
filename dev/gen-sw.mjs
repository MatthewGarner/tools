/* Generates content-addressed, complete static releases for both origins.
   Vercel runs this as its build step (npm run build), and the local servers make the same
   workers as they serve. The files are not committed. */
import {readFileSync, writeFileSync, readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {Script} from 'node:vm';
import {toOriginUrl, toRepoPath, toToolsPath} from './origins.mjs';
import {TOOL_DIRS} from './tool-dirs.mjs';
import {generateWorker, integrity} from './sw-release.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
function walk(dir, out = []){
  for(const f of readdirSync(join(ROOT, dir)).sort()){
    if(f === 'tests' || f === 'node_modules') continue;
    const rel = dir + '/' + f;
    if(statSync(join(ROOT, rel)).isDirectory()) walk(rel, out);
    else if(/\.(js|css|html|png|woff2)$/.test(f) && !f.endsWith('.test.mjs'))
      out.push(('/' + rel).replace('/index.html', '/'));
  }
  return out;
}

export function workers(){
  return [
    {file: 'home/sw.js', prefix: 'tools', dirs: [...TOOL_DIRS, 'volvelle', 'decisions', 'assets', 'explore', 'models', 'backup', 'privacy'], map: u => u, repo: toToolsPath},
    {file: 'energy/sw.js', prefix: 'energy', dirs: ['energy', 'assets', 'backup', 'privacy', 'roadmap/vendor'], map: toOriginUrl, repo: toRepoPath},
  ].map(({file, prefix, dirs, map, repo}) => {
    /* DSL.md is served at the root of both origins: File > Copy syntax for an assistant works offline */
    const urls = [...new Set(['/', '/manifest.webmanifest', '/DSL.md', ...dirs.flatMap(d => walk(d))
      .map(map).filter(u => u !== null && u !== '/sw.js')])];
    let bytes = 0;
    const entries = urls.map(url => {
      const path = repo(url);
      const content = readFileSync(join(ROOT, path.endsWith('/') ? path + 'index.html' : path));
      bytes += content.byteLength;
      return {url, integrity: integrity(content)};
    });
    return {file, source: generateWorker(prefix, entries), count: urls.length, bytes};
  });
}

/* For the local servers: a worker's source, or null for any other path. A test run
   serves one release; by hand, each load sees your edits. */
let release;
export function offlineWorker(path){
  if(path !== '/home/sw.js' && path !== '/energy/sw.js') return null;
  if(!release || !process.argv.includes('--exit-with-parent')) release = workers();
  return release.find(({file}) => '/' + file === path).source;
}

if(process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href){
  for(const {file, source, count} of workers()){
    new Script(source, {filename: file});
    writeFileSync(join(ROOT, file), source);
    console.log(file + ': ' + count + ' integrity-checked urls');
  }
}
