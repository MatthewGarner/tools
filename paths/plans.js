/* Possible-plan enumeration for /paths. Pure and memoised per parsed model. */

import {evaluate, projectItemStates, resolveDecisions} from './evaluate.js';
import {nameMap, cloneNames, displayName} from './names.js';

export const PLAN_CAP = 6;
const CACHE = new WeakMap();

function enumerableDecisions(model, today, current){
  const candidates = model.decisions.filter(decision => !decision.answer?.direction &&
    !decision.cycle && (!decision.when || decision.when.valid));
  const seed = candidates.filter(decision => {
    if(!decision.when) return true;
    const referencesUnanswered = decision.when.terms.some(term => {
      const dependency = model.decisionByName[term.key];
      return dependency && !dependency.answer?.direction && !dependency.cycle;
    });
    return !referencesUnanswered && current.decisionByName[decision.key]?.availability === 'active';
  });
  if(seed.length > PLAN_CAP) return {decisions:seed, refusedCount:seed.length};

  const enumerable = [...seed];
  const included = new Set(seed.map(decision => decision.key));
  while(true){
    const assignments = assignmentRows(enumerable, current);
    const reachable = candidates.filter(decision => !included.has(decision.key) && assignments.some(answers =>
      resolveDecisions(model, today, answers).decisionByName[decision.key]?.availability === 'active'));
    if(!reachable.length) break;
    if(enumerable.length + reachable.length > PLAN_CAP){
      return {decisions:enumerable, refusedCount:enumerable.length + reachable.length};
    }
    for(const decision of reachable){ enumerable.push(decision); included.add(decision.key); }
    enumerable.sort((a, b) => a.srcLine - b.srcLine);
  }
  return {decisions:enumerable, refusedCount:null};
}

function countWord(n){
  const words = ['Zero','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve'];
  return words[n] || String(n);
}

export function refusalReason(count){
  return `${countWord(count)} open questions would make ${2 ** count} combinations of answers. Answer one, or use the Tree view.`;
}

export function equivalenceSignature(items){
  return JSON.stringify(items.filter(item => !item.condition || item.condition.valid).map(item =>
    [item.identity, item.itemState, item.period, item.status]));
}

function assignmentRows(decisions, current, index = 0, assignment = nameMap(), out = []){
  if(index === decisions.length){ out.push(cloneNames(assignment)); return out; }
  const decision = decisions[index];
  const assumed = current.decisionByName[decision.key]?.assumption;
  const arms = assumed?.inForce ? [assumed.direction, assumed.direction === 'yes' ? 'no' : 'yes'] : ['yes', 'no'];
  for(const arm of arms){
    assignment[decision.key] = arm;
    assignmentRows(decisions, current, index + 1, assignment, out);
  }
  delete assignment[decision.key];
  return out;
}

/* What a plan header says about one question. A recorded answer is a fact; in a possible plan the
   other answers are suppositions ("If yes"), except where the supposition is the one an assumption
   already in force makes ("Assumed yes"), which is what the items that follow it are labelled. */
function answerLabel(state, current, key){
  const direction = state.effectiveAnswer;
  if(state.answer?.direction) return `Answer: ${direction}`;
  const assumed = current.decisionByName[key]?.assumption;
  if(assumed?.inForce && assumed.direction === direction)
    return `Assumed ${direction}`;
  return `If ${direction}`;
}

function labelsFor(decisions, projected, current){
  return decisions.map(decision => {
    const state = projected.decisionByName[decision.key];
    return state.availability === 'active' && state.effectiveAnswer
      ? `${displayName(decision)} — ${answerLabel(state, current, decision.key)}`
      : `${displayName(decision)} — Not open yet`;
  });
}

/* Enumeration decides which binary assignments exist. A plan header has a
   different job: explain every authored decision in that world, including
   settled questions and conditional questions the assignment never opened.
   Keep the two ledgers separate so adding context cannot change world count. */
export function contextualLabelsFor(decisions, projected, current){
  return decisions.map(decision => {
    const state = projected.decisionByName[decision.key];
    if(state?.availability !== 'active') return `${displayName(decision)} — Not open yet`;
    if(state.effectiveAnswer) return `${displayName(decision)} — ${answerLabel(state, current, decision.key)}`;
    return `${displayName(decision)} — Not open yet`;
  });
}

/* Header context is the matrix's dependency closure, not the whole document.
   Seed it from every item condition and the questions enumeration actually
   varies, then walk `when:` terms towards their hosts. Source-order filtering
   keeps labels deterministic while settled, unused questions stay out. */
export function contextualDecisionsFor(model, enumerable){
  const relevant = new Set(enumerable.map(decision => decision.key));
  const traversed = new Set();
  const visit = key => {
    if(traversed.has(key)) return;
    traversed.add(key);
    const decision = model.decisionByName[key];
    if(!decision) return;
    relevant.add(key);
    for(const term of decision.when?.terms || []) visit(term.key);
  };
  for(const decision of enumerable) visit(decision.key);
  for(const item of model.items)
    for(const term of item.condition?.terms || []) visit(term.key);
  return model.decisions.filter(decision => relevant.has(decision.key));
}

function sharesFor(current, worlds, stateByWorld){
  if(!worlds.length) return null;
  const eligible = current.items.filter(item => item.status !== 'done' &&
    stateByWorld.some(states => states.get(item.identity) === 'in-plan'));
  const denominator = eligible.length;
  if(!denominator) return null;
  /* every eligible item lands in exactly one part, by the state it has now: in every plan; following an
     assumption; set aside by one; or depending on an answer (including an item whose condition also
     waits on something else unknown) */
  let shared = 0, assumed = 0, setAside = 0;
  for(const item of eligible){
    const inEvery = stateByWorld.every(states => states.get(item.identity) === 'in-plan');
    if(inEvery){ shared++; continue; }
    if(item.itemState === 'limbo') assumed++;
    else if(item.itemState === 'set-aside') setAside++;
  }
  const dependent = denominator - shared - assumed - setAside;
  const sharedShare = shared / denominator;
  const assumedShare = assumed / denominator;
  const setAsideShare = setAside / denominator;
  return {denominator, shared, assumed, setAside, dependent, sharedShare, assumedShare, setAsideShare,
    dependentShare:1 - sharedShare - assumedShare - setAsideShare};
}

function withoutAnswer(model, key){
  const source = model.decisionByName[key];
  if(!source?.answer?.direction) return model;
  const replacement = {...source, answer:null};
  return {...model,
    decisions:model.decisions.map(decision => decision.key === key ? replacement : decision),
    decisionByName:{...model.decisionByName, [key]:replacement}};
}

function withReach(model, today, current){
  const reaches = new Map();
  for(const decision of model.decisions){
    const comparisonModel = withoutAnswer(model, decision.key);
    const yes = projectItemStates(comparisonModel, today, {[decision.key]:'yes'});
    const no = projectItemStates(comparisonModel, today, {[decision.key]:'no'});
    let reach = 0;
    for(let index = 0; index < yes.length; index++){
      if(yes[index] !== no[index]) reach++;
    }
    reaches.set(decision.key, reach);
  }
  const decisions = current.decisions.map(decision => ({...decision, reach:reaches.get(decision.key) || 0}));
  const decisionByName = nameMap(decisions.map(decision => [decision.key, decision]));
  return {...current, decisions, decisionByName,
    reachDenominator:current.items.filter(item => item.status !== 'done').length};
}

function calculate(model, today){
  const current = withReach(model, today, evaluate(model, today));
  const reachability = enumerableDecisions(model, today, current);
  const enumerable = reachability.decisions;
  if(reachability.refusedCount){
    const enumerableCount = reachability.refusedCount;
    const reason = refusalReason(enumerableCount);
    const warning = {phase:'project', code:'possible-plan-refusal', line:null,
      subject:'worlds', message:reason};
    return {...current, warnings:[...current.warnings, warning], worlds:{refused:true, reason, enumerableCount},
      shares:null, matrix:[]};
  }
  const enumerableCount = enumerable.length;
  const contextualDecisions = contextualDecisionsFor(model, enumerable);

  const assignments = assignmentRows(enumerable, current);
  const merged = new Map();
  for(const answers of assignments){
    const projected = evaluate(model, today, answers);
    const signature = equivalenceSignature(projected.items);
    const labels = labelsFor(enumerable, projected, current);
    const contextLabels = contextualLabelsFor(contextualDecisions, projected, current);
    if(merged.has(signature)){
      const entry = merged.get(signature);
      entry.covers++;
      entry.assignments.push({answers:cloneNames(answers), labels, contextLabels});
    } else {
      merged.set(signature, {signature, covers:1, assignments:[{answers:cloneNames(answers), labels, contextLabels}],
        labels, items:projected.items, decisions:projected.decisions});
    }
  }
  const plans = [...merged.values()];
  /* Matrix/share aggregation asks for the same item state many times. Index
     each merged plan once instead of repeatedly scanning all of its items. */
  const stateByPlan = plans.map(plan => new Map(plan.items.map(item => [item.identity, item.itemState])));
  const matrix = current.items.map(item => ({identity:item.identity, period:item.period, status:item.status,
    states:stateByPlan.map(states => states.get(item.identity))}));
  const shares = sharesFor(current, plans, stateByPlan);
  return {...current, worlds:{refused:false, enumerableCount, possibleCount:assignments.length, plans}, shares, matrix};
}

export function enumeratePlans(model, today){
  let byToday = CACHE.get(model);
  if(!byToday){ byToday = new Map(); CACHE.set(model, byToday); }
  const key = model.today || today || '';
  if(!byToday.has(key)) byToday.set(key, calculate(model, today));
  return byToday.get(key);
}

export const projectPlans = enumeratePlans;
export const plans = enumeratePlans;
