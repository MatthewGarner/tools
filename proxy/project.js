/* /proxy authored model → causal-guardrail projection. Pure; no DOM.
   Routes intentionally omit the proxy: it is a measurement, not a causal step. */

import {firstFigure} from '../assets/verdict-core.js';

const PATTERN_FIELDS = ['proxyReading', 'outcomeReading', 'population',
  'horizon', 'comparator', 'source'];
const CAUSAL_LIMIT = 'The mechanism is a hypothesis. It does not prove a causal effect.';

const nonAuthoritative = (line, limit = CAUSAL_LIMIT) => ({authoritative: false, line, limit});

/* An author-stated verdict is an annotation beside the computed review state,
   never its replacement. Blank/off deliberately suppress only this line. */
function authoredVerdict(raw){
  if(raw == null) return null;
  const line = String(raw).trim();
  if(!line || line.toLowerCase() === 'off') return null;
  return {line, fig:firstFigure(line)};
}

function patternProjection(pattern){
  if(!pattern) return null;
  return {
    proxyReading: pattern.proxyReading,
    outcomeReading: pattern.outcomeReading,
    outcome: pattern.outcomeRef?.name || pattern.outcome,
    outcomeKind: pattern.outcomeRef?.kind || null,
    outcomeExplicit: Boolean(pattern.outcomeRef?.explicit),
    population: pattern.population,
    horizon: pattern.horizon,
    comparator: pattern.comparator,
    source: pattern.source,
    complete: PATTERN_FIELDS.every(field => Boolean(pattern[field])) && Boolean(pattern.outcomeRef),
    caveat: 'A reported pattern does not establish causality.',
  };
}

function theoryProjection(model, theory, pattern){
  const missing = [];
  if(!theory.mechanism) missing.push('mechanism');
  if(!theory.harmedOutcome || !theory.harmedOutcomeRef) missing.push('harmed outcome');
  if(!theory.guardrail) missing.push('guardrail');
  if(!theory.weakenWith) missing.push('weakening condition');
  if(!theory.basis) missing.push('basis');
  const status = missing.length ? 'needs completion' : 'ready';
  const reportedPatternApplies = Boolean(pattern?.complete && theory.harmedOutcomeRef &&
    pattern.outcomeKind === theory.harmedOutcomeRef.kind &&
    pattern.outcome.toLowerCase() === theory.harmedOutcomeRef.name.toLowerCase());
  let registerLabel = 'needs completion';
  if(!theory.mechanism) registerLabel = 'needs mechanism';
  else if(!theory.guardrail) registerLabel = 'missing guardrail';
  else if(status === 'ready' && theory.basis === 'speculative-concern') registerLabel = 'speculative';
  else if(status === 'ready' && reportedPatternApplies) registerLabel = 'reported pattern';
  else if(status === 'ready') registerLabel = 'reasoned';

  return {
    id: theory.id,
    status,
    registerLabel,
    basis: theory.basis,
    support: theory.support,
    guardrail: theory.guardrail,
    weakenWith: theory.weakenWith,
    reportedPatternApplies,
    missing,
    route: {
      action: model.action,
      mechanism: theory.mechanism,
      harmedOutcome: theory.harmedOutcomeRef?.name || theory.harmedOutcome,
      harmedOutcomeKind: theory.harmedOutcomeRef?.kind || null,
    },
  };
}

/* The ONE verdict a hunt has. It is computed from the whole hunt, so the page,
   the live drawing and every full-hunt export say the same words whatever theory is
   selected; selecting a theory changes only its receipt. The author's own verdict is a
   separate annotation beside it (authoredVerdict), never a replacement. Author text is
   quoted, never spliced into the grammar of the sentence. */
const quote = text => `\u201c${text}\u201d`;
const listOf = items => items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' and ' + items.at(-1);
const SYNTAX_WORDS = {'harmed outcome': 'harmed-outcome', 'weakening condition': 'weaken-with'};

function huntVerdict(model, failureTheories){
  const missingCore = [];
  if(!model?.outcome) missingCore.push('outcome');
  if(!model?.proxy) missingCore.push('proxy');
  if(!model?.action) missingCore.push('action');
  if(!model?.mode) missingCore.push('mode (optimise or monitor)');
  if(!model?.intendedTheory?.mechanism) missingCore.push('intended-theory mechanism');
  if(model?.rejected)
    return nonAuthoritative('This source was too long to read, so nothing was reviewed. Split the hunt into smaller parts.');
  if(missingCore.length)
    return nonAuthoritative(`Add the missing ${missingCore.length === 1 ? 'field' : 'fields'} before reviewing the proxy: ${listOf(missingCore)}.`);
  if(!failureTheories.length)
    return nonAuthoritative('The review is incomplete. No failure theory is stated yet.');
  if(model.mode === 'monitor' && !model.optimisationPressure)
    return nonAuthoritative('Name the optimisation pressure this guardrail constrains.');
  if(model.tradeOff && !model.decisionRule)
    return nonAuthoritative('The trade-off is not decided. Add a decision-rule before you treat either protected outcome as the guardrail.');
  const incomplete = failureTheories.filter(theory => theory.status !== 'ready');
  if(incomplete.length)
    return nonAuthoritative('Complete the failure theories before you treat the review as a guardrail: ' +
      incomplete.map(theory => `${quote(theory.id)} is missing ${listOf(theory.missing.map(word => SYNTAX_WORDS[word] || word))}`).join('; ') + '.');
  const speculative = failureTheories.filter(theory => theory.basis === 'speculative-concern');
  if(speculative.length)
    return nonAuthoritative(`Stress-test ${listOf(speculative.map(theory => quote(theory.id)))} before you make ${quote(model.proxy)} a target: ` +
      `${speculative.length === 1 ? 'it is a speculative concern' : 'they are speculative concerns'}.`);
  const guardrails = [...new Set(failureTheories.map(theory => theory.guardrail))].map(quote);
  const carry = `Carry ${listOf(guardrails)} as the paired ${guardrails.length === 1 ? 'measure' : 'measures'}.`;
  return {authoritative: true,
    line: model.mode === 'monitor'
      ? `Monitor ${quote(model.proxy)} against ${quote(model.optimisationPressure)}. ${carry}`
      : `Do not optimise ${quote(model.proxy)} alone. ${carry}`,
    limit: CAUSAL_LIMIT};
}

/* Bookkeeping, kept out of the headline: it travels as small print. */
function bookkeeping(failureTheories){
  if(!failureTheories.length) return 'No failure theory is stated.';
  const incomplete = failureTheories.filter(theory => theory.status !== 'ready').length, ready = failureTheories.length - incomplete;
  const plural = n => n === 1 ? 'theory is' : 'theories are';
  return incomplete
    ? `${ready} of ${failureTheories.length} failure ${plural(failureTheories.length)} fully stated; ${incomplete} ${incomplete === 1 ? 'is' : 'are'} incomplete.`
    : `${failureTheories.length} failure ${plural(failureTheories.length)} fully stated; 0 are incomplete.`;
}

export function project(model, selectedTheoryId = null){
  const pattern = patternProjection(model?.reportedPattern || null);
  const failureTheories = (model?.failureTheories || []).map(theory =>
    theoryProjection(model, theory, pattern));
  const selected = failureTheories.find(theory => theory.id === selectedTheoryId)
    || failureTheories[0] || null;
  const coreComplete = Boolean(model?.outcome && model?.proxy && model?.action &&
    model?.intendedTheory?.mechanism && model?.mode);

  let status;
  if(!coreComplete || model?.rejected) status = 'needs completion';
  else if(!failureTheories.length) status = 'no failure theory yet';
  else if(model.mode === 'monitor' && !model.optimisationPressure) status = 'needs completion';
  else if(model.tradeOff && !model.decisionRule) status = 'trade-off not decided';
  else if(failureTheories.every(theory => theory.status === 'ready')) status = 'ready';
  else status = 'needs completion';

  const projection = {
    ...(model?.type ? {type:model.type} : {}),
    title: model?.title || '',
    date: model?.date || '',
    palette: model?.palette || '',
    accent: model?.accent || null,
    paper: model?.paper || null,
    ink: model?.ink || null,
    status,
    selectedTheoryId: selected?.id || null,
    target: {
      outcome: model?.outcome || '',
      action: model?.action || '',
      mode: model?.mode || null,
      optimisationPressure: model?.optimisationPressure || '',
    },
    measurement: {proxy: model?.proxy || '', role: model?.mode === 'monitor' ? 'guardrail' : 'target'},
    intendedRoute: {
      action: model?.action || '',
      mechanism: model?.intendedTheory?.mechanism || '',
      outcome: model?.outcome || '',
    },
    protectedOutcomes: (model?.protectedOutcomes || []).map(item => item.name),
    failureTheories,
    reportedPattern: pattern,
    tradeOff: model?.tradeOff ? {description: model.tradeOff, decisionRule: model.decisionRule || ''} : null,
    selectedReceipt: selected ? {
      id: selected.id,
      basis: selected.basis,
      failureTheory: selected.route.mechanism,
      harmedOutcome: selected.route.harmedOutcome,
      guardrail: selected.guardrail,
      support: selected.support,
      weakenWith: selected.weakenWith,
      causalLimitation: CAUSAL_LIMIT,
      reportedPattern: selected.reportedPatternApplies ? pattern : null,
    } : null,
  };
  projection.verdict = huntVerdict(model, failureTheories);
  projection.bookkeeping = bookkeeping(failureTheories);
  projection.authoredVerdict = authoredVerdict(model?.verdict);
  return projection;
}
