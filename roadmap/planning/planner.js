import {calendarStart} from './model.js';

// A proposal assigns start columns to real Roadmap keys. All spans use their
// declared width, even when the painter clipped a bar at the edge of the plan.
const width = item => item.declaredSpan || item.span || 1;
const active = item => item.worldState !== 'dropped' || item.status === 'doing';
const covers = (item, start, h) => start <= h && h < start + width(item);
function prepare(model, targets, pins){
  const {items, horizons, bets, wip, datedCount} = model;
  const errors = [], keys = new Set(), rules = [];
  const starts = items.map(item => Object.hasOwn(targets, item.key) ? targets[item.key] : item.h);
  const locked = items.map((item, i) => {
    const {key, title, status, fixed} = item;
    if(!key || keys.has(key.toLowerCase())) errors.push('Give each item a unique tracker key.');
    if(key) keys.add(key.toLowerCase());
    const reason = fixed ? 'has a fixed date' : status === 'doing' ? 'is in progress'
      : status === 'done' ? 'is complete' : !active(item) ? 'is out of this plan'
      : pins.includes(key) ? 'is pinned' : null;
    if(reason && starts[i] !== item.h) errors.push(title + ' ' + reason + ' and cannot move.');
    if(!Number.isInteger(starts[i]) || starts[i] < 0 || starts[i] >= horizons.length){
      errors.push('Choose a horizon on the board for ' + title + '.');
      starts[i] = item.h; // Invalid link targets must never drive the occupancy loop.
    }
    if(!active(item)) return true;
    const last = starts[i] + width(item) - 1;
    const end = fixed && calendarStart(model,last);
    if(fixed && status !== 'done' && model.timeAxis &&
       (end===null ? Date.UTC(fixed.y,fixed.m-1,1)<=calendarStart(model,datedCount-1) : end>Date.UTC(fixed.y,fixed.m-1,1)))
      errors.push(title + ' would finish after its fixed date of ' + fixed.label + '.');
    for(const ref of item.needRefs){
      if(!item.needs.some(n => n.refs.includes(ref))) errors.push(title + ' has an unresolved dependency on ' + ref + '.');
    }
    for(const link of item.needs){
      if(link.cycle) errors.push('Resolve the dependency cycle involving ' + title + '.');
      else if(!active(items[link.index])) errors.push(title + ' needs ' + link.title + ', which is out of this plan.');
      else rules.push([link.index, i]);
    }
    if(item.cond){
      const bet = bets[item.cond.name.toLowerCase()];
      if(!bet || bet.cycle) errors.push('Resolve the condition on ' + title + '.');
      else if(active(items[bet.itemIndex])) rules.push([bet.itemIndex, i]);
    }
    // An explicit target of "keep it here" is binding, too.
    return !!reason || Object.hasOwn(targets, key);
  });
  for(const key of Object.keys(targets)){
    if(!items.some(item => item.key === key)) errors.push('No item has the key ' + key + '.');
  }
  return {items, horizons, datedCount, wip, starts, locked, rules, errors};
}

// Only a member of a violation can fix it. A dependency constrains start
// columns (the same month is fine), not a forecast for when work will finish.
function inspect({items, horizons, datedCount, rules, wip}, starts){
  const counts = horizons.map(() => 0), issues = [];
  items.forEach((item, i) => {
    if(!active(item)) return;
    const end = starts[i] + width(item);
    if(end > counts.length) issues.push({indices:[i], message:item.title + ' would extend beyond ' + horizons.at(-1) + '.'});
    else if(width(item)>1 && end>datedCount) issues.push({indices:[i], message:item.title + ' needs a run of dated horizons.'});
    if(item.worldState === 'cond' && starts[i] === 0)
      issues.push({indices:[i], message:item.title + ' is conditional and cannot be committed in the first horizon.'});
    for(let h = starts[i]; h < Math.min(end, counts.length); h++) counts[h]++;
  });
  for(const [a, b] of rules){
    if(starts[a] > starts[b])
      issues.push({indices:[a, b], message:items[b].title + ' needs ' + items[a].title + ' in the same horizon or earlier.'});
  }
  counts.forEach((n, h) => {
    if(!(wip > 0 && n > wip)) return;
    const indices = items.flatMap((item, i) => active(item) && covers(item, starts[i], h) ? [i] : []);
    issues.push({indices, full:h, message:horizons[h] + ' has ' + n + ' items against a limit of ' + wip + '.'});
  });
  return {counts, issues};
}

export function check(model, moves = {}, pins = []){
  const plan = prepare(model, moves, pins);
  const {counts, issues} = inspect(plan, plan.starts);
  return {counts, problems:[...plan.errors, ...issues.map(issue => issue.message)]};
}

// Compare the extra moves caused by the request. A smaller maximum delay
// can justify moving two items instead of one. Keep equal-cost choices.
const better = (a, b) => a.changes <= b.changes && a.delay <= b.delay && a.travel <= b.travel
  && (a.changes < b.changes || a.delay < b.delay || a.travel < b.travel);
const fewest = (a, b) => a.changes - b.changes || a.travel - b.travel || a.delay - b.delay;
const shortest = (a, b) => a.delay - b.delay || fewest(a, b);

export function solve(model, targets = {}, pins = []){
  const plan = prepare(model, targets, pins);
  const {items, horizons, starts, locked, errors} = plan;
  if(errors.length) return {options:[], problems:errors, limited:false};
  const initial = inspect(plan, starts);
  if(plan.wip>0 && initial.counts.reduce((n,c)=>n+c,0)>plan.wip*horizons.length)
    return {options:[],limited:false,problems:['The work exceeds capacity across all horizons. Increase the limit or reduce scope.']};
  // Bound total item inspections on dense plans without limiting the document.
  const budget = Math.min(10000, Math.max(1, Math.floor(600000 / Math.max(1,items.length))));
  const seen = new Set();
  let best = [], limited = false;
  function visit(at, cost){
    if(best.some(b => better(b.cost, cost))) return;
    const signature = at.join(',');
    if(seen.has(signature)) return;
    if(seen.size >= budget || cost.changes > 120){ limited = true; return; }
    seen.add(signature);
    const {counts, issues} = at === starts ? initial : inspect(plan, at);
    if(!issues.length){
      const moves = Object.fromEntries(items.flatMap((item, i) => at[i] === item.h ? [] : [[item.key, at[i]]]));
      best = best.filter(b => !better(cost, b.cost));
      // At most three equally good schedules can make the shortlist.
      if(best.filter(b => fewest(cost, b.cost) === 0).length < 3) best.push({moves, counts, cost});
      return;
    }
    // Each branch assigns one item its final month exactly once. A conflict
    // made entirely of locked or already reassigned items is a dead end.
    const movable = i => !locked[i] && at[i] === items[i].h;
    if(issues.some(issue => !issue.indices.some(movable))) return;
    const {indices, full} = issues[0];
    const choices = [];
    for(const i of indices.filter(movable)){
      for(let h = 0; h <= horizons.length - width(items[i]); h++){
        if(h === at[i] || (full !== undefined && covers(items[i], h, full))) continue;
        const shift = h - at[i];
        choices.push({i, h, cost:{changes:cost.changes + 1, delay:Math.max(cost.delay, shift), travel:cost.travel + Math.abs(shift)}});
      }
    }
    for(const choice of choices.sort((a, b) => fewest(a.cost, b.cost))){
      if(limited) break;
      const next = at.slice();
      next[choice.i] = choice.h;
      visit(next, choice.cost);
    }
  }
  visit(starts, {changes:0, delay:0, travel:0});
  const byMoves = best.sort((a, b) => fewest(a.cost, b.cost));
  const byDelay = best.slice().sort((a, b) => shortest(a.cost, b.cost));
  const options = [...new Set([...byMoves.slice(0, 1), ...byDelay.slice(0, 1), ...byMoves])]
    .slice(0, 3).map(({moves, counts}) => ({moves, counts}));
  const problems = options.length ? [] : initial.issues.map(issue => issue.message);
  if(limited && !options.length) problems.push('Search budget reached. A solution may still exist.');
  else if(!options.length) problems.push('No arrangement fits these requests and protections.');
  return {options, problems, limited};
}
