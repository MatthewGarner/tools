import {readFileSync} from 'node:fs';
import {posix} from 'node:path';

/* Relative ES-module imports/re-exports (including compact import{...} syntax),
   cache-tagged Lab modules, lazy imports and module workers used
   by the shipped static pages. Paths are repository-relative throughout. */
export function moduleReferences(file, source, skip = new Set()){
  const refs = new Set();
  function add(specifier, dynamic){
    if(!specifier.startsWith('.') && !specifier.startsWith('/')) return;
    const path = specifier.split(/[?#]/)[0];
    const ref = unalias(path.startsWith('/') ? path.slice(1) : posix.normalize(posix.join(posix.dirname(file), path)));
    if(!dynamic || !skip.has(ref)) refs.add(ref);
  }
  for(const match of source.matchAll(/(?:\b(?:import|export)\s*(?:[^;'"`]*?\bfrom\s*)?|\bimport\s*\(\s*)['"]([^'"]+\.js(?:\?[^'"]*)?)['"]/g))
    add(match[1], /^import\s*\(/.test(match[0]));
  for(const match of source.matchAll(/new\s+Worker\(\s*new\s+URL\(\s*['"]([^'"]+\.js(?:\?[^'"]*)?)['"]/g))
    add(match[1], false);
  return [...refs];
}
/* /embed/src/<repo path> is an alias for the repo file: budgets and the orphan check see the real graph. */
export const unalias = repo => repo.startsWith('embed/src/') ? repo.slice('embed/src/'.length) : repo;

/* `skip` lists lazily loaded modules (a dynamic import on first use): not walked, so a caller can
   measure what a page loads before anything is asked of it. */
export function moduleGraph(root, entry, seen = new Set(), skip = new Set()){
  if(seen.has(entry)) return seen;
  seen.add(entry);
  const source = readFileSync(new URL(entry, root), 'utf8');
  for(const ref of moduleReferences(entry, source, skip)) moduleGraph(root, ref, seen, skip);
  return seen;
}

/* URLs consumed by releases predating the shared-code move. Keep these roots
   available for their open pages; current pages must never depend on them.
   Deck's historical exports also retain text-parts for those old consumers. */
export const COMPATIBILITY_MODULES = [
  'roadmap/vendor/codemirror.js',
  'roadmap/deck-parts.js',
  'roadmap/chapter-fonts.js',
  'roadmap/chapter-font-loader.js',
  'roadmap/chapter-colors.js',
  'roadmap/export-zip.js',
  'paths/artefact-parts.js',
];
