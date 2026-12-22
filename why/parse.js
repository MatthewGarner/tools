import {readVerdict} from '../assets/verdict-core.js';
import {figureType} from '../assets/typography.js';
/* /why DSL → model. No DOM. Spec §1. */
import {SCHEME_NAMES as PALETTE_NAMES} from '../assets/palette-names.js';
import {straySetting} from '../assets/other-settings.js';

/* Canonical status vocabularies — the single source. edit-targets.js re-exports
   these (ASSUMPTION_STATUSES as ASSUMPTION_CYCLE, the cycle order = the list). */
export const SOLUTION_STATUSES = ['candidate', 'testing', 'delivering', 'shipped', 'parked'];
export const ASSUMPTION_STATUSES = ['untested', 'testing', 'holds', 'broken'];

/* Natural words an author reaches for, read as the canonical solution status.
   Solution lines only: an assumption keeps its own four words. The source keeps
   what was typed until a menu rewrites it; the model always carries the canonical word. */
const STATUS_ALIASES = {
  delivering: ['building', 'in progress', 'wip', 'doing', 'started'],
  candidate: ['idea', 'proposed', 'backlog', 'todo', 'to do', 'planned'],
  shipped: ['live', 'done', 'released', 'launched', 'complete', 'completed'],
  testing: ['experiment', 'trial', 'pilot', 'test'],
  parked: ['paused', 'on hold', 'shelved', 'dropped'],
};
const ALIAS_TO_STATUS = new Map(Object.entries(STATUS_ALIASES).flatMap(([status, words]) => words.map(w => [w, status])));
/* case, hyphens and runs of spaces do not matter: "In-Progress" is "in progress" */
const solutionStatus = tag => {
  const t = tag.toLowerCase().replace(/[-_\s]+/g, ' ').trim();
  return SOLUTION_STATUSES.includes(t) ? t : (ALIAS_TO_STATUS.get(t) || null);
};

/* Which bracket on a line is its status tag. A bracket is label text unless it is picked:
   1. the first bracket holding a status the line's kind knows (solution words and aliases; the four
      assumption words on a "?" line), wherever it sits;
   2. else a bracket that ends the line (unknown, so the caller warns);
   3. any other bracket stays in the label as typed. An outcome line takes only rule 1.
   Pure, shared with edit-targets and the editor so all three agree on the bracket. */
export function findStatusTag(line){
  const t = line.trim(), isAssumption = t.startsWith('?');
  const found = [...line.matchAll(/\[([^\]]+)\]/g)]
    .map(m => ({index: m.index, end: m.index + m[0].length, raw: m[1].trim()})).filter(f => f.raw);
  const known = w => isAssumption ? ASSUMPTION_STATUSES.includes(w) : !!solutionStatus(w);
  const hit = found.find(f => known(f.raw.toLowerCase()));
  if(hit) return {...hit, known: true};
  const last = found.at(-1);
  return last && !/^outcome\s*:/i.test(t) && !line.slice(last.end).trim() ? {...last, known: false} : null;
}

/* A leading "Opportunity:" / "Solution:" / "Assumption:" is not grammar. It is dropped
   from the label only when it names the kind the line already has: "Solution: x" with no
   status tag is an opportunity, and keeping its prefix visible is what shows that. */
const KIND_LABEL = {opportunity: /^opportunity\s*:\s*/i, solution: /^solution\s*:\s*/i, assumption: /^assumption\s*:\s*/i};

export function parse(text){
  const model = {...figureType(text), title: '', palette: '', accent: null, paper: null, ink: null, outcomes: [], warnings: []};
  const lines = text.split(/\r?\n/);
  const stack = [];   // {node, level}
  const seen = new Map();   // parent node (null for outcomes) -> folded label -> first line

  for(let ln = 0; ln < lines.length; ln++){
    const raw = lines[ln].replace(/\t/g, '  ');
    const line = raw.trim();
    if(!line || line.startsWith('//')) continue;
    const warn = msg => model.warnings.push('line ' + (ln+1) + ': ' + msg);

    const config = line.match(/^(title|palette|accent|paper|ink|verdict)\s*:\s*(.*)$/i);
    if(config && stack.length === 0 && model.outcomes.length === 0){
      const key = config[1].toLowerCase(), val = config[2].trim();
      if(key === 'title') model.title = val;
      else if(key === 'verdict') readVerdict(model, val.replace(/(^|\s)\/\/.*$/, '').trim());
      else if(key === 'palette'){
        const p = val.toLowerCase();
        if(PALETTE_NAMES.includes(p)) model.palette = p;
        else warn('unknown palette "' + val + '". Options: ' + PALETTE_NAMES.join(', '));
      }
      else if(key === 'accent' || key === 'paper' || key === 'ink'){
        if(/^#[0-9a-fA-F]{6}$/.test(val)) model[key] = val;
        else warn(key + ' needs a 6-digit hex value, for example ' + {accent: '#C05621', paper: '#FAF8F2', ink: '#1D1A22'}[key]);
      }
      continue;
    }

    const stray = !model.outcomes.length && straySetting(lines, ln);
    if(stray){ warn(stray); continue; }

    const spaces = raw.match(/^ */)[0].length;
    if(spaces % 2 !== 0) warn('indent of ' + spaces + ' spaces. Use multiples of 2.');
    const level = Math.round(spaces / 2);

    /* status tag anywhere in the line */
    const found = findStatusTag(line);
    const tag = found ? found.raw.toLowerCase() : null, rawTag = found ? found.raw : '', tagIsLast = !!found && !found.known;
    let body = found ? (line.slice(0, found.index) + line.slice(found.end)).trim() : line;

    const isAssumption = body.startsWith('?');
    if(isAssumption) body = body.slice(1).trim();
    const outcomeM = body.match(/^outcome\s*:\s*(.*)$/i);

    let kind, status = null, label = body;
    if(isAssumption){
      kind = 'assumption';
      status = tag && ASSUMPTION_STATUSES.includes(tag) ? tag : 'untested';
      if(tag && !ASSUMPTION_STATUSES.includes(tag)) warn('unknown assumption status [' + tag + ']. The tool uses untested.');
    } else if(outcomeM){
      kind = 'outcome';
      label = outcomeM[1].trim();
    } else if(tag && solutionStatus(tag)){
      kind = 'solution';
      status = solutionStatus(tag);
    } else if(tag && tagIsLast){
      /* the bracket shows what the author meant: keep it a solution, read as a candidate */
      kind = 'solution';
      status = 'candidate';
      warn('unknown status [' + rawTag + ']. The tool reads it as candidate. Use ' + SOLUTION_STATUSES.slice(0, -1).join(', ') + ' or ' + SOLUTION_STATUSES.at(-1) + '.');
    } else {
      if(tag) warn('unknown status [' + tag + ']. The tool reads the line as an opportunity. Use ' + SOLUTION_STATUSES.join(', ') + '.');
      kind = 'opportunity';
    }
    if(KIND_LABEL[kind]){
      const bare = label.replace(KIND_LABEL[kind], '');
      if(bare && bare !== label) label = bare;
    }
    if(!label){ warn('no label'); label = '(unnamed)'; }

    const node = {label, kind, status, children: [], srcLine: ln};
    while(stack.length && stack[stack.length - 1].level >= level) stack.pop();
    const parent = stack.length ? stack[stack.length - 1].node : null;

    if(!parent){
      if(kind !== 'outcome'){
        warn('"' + label.slice(0, 30) + '" is top-level. The tool reads it as an outcome. Prefix it with "outcome:" to remove this warning.');
        node.kind = 'outcome';
        node.status = null;
      }
      model.outcomes.push(node);
    } else {
      if(kind === 'assumption' && parent.kind !== 'solution'){
        warn('assumption "' + label.slice(0, 30) + '" is not under a solution');
      }
      if(kind === 'solution' && parent.kind === 'solution'){
        warn('solution "' + label.slice(0, 30) + '" is under another solution');
      }
      if(kind === 'outcome'){
        warn('outcome "' + label.slice(0, 30) + '" is nested. The tool reads it as an opportunity.');
        node.kind = 'opportunity';
      }
      parent.children.push(node);
    }
    stack.push({node, level});

    /* the same line twice under one parent is counted twice, and its path cannot tell the two apart */
    const siblings = seen.get(parent) || seen.set(parent, new Map()).get(parent), folded = node.label.replace(/\s+/g, ' ').toLowerCase();
    if(label !== '(unnamed)'){
      if(siblings.has(folded)) warn('duplicate ' + (parent ? '"' : node.kind + ' "') + node.label.replace(/\s+/g, ' ') + '"' +
        (parent ? ' under "' + parent.label.replace(/\s+/g, ' ') + '"' : '') + '. It is already on line ' + (siblings.get(folded) + 1) +
        '. The tool counts both. Rename one if they are different items.');
      else siblings.set(folded, ln);
    }
  }
  return model;
}
