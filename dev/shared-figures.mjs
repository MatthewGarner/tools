/* The tool files that Volvelle and Decisions are built from. Volvelle also ships to Obsidian vaults and as a package, so a
   change to one of these, or to anything it imports, reaches people outside Tools with the next Volvelle release.
   dev/shared-figures.test.mjs keeps this list exact. Before adding a file, check whether the ones already here will do. */
import {readdirSync, readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {TOOL_DIRS, ENERGY_TOOL_DIRS} from './tool-dirs.mjs';
import {moduleReferences} from './module-graph.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const TOOLS = [...TOOL_DIRS, ...ENERGY_TOOL_DIRS.map(dir => 'energy/' + dir)];
const HOSTS = ['volvelle', 'decisions', 'dev/volvelle-markdown', 'dev/volvelle-package'];
const toolOf = file => TOOLS.find(dir => file.startsWith(dir + '/'));

export const SHARED_FILES = {
  bets: ['diff.js', 'edit-targets.js', 'editor.js', 'engine.js', 'face-house.js', 'format.js', 'funding-inputs.js',
    'funding-record.js', 'funding-view.js', 'funding.js', 'layout.js', 'paint.js', 'parse.js', 'render-quadrant.js',
    'render.js', 'sim-memo.js'],
  case: ['edit-targets.js', 'editor.js', 'labels.js', 'parse.js', 'planning-context.js', 'render.js', 'review-model.js'],
  map: ['diff.js', 'edit-targets.js', 'editor.js', 'face-house.js', 'handoff.js', 'layout.js', 'parse.js',
    'readout.js', 'render.js', 'zone-map.js', 'zones.js'],
  paths: ['edit-targets.js', 'editor.js', 'explore.js', 'face-house.js', 'handoff-roadmap.js', 'layout-tree.js',
    'learning-agenda.js', 'learning-closeout.js', 'overview.js', 'parse.js', 'project.js', 'render-conditions.js',
    'render-learning-agenda.js', 'render-learning-closeout.js', 'render-overview.js', 'render-plans.js',
    'render-question-lens.js', 'render-tree.js', 'starter.js', 'tree.js', 'verdict.js', 'workbench.js'],
  rank: ['engine.js', 'units.js'],
  roadmap: ['chapter-layout.js', 'chapter-paint.js', 'chapter-svg.js', 'cond-parts.js', 'diff.js', 'edit-targets.js',
    'editor.js', 'findings.js', 'parse.js'],
  timeline: ['clock.js', 'deadline.js', 'derive.js', 'diff.js', 'duration.js', 'edit-targets.js', 'editor.js',
    'forecast/chart.js', 'forecast/forecast.js', 'lrm.js', 'observatory.js', 'parse.js', 'render.js', 'timing.js'],
  tree: ['comparison.js', 'edit-targets.js', 'editor.js', 'engine.js', 'eval-memo.js', 'face-house.js', 'format.js',
    'information.js', 'layout.js', 'parse.js', 'render-density.js', 'render.js', 'worth.js'],
  wardley: ['editor.js', 'face-house.js', 'layout.js', 'parse.js', 'render-field.js', 'render.js'],
  why: ['causal-field.js', 'causal-shared.js', 'diff.js', 'edit-targets.js', 'editor.js', 'face-house.js',
    'parse.js', 'project.js', 'render-causal-field.js', 'render-delivery-lens.js'],
};

/* every import that crosses from a host into a tool, as Map(tool file → the host files that import it) */
export function crossings(root = ROOT){
  const found = new Map();
  for(const host of HOSTS) for(const entry of readdirSync(root + host, {recursive: true}).map(f => f.replaceAll('\\', '/'))){
    if(!/\.m?js$/.test(entry) || /(^|\/)(tests|dist|node_modules)\//.test(entry) || /\.test\.m?js$/.test(entry)) continue;
    const file = host + '/' + entry;
    for(const ref of moduleReferences(file, readFileSync(root + file, 'utf8')))
      if(toolOf(ref)) found.set(ref, [...(found.get(ref) ?? []), file]);
  }
  return found;
}

/* The changed tool files that Volvelle or Decisions reach, directly or through another file. `references` is the
   [dependency, consumer] list dev/test-plan.mjs already builds. */
export function reachesFigures(files, references){
  const consumers = new Map();
  for(const [dependency, consumer] of references) consumers.set(dependency, [...(consumers.get(dependency) ?? []), consumer]);
  return files.filter(file => {
    if(!toolOf(file)) return false;
    const seen = new Set([file]), queue = [file];
    while(queue.length) for(const next of consumers.get(queue.pop()) ?? []){
      if(/^(volvelle|decisions)\//.test(next)) return true;
      if(/\.m?js$/.test(next) && !seen.has(next)){ seen.add(next); queue.push(next); }
    }
    return false;
  });
}
