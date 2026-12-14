import {solve} from './planner.js';

const record = value => value !== null && typeof value === 'object' &&
  [null, Object.prototype].includes(Object.getPrototypeOf(value));
const unsafe = name => Object.hasOwn(Object.prototype, name) || name === 'prototype';

// Proposals may arrive in another person's URL. Validate the entire request
// before using any part of it, including requests to keep a date unchanged.
export function validateProposal(model, p){
  if(!record(p) || Object.keys(p).some(k => !['author','note','targets'].includes(k)))
    return 'Expected a proposal with a name, note and requested months.';
  if(typeof p.author !== 'string' || !p.author.trim() || p.author.length > 50 ||
     unsafe(p.author.trim()) || /[\u0000-\u001f\u007f]/.test(p.author))
    return 'Enter a name of up to 50 characters.';
  if(typeof p.note !== 'string' || p.note.length > 500) return 'Keep the note within 500 characters.';
  if(!record(p.targets) || !Object.keys(p.targets).length) return 'Choose at least one item and month.';
  for(const [key,h] of Object.entries(p.targets)){
    if(unsafe(key) || !model.items.some(it => it.key === key))
      return 'A requested item is missing from this plan.';
    if(!Number.isInteger(h) || h < 0 || h >= model.horizons.length)
      return 'Choose a horizon in this plan.';
  }
  return null;
}

// Agreement measures what people actually asked for. Only bundles below
// describe what can be scheduled together under the current constraints.
function classify(model, proposals, result){
  for(const {key} of model.items){
    const votes = new Map();
    for(const {author, targets} of proposals){
      if(!Object.hasOwn(targets,key)) continue;
      const h = targets[key];
      if(!votes.has(h)) votes.set(h, []);
      votes.get(h).push(author);
    }
    if(!votes.size) continue;
    const choices = [...votes].sort(([a],[b]) => a-b).map(([h,authors]) => ({h, authors}));
    if(choices.length > 1) result.conflicts.push({key, choices});
    else if(choices[0].authors.length === proposals.length) result.agreed[key] = choices[0].h;
    else result.compatible.push({key, ...choices[0]});
  }
}

function combinedTargets(group){
  const targets = {};
  for(const proposal of group){
    for(const [key,h] of Object.entries(proposal.targets)){
      if(Object.hasOwn(targets,key) && targets[key] !== h) return null;
      targets[key] = h;
    }
  }
  return targets;
}

export function reconcile(model, proposals, pins = [], signal){
  const result = {agreed:{}, conflicts:[], compatible:[], bundles:[], limited:false};
  if(!Array.isArray(proposals)) return {...result, limited:true};
  // A revised submission replaces the author's previous proposal in full.
  const latest = new Map();
  for(const proposal of proposals){
    if(validateProposal(model, proposal)) return {...result, limited:true};
    const author = proposal.author.trim();
    latest.set(author.normalize().toLowerCase(), {...proposal, author});
    if(latest.size > 6) return {...result, limited:true};
  }
  const people = [...latest.values()];
  classify(model, people, result);

  // Six people give at most 63 groups. Descending bit masks visit every
  // strict superset first. A subset of a feasible group cannot be maximal.
  // If a larger group is unresolved, we cannot certify maximality either.
  const covered = [], feasible = [];
  for(let mask = (1 << people.length) - 1; mask > 0; mask--){
    if(signal?.aborted){ result.limited = true; break; }
    if(covered.some(larger => (larger & mask) === mask)) continue;
    const group = people.filter((_,i) => mask & (1 << i));
    const targets = combinedTargets(group);
    if(!targets) continue;
    const {options, limited} = solve(model, targets, pins);
    if(limited) result.limited = true;
    if(limited || options.length) covered.push(mask);
    if(!options.length) continue;
    const changes = Math.min(...options.map(option => Object.keys(option.moves).length));
    feasible.push({mask, changes, targets, authors:group.map(p => p.author)});
  }
  result.bundles = feasible
    .sort((a,b) => b.authors.length - a.authors.length || a.changes - b.changes || a.mask - b.mask)
    .map(({targets,authors}) => ({targets, authors}));
  return result;
}
