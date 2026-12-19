/* Pure decision-field rewrites for /paths edit-in-place. No DOM.
   Single-field mutators return CodeMirror-ready [{line, text}] operations:
   `line` is a zero-based source line, `text: null` deletes, and a `text`
   containing "\n" inserts without replacing the whole document. `null` means
   the request was unsafe (invalid value, stale line, or a heading that is not
   a real parsed decision); `[]` is a safe no-op, used when clearing a field
   that is already absent.

   Decision identity is its parsed, zero-based heading srcLine. Field lines are
   never trusted as identity: a render can be stale after another edit, while
   the decision heading remains the one stable target the inspector owns. */
import {DECISION_FIELDS, CONFIG_KEYS, isValidDate, parse, parseCondition} from './parse.js';
import {BASIS_KINDS, CARRY_FORWARD_KINDS, CLOSE_OUT_FIELDS,
  CLOSE_OUT_FIELD_PROPERTIES} from './learning-closeout.js';

const FIELD_ORDER = new Map(DECISION_FIELDS.map((field, index) => [field, index]));
const SPACED_FIELD = /^([a-z][a-z _-]*?)\s*:\s*(.*)$/i;
const LOOSE_FIELD = /^([a-z][a-z _-]*?)\s+[-=]\s+(\S.*)$/i;
const CONFIG = /^(title|date|today|style|verdict|palette|accent|paper|ink)\s*:/i;
const DIRECTIONS = new Set(['yes', 'no']);
const CLOSE_OUT_ORDER = new Map(CLOSE_OUT_FIELDS.map((field, index) => [field, index]));
const CLOSE_OUT_BASIS = new Set(BASIS_KINDS);
const CLOSE_OUT_CARRY = new Set(CARRY_FORWARD_KINDS);

const cleanLine = value => {
  const text = String(value ?? '').trim();
  return !/[\r\n]/.test(text) && !/(^|\s)\/\//.test(text) ? text : null;
};

function splitComment(line){
  const match = /(\s+\/\/.*)$/.exec(line);
  if(!match) return {code:line.replace(/\s+$/, ''), comment:''};
  return {code:line.slice(0, match.index).replace(/\s+$/, ''), comment:match[1]};
}

function findDecision(text, srcLine){
  if(!Number.isInteger(srcLine) || srcLine < 0) return null;
  return parse(text).decisions.find(decision => decision.srcLine === srcLine) || null;
}

/* Scan exactly as long as parse.js keeps the target decision block open.
   Blank/comment lines and zero-indent config lines do not close it; another
   heading or an indented non-field does. Unknown indented fields also keep the
   block open, matching the parser's warning-and-continue recovery. */
function decisionBlock(text, srcLine){
  const decision = findDecision(text, srcLine);
  if(!decision) return null;
  const lines = String(text ?? '').replace(/\r/g, '').split('\n');
  const fields = [];
  for(let line = srcLine + 1; line < lines.length; line++){
    const normal = lines[line].replace(/^([ \t]*)/, prefix => prefix.replace(/\t/g, '  '));
    const indent = /^ */.exec(normal)[0].length;
    const content = normal.trim().replace(/(^|\s)\/\/.*$/, '').trim();
    if(!content) continue;
    if(indent === 0){
      if(CONFIG.test(content)) continue;
      break;
    }
    const match = SPACED_FIELD.exec(content) || LOOSE_FIELD.exec(content);
    if(!match) continue;
    const key = match[1].toLowerCase().replace(/[\s_]+/g, '-');
    if(FIELD_ORDER.has(key)) fields.push({key, line});
  }
  return {decision, fields, lines};
}

export function applyOps(text, ops){
  const lines = String(text ?? '').replace(/\r/g, '').split('\n');
  for(const op of [...ops].sort((a, b) => b.line - a.line)){
    if(op.text === null) lines.splice(op.line, 1);
    else lines.splice(op.line, 1, ...String(op.text).split('\n'));
  }
  return lines.join('\n');
}

/* The stage view switch is a source edit, just like every other interaction in
   the rendered tool. Return one CodeMirror-ready operation so Tree / Possible
   Plans is undoable and URL-coherent without creating a second UI state. */
export function setStyle(text, value){
  const style = String(value || '').toLowerCase();
  if(!new Set(['brief', 'question', 'conditions', 'agenda', 'overview', 'dependencies', 'tree', 'plans']).has(style))
    return null;
  const lines = String(text ?? '').replace(/\r/g, '').split('\n');
  let winner = -1;
  for(let line = 0; line < lines.length; line++) if(/^style\s*:/i.test(lines[line])) winner = line;
  if(winner >= 0) return [{line:winner, text:`style: ${style}`}];
  if(!String(text ?? '').trim()) return [{line:0, text:`style: ${style}`}];

  let at = lines.length;
  for(let line = 0; line < lines.length; line++){
    const content = lines[line].trim();
    if(!content || content.startsWith('//') || CONFIG.test(content)) continue;
    at = line;
    break;
  }
  if(at === 0) return [{line:0, text:`style: ${style}\n${lines[0]}`}];
  const previous = at - 1;
  return [{line:previous, text:`${lines[previous]}\nstyle: ${style}`}];
}

/* Document-level values use the same source-first discipline as decision
   fields.  Keep the surviving config line's comment, remove shadow settings,
   and verify the parser sees the requested title before exposing this rewrite
   to a native control. */
export function setTitle(text, value){
  const title = cleanLine(value);
  if(title === null || !title) return null;
  const lines = String(text ?? '').replace(/\r/g, '').split('\n');
  const hits = [];
  for(let line = 0; line < lines.length; line++){
    if(/^\s*title\s*:/i.test(lines[line])) hits.push(line);
  }
  let ops;
  if(hits.length){
    ops = [
      {line:hits[0], text:rewriteLine(lines[hits[0]], title)},
      ...hits.slice(1).map(line => ({line, text:null})),
    ];
  } else if(!String(text ?? '').trim()) {
    ops = [{line:0, text:`title: ${title}`}];
  } else if(inferred(text)){
    /* The title was read from a line ("# Heading" or a first line); that line becomes the setting. */
    ops = [{line:inferred(text).line - 1, text:`title: ${title}`}];
  } else {
    let at = lines.length;
    for(let line = 0; line < lines.length; line++){
      const content = lines[line].trim();
      if(!content || content.startsWith('//') || CONFIG.test(content)) continue;
      at = line;
      break;
    }
    ops = at === 0
      ? [{line:0, text:`title: ${title}\n${lines[0]}`}]
      : [{line:at - 1, text:`${lines[at - 1]}\ntitle: ${title}`}];
  }
  return parse(applyOps(text, ops)).title === title ? ops : null;
}

function inferred(text){
  const model = parse(text);
  return model.warnings.find(w => w.code === 'first-line-title' ||
    (w.code === 'markdown-heading' && / read as the title — /.test(w.message))) || null;
}

function rewriteLine(line, value, key = null){
  const {code, comment} = splitComment(line);
  /* A key written "answer by:" is rewritten as the canonical "answer-by:". */
  const match = /^(\s*)([a-z][a-z _-]*?)(\s*:\s*).*$/i.exec(code);
  if(match) return match[1] + (key || match[2]) + match[3] + value + comment;
  /* A field written "owner - Priya" comes back as "owner: value". */
  const loose = /^(\s*)([a-z][a-z _-]*?)\s+[-=]\s+.*$/i.exec(code);
  return loose[1] + (key || loose[2]) + ': ' + value + comment;
}

function insertField(block, key, value){
  const wanted = FIELD_ORDER.get(key);
  const later = block.fields.find(field => FIELD_ORDER.get(field.key) > wanted);
  const newLine = '  ' + key + ': ' + value;
  if(later) return [{line:later.line, text:newLine + '\n' + block.lines[later.line]}];
  const earlier = [...block.fields].reverse().find(field => FIELD_ORDER.get(field.key) < wanted);
  if(earlier) return [{line:earlier.line, text:block.lines[earlier.line] + '\n' + newLine}];
  return [{line:block.decision.srcLine,
    text:block.lines[block.decision.srcLine] + '\n' + newLine}];
}

function fieldOps(text, srcLine, key, value){
  const block = decisionBlock(text, srcLine);
  if(!block) return null;
  const hits = block.fields.filter(field => field.key === key);
  if(!value) return hits.map(hit => ({line:hit.line, text:null}));
  if(!hits.length) return insertField(block, key, value);
  return [
    {line:hits[0].line, text:rewriteLine(block.lines[hits[0].line], value, key)},
    ...hits.slice(1).map(hit => ({line:hit.line, text:null})),
  ];
}

function verified(text, srcLine, ops, predicate){
  if(ops === null) return null;
  const decision = parse(applyOps(text, ops)).decisions.find(item => item.srcLine === srcLine);
  return decision && predicate(decision) ? ops : null;
}

function closeOutInsertLine(block){
  let end = block.decision.srcLine;
  for(let line = block.decision.srcLine + 1; line < block.lines.length; line++){
    const raw = block.lines[line];
    const content = raw.trim();
    if(!content || content.startsWith('//')) continue;
    const indent = /^ */.exec(raw.replace(/^\t+/, tabs => '  '.repeat(tabs.length)))[0].length;
    if(indent === 0) break;
    end = line;
  }
  return end;
}

function closeOutFieldOps(text, srcLine, key, value){
  const block = decisionBlock(text, srcLine);
  if(!block || !CLOSE_OUT_ORDER.has(key)) return null;
  const receipt = block.decision.closeOut;
  const hits = [];
  if(receipt) for(let line = receipt.srcLine + 1; line < block.lines.length; line++){
    const raw = block.lines[line], content = raw.trim();
    if(!content || content.startsWith('//')) continue;
    const indent = /^ */.exec(raw)[0].length;
    if(indent <= 2) break;
    const field = /^ {4}([a-z-]+)\s*:/i.exec(raw);
    if(field?.[1].toLowerCase() === key) hits.push(line);
  }
  if(hits.length){
    return value ? [
      {line:hits[0], text:rewriteLine(block.lines[hits[0]], value)},
      ...hits.slice(1).map(line => ({line, text:null})),
    ] : hits.map(line => ({line, text:null}));
  }
  if(!value) return [];
  if(!receipt){
    const line = closeOutInsertLine(block);
    return [{line, text:block.lines[line] + `\n  close-out:\n    ${key}: ${value}`}];
  }
  const later = CLOSE_OUT_FIELDS.find(candidate => CLOSE_OUT_ORDER.get(candidate) > CLOSE_OUT_ORDER.get(key) &&
    receipt.fieldLines[candidate] != null);
  if(later){
    const line = receipt.fieldLines[later] - 1;
    return [{line, text:`    ${key}: ${value}\n${block.lines[line]}`}];
  }
  const earlier = [...CLOSE_OUT_FIELDS].reverse().find(candidate => CLOSE_OUT_ORDER.get(candidate) < CLOSE_OUT_ORDER.get(key) &&
    receipt.fieldLines[candidate] != null);
  if(earlier){
    const line = receipt.fieldLines[earlier] - 1;
    return [{line, text:block.lines[line] + `\n    ${key}: ${value}`}];
  }
  return [{line:receipt.srcLine, text:block.lines[receipt.srcLine] + `\n    ${key}: ${value}`}];
}

function validCloseOutValue(key, value){
  const clean = cleanLine(value);
  if(clean === null) return null;
  if(!clean) return '';
  if(key === 'basis-kind') return CLOSE_OUT_BASIS.has(clean.toLowerCase()) ? clean.toLowerCase() : null;
  if(key === 'carry-forward') return CLOSE_OUT_CARRY.has(clean.toLowerCase()) ? clean.toLowerCase() : null;
  if(key === 'review-by') return isValidDate(clean) ? clean : null;
  return clean;
}

export function setCloseOutField(text, srcLine, key, value){
  const clean = validCloseOutValue(key, value);
  if(clean === null) return null;
  const ops = closeOutFieldOps(text, srcLine, key, clean);
  return verified(text, srcLine, ops, decision => {
    const property = CLOSE_OUT_FIELD_PROPERTIES[key];
    return clean ? decision.closeOut?.[property] === clean : !decision.closeOut?.[property];
  });
}

function setTextField(text, srcLine, key, value){
  const clean = cleanLine(value);
  if(clean === null) return null;
  const ops = fieldOps(text, srcLine, key, clean);
  return verified(text, srcLine, ops, decision => decision[key] === (clean || null));
}

function clearField(text, srcLine, key, predicate){
  const ops = fieldOps(text, srcLine, key, '');
  return verified(text, srcLine, ops, predicate);
}

export const setQuestion = (text, srcLine, value) => setTextField(text, srcLine, 'question', value);
export const clearQuestion = (text, srcLine) => clearField(text, srcLine, 'question', d => !d.question);
export const setSignal = (text, srcLine, value) => setTextField(text, srcLine, 'signal', value);
export const clearSignal = (text, srcLine) => clearField(text, srcLine, 'signal', d => !d.signal);
export const setReading = (text, srcLine, value) => setTextField(text, srcLine, 'reading', value);
export const clearReading = (text, srcLine) => clearField(text, srcLine, 'reading', d => !d.reading);
export const setLearn = (text, srcLine, value) => setTextField(text, srcLine, 'learn', value);
export const clearLearn = (text, srcLine) => clearField(text, srcLine, 'learn', d => !d.learn);
export const setEnough = (text, srcLine, value) => setTextField(text, srcLine, 'enough', value);
export const clearEnough = (text, srcLine) => clearField(text, srcLine, 'enough', d => !d.enough);
export const setOwner = (text, srcLine, value) => setTextField(text, srcLine, 'owner', value);
export const clearOwner = (text, srcLine) => clearField(text, srcLine, 'owner', d => !d.owner);

export function setAnswerBy(text, srcLine, value){
  const date = cleanLine(value);
  if(date === null || !isValidDate(date)) return null;
  const ops = fieldOps(text, srcLine, 'answer-by', date);
  return verified(text, srcLine, ops, decision => decision.answerBy === date);
}
export const clearAnswerBy = (text, srcLine) =>
  clearField(text, srcLine, 'answer-by', decision => !decision.answerBy);

export function setWhen(text, srcLine, value){
  const condition = cleanLine(value);
  if(condition === null || !condition || !parseCondition(condition).valid) return null;
  const ops = fieldOps(text, srcLine, 'when', condition);
  return verified(text, srcLine, ops,
    decision => decision.when?.source === condition);
}
export const clearWhen = (text, srcLine) =>
  clearField(text, srcLine, 'when', decision => !decision.when);

export function setAssumption(text, srcLine, direction, date){
  const dir = String(direction ?? '').trim().toLowerCase();
  const day = cleanLine(date);
  if(!DIRECTIONS.has(dir) || day === null || !isValidDate(day)) return null;
  const value = dir + ' ' + day;
  const ops = fieldOps(text, srcLine, 'assume', value);
  return verified(text, srcLine, ops, decision =>
    decision.assumption?.direction === dir && decision.assumption?.date === day);
}
export const clearAssumption = (text, srcLine) =>
  clearField(text, srcLine, 'assume', decision => !decision.assumption);

export function setAssumptionRaw(text, srcLine, value){
  const clean = cleanLine(value);
  if(clean === null || !clean) return clean === '' ? clearAssumption(text, srcLine) : null;
  const match = /^(yes|no)\s+(\S+)$/i.exec(clean);
  return match ? setAssumption(text, srcLine, match[1], match[2]) : null;
}

function safeToken(value){
  const clean = cleanLine(value);
  return clean !== null && !/\s/.test(clean) ? clean : null;
}

/* Omitted options preserve the first valid answer's safe receipt metadata;
   passing null or "" explicitly clears that component. This lets a yes/no
   choice retain its audit receipt while still making every removal explicit. */
export function setAnswer(text, srcLine, direction, options = {}){
  const block = decisionBlock(text, srcLine);
  if(!block) return null;
  const dir = String(direction ?? '').trim().toLowerCase();
  if(!DIRECTIONS.has(dir) || !options || typeof options !== 'object') return null;
  const old = block.decision.answers.find(answer => answer.valid) || {};
  const pick = (key, fallback = '') => Object.prototype.hasOwnProperty.call(options, key)
    ? options[key] : (old[key] || fallback);
  const date = pick('date');
  if(date && (!cleanLine(date) || !isValidDate(String(date)))) return null;
  const target = pick('target');
  const actual = pick('actual');
  if(target && safeToken(target) === null) return null;
  if(actual && safeToken(actual) === null) return null;
  const receipt = pick('receipt');
  const cleanReceipt = cleanLine(receipt);
  if(cleanReceipt === null) return null;
  const parts = [dir];
  if(date) parts.push(String(date));
  if(target) parts.push('target: ' + target);
  if(actual) parts.push('actual: ' + actual);
  let value = parts.join(' ');
  if(cleanReceipt) value += ' -- ' + cleanReceipt;
  const ops = fieldOps(text, srcLine, 'answer', value);
  return verified(text, srcLine, ops, decision =>
    decision.answer?.direction === dir && decision.answers.length === 1 &&
    decision.answer.date === (date || null) && decision.answer.target === (target || null) &&
    decision.answer.actual === (actual || null) && decision.answer.receipt === cleanReceipt);
}
export const clearAnswer = (text, srcLine) =>
  clearField(text, srcLine, 'answer', decision => !decision.answer && !decision.answers.length);

function answerParts(value){
  const clean = cleanLine(value);
  if(clean === null || !clean) return null;
  const match = /^(yes|no)(?:\s+(\d{4}-\d{2}-\d{2}))?(?:\s+target:\s*(\S+))?(?:\s+actual:\s*(\S+))?(?:\s+--\s+(.+))?$/i.exec(clean);
  if(!match || (match[2] && !isValidDate(match[2])) ||
      (match[3] && safeToken(match[3]) === null) ||
      (match[4] && safeToken(match[4]) === null)) return null;
  return {direction:match[1], date:match[2] || null, target:match[3] || null,
    actual:match[4] || null, receipt:match[5] || null};
}

/* Raw counterparts are the direct attachEditInPlace commit path. Empty input
   is an explicit clear; non-empty input is parsed here, then routed through
   the same structured, parse-verified setter used by yes/no menu actions. */
export function setAnswerRaw(text, srcLine, value){
  const clean = cleanLine(value);
  if(clean === null) return null;
  if(!clean) return clearAnswer(text, srcLine);
  const parts = answerParts(clean);
  return parts ? setAnswer(text, srcLine, parts.direction, parts) : null;
}

const optionalLine = value => cleanLine(value) !== null;
const dateOrEmpty = value => {
  const clean = cleanLine(value);
  return clean !== null && (!clean || isValidDate(clean));
};
const whenOrEmpty = value => {
  const clean = cleanLine(value);
  return clean !== null && (!clean || parseCondition(clean).valid);
};
const assumptionOrEmpty = value => {
  const clean = cleanLine(value);
  if(clean === null || !clean) return clean !== null;
  const match = /^(yes|no)\s+(\S+)$/i.exec(clean);
  return !!match && isValidDate(match[2]);
};
const answerOrEmpty = value => {
  const clean = cleanLine(value);
  return clean !== null && (!clean || !!answerParts(clean));
};

export const validators = {
  question: optionalLine,
  signal: optionalLine,
  reading: optionalLine,
  learn: optionalLine,
  enough: optionalLine,
  owner: optionalLine,
  'answer-by': dateOrEmpty,
  when: whenOrEmpty,
  assume: assumptionOrEmpty,
  answer: answerOrEmpty,
  'closeout-basis-kind':value => validCloseOutValue('basis-kind', value) !== null,
  'closeout-carry-forward':value => validCloseOutValue('carry-forward', value) !== null,
  'closeout-decision-use':value => validCloseOutValue('decision-use', value) !== null,
  'closeout-claim':value => validCloseOutValue('claim', value) !== null,
  'closeout-scope':value => validCloseOutValue('scope', value) !== null,
  'closeout-review-by':value => validCloseOutValue('review-by', value) !== null,
  'closeout-reconsider-if':value => validCloseOutValue('reconsider-if', value) !== null,
  'closeout-next-check':value => validCloseOutValue('next-check', value) !== null,
};

export const kinds = {
  question: {validate:validators.question, placeholder:'What must be true?'},
  signal: {validate:validators.signal, placeholder:'What evidence answers it?'},
  reading: {validate:validators.reading, placeholder:'Current reading'},
  learn: {validate:validators.learn, placeholder:'Next learning move'},
  enough: {validate:validators.enough, placeholder:'What evidence is enough to decide?'},
  owner: {validate:validators.owner, placeholder:'Owner'},
  'answer-by': {validate:validators['answer-by'], placeholder:'YYYY-MM-DD'},
  when: {validate:validators.when, placeholder:'groups and not pricing'},
  assume: {validate:validators.assume, placeholder:'yes YYYY-MM-DD'},
  answer: {validate:validators.answer, placeholder:'yes YYYY-MM-DD -- receipt'},
};

export const closeOutKinds = {
  'closeout-basis-kind': {validate:validators['closeout-basis-kind'], placeholder:BASIS_KINDS.join(' / ')},
  'closeout-carry-forward': {validate:validators['closeout-carry-forward'], placeholder:CARRY_FORWARD_KINDS.join(' / ')},
  'closeout-decision-use': {validate:validators['closeout-decision-use'], placeholder:'How this informs a later decision'},
  'closeout-claim': {validate:validators['closeout-claim'], placeholder:'What the author says was learned'},
  'closeout-scope': {validate:validators['closeout-scope'], placeholder:'Population, context and time boundary'},
  'closeout-review-by': {validate:validators['closeout-review-by'], placeholder:'YYYY-MM-DD'},
  'closeout-reconsider-if': {validate:validators['closeout-reconsider-if'], placeholder:'What weakens this statement'},
  'closeout-next-check': {validate:validators['closeout-next-check'], placeholder:'Next check before wider use'},
};

export function decisionOps(text, kind, line, value){
  if(kind === 'question') return setQuestion(text, line, value);
  if(kind === 'signal') return setSignal(text, line, value);
  if(kind === 'reading') return setReading(text, line, value);
  if(kind === 'learn') return setLearn(text, line, value);
  if(kind === 'enough') return setEnough(text, line, value);
  if(kind === 'owner') return setOwner(text, line, value);
  if(kind === 'answer-by') return value ? setAnswerBy(text, line, value) : clearAnswerBy(text, line);
  if(kind === 'assume') return setAssumptionRaw(text, line, value);
  if(kind === 'when') return value ? setWhen(text, line, value) : clearWhen(text, line);
  if(kind === 'answer') return setAnswerRaw(text, line, value);
  return null;
}


// All fields in an edit belong to the same decision. Its heading stays put as
// field lines move. Commit the entire result as one undoable editor change.
export function reviseDecision(text, decision, fields){
  const {srcLine, key}=decision;
  if(findDecision(text,srcLine)?.key!==key)throw Error('Reopen this question to edit it.');
  const prior={...decision, 'answer-by':decision.answerBy, when:decision.when?.source, assume:decision.assumption?.raw};
  for(const [name,value] of Object.entries(fields)){
    if(value.trim()===(prior[name]||''))continue;
    const ops=decisionOps(text,name,srcLine,value);
    if(!ops)throw Error('Check the '+name+' field or edit it in the source.');
    text=applyOps(text,ops);
  }
  return text;
}

export function recordAnswer(text,decision,{direction,...details}){
  if(decision.availability!=='active'||decision.cycle||findDecision(text,decision.srcLine)?.key!==decision.key)
    throw Error('This question is not open in the authored plan.');
  if(!direction||!details.date)throw Error('Choose an answer and enter its date.');
  const ops=setAnswer(text,decision.srcLine,direction,details);
  if(!ops)throw Error('Check the date and receipt. Target and actual must each be a single value without spaces.');
  return applyOps(text,ops);
}

// Form edits return complete source to commit once. They use the same
// round-trip checks as the single-field edits in the diagram inspectors.
export function newDecision(text,{name,...fields}){
  const before=parse(text),id=name.trim();
  if(!/^[a-z0-9][a-z0-9-]*$/i.test(id)||before.decisionByName[id.toLowerCase()])
    throw Error('Use a unique short name with letters, numbers or hyphens.');
  if(!fields.question.trim())throw Error('Enter the question you want to answer.');
  const next=text+(text?'\n\n':'')+'decision '+id+':';
  return reviseDecision(next,parse(next).decisions.at(-1),fields);
}

export function planSettings(text,{title,today,date,verdict}){
  const m=parse(text);
  if(title.trim()!==m.title){
    const ops=setTitle(text,title);
    if(!ops)throw Error('Enter a single-line plan title.');
    text=applyOps(text,ops);
  }
  for(const [name,value,old] of [['today',today.trim(),m.today],['date',date.trim(),m.dateStr],['verdict',verdict.trim(),m.verdict]]){
    if(value===(old||''))continue;
    if(cleanLine(value)===null||value&&name!=='verdict'&&!(name==='date'&&value==='off')&&!isValidDate(value))
      throw Error('Check '+name+'. Dates use YYYY-MM-DD.');
    const lines=text.split('\n');
    const key=new RegExp('^'+name+'\\s*:','i');
    const hits=lines.flatMap((line,i)=>key.test(line)?[i]:[]);
    if(hits.length>1)throw Error('Resolve duplicate '+name+' lines in the source first.');
    if(hits.length)lines[hits[0]]=value?rewriteLine(lines[hits[0]],value):splitComment(lines[hits[0]]).comment.trim();
    else lines.unshift(name+': '+value);
    text=lines.join('\n');
    if((parse(text)[name==='date'?'dateStr':name]||'')!==value)throw Error('Check '+name+' in the source editor.');
  }
  return text;
}

export function reviseItem(text,item,fields){
  const before=parse(text),lines=text.split('\n');
  const input=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,cleanLine(v)]));
  const {lane,title,status,condition,note,url}=input;
  if(!lane||!title||Object.values(input).includes(null)||CONFIG_KEYS.includes(lane.toLowerCase()))
    throw Error('Use a lane and a title. Keep each field on one line and avoid reserved lane names.');
  const periodName=item?.period||input.period;
  if(!periodName)throw Error('Choose a period.');
  const lineText=lane+': '+title+(status?' ['+status+']':'')+(condition?' ['+condition+']':'')+
    (note?' -- '+note:'')+(url?' -> '+url:'');
  let line;
  if(item){
    line=item.srcLine;
    const original=before.items.find(entry=>entry.srcLine===line);
    if(!original||original.raw!==item.raw)throw Error('Reopen this work item to edit it.');
    // Never discard unrecognised tags by normalising a partially parsed line.
    if(before.warnings.some(w=>w.line===line+1&&['unknown-item-tag','duplicate-condition','duplicate-status'].includes(w.code)))
      throw Error('Repair the extra tags in the source before editing this item.');
    lines[line]=lines[line].match(/^\s*/)[0]+lineText+splitComment(lines[line]).comment;
  }else{
    const period=before.periods.find(p=>p.name.toLowerCase()===periodName.toLowerCase());
    if(period){
      line=(period.items.at(-1)?.srcLine??period.srcLine)+1;
      lines.splice(line,0,'  '+lineText);
    }else{
      if(text)lines.push('');
      lines.push(periodName,'  '+lineText);
      line=lines.length-1;
    }
  }
  const next=lines.join('\n'),after=parse(next),out=after.items.find(entry=>entry.srcLine===line);
  if(!out||after.items.length!==before.items.length+Number(!item)||out.period.toLowerCase()!==periodName.toLowerCase()||
     out.title!==title||out.lane!==lane||(out.status||'')!==status||out.note!==note||(out.url||'')!==url)
    throw Error('Check the lane, title, period and link. Use the source for custom formatting.');
  if((out.condition?.original||'')!==condition||out.condition?.valid===false||
      out.condition?.terms.some(term=>!after.decisionByName[term.key]))
    throw Error('Start the condition with “if” or “unless” and use existing question names.');
  return next;
}
