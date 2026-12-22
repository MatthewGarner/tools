import {readVerdict} from '../assets/verdict-core.js';
import {figureType} from '../assets/typography.js';
/* /gauge DSL → session model. No DOM. */
import {SCHEME_NAMES as PALETTE_NAMES} from '../assets/palette-names.js';

export const MAX_QUESTIONS = 20;

export function parse(text){
  const model = {...figureType(text), title: '', names: false, palette: '', accent: null, paper: null, ink: null, questions: [], warnings: [], verdict: null};
  const lines = text.split(/\r?\n/);
  const firstOf = new Map();   // folded question text -> the line it was first written on
  for(let ln = 0; ln < lines.length; ln++){
    const line = lines[ln].trim();
    if(!line || line.startsWith('//')) continue;
    const warn = msg => model.warnings.push('line ' + (ln + 1) + ': ' + msg);

    const config = line.match(/^(title|names|palette|accent|paper|ink|verdict)\s*:\s*(.*)$/i);
    if(config){
      if(model.questions.length){ warn('config keys go before the first question. This key is ignored'); continue; }
      const key = config[1].toLowerCase(), val = config[2].replace(/(^|\s)\/\/.*$/, '').trim();   // trailing comments are comments here too
      if(key === 'title') model.title = val;
      else if(key === 'verdict') readVerdict(model, val);   // assets/verdict-core.js owns what off, auto and empty mean
      else if(key === 'names'){
        const v = val.toLowerCase();
        if(v === 'on' || v === 'off') model.names = v === 'on';
        else warn('names must be on or off');
      }
      else if(key === 'palette'){
        const p = val.toLowerCase();
        if(PALETTE_NAMES.includes(p)) model.palette = p;
        else warn('unknown palette "' + val + '". Options: ' + PALETTE_NAMES.join(', '));
      }
      else if(key === 'accent' || key === 'paper' || key === 'ink'){
        if(/^#[0-9a-fA-F]{6}$/.test(val)) model[key] = val;
        else warn(key + ' must be a 6-digit hex value, for example ' + {accent: '#C05621', paper: '#FAF8F2', ink: '#1D1A22'}[key]);
      }
      continue;
    }

    const m = line.match(/^(.*?)\s*::\s*(.+)$/);
    if(!m){ warn('not a question. Write "<text> :: prob" or "<text> :: range <unit>"'); continue; }
    const qtext = m[1].trim(), kind = m[2].trim();
    if(!qtext){ warn('missing question text before "::"'); continue; }

    let q = null;
    const rangeM = kind.match(/^range(?:\s+(.+))?$/i);
    const chipsM = kind.match(/^chips\s+(.+)$/i);
    const rankM = kind.match(/^rank\s+(.+)$/i);
    if(/^prob$/i.test(kind)) q = {text: qtext, type: 'prob', unit: null, srcLine: ln};
    else if(rangeM){
      const unit = (rangeM[1] || '').trim() || null;
      if(!unit) warn('range has no unit. Add one, for example "range weeks"');
      q = {text: qtext, type: 'range', unit, srcLine: ln};
    } else if(chipsM || rankM){
      const type = chipsM ? 'chips' : 'rank';
      let options = (chipsM || rankM)[1].split('|').map(s => s.trim());
      if(options.some(o => !o)){ warn('empty option label between pipes'); options = options.filter(Boolean); }
      const seen = new Set();
      for(const o of options){
        const k = o.toLowerCase();
        if(seen.has(k)) warn('duplicate option "' + o + '"');
        seen.add(k);
      }
      if(options.length < 2){ warn(type + ' needs at least 2 options, for example "' + type + ' A | B"'); continue; }
      if(options.length > 8){ warn(type + ' takes at most 8 options. The extra options are ignored'); options = options.slice(0, 8); }
      q = {text: qtext, type, options, unit: null, srcLine: ln};
    } else { warn('unknown question type "' + kind + '". Use prob, "range <unit>", "chips A | B" or "rank A | B"'); continue; }

    if(model.questions.length >= MAX_QUESTIONS){
      warn('question limit is ' + MAX_QUESTIONS + '. "' + qtext.slice(0, 30) + '" is ignored');
      continue;
    }
    const folded = qtext.replace(/\s+/g, ' ').toLowerCase();
    if(firstOf.has(folded)) warn('duplicate question "' + qtext.replace(/\s+/g, ' ') + '" is already on line ' + (firstOf.get(folded) + 1) +
      '. The group answers both. Delete one, or reword it if it asks something different.');
    else firstOf.set(folded, ln);
    model.questions.push(q);
  }
  if(model.type) model.warnings.push(...model.type.warnings);
  return model;
}

/* What a session is called when it has no `title:`: the first question, shortened at a
   word boundary. Everything that shows a title (header, participant view, exports, the
   share text) goes through here so none of them ever says "Untitled". */
export const TITLE_MAX = 60;
export function displayTitle(model, fallback = 'Group estimates'){
  if(model.title) return model.title;
  const q = model.questions[0];
  if(!q) return fallback;
  const text = q.text.replace(/\s+/g, ' ').trim();
  if(text.length <= TITLE_MAX) return text;
  const cut = text.slice(0, TITLE_MAX - 1);
  const at = cut.lastIndexOf(' ');
  return (at > TITLE_MAX / 2 ? cut.slice(0, at) : cut).replace(/[\s,;:.\-–—]+$/, '') + '…';
}
