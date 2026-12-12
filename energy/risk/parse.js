/* /risk DSL → model. No DOM. Soft line-numbered warnings, never hard errors;
   srcLine on every node. Values are one representative year in `unit`. */
import {SCHEME_NAMES as PALETTE_NAMES} from '../../assets/palette-names.js';
import {oddNumber, notReadSaid, say} from '../../assets/energy-number-form.js';

const NUM = '-?\\d+(?:\\.\\d+)?';
/* every key a line may start with: the config keys, then the four structure kinds (the source editor's highlighter is bound to this list by energy/tests/editor-keys.test.mjs) */
export const KEYS = ['title', 'palette', 'accent', 'paper', 'ink', 'unit', 'verdict', 'merchant', 'floor', 'toll', 'insure'];
const PARAM_KEYS = {floor: ['share', 'fee'], toll: ['fee'], insure: ['premium', 'attach', 'limit']};

export function defaultLabel(kind, p){
  if(kind === 'floor') return 'Floor ' + say(p.level) + (p.share < 1 ? ' / ' + Math.round(p.share * 100) + '%' : '');
  if(kind === 'toll') return 'Toll ' + say(p.fixed);
  return 'Insure @' + say(p.attach);
}

/* the unit text with spacing and case ignored, so "£k/MW/yr" and "£K / MW / yr" are the same unit */
const unitKey = u => String(u).replace(/\s+/g, '').toLowerCase();

export function parse(text){
  const model = {title: '', palette: '', accent: null, paper: null, ink: null, unit: '£k/MW/yr', verdict: null,
    merchant: null, merchantLine: null, structures: [], warnings: []};
  const lines = String(text).split(/\r?\n/);
  /* unit: may come after merchant:, so read it first (the last non-empty one wins, as below) */
  for(const raw of lines){
    const um = raw.replace(/(^|\s)\/\/.*$/, '').trim().match(/^unit\s*:\s*(.*)$/i);
    if(um && um[1].trim()) model.unit = um[1].trim();
  }

  for(let ln = 0; ln < lines.length; ln++){
    let line = lines[ln].trim();
    if(!line || line.startsWith('//')) continue;
    const warn = msg => model.warnings.push('line ' + (ln + 1) + ': ' + msg);
    line = line.replace(/(^|\s)\/\/.*$/, '').trim();   // boundary-only: never split a URL's //
    if(!line) continue;

    const config = line.match(/^(title|palette|accent|paper|ink|unit|verdict)\s*:\s*(.*)$/i);
    if(config){
      const key = config[1].toLowerCase(), val = config[2].trim();
      if(key === 'title') model.title = val;
      else if(key === 'verdict') model.verdict = val;   // raw; assets/verdict.js owns what off/empty mean
      else if(key === 'unit') model.unit = val || model.unit;   // already read above; kept so the line is still consumed
      else if(key === 'palette'){
        if(PALETTE_NAMES.includes(val.toLowerCase())) model.palette = val.toLowerCase();
        else warn('unknown palette "' + val + '". The options are: ' + PALETTE_NAMES.join(', '));
      } else if(/^#[0-9a-fA-F]{6}$/.test(val)) model[key] = val;
      else warn(key + ' must be a 6-digit hex colour, for example ' + {accent: '#C05621', paper: '#FAF8F2', ink: '#1D1A22'}[key]);
      continue;
    }

    const head = line.match(/^(merchant|floor|toll|insure)\s*:\s*(.*)$/i);
    if(!head){
      warn('The tool does not read this line. A line must start with merchant: / floor: / toll: / insure: (or //)');
      continue;
    }
    const kind = head[1].toLowerCase();
    let body = head[2].trim(), label = null;
    const lm = body.match(/"([^"]*)"\s*$/);
    if(lm){ label = lm[1].trim() || null; body = body.slice(0, lm.index).trim(); }
    if(kind === 'merchant' && model.merchantLine === null) model.merchantLine = ln;
    /* a number written in a form this page does not read (1e3, 5,000, --5, 50%%) is never half-read:
       the line is not used and the warning says what was written and what form is read. A k on a
       merchant range is the merchant branch's own ("45k..130k" on a thousands unit is read there). */
    const odd = oddNumber(body, {allowK: kind === 'merchant'});
    if(odd){ warn(kind + ': ' + notReadSaid(odd) + '. The tool does not use this line'); continue; }

    if(kind === 'merchant'){
      /* 40..110, £40..£110, 40 to 110, 40–110 — optionally followed by the document's unit (40..110 £k/MW/yr) */
      let r = body.match(new RegExp('^£?\\s*(' + NUM + ')\\s*(?:\\.\\.|–|—|\\s+to\\s+)\\s*£?\\s*(' + NUM + ')(?:\\s+(\\S.*))?$', 'i'));
      if(!r){
        /* "45k..130k": a k on both ends. In a thousands unit that is just the unit written twice. */
        const kk = body.match(new RegExp('^£?\\s*(' + NUM + ')k\\s*(?:\\.\\.|–|—|\\s+to\\s+)\\s*£?\\s*(' + NUM + ')k$', 'i'));
        const thousands = /^[£$€]?k(\/|$)/i.test(model.unit);
        if(kk && thousands){
          warn('merchant ' + body + ' read as ' + kk[1] + '..' + kk[2] + ', because the unit is already thousands (' + model.unit + ')');
          r = [null, kk[1], kk[2], undefined];
        } else if(kk){
          warn('merchant must be a 90% range, for example 60..180. ' + body + ' has a k, but the unit (' + model.unit + ') is not in thousands');
          continue;
        } else {
          warn('merchant must be a 90% range, for example 60..180' +
            (thousands && /\dk\b/i.test(body) ? '. ' + body + ' has a k on one end only, and the unit is already thousands (' + model.unit + '). Remove the k' : ''));
          continue;
        }
      }
      if(r[3] && unitKey(r[3]) !== unitKey(model.unit)){
        warn('merchant is in ' + r[3].trim() + ' but unit: says ' + model.unit + '. The tool does not use this line');
        continue;
      }
      let lo = parseFloat(r[1]), hi = parseFloat(r[2]);
      if(lo > hi){ warn('merchant range is in the wrong order. The tool swaps the two numbers'); const t = lo; lo = hi; hi = t; }
      if(lo === hi) warn('the merchant range has no width, which means no uncertainty. Every route is compared with that one figure. The tool does not check where a floor, toll or cover sits in your range');
      if(model.merchant){ warn('second merchant line not used. A model has one revenue distribution'); continue; }
      if(lo <= 0) warn('merchant range reaches zero or below. A lognormal is not possible there, so the tool uses a normal. The tail-shape check is not available');
      model.merchant = {lo, hi, srcLine: ln};
      continue;
    }

    const params = {};
    let rest = body;   // what the parameter readers below leave unread: named afterwards, never ignored silently
    const lead = body.match(new RegExp('^(' + NUM + ')\\s*'));
    if(lead){
      params[kind === 'floor' ? 'level' : 'fixed'] = parseFloat(lead[1]);
      body = body.slice(lead[0].length);
      if(kind === 'insure') warn('insure does not use a leading number (' + lead[1] + '). Write "premium P attach A"');
    }
    for(const m of body.matchAll(new RegExp('\\b(share|fee|premium|attach|limit)\\s+(' + NUM + ')\\s*(%?)', 'gi'))){
      rest = rest.replace(m[0], ' ');
      const k = m[1].toLowerCase();
      if(!PARAM_KEYS[kind].includes(k)){ warn(k + ' does not apply to ' + kind); continue; }
      params[k] = parseFloat(m[2]);
      if(m[3] && k !== 'share') warn(k + ' is in the plan’s unit, not percent. The tool reads it as ' + say(params[k]) + ', not ' + say(params[k]) + '%');
      else if(k === 'share' && !m[3] && params[k] > 0 && params[k] <= 1){
        warn('share ' + m[2] + ' read as a fraction (' + Math.round(params[k] * 100) + '%). Write the percent, for example "share ' + Math.round(params[k] * 100) + '%"');
        params[k] *= 100;
      }
    }

    /* a trailing unit matching unit: is the document's own unit and reads as nothing (as on merchant:) */
    if(lead) rest = rest.replace(lead[0], ' ');
    if(model.unit) rest = rest.split(model.unit).join(' ');
    rest = rest.replace(new RegExp('\\s*' + NUM + '\\s*', 'g'), ' ').trim();
    if(rest){
      const tok = rest.split(/\s+/)[0];
      const esc = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      /* a word that follows a number and has no number after it is a unit ("80 kg"); one with a number after it is a key ("deductible 5") */
      const unitLike = new RegExp(NUM + '\\s*' + esc).test(body) && !new RegExp(esc + '\\s+' + NUM).test(body);
      const reads = {floor: 'A floor reads a level, "share N%" and "fee N"', toll: 'A toll reads a fixed payment and "fee N"',
        insure: 'Cover reads "premium P", "attach A" and "limit L"'}[kind];
      /* a wrong unit on a number keeps the line out (the magnitude may be wrong); an unknown word is named and
         ignored while the readable parameters are still drawn, so a half-typed "floor: 70 sha" does not flicker */
      if(unitLike){ warn(kind + ': unrecognised unit "' + tok + '". The tool does not use this line. ' + reads); continue; }
      warn(kind + ': unrecognised "' + tok + '", ignored. ' + reads);
    }

    if(kind === 'floor'){
      if(!('level' in params)){ warn('floor needs a level, for example "floor: 70"'); continue; }
      if('share' in params){
        if(params.share > 100){ warn('share is above 100%. The tool uses 100%'); params.share = 100; }
        if(params.share < 0){ warn('share is negative. The tool uses 0'); params.share = 0; }
        params.share = params.share / 100;
      } else params.share = 1;
      if(params.fee < 0) warn('fee is negative. The tool uses 0');
      params.fee = Math.max(0, params.fee || 0);
      if(params.share === 0)
        warn('floor at ' + say(params.level) + ' with a 0% share keeps none of the upside, so it pays a fixed ' +
          say(params.level - params.fee, 6) + ' (a toll), not a floor');
      delete params.fixed;
    } else if(kind === 'toll'){
      if(!('fixed' in params)){ warn('toll needs a fixed payment, for example "toll: 95"'); continue; }
      if(params.fee < 0) warn('fee is negative. The tool uses 0');
      params.fee = Math.max(0, params.fee || 0);
    } else {
      if(!('premium' in params) || !('attach' in params)){
        warn('insure needs at least "premium P attach A"'); continue;
      }
      if(params.premium < 0){ warn('premium is negative. The tool uses 0'); params.premium = 0; }
      if(!('limit' in params)) params.limit = Infinity;
      else if(params.limit < 0){ warn('limit is negative. The tool uses 0'); params.limit = 0; }
      if(params.limit === 0) warn('limit 0 can never pay. The cover costs its premium and returns nothing');
      delete params.fixed;
    }
    model.structures.push({kind, label: label || defaultLabel(kind, params), params, srcLine: ln});
  }

  /* merchant-dependent honesty warnings */
  if(model.merchant){
    const {lo, hi} = model.merchant;
    /* the median of the distribution the engine actually fits: lognormal above 0, a normal when the range reaches 0 */
    const median = lo > 0 ? Math.sqrt(lo * hi) : (lo + hi) / 2;
    const at = ln => 'line ' + (ln + 1) + ': ';
    /* a range with no width has no P5 or P95 to sit above or below: the one warning on the merchant line says so, and nothing here claims how often anything binds */
    if(lo !== hi) for(const s of model.structures){
      if(s.kind === 'floor' && s.params.level >= hi)
        model.warnings.push(at(s.srcLine) + 'floor at ' + say(s.params.level) + ' is above your P95. It always binds, so it is a toll');
      if(s.kind === 'floor' && s.params.level <= lo)
        model.warnings.push(at(s.srcLine) + 'floor at ' + say(s.params.level) + (s.params.level < lo
          ? ' is below your P5, so it binds in under 5% of years (the verdict gives the figure)'
          : ' is at your P5, so it binds in about 5% of years'));
      if(s.kind === 'toll'){
        /* what beats merchant is the payment after its fee */
        const net = s.params.fixed - s.params.fee;
        const said = say(s.params.fixed) + (s.params.fee ? ' (' + say(net, 6) + ' after the fee)' : '');
        if(net >= hi)
          model.warnings.push(at(s.srcLine) + 'toll at ' + said + ' is above your P95. It always beats merchant');
        if(net <= lo)
          model.warnings.push(at(s.srcLine) + 'toll at ' + said + (net < lo
            ? ' is below your P5, so it beats merchant in under 5% of years (the verdict gives the figure)'
            : ' is at your P5, so it beats merchant in about 5% of years'));
      }
      if(s.kind === 'insure' && s.params.attach >= hi)
        model.warnings.push(at(s.srcLine) + 'attach at ' + say(s.params.attach) + ' is above your P95. It pays in almost every year, so it is a fixed transfer, not cover');
      else if(s.kind === 'insure' && s.params.attach >= median)
        model.warnings.push(at(s.srcLine) + 'attach at ' + say(s.params.attach) + ' insures the median year. Cover usually sits in the tail');
    }
  } else if(model.structures.length && model.merchantLine === null){
    model.warnings.push('No merchant: line. Add one, for example "merchant: 60..180", to compare the routes against it');
  }
  return model;
}
