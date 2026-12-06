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
/* Compared by what each reference resolves to (the needed item's title), so writing the same link as a key instead of a
   title is no change; a reference that resolves to nothing is compared as written. */
const needsKey = item => {
  const resolved = new Set((item.needs || []).flatMap(n => (n.refs || []).map(r => diffItems.norm(r))));
  const to = (item.needs || []).map(n => 'to:' + diffItems.norm(n.title));
  const loose = (item.needRefs || []).map(ref => diffItems.norm(ref)).filter(r => !resolved.has(r));
  return [...new Set([...to, ...loose])].sort().join('|');
};
const fixedKey = item => item.fixed ? item.fixed.iso : '';
/* which of the two dependency-ish fields changed, as the badge words it */
/* Owner and key are reported only when something that was there changed (a handover, a renumbered key). An owner
   first assigned, or a key given to or taken from an item, is bookkeeping: a plan whose items all gain keys must not
   read as a plan where everything changed. */
const ownerChanged = (before, item) => !!before.owner && before.owner !== (item.owner || null);
const keyChanged = (before, item) => !!before.key && !!item.key && before.key !== item.key;
const changedWhat = (before, item) => {
  const parts = [needsKey(before) !== needsKey(item) && 'needs', fixedKey(before) !== fixedKey(item) && 'fixed date',
    ownerChanged(before, item) && 'owner', keyChanged(before, item) && 'key'].filter(Boolean);
  if(!parts.length) return '';
  return (parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts[0]) + ' changed';
};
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
    const changed = before ? changedWhat(before, item) : '';
    if(moved) return {kind:'moved', label:'was ' + moved.from + (changed ? ' · ' + changed : '')};
    return changed ? {kind:'changed', label:changed[0].toUpperCase() + changed.slice(1)} : null;
  };
  const oldItems = byTitle(oldModel);
  const edited = model.items.some(item => !ambiguous.has(diffItems.norm(item.title)) && oldItems.has(diffItems.norm(item.title)) &&
    changedWhat(oldItems.get(diffItems.norm(item.title)), item));
  return {
    badge,
    added: diff.added.map(entry => entry.title),
    dropped: diff.dropped.map(entry => entry.title),
    since: String(since || 'Selected baseline'),
    any: diff.any || edited,
    ambiguous: ambiguous.size ? [...ambiguous] : null,
  };
}
