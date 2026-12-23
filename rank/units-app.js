/* Rank loads the pounds-and-weeks table on first use. */
import {captureFlip, applyFlip} from '../assets/motion.js';
import {paintVerdict, wireCopyVerdict} from '../assets/verdict.js';
import {createSimSequencer} from '../assets/sim-sequencer.js';
import {createSimPending} from '../assets/sim-pending.js';
import {planUnits, unitsVerdict, readValue, readWeeks, readNeeds, renameNeeds, parseUnitsPaste, unitsPasteParts, unitsToLink, N_TEXT, SETTLED_IN, SETTLED_OUT} from './units.js';
import {pctStr} from './engine.js';
import {unitsResultRows, unitsMarkdown, unitsFootnote, UNITS_ORDER, UNITS_HINT} from './units-render.js';
import {UNITS_EXAMPLES, UNITS_STARTER} from './units-examples.js';

export {readUnitsLink} from './units.js';
/* the stylesheet comes with the module: nothing below paints until it has loaded */
await new Promise(done => {
  const css = document.createElement('link');
  css.rel = 'stylesheet'; css.href = new URL('./units.css', import.meta.url).href; css.onload = css.onerror = done;
  document.head.append(css);
});
const PANE = `      <div class="tblwrap">
        <table id="utbl" data-capability="views.assumptions">
          <thead><tr><th><span class="lbl">Initiative</span></th><th><span class="lbl">Value a year</span></th><th><span class="lbl">Weeks</span></th><th><span class="lbl">Needs</span></th><th></th></tr></thead>
          <tbody id="urows"></tbody>
        </table>
      </div>
      <div id="unames" hidden></div>
      <div class="toolbar">
        <button class="btn" id="uaddrow">＋ Add initiative</button>
        <button class="btn" id="upastebtn">Paste from spreadsheet</button>
      </div>
      <p class="uhint" id="uhint"></p>
      <p class="uproblems perr" id="uproblems" role="status"></p>
      <div class="pastebox" id="upastebox">
        <p class="hint">Paste one row for each initiative: a name, a value a year, weeks, then needs (optional). Separate the cells with tabs, commas or pipes. A header row can name the columns Value, Weeks and Needs. The import replaces the table.</p>
        <textarea id="upastearea" spellcheck="false" placeholder="Offline reading	£150k-£320k	5-8	Sync engine rewrite"></textarea>
        <div style="margin-top:8px">
          <button class="btn" id="upastego" data-capability="imports.spreadsheet">Import</button>
          <span class="pmsg" id="uperr" role="status"></span>
        </div>
      </div>
    `;
const RESULTS = `    <p class="placeholder" id="uph">Add initiatives with a value and weeks. The result shows which initiatives fit the capacity.</p>
    <div id="uresults" data-capability="views.stability" hidden>
      <div class="khead">
        <h2>Result</h2>
        <label class="kpick">Capacity: <input id="ucap" type="number" min="1" step="1" value="12" aria-label="Capacity in weeks of effort"> weeks</label>
      </div>
      <div class="verdict-block" id="uverdict" aria-live="polite" aria-atomic="true" hidden></div>
      <p class="subverdict" id="usubverdict" aria-live="polite" aria-atomic="true"></p>
      <div id="urrows"></div>
      <div class="legend" id="ulegend"></div>
      <p class="subverdict urule" id="urule"></p>
      <div class="actions">
        <button class="btn primary" id="ucopydoc" data-capability="presentationExports.markdown">Copy as Markdown</button>
        <span class="method" id="ufootnote"></span>
      </div>
      <p class="export-status" id="uexportstatus" role="status" aria-live="polite" hidden></p>
    </div>
  `;
const rowsOf = list => list.map(r => ({name: r[0], v: r[1], w: r[2], needs: r[3]}));

export function mountUnits({$, persist, hashLink, initial, figure, onRender = () => {}}){
  const state = initial ? {items: initial.items.map(r => ({...r})), cap: initial.cap} : {items: rowsOf(UNITS_EXAMPLES[0].items), cap: UNITS_EXAMPLES[0].cap};
  $('pane-units').innerHTML = PANE; $('uresultcard').innerHTML = RESULTS;
  const ids = new WeakMap(); let nextId = 0;
  const idOf = it => ids.get(it) ?? (ids.set(it, ++nextId), nextId);
  let last = null, lastVerdict = null, timer = null, removed = null;
  const was = new WeakMap();   // the name each row's needs were last in step with

  const about = document.createElement('section');
  about.className = 'about'; about.id = 'about-units';
  about.innerHTML = '<h2>Method and limits</h2><div class="prose">' +
    '<p>You have more ideas than weeks. Put a value and an effort on each one, and see which belong in the plan whatever the true numbers turn out to be.</p>' +
    '<h3>Figures and ranges</h3><p>A single figure is exact. A range is a 90% interval, so there’s a 90% chance the true number is between the low and the high.</p>' +
    '<p>The plan uses the median of each range, which the true number is as likely to beat as to miss. For £10k to £100k the median is about £32k, while the average is about £40k.</p>' +
    '<h3>How the plan is chosen</h3><p>The plan is the set of items with the highest value a year that fits the capacity, including anything those items need. It’s worked out ' + N_TEXT + ' times, with every range drawn at random.</p>' +
    '<h3>Reading the results</h3><ul><li><strong>The percentage on each row</strong> is the share of runs with the item in the plan. ' + SETTLED_IN + '% or more is settled in, ' + SETTLED_OUT + '% or less is settled out, and anything between isn’t settled.</li>' +
    '<li><strong>The line on each bar</strong> is the capacity. A bar that crosses it didn’t fit at the median weeks.</li>' +
    '<li><strong>The share of runs where the plan fits</strong> shows the risk of overrunning. A plan that fits at the median weeks can still overrun.</li></ul>' +
    '<h3>Limits</h3><p>This shows which choices hold up across your ranges. It doesn’t predict what will happen. Capacity is one pool of effort, so nobody is scheduled and nothing runs in parallel. Value arrives in full, with no ramp, delay or discounting.</p>' +
    '<h3>References</h3><ul><li>Douglas Hubbard, <a href="https://www.howtomeasureanything.com/" target="_blank" rel="noopener">How to Measure Anything</a></li><li>Itamar Gilad, <a href="https://itamargilad.com/ice-scores/" target="_blank" rel="noopener">ICE scores</a></li></ul></div>';
  $('about-scores').after(about);
  $('uhint').textContent = UNITS_HINT;
  $('urule').textContent = UNITS_ORDER;
  $('ulegend').innerHTML =
    '<span class="key"><span class="swatch"></span> in the plan (median weeks, in sequence)</span>' +
    '<span class="key"><span class="swatch outline"></span> left out</span>' +
    '<span class="key"><span class="swatch capline"></span> capacity</span>' +
    '<span class="key">in N% = share of the ' + N_TEXT + ' runs with the item in the plan</span>' +
    '<span class="key"><span class="knifepill" style="display:inline-block">not settled</span> = in the plan in ' + SETTLED_OUT + '% to ' + SETTLED_IN + '% of runs</span>';
  $('ufootnote').textContent = unitsFootnote();
  wireCopyVerdict($('uverdict'));

  /* ---------- table ---------- */
  const touched = r => [r.name, r.v, r.w, r.needs].some(x => String(x).trim());
  const needsBad = (r, i) => { const x = readNeeds(r.needs, state.items.map(q => q.name), i); return x.unknown.length > 0 || x.ambiguous.length > 0; };
  const flag = (el, bad) => { if(bad) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid'); };
  function flagRow(tr, r, i){
    const t = touched(r);
    flag(tr.querySelector('.ucv input'), t && !readValue(r.v));
    flag(tr.querySelector('.ucw input'), t && !readWeeks(r.w));
    flag(tr.querySelector('.ucn input'), needsBad(r, i));
  }
  const flagAll = () => [...$('urows').querySelectorAll('tr:not(.undorow)')].forEach((tr, i) => state.items[i] && flagRow(tr, state.items[i], i));
  function datalists(){
    const holder = $('unames'); holder.textContent = '';
    state.items.forEach((_, i) => {
      const dl = document.createElement('datalist'); dl.id = 'un-' + i;
      state.items.forEach((o, j) => { if(j !== i && o.name.trim()){ const op = document.createElement('option'); op.value = o.name; dl.append(op); } });
      holder.append(dl);
    });
  }
  const glide = fn => { const y = scrollY, old = captureFlip($('urows'), 'data-k'); fn(); if(scrollY !== y) scrollTo(scrollX, y); applyFlip($('urows'), 'data-k', old); };
  function cell(r, i, field, label, cls, cap){
    const td = document.createElement('td'); td.dataset.label = label; td.className = cls;
    const inp = document.createElement('input'); inp.className = 'uin' + (field === 'needs' ? ' plain' : ''); inp.type = 'text'; inp.value = r[field];
    inp.autocomplete = 'off'; inp.spellcheck = false; inp.setAttribute('aria-label', (r.name.trim() || 'Initiative ' + (i + 1)) + ' ' + cap);
    inp.placeholder = field === 'v' ? '£80k-£140k' : field === 'w' ? '4-6' : '';
    if(field === 'needs') inp.setAttribute('list', 'un-' + i);
    inp.addEventListener('input', () => { r[field] = inp.value; flagRow(inp.closest('tr'), r, i); if(field === 'needs') flagAll(); schedule(120); persist(); });
    td.append(inp); return td;
  }
  function renderRows(){
    const tb = $('urows'); tb.textContent = ''; datalists();
    const undoRow = () => {
      const tr = document.createElement('tr'), td = document.createElement('td');
      tr.className = 'undorow'; td.colSpan = 5; tr.dataset.k = 'undo';
      const what = document.createElement('span'); what.className = 'undowhat'; what.textContent = 'Removed ' + (removed.item.name.trim() || 'an initiative');
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = 'Undo removal';
      b.addEventListener('click', undo); td.append(what, b); tr.append(td); return tr;
    };
    state.items.forEach((r, i) => {
      if(removed && removed.index === i) tb.append(undoRow());
      const tr = document.createElement('tr'); tr.dataset.k = idOf(r);
      const tdn = document.createElement('td'); tdn.dataset.label = 'Initiative';
      const nm = document.createElement('input'); nm.className = 'iname'; nm.value = r.name; nm.placeholder = 'Initiative name'; nm.title = r.name; nm.autocomplete = 'off';
      nm.setAttribute('aria-label', 'Initiative ' + (i + 1) + ' name');
      if(!was.has(r)) was.set(r, r.name);
      nm.addEventListener('input', () => {
        const prev = was.get(r); r.name = nm.value; nm.title = nm.value;
        /* a rename carries the other rows' needs with it (a blank name waits: the old name stays the anchor) */
        if(nm.value.trim()){
          for(const c of renameNeeds(state.items, i, prev, nm.value)){
            state.items[c.index].needs = c.needs;
            $('urows').querySelectorAll('tr:not(.undorow)')[c.index].querySelector('.ucn input').value = c.needs;
          }
          was.set(r, nm.value);
        }
        datalists(); flagAll(); schedule(120); persist();
      });
      tdn.append(nm); tr.append(tdn);
      tr.append(cell(r, i, 'v', 'Value a year', 'ucv', 'value a year'), cell(r, i, 'w', 'Weeks', 'ucw', 'weeks'), cell(r, i, 'needs', 'Needs', 'ucn', 'needs'));
      const tdd = document.createElement('td'), del = document.createElement('button');
      del.className = 'del'; del.type = 'button'; del.textContent = '×'; del.setAttribute('aria-label', 'Remove ' + (r.name || 'initiative'));
      del.addEventListener('click', () => {
        removed = {item: r, index: i};
        glide(() => { state.items.splice(i, 1); renderRows(); });
        schedule(50); persist();
        $('urows').querySelector('.undorow button')?.focus({preventScroll: true});
      });
      tdd.append(del); tr.append(tdd); tb.append(tr);
      flagRow(tr, r, i);
    });
    if(removed && removed.index >= state.items.length) tb.append(undoRow());
  }
  function undo(){
    if(!removed) return;
    const {item, index} = removed; removed = null;
    state.items.splice(Math.min(index, state.items.length), 0, item);
    glide(() => renderRows()); schedule(0); persist();
    $('urows').querySelectorAll('tr:not(.undorow)')[Math.min(index, state.items.length - 1)]?.querySelector('.iname')?.focus({preventScroll: true});
  }

  /* ---------- results ---------- */
  const problemText = w => w.text && w.kind === 'unreadable' ? w.text : w.message;
  /* The plan is worked out off the main thread (units-worker.js, the same planUnits). An edit asks for a run; the previous verdict and
     rows stay on screen, dimmed if the run takes over 100ms, until the figures for this table arrive. A table already worked out
     is drawn at once from the memo. With no worker the same function runs here, and the sequencer answers before request returns. */
  const pend = createSimPending({host: $('uresultcard')});
  const memo = new Map();
  const remember = (key, R) => { memo.delete(key); memo.set(key, R); if(memo.size > 8) memo.delete(memo.keys().next().value); };
  const seqr = createSimSequencer({
    spawn({message, failure}){
      try{
        const w = new Worker(new URL('./units-worker.js', import.meta.url), {type: 'module'});
        w.onmessage = ({data}) => message(data);
        w.onerror = failure; w.onmessageerror = failure;
        return w;
      }catch(e){ return null; }
    },
    runSync: payload => planUnits(payload),
    onResult(key, R){ remember(key, R); paint(R); pend.end(); },
    onError(){ pend.fail(); },
  });
  function render(){
    const payload = {items: state.items.map(r => ({name: r.name, v: r.v, w: r.w, needs: r.needs})), cap: state.cap}, key = JSON.stringify(payload);
    const hit = memo.get(key);
    if(hit){ seqr.cancel(); paint(hit); pend.end(); return; }
    pend.begin();
    seqr.request(key, payload);
  }
  function paint(R){
    last = R;
    const lines = R.warnings.map(problemText), shown = lines.slice(0, 6);
    $('uproblems').textContent = '';
    for(const t of shown){ const sp = document.createElement('span'); sp.textContent = t; $('uproblems').append(sp); }
    if(lines.length > 6){ const sp = document.createElement('span'); sp.textContent = 'and ' + (lines.length - 6) + ' more.'; $('uproblems').append(sp); }
    const has = R.readable > 0;
    $('uph').hidden = has; $('uresults').hidden = !has;
    if(!has){onRender(R);return;}
    $('ufootnote').textContent = unitsFootnote(R);
    const v = lastVerdict = unitsVerdict(R);
    paintVerdict($('uverdict'), v.headline, v.fig);
    $('usubverdict').textContent = v.body.trim();
    const holder = $('urrows'), old = captureFlip(holder, 'data-item-idx');
    holder.innerHTML = unitsResultRows(R);
    applyFlip(holder, 'data-item-idx', old);
    onRender(R);
  }
  function schedule(ms){ clearTimeout(timer); timer = setTimeout(() => { timer = null; render(); }, ms); }

  $('uaddrow').addEventListener('click', () => {
    state.items.push({name: '', v: '', w: '', needs: ''});
    renderRows();
    const added = [...$('urows').querySelectorAll('tr:not(.undorow)')].at(-1);
    added.classList.add('row-in'); added.querySelector('.iname').focus();
    schedule(50); persist();
  });
  $('ucap').addEventListener('input', () => { const c = parseFloat($('ucap').value); if(c > 0){ state.cap = c; schedule(120); persist(); } });
  $('ucap').addEventListener('change', () => { $('ucap').value = state.cap; });

  /* ---------- paste ---------- */
  const open = () => $('upastebox').classList.contains('open');
  function setPaste(on, focus = true){ $('upastebox').classList.toggle('open', on); $('upastebtn').setAttribute('aria-expanded', String(on)); if(on && focus) $('upastearea').focus(); }
  $('upastebtn').setAttribute('aria-expanded', 'false');
  $('upastebtn').addEventListener('click', () => setPaste(!open()));
  document.addEventListener('keydown', e => {
    if(e.key === 'Escape' && open() && ($('upastebox').contains(document.activeElement) || document.activeElement === $('upastebtn'))){
      e.preventDefault(); setPaste(false); $('upastebtn').focus({preventScroll: true});
    }
  });
  $('upastego').addEventListener('click', () => {
    const result = parseUnitsPaste($('upastearea').value), parts = unitsPasteParts(result), message = parts.length;
    $('uperr').textContent = '';
    parts.forEach((p, i) => { const sp = document.createElement('span'); sp.className = 'pm-' + p.kind; sp.textContent = (i && !p.attach ? ' ' : '') + p.t; $('uperr').append(sp); });
    if(!result.items.length) return;
    removed = null; state.items = result.items; renderRows();
    if(!message){ setPaste(false, false); $('upastearea').value = ''; }
    $('urows').querySelector('.iname')?.focus({preventScroll: true});
    schedule(50); persist();
  });

  /* ---------- copy ---------- */
  let copyTimer = 0;
  $('ucopydoc').addEventListener('click', async () => {
    clearTimeout(timer); timer = null; render();
    await new Promise(done => pend.whenFinal(done));
    if(!last || !last.readable) return;
    const info = {result: last, verdict: unitsVerdict(last), items: state.items.map(r=>({...r}))};
    const snapshot = figure?.(last);
    const link = await hashLink();
    const txt = unitsMarkdown({...info,link}) + (snapshot||'');
    const say = t => { $('uexportstatus').textContent = t; $('uexportstatus').hidden = !t; };
    say('');
    try{
      await navigator.clipboard.writeText(txt);
      if(figure)say(snapshot?'Copied the table and allocation figure.':'Copied the table only.');
      $('ucopydoc').textContent = 'Copied';
      clearTimeout(copyTimer); copyTimer = setTimeout(() => { $('ucopydoc').textContent = 'Copy as Markdown'; }, 2000);
    }catch(e){ say('This browser blocked the copy. Copy the Markdown from the dialog.'); prompt('Copy the Markdown:', txt); }
  });

  /* ---------- what the page needs ---------- */
  const load = ({items, cap}) => {
    removed = null; state.items = rowsOf(items); state.cap = cap; $('ucap').value = cap;
    renderRows(); schedule(50); persist();
  };
  $('ucap').value = state.cap;
  renderRows(); render();
  return {
    state, render, schedule,
    async finalPlan(){
      if(timer){ clearTimeout(timer); timer = null; render(); }
      await new Promise(done => pend.whenFinal(done));
      if(!timer && $('uresultcard').dataset.sim === 'final') return last;
    },
    pending: () => !!timer || !pend.isFinal(),
    /* the phone read-out: the row being edited first (the bar is one line and the end is what gets cut), then the headline */
    liveText(el){
      if(!last || !last.readable || !lastVerdict) return '';
      const tr = el?.closest?.('#urows tr:not(.undorow)'), at = tr ? [...$('urows').querySelectorAll('tr:not(.undorow)')].indexOf(tr) : -1;
      const x = last.items.find(y => y.i === at);
      return (x ? x.name + ': in ' + pctStr(x.pIn) + ' · ' : '') + lastVerdict.headline;
    },
    link: () => unitsToLink(state),
    set(units){ removed = null; state.items = units.items.map(r => ({...r})); state.cap = units.cap; $('ucap').value = state.cap; renderRows(); render(); },
    blank: () => load({items: UNITS_STARTER.items, cap: UNITS_STARTER.cap}),
    examples: UNITS_EXAMPLES.map(ex => ({name: ex.name, pick: () => load(ex)})),
  };
}
