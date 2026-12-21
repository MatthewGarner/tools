/* The artefact-first shell's single source of facts, one entry per Product and
   Energy page. Phase 0 only records and measures: nothing here changes a page.
   Later phases stamp each page's header from it and flip `anchorBudget` and
   `shell` per page as the page earns them. dev/pw/first-screen.mjs reads it.

   Capabilities are seeded from what each page does today, not redesigned.
     new        the page has a real blank start (spec 9a). False where there are
                templates but no blank: File then shows "New from template…"
     examples   example chips sit in the header or a row above the anchor, so
                File lists them. Presets inside the working surface stay put
                and leave this false (alarm); fermi lists its examples here as well as in its authoring panel
     templates  recent-work.js mounts Templates / New from template. False
                exactly for alarm, flow, signal-vs-noise, case, paths, frequency
     share      a link built from the tool's own state reopens the whole model.
                True for the ten tools that call mountModelLink today, and for
                every other tool whose link was proved to round-trip by opening
                it in a fresh browser context. False only for gauge: its link
                carries the question set but not the live session.
     shell      the page's header is stamped by dev/sync-shell.mjs (File, Share)
     anchor     CSS selector for where the working surface starts, visible on
                first load with no interaction
   Public product names and routes come from assets/tool-names.js. */

import {SOURCE_TOOLS, RETIRED_SOURCE_TOOLS} from '../assets/saved-work-keys.js';
import {productNames} from '../assets/tool-names.js';
import {ENERGY_TOOL_DIRS, BINDERS} from './tool-dirs.mjs';

/* Spec section 2. Positions are CSS px from the top of the document. */
export const HEADER_BUDGET = Object.freeze({phone: 215, laptop: 180});
/* Energy pages carry the E1-E5 strip as the header's first row (one 44px row), so their
   header is 120px and their limit is the Product budget plus that row. */
export const STRIP_HEIGHT = 44;
export const HEADER_BUDGET_ENERGY = Object.freeze({phone: HEADER_BUDGET.phone + STRIP_HEIGHT, laptop: HEADER_BUDGET.laptop + STRIP_HEIGHT});
/* A binder (the Case file) keeps a 20px kicker above the title row, so its header is 96px. */
export const HEADER_HEIGHT = Object.freeze({product: 76, binder: 96, energy: 76 + STRIP_HEIGHT});
export const isEnergy = dir => ENERGY_TOOL_DIRS.includes(dir);
export const headerBudget = dir => isEnergy(dir) ? HEADER_BUDGET_ENERGY : HEADER_BUDGET;
export const headerHeight = dir => isEnergy(dir) ? HEADER_HEIGHT.energy : BINDERS.includes(dir) ? HEADER_HEIGHT.binder : HEADER_HEIGHT.product;
export const ANCHOR_BUDGET = Object.freeze({phone: 280, laptop: 240});
export const HEADER_CONTROLS_MAX = 2;
/* An anchor must be a real surface, not a sliver or an empty container. */
export const ANCHOR_MIN_SIZE = Object.freeze({width: 100, height: 40});
export const VIEWPORTS = Object.freeze({
  phone: Object.freeze({width: 375, height: 812}),
  laptop: Object.freeze({width: 1280, height: 800}),
});

/* items: tool-specific File entries, [{id, label}]; the page attaches the behaviour.
   workspaces: what Your work calls this tool's own live records (Gauge's question sets,
   Premortem's registers), listed first in the dialog; null where there are none.
   ownLink: the page has a #copylink that copies something other than the model's link, so the
   gate's one-verb check does not count it (Gauge's console copies the live room's join link,
   which is not the question set). It is the one exemption and it is by id, not by loosened check.
   longName: the title is too long for the phone title row at full size, so the stamped row steps it
   down (data-long-name; a rule keyed on the flag, never on the page's path). */
/* File > Copy syntax for an assistant, then Paste source: the round trip with an AI assistant, on every tool that
   has a section in DSL.md (dev/assistant-rollout.test.mjs pins both ways). The page attaches the behaviour with
   assets/assistant-items.js. */
const ASSISTANT = [{id: 'copy-syntax', label: 'Copy syntax for an assistant'}, {id: 'paste-source', label: 'Paste source'}];
/* Rank has a table to paste, not source: Copy syntax only (assets/assistant-target.js TABLE_TOOLS). */
const COPY_ONLY = [ASSISTANT[0]];
const VOLVELLE = {id: 'volvelle', label: 'Use in a Volvelle document'};
const FIGURE = [VOLVELLE, ...ASSISTANT];
// Source editors use their own undoable Appearance controls. Local reading
// preferences belong in File on instruments with no editable source.
const FONTS = {id:'figure-fonts', label:'Figure fonts…'};
function shellItems(dir, items){
  return SOURCE_TOOLS.includes(dir) && !RETIRED_SOURCE_TOOLS.includes(dir) ? items : Object.freeze([...items, FONTS]);
}
const page = (name, anchor, {new: fresh, examples, templates, share, items = [], workspaces = null, ownLink = false, longName = false}) =>
  Object.freeze({name, anchor, new: fresh, examples, templates, share, items: Object.freeze(items), workspaces, ownLink, longName, anchorBudget: false, shell: false});

export const SHELL_MANIFEST = Object.freeze(Object.fromEntries(Object.entries({
  fermi: {...page(productNames.fermi, '#results', {new: true, examples: true, templates: true, share: true, longName: true}), shell: true},
  rank: {...page(productNames.rank, '#tbl', {new: true, examples: true, templates: true, share: true, items: COPY_ONLY, longName: true}), shell: true},
  // Keep Import markdown, Copy syntax and Paste source together.
  roadmap: {...page(productNames.roadmap, '#preview', {new: true, examples: true, templates: true, share: true, items: [VOLVELLE, {id: 'planning-archives', label: 'Planning archives…'}, {id: 'import-markdown', label: 'Import markdown'}, ...ASSISTANT]}), shell: true},
  why: {...page(productNames.why, '#preview', {new: true, examples: true, templates: true, share: true, items: FIGURE, longName: true}), shell: true},
  tree: {...page(productNames.tree, '#preview', {new: true, examples: true, templates: true, share: true, items: FIGURE, longName: true}), shell: true},
  map: {...page(productNames.map, '#preview', {new: true, examples: true, templates: true, share: true, items: FIGURE, longName: true}), shell: true},
  gauge: {...page(productNames.gauge, '#preview', {new: true, examples: true, templates: true, share: false, workspaces: 'Question sets', ownLink: true, items: ASSISTANT, longName: true}), shell: true},
  flow: {...page(productNames.flow, '#strip', {new: false, examples: false, templates: false, share: true}), shell: true},
  timeline: {...page(productNames.timeline, '#preview', {new: true, examples: true, templates: true, share: true, items: FIGURE}), shell: true},
  wardley: {...page(productNames.wardley, '#preview', {longName: true, new: true, examples: true, templates: true, share: true, items: FIGURE}), shell: true},
  alarm: {...page(productNames.alarm, '#distwrap', {new: false, examples: false, templates: false, share: true}), shell: true},
  duel: {...page(productNames.duel, '#setupcard', {new: false, examples: false, templates: true, share: true, longName: true}), shell: true},
  premortem: {...page(productNames.premortem, '#wizardview', {new: true, examples: false, templates: true, share: true, workspaces: 'Registers'}), shell: true},
  bets: {...page(productNames.bets, '#preview', {new: true, examples: true, templates: true, share: true, items: FIGURE, longName: true}), shell: true},
  'signal-vs-noise': {...page(productNames['signal-vs-noise'], '#stage', {new: false, examples: false, templates: false, share: true}), shell: true},
  case: {...page(productNames.case, '#preview', {new: true, examples: true, templates: false, share: true, items: FIGURE, longName: true}), shell: true},
  paths: {...page(productNames.paths, '#workbench-panel', {new: true, examples: true, templates: false, share: true, items: FIGURE, longName: true}), shell: true},
  proxy: {...page(productNames.proxy, '#workbench-panel', {new: true, examples: true, templates: true, share: true, items: ASSISTANT, longName: true}), shell: true},
  cycles: {...page('Cycle budget', '#chartwrap', {new: false, examples: true, templates: true, share: true}), shell: true},
  risk: {...page('Risk transfer', '#chartwrap', {new: false, examples: true, templates: true, share: true}), shell: true},
  frequency: {...page('Frequency & inertia', '#chartwrap', {new: false, examples: true, templates: false, share: true, longName: true}), shell: true},
  'merit-order': {...page('Merit order', '#chartwrap', {new: false, examples: true, templates: true, share: true}), shell: true},
}).map(([dir, entry]) => [dir, Object.freeze({...entry, items:shellItems(dir, entry.items)})])));
