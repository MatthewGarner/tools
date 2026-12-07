/* Session model → participant form HTML string, and DOM-free value collection.

   In compose mode the app passes {editable:true}: the form becomes a question authoring surface without response inputs;
   every question gains AUTHORING chrome — its text, type, unit and chip options become
   edit-in-place targets (assets/edit-in-place.js), each an undoable text rewrite
   (gauge/edit-targets.js). Participants never get editable:true, so their markup
   is unchanged. Targets are <span role="button">, not <button>, so a keyboard
   Enter fires the shared keydown handler once (a native button would also
   synthesize a click → double-open). */
import {esc} from '../assets/svg.js';

/* one edit-in-place target: data-edit kind + source line + prefilled raw. */
function de(kind, line, raw, extra = ''){
  return ' data-edit="' + kind + '" data-line="' + line + '" data-raw="' + esc(raw) + '"' +
    extra + ' role="button" tabindex="0"';
}

export function renderForm(model, opts = {}){
  const editable = !!opts.editable;   // compose preview only — participants never see these
  const qs = model.questions.map((q, i) => {
    const L = q.srcLine;
    let head;
    if(editable){
      const title = '<span class="qtitle"' + de('qtext', L, q.text) +
        ' aria-label="Edit question ' + (i + 1) + ' text">' + esc(q.text) + '</span>';
      const typepill = '<span class="qtypepill"' + de('qtype', L, q.type) +
        ' aria-label="Change question ' + (i + 1) + ' type">' + ({prob: 'Probability', range: 'Range', chips: 'Chips', rank: 'Rank'}[q.type]) + '</span>';
      const del = '<span class="qdel"' + de('removeq', L, '') +
        ' aria-label="Remove question ' + (i + 1) + '">×</span>';
      head = '<p class="qtext qhead"><span class="qnum">' + (i + 1) + '</span>' +
        title + typepill + del + '</p>';
    } else {
      head = '<p class="qtext"><span class="qnum">' + (i + 1) + '</span>' + esc(q.text) + '</p>';
    }
    if(editable){
      let detail = '<p class="hint">Participants give a probability from 0 to 100%.</p>';
      if(q.type === 'range') detail = '<div class="author-details"><span>90% range · unit</span> ' +
        '<span class="unit unitpill' + (q.unit ? '' : ' ghost') + '"' + de('unit', L, q.unit || '') +
        ' aria-label="Edit unit">' + esc(q.unit || 'unit') + '</span></div>';
      if(q.type === 'chips' || q.type === 'rank') detail = '<p class="hint">' + (q.type === 'rank'
        ? 'Participants put these in order, most important first.'
        : 'Participants split 100 chips across these options.') + ' Select an option to rename it.</p>' +
        q.options.map((opt, j) => '<div class="chiprow"><span class="chipopt"' +
          de('opt', L, opt, ' data-opt="' + j + '"') + ' aria-label="Rename option ' + esc(opt) + '">' + esc(opt) + '</span>' +
          (q.options.length > 2 ? '<span class="rmopt"' + de('rmopt', L, '', ' data-opt="' + j + '"') +
            ' aria-label="Remove option ' + esc(opt) + '">×</span>' : '') + '</div>').join('') +
        (q.options.length < 8 ? '<span class="addopt"' + de('addopt', L, '') + '>＋ Add option</span>' : '');
      return '<div class="q author-question" data-q="' + i + '" data-type="' + q.type + '">' + head + detail + '</div>';
    }
    if(q.type === 'prob'){
      return '<div class="q" data-q="' + i + '" data-type="prob">' + head +
        '<div class="probrow">' +
        '<input type="range" min="0" max="100" step="1" value="50" data-part="prob" data-touched="0"' +
        ' aria-label="Probability for: ' + esc(q.text) + '">' +
        '<output class="probout">—</output></div>' +
        '<div class="anchors" aria-hidden="true"><span>5% — very unlikely</span>' +
        '<span>50% — equal chance</span><span>95% — very likely</span></div></div>';
    }
    if(q.type === 'chips'){
      const rowsH = q.options.map((opt, j) => {
        const label = '<span class="chipopt">' + esc(opt) + '</span>';
        return '<div class="chiprow">' + label +
          '<button class="chipstep" data-dir="-1" type="button" aria-label="Fewer chips for ' + esc(opt) + '">−</button>' +
          '<input type="number" inputmode="numeric" min="0" max="100" step="1" value=""' +
          ' data-part="chip" data-opt="' + j + '" aria-label="Chips for: ' + esc(opt) + '">' +
          '<button class="chipstep" data-dir="1" type="button" aria-label="More chips for ' + esc(opt) + '">+</button>' +
          '</div>';
      }).join('');
      return '<div class="q" data-q="' + i + '" data-type="chips">' + head + rowsH +
        '<p class="hint">Split 100 chips across the options. <output class="chipsleft">100</output> left.</p>' +
        '<p class="qerr" role="alert" hidden></p></div>';
    }
    if(q.type === 'rank'){
      /* one real <button> per option; the place lives in a hidden field so drafts and
         collectValues read it like every other control. gauge/rank-form.js reorders. */
      const k = q.options.length;
      /* a row is a container with two SIBLING buttons (a button never holds a button): the
         option itself, which places or releases it, and Move up, which swaps it with the
         row above and is only shown on a placed row that is not first */
      const rows = q.options.map((opt, j) =>
        '<div class="rankrow" data-opt="' + j + '"><button type="button" class="rankopt" data-opt="' + j + '" aria-label="Put ' + esc(opt) + ' 1st">' +
        '<span class="rankno" aria-hidden="true"></span><span class="ranklab">' + esc(opt) + '</span></button>' +
        '<button type="button" class="rankup" data-opt="' + j + '" aria-label="Move ' + esc(opt) + ' up" hidden><span aria-hidden="true">↑</span></button></div>').join('');
      const fieldsH = q.options.map((_, j) => '<input type="hidden" data-part="rank" data-opt="' + j + '" value="">').join('');
      return '<div class="q" data-q="' + i + '" data-type="rank">' + head +
        '<div class="ranklist" role="group" aria-label="Order for: ' + esc(q.text) + '" data-k="' + k + '">' + rows + '</div>' + fieldsH +
        '<div class="rankfoot"><p class="hint">Tap in order, most important first.</p>' +
        '<button type="button" class="rankreset" hidden>Start again</button></div>' +
        '<p class="sr-only rankstate" role="status" aria-live="polite"></p>' +
        '<p class="qerr" role="alert" hidden></p></div>';
    }
    const unit = q.unit ? '<span class="unit">' + esc(q.unit) + '</span>' : '';
    return '<div class="q" data-q="' + i + '" data-type="range">' + head +
      '<div class="rangerow">' +
      '<input type="number" inputmode="decimal" data-part="low" aria-label="Low end for: ' + esc(q.text) + '">' +
      '<span class="to">to</span>' +
      '<input type="number" inputmode="decimal" data-part="high" aria-label="High end for: ' + esc(q.text) + '">' +
      unit + '</div>' +
      '<p class="hint">Your 90% range. You are 90% sure the true value is between the two numbers.</p>' +
      '<p class="qerr" role="alert" hidden></p></div>';
  });
  const name = !editable && model.names
    ? '<div class="q namefield"><label>Your name ' +
      '<input type="text" maxlength="40" data-name placeholder="shown next to your answers"></label></div>'
    : '';
  /* ＋ Add question is a menu kind (data-edit="addq", no data-line): its three
     rows commit addq with value = the chosen type. */
  const add = editable
    ? '<span class="addq" data-edit="addq" role="button" tabindex="0">＋ Add question</span>'
    : '';
  return '<div class="gform">' + qs.join('') + name + add + '</div>';
}

export function collectValues(model, fields){
  const values = model.questions.map(() => null);
  const errors = [];
  const find = (q, part) => fields.find(f => f.q === q && f.part === part);
  model.questions.forEach((q, i) => {
    if(q.type === 'prob'){
      const f = find(i, 'prob');
      if(f && f.touched) values[i] = Math.min(100, Math.max(0, +f.value || 0));
      return;
    }
    if(q.type === 'chips'){
      const raw = q.options.map((_, j) => {
        const f = fields.find(x => x.q === i && x.part === 'chip' && x.opt === j);
        return f ? String(f.value).trim() : '';
      });
      if(raw.every(s => s === '')) return;                 // untouched → null
      const alloc = raw.map(s => Math.min(100, Math.max(0, Math.round(+s || 0))));
      const sum = alloc.reduce((s, v) => s + v, 0);
      if(sum === 100) values[i] = alloc;
      else errors.push({q: i, msg: 'allocate 100 chips (' + sum + ' allocated)'});
      return;
    }
    if(q.type === 'rank'){
      const k = q.options.length;
      const places = q.options.map((_, j) => {
        const f = fields.find(x => x.q === i && x.part === 'rank' && x.opt === j);
        return f ? String(f.value).trim() : '';
      });
      if(places.every(p => p === '')) return;               // untouched → null
      const ranks = places.map(p => p === '' ? 0 : +p);
      const left = ranks.filter(r => !r).length;
      if(left){ errors.push({q: i, msg: 'put every option in order (' + left + ' left)'}); return; }
      if(new Set(ranks).size !== k || ranks.some(r => !Number.isInteger(r) || r < 1 || r > k)){
        errors.push({q: i, msg: 'put every option in order. Select Start again'}); return;
      }
      values[i] = ranks;
      return;
    }
    const lo = find(i, 'low'), hi = find(i, 'high');
    const loS = lo ? lo.value.trim() : '', hiS = hi ? hi.value.trim() : '';
    if(!loS && !hiS) return;
    if(!loS || !hiS){ errors.push({q: i, msg: 'fill both ends of the range, or neither end'}); return; }
    const loV = +loS, hiV = +hiS;
    if(!isFinite(loV) || !isFinite(hiV)){ errors.push({q: i, msg: 'numbers only'}); return; }
    if(loV > hiV){ errors.push({q: i, msg: 'the low end is above the high end'}); return; }
    values[i] = [loV, hiV];
  });
  return {values, errors, answered: values.filter(v => v !== null).length};
}
