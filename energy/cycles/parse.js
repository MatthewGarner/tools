/* /cycles DSL → model. No DOM. Soft line-numbered warnings, never hard errors;
   srcLines per key. Units normalised here and only here: % → fraction,
   augment £/kWh → £/MWh, spreads stay £/MWh. */
import {SCHEME_NAMES as PALETTE_NAMES} from '../../assets/palette-names.js';
import {oddNumber, notReadSaid, say} from '../../assets/energy-number-form.js';

const NUM = '-?\\d+(?:\\.\\d+)?';
/* a range is lo..hi, lo-hi, lo–hi, lo—hi or lo to hi, spaced or not. A minus that STARTS a number is a sign:
   "-4-0" is -4 to 0, "-4--1" is -4 to -1, "30-110" is 30 to 110. */
const SEP = '(?:\\.\\.|–|—|-|to)';
const RANGE = new RegExp('^(' + NUM + ')(?:\\s*' + SEP + '\\s*(' + NUM + '))?');
/* money keys also take a £ on the numbers (£30..£110) */
const RANGE_GBP = new RegExp('^£?\\s*(' + NUM + ')(?:\\s*' + SEP + '\\s*£?\\s*(' + NUM + '))?');
const MONEY_KEYS = ['spread', 'charge', 'augment'];
/* the units each percent key reads: a rate per year for drift and calendar, per cycle for fade, a plain
   percentage for the rest. A unit the key does not read is refused by name (a rate per cycle on drift
   used to be read as per year without a word); `say` is what the warning tells the author to write. */
const PCT_UNITS = {
  drift: {re: /^%(\s*\/\s*(yr|year))?$/i, say: 'Drift is a rate per year: write it as -4..0 %/yr (or -4..0, which means the same)'},
  calendar: {re: /^%(\s*\/\s*(yr|year))?$/i, say: 'Calendar fade is a rate per year: write it as 1.0..1.8 %/yr (or 1.0..1.8)'},
  fade: {re: /^%(\s*\/\s*cycle)?$/i, say: 'Fade is a rate per cycle: write it as 0.006..0.012 %/cycle (or 0.006..0.012), or as "20% over 6000 cycles" or "80% at 6000 cycles"'},
  rte: {re: /^%$/, say: 'rte is a percentage: write it as 86..90%'},
  second: {re: /^%$/, say: 'second is a percentage of the day’s best: write it as 35..60%'},
  discount: {re: /^%(\s*\/\s*(yr|year))?$/i, say: 'discount is a percentage a year: write it as 7..10% (or 7..10 %/yr)'},
};
/* fade as manufacturers print it: "20% over 6000 cycles" (lost per cycle = N/M) or "80% at 6000 cycles"
   (capacity RETAINED, lost = (100-N)/M) */
/* charge as a share of the spread: the default's own rule (a constant, the median spread times the share) */
const CHARGE_FORM = /^%\s*of\s+(?:the\s+)?(?:median\s+)?spread$/i;
const PER_DAY = new RegExp('^(' + NUM + ')\\s*(?:cycles?\\s*)?(?:\\/|per\\s+|a\\s+)\\s*day(?:\\s+over\\s+(' + NUM + ')\\s*(?:years?|yrs?))?$', 'i');
const FADE_FORM = new RegExp('^%\\s*(over|at)\\s+(' + NUM + ')\\s*(?:full\\s+)?cycles?$', 'i');
export const REQUIRED = ['battery', 'spread', 'rte', 'fade', 'calendar', 'cycles'];
export const KEYS = ['title', 'verdict', 'accent', 'palette', 'paper', 'ink', 'battery', 'spread', 'charge', 'second',
  'drift', 'rte', 'fade', 'calendar', 'cycles', 'warranty', 'augment', 'discount'];

/* refused: inputs the engine cannot solve (0 MWh, a horizon under 1 year ...). A refused model is
   not simulatable; app.js keeps the last good picture and shows the warning (audit CYC-4). */
const numPct = v => say(v);
export const complete = m => m.missing.length === 0 && (m.unreadable || []).length === 0 && (m.refused || []).length === 0;

export function parse(text){
  const m = {title: '', verdict: null, accent: null, palette: '', paper: null, ink: null, battery: null, spread: null,
    charge: null, chargeForm: null, chargeDefaulted: false, second: null, drift: null, rte: null,
    fade: null, fadeForm: null, calendar: null, cycles: null, augment: null,
    discount: {lo: 0.08, hi: 0.08}, srcLines: {}, missing: [], unreadable: [], refused: [], warnings: []};
  const lines = String(text).split(/\r?\n/);

  const range = (body, warn, what, re = RANGE) => {
    const r = body.match(re);
    if(!r){ warn(what + ' needs a number or a range, for example 35..85'); return null; }
    let lo = parseFloat(r[1]), hi = r[2] === undefined ? parseFloat(r[1]) : parseFloat(r[2]);
    if(lo > hi){ warn(what + ' range is in the wrong order. The tool swaps the two numbers'); const t = lo; lo = hi; hi = t; }
    return {lo, hi, tail: body.slice(r[0].length).trim()};
  };

  /* the years of a cycle budget, shared by "6000 over 15yr" and a datasheet pair ("1.5/day" + "warranty: 20 years") */
  const setCycles = (budget, yearsRaw, perDay, warn, refuse) => {
    m.cycles = {budget, years: Math.round(parseFloat(yearsRaw))};
    if(perDay !== null) m.cycles.perDay = perDay;
    if(m.cycles.years < 1) refuse('cycles needs a horizon of at least 1 year (' + yearsRaw + 'yr rounds to ' + m.cycles.years + ')');
    else if(m.cycles.years > 100) refuse('cycles needs a horizon of 100 years or less (' + yearsRaw + ' years is far past what a warranty or a range can support; 30 years is the cap for a useful result)');
    else if(String(m.cycles.years) !== String(parseFloat(yearsRaw))) warn('horizon ' + yearsRaw + 'yr rounded to ' + m.cycles.years);
    if(m.cycles.years > 30) warn('a ' + m.cycles.years + '-year horizon: ranges this far ahead carry little information. 30 years is the cap for a useful result');
  };
  let rateOnly = null, warranty = null;   // "cycles: 1.5/day" with no term, and "warranty: 20 years": joined after the loop
  const fmtN = n => Number(n).toLocaleString('en-GB');

  for(let ln = 0; ln < lines.length; ln++){
    let line = lines[ln].trim();
    if(!line || line.startsWith('//')) continue;
    line = line.replace(/(^|\s)\/\/.*$/, '').trim();   // boundary-only: never split a URL's //
    if(!line) continue;
    const warn = msg => m.warnings.push('line ' + (ln + 1) + ': ' + msg);
    const refuse = msg => { warn(msg + '. The tool cannot calculate until you fix this. The picture stays as it was'); m.refused.push(msg); };

    const head = line.match(/^([a-z]+)\s*:\s*(.*)$/i);
    if(!head){ warn('The tool does not read this line. A line must be key: value (' + KEYS.slice(6).join('/') + ')'); continue; }
    const key = head[1].toLowerCase(), body = head[2].trim();
    if(!KEYS.includes(key)){ warn('The tool does not read the key "' + key + '". The keys are ' + KEYS.slice(6).join('/')); continue; }
    m.srcLines[key] = ln;

    if(key === 'title'){ m.title = body; continue; }
    if(key === 'verdict'){ m.verdict = body; continue; }   // raw; assets/verdict.js owns what off/empty mean
    if(key === 'accent' || key === 'paper' || key === 'ink'){
      if(/^#[0-9a-fA-F]{6}$/.test(body)) m[key] = body;
      else warn(key + ' wants a 6-digit hex');
      continue;
    }
    if(key === 'palette'){
      /* validated like every other palette parser — cycles was the one that
         silently accepted any name (the artefact just fell back to accent) */
      if(PALETTE_NAMES.includes(body.toLowerCase())) m.palette = body.toLowerCase();
      else warn('unknown palette "' + body + '". The options are ' + PALETTE_NAMES.join(', '));
      continue;
    }
    /* a number written in a form this page does not read (1e3, 5,000, --5, 50%%, 5k) is never half-read:
       the line is not used, and the warning says what was written and what form is read */
    const odd = oddNumber(body, {allowK: true});   // a k on a figure (30k) is refused by the unit rule below, which names the units this key reads
    if(odd){ warn(key + ': ' + notReadSaid(odd) + '. The tool does not use this line'); continue; }
    if(key === 'battery'){
      const b = body.match(new RegExp('^(' + NUM + ')\\s*(MW|GW)\\s*/\\s*(' + NUM + ')\\s*(MWh|GWh)$', 'i'));
      if(!b){
        const bu = body.match(new RegExp('^' + NUM + '\\s*([a-z]+)\\s*/\\s*' + NUM + '\\s*([a-z]+)$', 'i'));
        if(bu) warn('battery: unrecognised unit "' + bu[1] + ' / ' + bu[2] + '". The tool does not use this line. Write power in MW and energy in MWh, for example 100MW / 200MWh (GW and GWh also work)');
        else warn('battery must be like "100MW / 200MWh" (GW and GWh also work)');
        continue;
      }
      const toMega = (v, u) => /^g/i.test(u) ? Number((parseFloat(v) * 1000).toPrecision(12)) : parseFloat(v);
      m.battery = {mw: toMega(b[1], b[2]), mwh: toMega(b[3], b[4])};
      if(!(m.battery.mwh > 0) || !(m.battery.mw > 0)) refuse('battery needs MW and MWh above 0');
      else {
        const hours = m.battery.mwh / m.battery.mw;
        if(hours > 8 || hours < 0.5)
          warn('a duration of ' + numPct(hours) + ' hours (MWh ÷ MW) is unusual. Power (MW) does not change the result, so the spread you enter must be the spread a battery of this duration captures');
      }
      continue;
    }
    if(key === 'cycles'){
      /* "6000 over 15yr", or a per-day warranty over a term: "1.5/day over 20 years" = 1.5 x 365 x 20 */
      const pd = body.match(PER_DAY);
      let c = null, perDay = null;
      if(pd){
        if(pd[2] === undefined){ rateOnly = {perDay: parseFloat(pd[1]), ln}; continue; }   // needs a term: a warranty: line may give it
        perDay = parseFloat(pd[1]);
        c = [null, String(Math.round(parseFloat(pd[2])) > 0 ? perDay * 365 * Math.round(parseFloat(pd[2])) : 0), pd[2]];
      } else c = body.match(new RegExp('^(' + NUM + ')\\s+over\\s+(' + NUM + ')\\s*(?:years?|yrs?)$', 'i'));
      if(!c){
        const cu = body.match(new RegExp('^' + NUM + '\\s+over\\s+' + NUM + '\\s*([a-z]+)$', 'i'));
        const pu = body.match(new RegExp('^' + NUM + '\\s*(?:cycles?\\s*)?(?:\\/|per\\s+|a\\s+)\\s*([a-z]+)', 'i'));
        if(cu) warn('cycles: unrecognised unit "' + cu[1] + '". The tool does not use this line. Write the term in years, for example 6000 over 15 years');
        else if(pu) warn('cycles: unrecognised unit "per ' + pu[1] + '". The tool does not use this line. A rate is per day, for example 1.5/day over 20 years');
        else warn('cycles must be like "6000 over 15yr"');
        continue;
      }
      setCycles(perDay === null ? parseFloat(c[1]) : Math.round(parseFloat(c[1])), c[2], perDay, warn, refuse);
      continue;
    }
    if(key === 'warranty'){
      /* the warranty term as a datasheet prints it, separate from the cycling rate: "warranty: 20 years" */
      const w = body.match(new RegExp('^(' + NUM + ')\\s*(?:years?|yrs?)$', 'i'));
      if(!w){
        const wu = body.match(new RegExp('^' + NUM + '\\s*([a-z]+)$', 'i'));
        if(wu) warn('warranty: unrecognised unit "' + wu[1] + '". The tool does not use this line. Write the term in years, for example warranty: 20 years');
        else warn('warranty needs a term in years, for example "warranty: 20 years"');
        continue;
      }
      warranty = {raw: w[1], ln};
      continue;
    }
    const money = MONEY_KEYS.includes(key);
    const r = range(body, warn, key, money ? RANGE_GBP : RANGE);
    if(!r) continue;
    const PCT = ['second', 'drift', 'rte', 'fade', 'calendar', 'discount'];
    const FRACTION_OK = ['rte', 'second', 'discount'];   // plausible percents are > 1 there; fade/calendar legitimately sit below 1
    const notUsed = what => warn(key + ': unrecognised unit "' + r.tail.split(/\s*\.\.\s*|\s+to\s+/)[0] + '". The tool does not use this line. ' + what);
    let scale = 1, form = null;
    if(PCT.includes(key)){
      const f = key === 'fade' ? r.tail.match(FADE_FORM) : null;
      if(f){
        const M = parseFloat(f[2]);
        if(!(M > 0)){ warn('fade over ' + f[2] + ' cycles needs a number of cycles above 0. The tool does not use this line'); continue; }
        form = {kind: f[1].toLowerCase(), lo: r.lo, hi: r.hi, cycles: M};
        const per = n => (form.kind === 'over' ? n : 100 - n) / M;
        const a = per(r.lo), z = per(r.hi);
        r.lo = Math.min(a, z); r.hi = Math.max(a, z);
      } else if(r.tail && !PCT_UNITS[key].re.test(r.tail)){
        notUsed(PCT_UNITS[key].say + (key === 'fade' && /^%\s*\/\s*(yr|year)$/i.test(r.tail)
          ? '. A yearly figure is calendar fade: write it on the calendar: line, for example calendar: ' + numPct(r.lo) + (r.hi !== r.lo ? '..' + numPct(r.hi) : '') + ' %/yr' : ''));
        continue;
      }
      if(!r.tail && FRACTION_OK.includes(key) && r.lo > 0 && r.hi <= 1){
        warn(key + ' ' + body + ' read as a fraction (' + numPct(r.lo * 100) + (r.hi !== r.lo ? '..' + numPct(r.hi * 100) : '') + '%). Write the percent to be clear');
        r.lo *= 100; r.hi *= 100;
      }
    } else if(money){
      if(key === 'charge' && CHARGE_FORM.test(r.tail)){
        m.charge = null; m.chargeForm = {lo: r.lo, hi: r.hi};   // resolved against the spread once every line is read
        if(r.lo < 0) warn('charge below 0. The tool uses 0');
        continue;
      }
      const u = r.tail === '' ? null : (r.tail.match(/^(?:£|gbp)?\s*\/\s*(kwh|mwh)$/i) || [])[1];
      const unit = u ? u.toLowerCase() : null;
      if(r.tail !== '' && !unit){ notUsed('Use £/MWh or £/kWh, with or without £ on the numbers (for example 30..110 £/MWh)' + (key === 'charge' ? ', or a share of the spread (45% of spread)' : '')); continue; }
      const perKwh = key === 'augment' ? unit !== 'mwh' : unit === 'kwh';   // augment defaults to £/kWh; spread/charge to £/MWh
      scale = perKwh ? 1000 : 1;
      r.lo *= scale; r.hi *= scale;
      if(key === 'spread' && r.lo < 0){
        warn('spread cannot be below 0: the spread of a day is the gap between its highest and lowest price. The tool does not use this line');
        continue;
      }
    }
    const pct = x => ({lo: x.lo / 100, hi: x.hi / 100});
    if(key === 'spread') m.spread = r;
    else if(key === 'charge'){ m.charge = r; m.chargeForm = null; if(r.lo < 0) warn('charge below 0. The tool uses 0'); }
    else if(key === 'second'){ m.second = pct(r); if(r.lo < 0 || r.hi > 100) warn('second is clamped to 0–100% of the day’s best'); }
    else if(key === 'drift') m.drift = pct(r);
    else if(key === 'rte'){
      m.rte = pct(r);
      if(r.lo < 50) warn('rte is below 50%. The model uses 50%');
      if(r.hi >= 99.9) warn('rte of ' + numPct(r.hi) + '% is too high. The model uses 99.9%');
    }
    else if(key === 'fade'){
      m.fade = pct(r); m.fadeForm = form;
      if(m.fade.hi === 0) warn('fade: 0 means cycling has no wear cost. Only the warranty sets the threshold');
      if(r.lo < 0) warn('fade below 0. The tool uses 0');
    }
    else if(key === 'calendar'){ m.calendar = pct(r); if(r.lo < 0) warn('calendar below 0. The tool uses 0'); }
    else if(key === 'augment'){ m.augment = {lo: r.lo, hi: r.hi}; if(r.lo < 0) warn('augment below 0. The tool uses 0'); }
    else if(key === 'discount'){ m.discount = pct(r); if(r.lo < 0.1) warn('discount is below 0.1%. The model uses 0.1%'); }
    delete r.tail;
  }

  /* a datasheet gives cycling as a rate and the warranty as a term, on two lines: read them as the one total */
  const lineNo = l => 'line ' + (l + 1) + ': ';
  if(rateOnly && warranty){
    const wy = Math.round(parseFloat(warranty.raw));
    const warnAt = msg => m.warnings.push(lineNo(warranty.ln) + msg);
    const refuseAt = msg => { warnAt(msg + '. The tool cannot calculate until you fix this. The picture stays as it was'); m.refused.push(msg); };
    setCycles(wy > 0 ? Math.round(rateOnly.perDay * 365 * wy) : 0, warranty.raw, rateOnly.perDay, warnAt, refuseAt);
    m.cycles.readAs = numPct(rateOnly.perDay) + ' cycles a day × 365 days × ' + m.cycles.years + ' years = ' + fmtN(m.cycles.budget) +
      ' cycles over ' + m.cycles.years + ' years';
    m.cycles.fromWarranty = true;
  } else if(rateOnly){
    m.warnings.push(lineNo(rateOnly.ln) + 'cycles: ' + numPct(rateOnly.perDay) + '/day needs a term, for example "' +
      numPct(rateOnly.perDay) + '/day over 15 years" (' + fmtN(Math.round(rateOnly.perDay * 365 * 15)) + ' cycles), or a separate line such as "warranty: 15 years"');
  } else if(warranty && !m.cycles){
    m.warnings.push(lineNo(warranty.ln) + 'warranty: ' + warranty.raw + ' years has no cycles line to go with it. Add the cycling rate, for example "cycles: 1.5/day" (' +
      fmtN(Math.round(1.5 * 365 * Math.round(parseFloat(warranty.raw)))) + ' cycles over ' + Math.round(parseFloat(warranty.raw)) + ' years), or the total, "' +
      fmtN(Math.round(1.5 * 365 * Math.round(parseFloat(warranty.raw)))) + ' over ' + Math.round(parseFloat(warranty.raw)) + ' years"');
  } else if(warranty){
    m.warnings.push(lineNo(warranty.ln) + 'warranty: ' + warranty.raw + ' years not used: the cycles line already gives its own term, ' + m.cycles.years + ' years');
  }

  /* a required key with no line is missing; one whose line is there but could not be used is unreadable (its warning says why) */
  m.missing = REQUIRED.filter(k => !m[k] && !(k in m.srcLines));
  m.unreadable = REQUIRED.filter(k => !m[k] && k in m.srcLines);
  if(!m.missing.length && !m.unreadable.length){
    const p50 = Math.sqrt(m.spread.lo * m.spread.hi) || m.spread.lo;
    if(m.chargeForm) m.charge = {lo: Math.max(0, m.chargeForm.lo) / 100 * p50, hi: Math.max(0, m.chargeForm.hi) / 100 * p50};
    if(!m.charge){
      const c = 0.45 * p50;
      m.charge = {lo: c, hi: c};
      m.chargeDefaulted = true;
      m.warnings.push((m.srcLines.charge === undefined ? 'no charge: line' : 'the charge: line is not used') + '. The tool assumes a charge cost of 45% of the median spread (about £' + numPct(c) + '/MWh), the same every day, for the efficiency penalty');
    } else if(m.rte && (m.rte.lo + m.rte.hi) / 2 > 0){
      // charge only bites as the round-trip efficiency penalty k = (1/rte − 1)·charge
      // (~11% of charge at rte 0.9); comparing charge itself to the spread warned ~9× too eagerly.
      const rteMid = (m.rte.lo + m.rte.hi) / 2;
      const k = (1 / rteMid - 1) * (m.charge.lo + m.charge.hi) / 2;
      /* the median the engine actually fits: lognormal above 0, a normal when the range reaches 0 */
      const fitted50 = m.spread.lo > 0 ? p50 : (m.spread.lo + m.spread.hi) / 2;
      if(k >= fitted50)
        m.warnings.push('The round-trip efficiency penalty is larger than the spread. Check rte: and charge:');
    }
    const at = key => 'line ' + ((m.srcLines[key] ?? 0) + 1) + ': ';
    const loss = m.fade.hi * m.cycles.budget;
    if(loss > 1)
      m.warnings.push(at('fade') + 'fade at the top of its range (' + numPct(m.fade.hi * 100) + '% a cycle) over a budget of ' + numPct(m.cycles.budget) +
        ' cycles is ' + numPct(loss * 100) + '% of capacity (more than 100%). The battery loses all of it inside its own warranty');
    if(m.drift){
      const span = m.cycles.years - 1;
      const grow = Math.pow(1 + m.drift.hi, span), shrink = 1 + m.drift.lo <= 0 ? 0 : Math.pow(1 + m.drift.lo, span);
      if(grow > 10)
        m.warnings.push(at('drift') + 'drift compounds the spread by ' + numPct(grow) + '× over the horizon (more than 10×). Check that the value is a percentage for each year');
      if(shrink < 0.1)
        m.warnings.push(at('drift') + 'drift compounds the spread down to ' + numPct(shrink) + '× over the horizon (below a tenth). Check that the value is a percentage for each year');
    }
    if(!m.drift)
      m.warnings.push('No drift: line. Flat spreads make augmentation look better than it is');
  }
  return m;
}
