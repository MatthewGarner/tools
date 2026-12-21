import {figureType} from '../assets/typography.js';
/* /proxy DSL → authored model. Pure; no DOM and no inference.
   Measurements live only on the hunt/report pattern. Theory blocks contain
   authored mechanisms and outcomes, never the proxy or its readings. */

import {SCHEME_NAMES as PALETTE_NAMES} from '../assets/palette-names.js';

export const MODES = ['optimise', 'monitor'];
export const BASES = ['reasoned-mechanism', 'speculative-concern'];
export const MAX_FAILURE_THEORIES = 3;
export const MAX_PROTECTED_OUTCOMES = 20;
export const MAX_FIELD_CHARS = 1000;
export const MAX_SOURCE_CHARS = 200_000;

const TOP_FIELDS = new Map([
  ['title', 'title'],
  ['date', 'date'],
  ['outcome', 'outcome'],
  ['proxy', 'proxy'],
  ['action', 'action'],
  ['mode', 'mode'],
  ['optimisation-pressure', 'optimisationPressure'],
  ['optimization-pressure', 'optimisationPressure'],
  ['trade-off', 'tradeOff'],
  ['decision-rule', 'decisionRule'],
  ['verdict', 'verdict'],
  ['palette', 'palette'],
  ['accent', 'accent'],
  ['paper', 'paper'],
  ['ink', 'ink'],
]);

const THEORY_FIELDS = new Map([
  ['mechanism', 'mechanism'],
  ['harmed-outcome', 'harmedOutcome'],
  ['guardrail', 'guardrail'],
  ['basis', 'basis'],
  ['support', 'support'],
  ['weaken-with', 'weakenWith'],
]);

const PATTERN_FIELDS = new Map([
  ['proxy-reading', 'proxyReading'],
  ['outcome-reading', 'outcomeReading'],
  /* Read old shared links without silently endorsing their wording. New source
     and the authored model use the outcome-neutral field above. */
  ['protected-outcome-reading', 'outcomeReading'],
  /* `outcome:` can point at the desired outcome or any declared protected
     outcome. `protected-outcome:` remains readable source shorthand, but maps
     to the same target rather than making a second kind of reading. */
  ['outcome', 'outcome'],
  ['protected-outcome', 'outcome'],
  ['population', 'population'],
  ['horizon', 'horizon'],
  ['comparator', 'comparator'],
  ['source', 'source'],
]);

/* Natural words for a basis, read as the one they mean. */
const BASIS_WORDS = Object.fromEntries([
  ...['speculative', 'speculation', 'concern', 'hunch', 'guess', 'gut-feel'].map(word => [word, 'speculative-concern']),
  ...['reasoned', 'reasoning', 'mechanism', 'reasoned-argument'].map(word => [word, 'reasoned-mechanism']),
]);
const canonical = value => String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
/* Outcome names are matched loosely: case, extra spaces and punctuation round the name never
   decide whether two lines name the same outcome ("Revenue." and "revenue" are one). */
const loose = value => canonical(value).replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
/* Keys and block names: any case; spaces, hyphens or underscores between words are one. */
const normKey = raw => String(raw).trim().toLowerCase().replace(/[\s_-]+/g, '-');
const listOf = names => names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' or ' + names.at(-1);
const quoted = names => names.map(name => `\u201c${name}\u201d`).join(', ');
const displayKey = key => key.replace(/[A-Z]/g, c => '-' + c.toLowerCase());
const stripComment = value => value.replace(/\s+\/\/.*$/, '').trim();

function emptyModel(){
  return {
    title: '', date: '', outcome: '', proxy: '', action: '', mode: 'optimise',
    optimisationPressure: '', tradeOff: '', decisionRule: '', verdict: null,
    palette: '', accent: null, paper: null, ink: null,
    intendedTheory: null, protectedOutcomes: [], failureTheories: [],
    reportedPattern: null, warnings: [], srcLines: {}, rejected: false,
  };
}

function blankIntended(srcLine){
  return {mechanism: '', srcLine, srcLines: {}};
}

function blankTheory(id, srcLine){
  return {id, mechanism: '', harmedOutcome: '', guardrail: '', basis: null,
    support: '', weakenWith: '', srcLine, srcLines: {}, harmedOutcomeRef: null};
}

function blankPattern(srcLine){
  return {proxyReading: '', outcomeReading: '', outcome: '', population: '',
    horizon: '', comparator: '', source: '', srcLine, srcLines: {}, outcomeRef: null};
}

function isIsoDate(value){
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if(!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

export function parse(input){
  const model = emptyModel();
  const text = String(input ?? '');
  if(text.length > MAX_SOURCE_CHARS){
    model.rejected = true;
    model.warnings.push(`source exceeds ${MAX_SOURCE_CHARS.toLocaleString('en')} characters. The hunt is rejected. Split the review into smaller parts.`);
    return model;
  }

  Object.assign(model,figureType(text));
  const lines = text.split(/\r?\n/);
  const warn = (ln, message) => model.warnings.push(`line ${ln + 1}: ${message}`);
  /* The same fault on many lines is one warning: three or more are summarised with their range. */
  const repeated = new Map();
  let significant = 0;   // non-blank, non-comment lines seen so far: a run is consecutive in this count
  const repeat = (kind, ln, single, many, name = '') => {
    if(!repeated.has(kind)) repeated.set(kind, {lines: [], names: [], single, many});
    const entry = repeated.get(kind);
    entry.lines.push(ln);
    (entry.marks ??= []).push(significant);
    if(name && !entry.names.includes(name)) entry.names.push(name);
  };
  const seenTop = new Set();
  const theoryIds = new Set();
  const protectedNames = new Set();
  let current = null; // {kind, node?, ignored?}

  const readValue = (rawValue, key, ln) => {
    const value = stripComment(rawValue);
    if(value.length > MAX_FIELD_CHARS){
      warn(ln, `${key} exceeds ${MAX_FIELD_CHARS} characters. The value is ignored.`);
      return null;
    }
    return value;
  };

  const setTop = (sourceKey, targetKey, rawValue, ln) => {
    /* Verdict follows the shared authored-verdict convention: the last line
       wins, so the menu-first editor can safely rewrite its effective line.
       Other top-level fields deliberately remain first-wins. */
    if(seenTop.has(targetKey) && targetKey !== 'verdict'){
      warn(ln, `${sourceKey} is already declared. The second value is ignored.`);
      return;
    }
    if(seenTop.has(targetKey)) warn(ln, `${sourceKey} is already declared. The later value is used.`);
    seenTop.add(targetKey);
    const value = readValue(rawValue, sourceKey, ln);
    model.srcLines[targetKey] = ln;
    if(value == null){ model[targetKey] = targetKey === 'mode' ? null : ''; return; }
    if(targetKey === 'mode'){
      const mode = normKey(value).replace(/^optimi[sz]e$/, 'optimise');
      if(!MODES.includes(mode)){
        model.mode = null;
        warn(ln, `unknown mode "${value}". Use ${MODES.join(' or ')}.`);
      } else model.mode = mode;
      return;
    }
    if(targetKey === 'palette'){
      const palette = value.toLowerCase();
      if(PALETTE_NAMES.includes(palette)) model.palette = palette;
      else warn(ln, `unknown palette "${value}". Options: ${PALETTE_NAMES.join(', ')}.`);
      return;
    }
    if(targetKey === 'accent' || targetKey === 'paper' || targetKey === 'ink'){
      if(/^#[0-9a-f]{6}$/i.test(value)) model[targetKey] = value;
      else warn(ln, targetKey + ' needs a 6-digit hex colour, such as ' + {accent: '#C05621', paper: '#FAF8F2', ink: '#1D1A22'}[targetKey]);
      return;
    }
    if(targetKey === 'date' && value && !isIsoDate(value))
      warn(ln, `date "${value}" is not valid. Use YYYY-MM-DD.`);
    model[targetKey] = value;
  };

  const setChild = (node, targetKey, sourceKey, rawValue, ln, kind) => {
    if(Object.hasOwn(node.srcLines, targetKey)){
      warn(ln, `${sourceKey} is already declared in this ${kind}. The second value is ignored.`);
      return;
    }
    node.srcLines[targetKey] = ln;
    const value = readValue(rawValue, sourceKey, ln);
    if(value == null){ node[targetKey] = targetKey === 'basis' ? null : ''; return; }
    if(targetKey === 'basis'){
      const basis = BASIS_WORDS[normKey(value)] || normKey(value);
      if(!BASES.includes(basis)){
        node.basis = null;
        warn(ln, `unknown basis "${value}". Use ${BASES.join(' or ')}.`);
      } else node.basis = basis;
      return;
    }
    node[targetKey] = value;
  };

  for(let ln = 0; ln < lines.length; ln++){
    const withTabs = lines[ln];
    const raw = withTabs.replace(/\t/g, '  ');
    const line = raw.trim();
    if(!line || line.startsWith('//')) continue;
    significant++;
    const indent = raw.match(/^ */)[0].length;

    if(indent === 0){
      current = null;

      if(/^intended[\s_-]*theory\s*:\s*$/i.test(line)){
        if(model.intendedTheory){
          warn(ln, 'second intended-theory block ignored. Keep one intended mechanism.');
          current = {kind: 'intended', ignored: true};
        } else {
          model.intendedTheory = blankIntended(ln);
          current = {kind: 'intended', node: model.intendedTheory};
        }
        continue;
      }

      if(/^protects\s*:\s*$/i.test(line)){
        current = {kind: 'protects'};
        continue;
      }

      const failure = /^failure[\s_-]*theory(?:\s+([^:]*?))?\s*:\s*$/i.exec(line);
      if(failure){
        const id = (failure[1] || '').trim();
        if(!id){
          warn(ln, 'failure-theory needs an id, such as "failure-theory low-intent:". The block is ignored.');
          current = {kind: 'failure', ignored: true};
        } else if(id.length > 120){
          warn(ln, 'failure-theory id exceeds 120 characters. The block is ignored.');
          current = {kind: 'failure', ignored: true};
        } else if(theoryIds.has(canonical(id))){
          warn(ln, `failure theory "${id}" is already declared. The duplicate block is ignored.`);
          current = {kind: 'failure', ignored: true};
        } else if(model.failureTheories.length >= MAX_FAILURE_THEORIES){
          warn(ln, `a hunt keeps at most ${MAX_FAILURE_THEORIES} failure theories. "${id}" is ignored.`);
          current = {kind: 'failure', ignored: true};
        } else {
          const theory = blankTheory(id, ln);
          model.failureTheories.push(theory);
          theoryIds.add(canonical(id));
          current = {kind: 'failure', node: theory};
        }
        continue;
      }

      if(/^reported[\s_-]*pattern\s*:\s*$/i.test(line)){
        if(model.reportedPattern){
          warn(ln, 'second reported-pattern block ignored. Keep one reported reading context.');
          current = {kind: 'pattern', ignored: true};
        } else {
          model.reportedPattern = blankPattern(ln);
          current = {kind: 'pattern', node: model.reportedPattern};
        }
        continue;
      }

      const top = /^([a-z][\w -]*?)\s*:\s*(.*)$/i.exec(line);
      if(top){
        const sourceKey = normKey(top[1]);
        const targetKey = TOP_FIELDS.get(sourceKey);
        const accepted = `${[...TOP_FIELDS.keys()].filter(key => key !== 'optimization-pressure').join(', ')}, plus the blocks intended-theory, protects, failure-theory and reported-pattern`;
        if(!targetKey) repeat('unknown-key', ln,
          n => `line ${n + 1}: unknown top-level key "${top[1].trim()}". The line is ignored. Keys: ${accepted}.`,
          (first, last, count, names) => `lines ${first + 1}-${last + 1}: ${count} lines start with keys this tool does not read (${names.slice(0, 6).join(', ')}${names.length > 6 ? ', \u2026' : ''}). Those lines are ignored. Keys: ${accepted}.`,
          top[1].trim());
        else setTop(sourceKey, targetKey, top[2], ln);
      } else warn(ln, `cannot read top-level line "${line.slice(0, 60)}". The line is ignored.`);
      continue;
    }

    if(indent < 2){
      warn(ln, 'indent lines inside a block by 2 or more spaces (or a tab). The line is ignored.');
      continue;
    }
    if(!current){
      repeat('no-block', ln, n => `line ${n + 1}: indented field has no block above it. The line is ignored.`,
        (first, last, count) => `lines ${first + 1}-${last + 1}: ${count} indented lines have no block above them. They are ignored.`);
      continue;
    }
    if(current.ignored) continue;

    if(current.kind === 'protects'){
      const item = /^[-*\u2022]\s*(.+)$/.exec(line);
      if(!item){
        repeat('protects-shape', ln, n => `line ${n + 1}: a protected outcome needs the form "- Outcome name" (a - or * bullet). The line is ignored.`,
          (first, last, count) => `lines ${first + 1}-${last + 1}: ${count} lines under protects: are not "- Outcome name" bullets (- or *). Those lines are ignored.`);
        continue;
      }
      const name = readValue(item[1], 'protected outcome', ln);
      if(name == null || !name){ warn(ln, 'protected outcome is empty. The line is ignored.'); continue; }
      const key = loose(name);
      if(protectedNames.has(key)){
        repeat('protects-duplicate', ln, n => `line ${n + 1}: protected outcome is already declared. The duplicate is ignored.`,
          (first, last, count) => `lines ${first + 1}-${last + 1}: ${count} protected outcomes repeat one already declared. The duplicates are ignored.`);
      } else if(model.protectedOutcomes.length >= MAX_PROTECTED_OUTCOMES){
        repeat('protects-limit', ln, n => `line ${n + 1}: a hunt keeps at most ${MAX_PROTECTED_OUTCOMES} protected outcomes. The extra item is ignored.`,
          (first, last, count) => `lines ${first + 1}-${last + 1}: a hunt keeps at most ${MAX_PROTECTED_OUTCOMES} protected outcomes. The extra ${count} items are ignored.`);
      } else {
        protectedNames.add(key);
        model.protectedOutcomes.push({name, srcLine: ln});
      }
      continue;
    }

    const child = /^([a-z][\w -]*?)\s*:\s*(.*)$/i.exec(line);
    if(!child){ warn(ln, `cannot read ${current.kind} field "${line.slice(0, 60)}". The line is ignored.`); continue; }
    const sourceKey = normKey(child[1]);
    if(current.kind === 'intended'){
      if(sourceKey !== 'mechanism') warn(ln, `unknown intended-theory field "${child[1].trim()}". The line is ignored. The only field is mechanism.`);
      else setChild(current.node, 'mechanism', sourceKey, child[2], ln, 'intended-theory');
    } else if(current.kind === 'failure'){
      const targetKey = THEORY_FIELDS.get(sourceKey);
      if(!targetKey) warn(ln, `unknown failure-theory field "${child[1].trim()}". The line is ignored. Fields: ${[...THEORY_FIELDS.keys()].join(', ')}.`);
      else setChild(current.node, targetKey, sourceKey, child[2], ln, 'failure-theory');
    } else if(current.kind === 'pattern'){
      const targetKey = PATTERN_FIELDS.get(sourceKey);
      if(!targetKey) warn(ln, `unknown reported-pattern field "${child[1].trim()}". The line is ignored. Fields: ${[...PATTERN_FIELDS.keys()].filter(key => !key.startsWith('protected-')).join(', ')}.`);
      else {
        if(sourceKey === 'protected-outcome-reading')
          warn(ln, 'protected-outcome-reading is old syntax. Use outcome-reading.');
        setChild(current.node, targetKey, sourceKey, child[2], ln, 'reported-pattern');
      }
    }
  }

  const desiredKey = loose(model.outcome);
  const protectedByKey = new Map(model.protectedOutcomes.map(item => [loose(item.name), item.name]));
  const knownOutcomes = () => quoted([model.outcome, ...model.protectedOutcomes.map(item => item.name)].filter(Boolean));
  for(const theory of model.failureTheories){
    const refKey = loose(theory.harmedOutcome);
    if(refKey && desiredKey && refKey === desiredKey)
      theory.harmedOutcomeRef = {kind: 'desired', name: model.outcome};
    else if(refKey && protectedByKey.has(refKey))
      theory.harmedOutcomeRef = {kind: 'protected', name: protectedByKey.get(refKey)};
    else if(refKey){
      const line = theory.srcLines.harmedOutcome ?? theory.srcLine;
      warn(line, `harmed-outcome "${theory.harmedOutcome}" matches no outcome in this hunt (case and punctuation are ignored). Use ${knownOutcomes() ? 'one of ' + knownOutcomes() : 'the text of outcome: or of a line under protects:'}.`);
    }

    for(const key of ['mechanism', 'harmedOutcome', 'guardrail', 'basis', 'weakenWith']){
      if(!theory[key])
        warn(theory.srcLine, `failure theory "${theory.id}" is missing ${displayKey(key)}`);
    }
  }

  if(model.reportedPattern){
    for(const [sourceKey, targetKey] of [
      ['proxy-reading', 'proxyReading'], ['outcome-reading', 'outcomeReading'],
      ['population', 'population'], ['horizon', 'horizon'],
      ['comparator', 'comparator'], ['source', 'source'],
    ]){
      if(!model.reportedPattern[targetKey])
        warn(model.reportedPattern.srcLine, `reported-pattern is missing ${sourceKey}`);
    }
    const stated = loose(model.reportedPattern.outcome);
    if(stated){
      if(desiredKey && stated === desiredKey){
        model.reportedPattern.outcomeRef = {kind: 'desired', name: model.outcome, explicit: true};
      } else if(protectedByKey.has(stated)){
        model.reportedPattern.outcomeRef = {kind: 'protected', name: protectedByKey.get(stated), explicit: true};
      } else {
        const line = model.reportedPattern.srcLines.outcome ?? model.reportedPattern.srcLine;
        warn(line, `reported-pattern outcome "${model.reportedPattern.outcome}" matches no outcome in this hunt (case and punctuation are ignored). Use ${knownOutcomes() ? 'one of ' + knownOutcomes() : 'the text of outcome: or of a line under protects:'}.`);
      }
    } else if((model.outcome ? 1 : 0) + model.protectedOutcomes.length === 1){
      const only = model.outcome
        ? {kind: 'desired', name: model.outcome, explicit: false}
        : {kind: 'protected', name: model.protectedOutcomes[0].name, explicit: false};
      model.reportedPattern.outcomeRef = only;
    } else if((model.outcome ? 1 : 0) + model.protectedOutcomes.length > 1){
      warn(model.reportedPattern.srcLine,
        'reported-pattern must name its outcome when the hunt declares more than one desired or protected outcome');
    } else {
      warn(model.reportedPattern.srcLine,
        'reported-pattern has an outcome-reading but the hunt declares no desired or protected outcome');
    }
  }
  for(const {lines: all, marks, names, single, many} of repeated.values()){
    if(names.length){   // named kinds are summarised across the document
      if(all.length >= 3) model.warnings.push(many(all[0], all.at(-1), all.length, names));
      else for(const n of all) model.warnings.push(single(n));
      continue;
    }
    for(let i = 0; i < all.length;){   // otherwise a run is lines that follow one another
      let j = i;
      while(j + 1 < all.length && marks[j + 1] === marks[j] + 1) j++;
      const at = all.slice(i, j + 1);
      if(at.length >= 3) model.warnings.push(many(at[0], at.at(-1), at.length, names));
      else for(const n of at) model.warnings.push(single(n));
      i = j + 1;
    }
  }
  if(model.mode === 'monitor' && !model.optimisationPressure)
    model.warnings.push('monitor mode needs optimisation-pressure. Name the pressure that this guardrail constrains.');
  if(model.tradeOff && !model.decisionRule)
    model.warnings.push('trade-off has no decision-rule. The trade-off is not decided.');

  return model;
}

export {loose as outcomeKey};
