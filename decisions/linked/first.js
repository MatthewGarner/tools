// Start the modules explicitly requested by the link alongside the editor.
// Only these fixed entry points can select optional code. The editor still
// owns opening, errors and draft protection. Do not read any note here.
const {hash}=location;
const experiments=hash==='#experiments'||hash==='#festival';
const futures=hash==='#simulation'||hash==='#target';
const jobs=[import('../../volvelle/metric-decision-view.js')];
if(hash!=='#new')jobs.push(import('./comparison.js'),import('../structure.js'));
if(hash==='#open'||hash==='#festival'||hash==='#reading-club'||hash.startsWith('#reading-club-copy='))
 jobs.push(import('../local-note-panel.js'));
if(hash==='#rollout'||hash==='#commute')jobs.push(import('./examples.js'),import('../local-note-panel.js'));
if(hash==='#switch')jobs.push(import('../switch-example.js'),import('../local-note-panel.js'),import('../challenge-panel.js'));
if(experiments||futures)jobs.push(import('../../volvelle/range-panel.js'));
if(experiments)jobs.push(import('../experiment-panel.js'));
if(futures)jobs.push(import('../future-panel.js'));
if(hash==='#festival')jobs.push(import('../experiment-matrix.js'),import('../experiment-festival.js'));
Promise.allSettled(jobs);
