import {readVerdict} from '../assets/verdict-core.js';
import {figureType} from '../assets/typography.js';
/* /wardley DSL → map model. No DOM. Edges mean "A needs B" (B sits below A). */
import {SCHEME_NAMES as PALETTE_NAMES} from '../assets/palette-names.js';
import {straySetting} from '../assets/other-settings.js';

export const STAGES = [
  {name: 'genesis',   lo: 0,    hi: 0.25, mid: 0.125},
  {name: 'custom',    lo: 0.25, hi: 0.5,  mid: 0.375},
  {name: 'product',   lo: 0.5,  hi: 0.75, mid: 0.625},
  {name: 'commodity', lo: 0.75, hi: 1,    mid: 0.875},
];

export function stageOf(x){
  return STAGES.find(s => x < s.hi) || STAGES[STAGES.length - 1];
}

export function parse(text){
  const model = {...figureType(text), title: '', palette: '', accent: null, paper: null, ink: null, verdict: null,
    anchors: [], components: new Map(), edges: [], warnings: []};
  const lines = text.split(/\r?\n/);
  const key = s => s.toLowerCase();
  let sawContent = false;

  const declare = (name, x, stage, ghost, ln, warn, positionRaw = null) => {
    const k = key(name);
    if(model.components.has(k) || model.anchors.some(a => key(a.name) === k)){
      warn('duplicate component "' + name + '". The tool uses the first declaration.');
      return;
    }
    model.components.set(k, {name, x, stage, ghost, srcLine: ln, positionRaw});
  };

  for(let ln = 0; ln < lines.length; ln++){
    /* a comment needs a boundary: bare split('//') truncated any URL in a
       value ("verdict: See https://x" -> "See https:") — map's rule, everywhere */
    const line = lines[ln].replace(/(^|\s)\/\/.*$/, '').trim();
    if(!line) continue;
    const warn = msg => model.warnings.push('line ' + (ln + 1) + ': ' + msg);

    const config = line.match(/^(title|palette|accent|paper|ink|anchor|verdict)\s*:\s*(.*)$/i);
    if(config){
      const k = config[1].toLowerCase(), val = config[2].trim();
      if(k === 'anchor'){
        if(!val){ warn('anchor needs a name'); continue; }
        if(model.anchors.some(anchor => key(anchor.name) === key(val)) || model.components.has(key(val))){
          warn('duplicate anchor "' + val + '". The tool uses the first declaration.');
          continue;
        }
        model.anchors.push({name: val, srcLine: ln});
        sawContent = true;
        continue;
      }
      if(sawContent){ warn('config keys must come before the map. The tool ignores this line.'); continue; }
      if(k === 'title') model.title = val;
      else if(k === 'verdict') readVerdict(model, val);   // assets/verdict-core.js owns what off, auto and empty mean
      else if(k === 'palette'){
        const p = val.toLowerCase();
        if(PALETTE_NAMES.includes(p)) model.palette = p;
        else warn('unknown palette "' + val + '". Options: ' + PALETTE_NAMES.join(', '));
      } else if(k === 'accent' || k === 'paper' || k === 'ink'){
        if(/^#[0-9a-fA-F]{6}$/.test(val)) model[k] = val;
        else warn(k + ' needs a 6-digit hex value, for example ' + {accent: '#C05621', paper: '#FAF8F2', ink: '#1D1A22'}[k]);
      }
      continue;
    }

    const stray = !sawContent && straySetting(lines, ln);
    if(stray){ warn(stray); continue; }
    sawContent = true;

    if(line.includes('->')){
      const segs = line.split('->').map(s => s.trim());
      if(segs.some(s => !s)){ warn('an edge has an empty end. Write "A -> B".'); }
      const names = segs.filter(Boolean);
      for(let i = 0; i + 1 < names.length; i++){
        const from = key(names[i]), to = key(names[i + 1]);
        if(from === to){ warn('"' + names[i] + '" cannot depend on itself'); continue; }
        model.edges.push({from, to, srcLine: ln, _names: [names[i], names[i + 1]]});
      }
      continue;
    }

    const at = line.match(/^(.*?)\s*@\s*(.+)$/);
    if(at){
      const name = at[1].trim(), pos = at[2].trim();
      if(!name){ warn('no component name before "@"'); continue; }
      const stage = STAGES.find(s => s.name === pos.toLowerCase());
      if(stage){ declare(name, stage.mid, stage.name, false, ln, warn); continue; }
      const n = Number(pos);
      if(Number.isFinite(n)){
        if(n < 0 || n > 1) warn('evolution must be from 0 to 1. The tool moved it to the nearest value.');
        const clamped = Math.min(1, Math.max(0, n));
        declare(name, clamped, null, false, ln, warn, String(clamped));
        continue;
      }
      warn('unknown stage "' + pos + '". Use genesis, custom, product, commodity or a number from 0 to 1.');
      declare(name, null, null, true, ln, warn);
      continue;
    }

    declare(line, null, null, true, ln, warn);
    model.warnings.push('line ' + (ln + 1) + ': "' + line +
      '" has no position. The map shows it as a ghost until you add "@ custom" or drag it.');
  }

  if(!model.anchors.length){
    model.warnings.push('no anchor: line. The tool added "User need" at the top of the map.');
    model.anchors.push({name: 'User need', srcLine: -1});
  }

  /* resolve edge endpoints: anchors and components are fine; anything else
     auto-creates a ghost so the chain still draws */
  const known = k => model.components.has(k) || model.anchors.some(a => key(a.name) === k);
  for(const e of model.edges){
    for(const [i, k] of [e.from, e.to].entries()){
      if(!known(k)){
        model.warnings.push('line ' + (e.srcLine + 1) + ': undeclared "' + e._names[i] +
          '". The tool added it as a ghost.');
        model.components.set(k, {name: e._names[i], x: null, stage: null, ghost: true, srcLine: e.srcLine});
      }
    }
    delete e._names;
  }
  return model;
}
