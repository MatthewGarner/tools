/* Roadmap comparison is pure and source-derived. Duplicate visible titles are
   deliberately ambiguous because the DSL has no stable ID that could justify a
   moved badge; additions and removals remain visible without inventing identity. */
import {diffItems} from '../assets/diff-items.js';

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
const needsKey = (item, canon = t => diffItems.norm(t)) => {
  const resolved = new Set((item.needs || []).flatMap(n => (n.refs || []).map(r => diffItems.norm(r))));
  const to = (item.needs || []).map(n => 'to:' + canon(n.title));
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
const changedWhat = (before, item, canon) => {
  const parts = [needsKey(before, canon) !== needsKey(item) && 'needs', fixedKey(before) !== fixedKey(item) && 'fixed date',
    ownerChanged(before, item) && 'owner', keyChanged(before, item) && 'key'].filter(Boolean);
  if(!parts.length) return '';
  return (parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts[0]) + ' changed';
};

const byTitle = model => new Map(model.items.map(item => [diffItems.norm(item.title), item]));

/* Who is who across the two snapshots. The same [key:] (unique on each side) is the same item whatever its title; then
   the same title (unique on each side); then a removed and an added item in one lane that differ in nothing but the
   title, when each has exactly one such partner. Everything else is removed or new. */
const horizonName = (model, item) => String(model.horizons[item.h] ?? '?');
const sameButTitle = (om, oi, nm, ni) => oi.lane === ni.lane && horizonName(om, oi) === horizonName(nm, ni) &&
  oi.status === ni.status && oi.note === ni.note && (oi.url || '') === (ni.url || '') && (oi.declaredSpan || 1) === (ni.declaredSpan || 1) &&
  (oi.owner || '') === (ni.owner || '') && (oi.key || '') === (ni.key || '') && fixedKey(oi) === fixedKey(ni) &&
  needsKey(oi) === needsKey(ni) && JSON.stringify(oi.bet || null) === JSON.stringify(ni.bet || null) &&
  JSON.stringify(oi.cond || null) === JSON.stringify(ni.cond || null);
function matchItems(oldModel, model, ambiguous){
  const pairs = new Map();   // new item -> old item
  const taken = new Set();
  const take = (ni, oi) => { pairs.set(ni.srcLine, oi); taken.add(oi); };
  const keyCount = m => { const c = new Map(); for(const it of m.items) if(it.key) c.set(it.key, (c.get(it.key) || 0) + 1); return c; };
  const ok = keyCount(oldModel), nk = keyCount(model);
  const oldByKey = new Map(oldModel.items.filter(it => it.key && ok.get(it.key) === 1).map(it => [it.key, it]));
  for(const ni of model.items){
    const oi = ni.key && nk.get(ni.key) === 1 ? oldByKey.get(ni.key) : null;
    if(oi) take(ni, oi);
  }
  const oldByTitle = new Map();
  for(const it of oldModel.items) (oldByTitle.get(diffItems.norm(it.title)) || oldByTitle.set(diffItems.norm(it.title), []).get(diffItems.norm(it.title))).push(it);
  for(const ni of model.items){
    if(pairs.has(ni.srcLine)) continue;
    const oi = (oldByTitle.get(diffItems.norm(ni.title)) || []).find(o => !taken.has(o));
    if(oi) take(ni, oi);
  }
  const gone = oldModel.items.filter(it => !taken.has(it) && !ambiguous.has(diffItems.norm(it.title)));
  const fresh = model.items.filter(it => !pairs.has(it.srcLine) && !ambiguous.has(diffItems.norm(it.title)));
  const renamedPairs = [];
  for(const oi of gone){
    const hits = fresh.filter(ni => sameButTitle(oldModel, oi, model, ni));
    if(hits.length !== 1) continue;
    if(gone.filter(o => sameButTitle(oldModel, o, model, hits[0])).length !== 1) continue;
    renamedPairs.push([hits[0], oi]);
  }
  for(const [ni, oi] of renamedPairs) take(ni, oi);
  return pairs;
}
const quoted = t => '"' + t + '"';

export function roadmapDiff(oldModel, model, since){
  const ambiguous = new Set([...duplicateTitles(oldModel), ...duplicateTitles(model)]);
  const pairs = matchItems(oldModel, model, ambiguous);
  const byLine = new Map(model.items.map(it => [it.srcLine, it]));
  const oldOf = new Map([...pairs].map(([line, oi]) => [oi, byLine.get(line)]));
  /* a renamed item's dependents still point at the same work: compare what they need by its new name */
  const canon = title => {
    const k = diffItems.norm(title);
    const old = oldModel.items.find(it => diffItems.norm(it.title) === k);
    return diffItems.norm(old && oldOf.has(old) ? oldOf.get(old).title : title);
  };
  const ids = new Map();
  let n = 0;
  for(const [line, oi] of pairs){ const id = 'm' + n++; ids.set(byLine.get(line), id); ids.set(oi, id); }
  const idOf = item => ids.get(item) ?? 'u' + n++;
  const idByLine = new Map([...pairs.keys()].map(line => [line, ids.get(byLine.get(line))]));
  const flat = (m, list) => list.map(item => ({id: idOf(item), title: item.title, state: horizonName(m, item), item}));
  const oldFlat = flat(oldModel, oldModel.items), newFlat = flat(model, model.items);
  const diff = diffItems(oldFlat, newFlat, {key: entry => entry.id, state: entry => entry.state});
  const added = new Set(diff.added.map(entry => entry.item.srcLine));
  const renamed = [...pairs].map(([line, oi]) => [byLine.get(line), oi]).filter(([ni, oi]) => ni.title.replace(/\s+/g, ' ').trim() !== oi.title.replace(/\s+/g, ' ').trim())
    .map(([ni, oi]) => ({from: oi.title, to: ni.title}));
  const withheld = item => ambiguous.has(diffItems.norm(item.title)) && !(item.key && pairs.get(item.srcLine)?.key === item.key);
  const changedFor = item => { const before = pairs.get(item.srcLine); return before && !withheld(item) ? changedWhat(before, item, canon) : ''; };
  const badge = item => {
    if(withheld(item)) return null;
    if(added.has(item.srcLine)) return {kind:'new', label:'New'};
    const before = pairs.get(item.srcLine);
    if(!before) return null;
    const moved = diff.moved.get(diffItems.norm(idByLine.get(item.srcLine)));
    const was = renamed.find(r => r.to === item.title && r.from === before.title);
    const changed = changedFor(item);
    const parts = [was && 'Renamed from ' + quoted(before.title), moved && 'was ' + moved.from, changed].filter(Boolean);
    if(!parts.length) return null;
    const label = was || moved ? parts.join(' \u00b7 ') : changed[0].toUpperCase() + changed.slice(1);
    return {kind: moved ? 'moved' : was ? 'renamed' : 'changed', label};
  };
  const edited = renamed.length > 0 || model.items.some(item => changedFor(item));
  return {
    badge,
    added: diff.added.map(entry => entry.title),
    dropped: diff.dropped.map(entry => entry.title),
    renamed,
    since: String(since || 'Selected baseline'),
    any: diff.any || edited,
    ambiguous: ambiguous.size ? [...ambiguous] : null,
  };
}
