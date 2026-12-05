/* Roadmap comparison is pure and source-derived. Duplicate visible titles are
   deliberately ambiguous because the DSL has no stable ID that could justify a
   moved badge; additions and removals remain visible without inventing identity. */
import {diffItems} from '../assets/diff-items.js';

const flatHorizon = model => model.items.map(item => ({
  title: item.title,
  state: String(model.horizons[item.h] ?? '?'),
}));

const duplicateTitles = model => {
  const seen = new Set(), duplicates = new Set();
  for(const item of model.items){
    const key = diffItems.norm(item.title);
    if(seen.has(key)) duplicates.add(key);
    else seen.add(key);
  }
  return duplicates;
};

/* What an item depends on, as written: a changed need is worth reporting even when the item did not move. */
const needsKey = item => (item.needRefs || []).map(ref => diffItems.norm(ref)).sort().join('|');
const byTitle = model => new Map(model.items.map(item => [diffItems.norm(item.title), item]));

export function roadmapDiff(oldModel, model, since){
  const ambiguous = new Set([...duplicateTitles(oldModel), ...duplicateTitles(model)]);
  const diff = diffItems(flatHorizon(oldModel), flatHorizon(model), {
    key: entry => entry.title,
    state: entry => entry.state,
  });
  const added = new Set(diff.added.map(entry => diffItems.norm(entry.title)));
  const badge = item => {
    const key = diffItems.norm(item.title);
    if(ambiguous.has(key)) return null;
    if(added.has(key)) return {kind:'new', label:'New'};
    const moved = diff.moved.get(key);
    const before = oldItems.get(key);
    const changed = before && needsKey(before) !== needsKey(item) ? 'needs changed' : '';
    if(moved) return {kind:'moved', label:'was ' + moved.from + (changed ? ' · ' + changed : '')};
    return changed ? {kind:'changed', label:'Needs changed'} : null;
  };
  const oldItems = byTitle(oldModel);
  const edited = model.items.some(item => !ambiguous.has(diffItems.norm(item.title)) && oldItems.has(diffItems.norm(item.title)) &&
    needsKey(oldItems.get(diffItems.norm(item.title))) !== needsKey(item));
  return {
    badge,
    added: diff.added.map(entry => entry.title),
    dropped: diff.dropped.map(entry => entry.title),
    since: String(since || 'Selected baseline'),
    any: diff.any || edited,
    ambiguous: ambiguous.size ? [...ambiguous] : null,
  };
}
