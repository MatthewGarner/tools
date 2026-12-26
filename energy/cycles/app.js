/* /cycles (E1): the browser shell around the life instrument. life.js and instrument.js are pure;
   this module owns the DOM, the canvas, motion, the controls sheet, the URL and exports.
   Motion: the year is continuous, so playing the life is one sweep in which the year's chances,
   the cut and the price glide; every displayed value eases toward its target, and the price axis
   is fixed for an input set so nothing rescales mid-sweep. Reduced motion snaps. */
import {SCENES, sceneOf, RANGES, runLife, TRIES} from './life.js';
import {frameAt, restingView, scene, paintCanvas, toSVG, summary, palette, geometry, yearAtX, gbp, money, count, BINS, markdown, receipt, scales} from './instrument.js';
import {encodeState, decodeState, fromSource} from './state.js';
import {modelLink, withReceipt} from '../../assets/energy-receipt.js';
import {withHeader, exportDate} from '../../assets/energy-header.js';
import {wireModelLink} from '../../assets/energy-interaction.js';
import {readHashState, writeHashState, encodeHash} from '../../assets/series.js';
import {keepView, lastView} from '../../assets/last-view.js';
import {stateChangedFromBoot, noteUnreadableLink} from '../../assets/hash-boot.js';
import {measure, themeColors, onThemeChange, isDark} from '../../assets/app-common.js';
import {wireExports} from '../../assets/exports.js';
import {loadHouseFont, houseFontReady, embedHouseFont, houseFontOrTimeout} from '../../assets/house-font.js';
import {offer as provide, store as savedCopies} from '../../assets/recent-ui.js';
import {paintMetrics} from '../../assets/verdict.js';
import './face-house.js';
import {visualType} from '../../assets/tool-visual-type.js';
import {useHouseLive, SANS, GENERIC, setFaces, SERIF, MONO_FONT} from './face.js';

const fmt = (v, d = 0) => (+v).toLocaleString('en-GB', {maximumFractionDigits: d, minimumFractionDigits: d});
const signed = (v, d = 0) => (v > 0 ? '+' : v < 0 ? '−' : '') + fmt(Math.abs(v), d);
/* The controls, by tab. Each row names an input of life.js; its range comes from RANGES. */
const TABS = [
  {k: 'market', n: 'Market', rows: [
    {k: ['lo', 'hi'], n: 'Spread on most days', v: p => `£${fmt(p.lo)}–${fmt(p.hi)}/MWh`},
    {k: 'second', n: 'Second cycle', v: p => p.second ? `${p.second}% of the first` : 'None'},
    {k: 'charge', n: 'Charge price', v: p => `£${fmt(p.charge)}/MWh`},
    {k: 'drift', n: 'Spreads change', v: p => p.drift ? `${signed(p.drift, p.drift % 1 ? 1 : 0)}% a year` : 'Not at all'},
  ]},
  {k: 'battery', n: 'Battery', rows: [
    {k: 'mwh', n: 'Energy', v: p => `${fmt(p.mwh)} MWh`},
    {k: 'rte', n: 'Round-trip efficiency', v: p => p.rte + '%'},
    {k: 'fade', n: 'Wear per cycle', v: p => p.fade ? `${fmt(p.fade, 4)}% (80% at ${fmt(Math.round(20 / p.fade / 100) * 100)})` : 'None'},
    {k: 'cal', n: 'Ageing per year', v: p => p.cal ? `${fmt(p.cal, 1)}% a year` : 'None'},
    {h: 'Top up capacity'},
    {k: 'aug', n: 'Cost', v: p => `£${fmt(p.aug)}/kWh`},
    {k: 'augAt', n: 'Top up in', v: p => p.augAt ? 'year ' + p.augAt : 'Never'},
    {best: true},
  ]},
  {k: 'warranty', n: 'Warranty', rows: [
    {k: 'budget', n: 'Cycles allowed', v: p => `${fmt(p.budget)} (${fmt(p.budget / p.years / 365, 1)} a day)`},
    {k: 'years', n: 'Over', v: p => p.years + ' years'},
    {h: 'Money'},
    {k: 'disc', n: 'Discount rate', v: p => `${fmt(p.disc, p.disc % 1 ? 1 : 0)}% a year`},
  ]},
];
const ROWS = TABS.flatMap(t => t.rows.filter(r => r.k));
const keysOf = r => Array.isArray(r.k) ? r.k : [r.k];
const PLAY_MS = 9000;

if(typeof document !== 'undefined') boot();

async function boot(){
  const $ = id => document.getElementById(id);
  const cv = $('cv'), ctx = cv.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let S = {scene: SCENES[0].key, p: {...SCENES[0].p}, t: 0, tT: 0, tab: 'market'};
  let R = runLife(S.p), base = R, booted = false, playing = false, dragging = false, resumeAt = null;
  const urlDirty = stateChangedFromBoot();

  /* ---- controls ---- */
  $('scenes').innerHTML = SCENES.map(s => `<button class="chip" type="button" data-s="${s.key}" aria-pressed="false">${s.label}</button>`).join('');
  $('tabs').innerHTML = TABS.map(t => `<button type="button" role="tab" id="tab-${t.k}" aria-controls="pane-${t.k}" data-t="${t.k}">${t.n}<sup></sup></button>`).join('');
  const range = k => `min="${RANGES[k][0]}" max="${RANGES[k][1]}" step="${RANGES[k][2]}"`;
  $('panes').innerHTML = TABS.map(t => `<div class="ins-pane" role="tabpanel" id="pane-${t.k}" aria-labelledby="tab-${t.k}">${t.rows.map(r => r.h ? `<p class="ins-sub">${r.h}</p>`
    : r.best ? '<button class="cy-best" id="best" type="button"></button>'
    : Array.isArray(r.k)
    ? `<div class="knob" id="row-${r.k[0]}"><div class="lbl"><span>${r.n}</span><output id="o-${r.k[0]}"></output></div><div class="dual">${r.k.map((k, i) => `<input type="range" id="k-${k}" ${range(k)} aria-label="${r.n}, ${i ? 'high' : 'low'}">`).join('')}</div></div>`
    : `<div class="knob" id="row-${r.k}"><label for="k-${r.k}">${r.n}<output id="o-${r.k}" for="k-${r.k}"></output></label><input type="range" id="k-${r.k}" ${range(r.k)}></div>`).join('')}<button class="btn ins-reset" type="button" data-reset>Reset to this battery</button></div>`).join('');
  $('tries').innerHTML = TRIES.map((t, i) => `<li id="try${i}">${t.n}<small>${t.w}</small></li>`).join('');
  const sceneP = () => sceneOf(S.scene).p;
  function showTab(k){
    S.tab = k; keepView(k);
    for(const t of TABS){ const b = $('tab-' + t.k); b.setAttribute('aria-selected', t.k === k); b.tabIndex = t.k === k ? 0 : -1; $('pane-' + t.k).hidden = t.k !== k; }
  }
  function syncKnobs(){
    $('k-augAt').max = S.p.years;   // a top-up can only fall inside the life
    for(const r of ROWS) for(const k of keysOf(r)) $('k-' + k).value = S.p[k];
    for(const c of document.querySelectorAll('#scenes .chip')){ const on = c.dataset.s === S.scene; c.setAttribute('aria-pressed', on); c.classList.toggle('on', on); }
  }
  function useScene(k){ stopPlay(); S.scene = sceneOf(k).key; S.p = {...sceneOf(k).p}; base = runLife(sceneP()); $('note').hidden = true; syncKnobs(); update(); }

  /* ---- the model ---- */
  function update(){
    if(S.p.augAt > S.p.years){ S.p.augAt = 0; syncKnobs(); }
    R = runLife(S.p);
    S.tT = Math.min(S.tT, S.p.years - 1); S.t = Math.min(S.t, S.p.years - 1);
    for(const r of ROWS){ const ks = keysOf(r); $('o-' + ks[0]).textContent = r.v(S.p); $('row-' + ks[0]).classList.toggle('changed', ks.some(k => S.p[k] !== sceneP()[k])); }
    for(const t of TABS){ const n = t.rows.filter(r => r.k && keysOf(r).some(k => S.p[k] !== sceneP()[k])).length; $('tab-' + t.k).querySelector('sup').textContent = n || ''; }
    /* the best year to top up, one tap away */
    const best = $('best');
    const gain = `<b>+${money(R.bestGain)} vs never</b>`;
    if(R.worthIt && S.p.augAt === R.best){ best.innerHTML = `Year ${R.best} is the best year to top up ${gain}`; best.disabled = true; }
    else if(R.worthIt){ best.innerHTML = `Top up in year ${R.best}, the best year ${gain}`; best.disabled = false; }
    else { best.textContent = R.best ? `Topping up barely pays at this cost: ${money(R.bestGain)} at most` : 'No year to top up pays at this cost'; best.disabled = true; }
    best.setAttribute('aria-label', best.textContent.replace(/\+(£[\d.,]+[kM]?)/, 'gaining $1'));
    const d = R.npv - base.npv;
    $('delta').textContent = Math.abs(d) >= Math.max(5e4, Math.abs(base.npv) * .002) ? `${d > 0 ? '+' : '−'}${money(Math.abs(d)).slice(1)} vs start` : '';
    $('life').textContent = money(R.npv);
    TRIES.forEach((t, i) => $('try' + i).classList.toggle('done', t.ok(R)));
    const changed = Object.keys(S.p).filter(k => S.p[k] !== sceneP()[k]).length;
    paintMetrics($('metrics'), sceneOf(S.scene).label, [changed ? `${changed} ${changed === 1 ? 'change' : 'changes'}` : '', `${fmt(S.p.mwh)} MWh, ${fmt(S.p.budget)} cycles over ${S.p.years} years`]);
    lastLive = ''; kick(); save();
  }

  /* ---- display values glide toward their targets ---- */
  const disp = {hi: 0, lo: 0, n: 0, curve: new Float64Array(BINS), bars: [], wearBars: [], caps: [], tau: 0, c: 0, rev: 0, life: 0, init: false};
  let frame = null, sc = scales(R);
  function glide(k){
    let moving = false;
    const m = (a, b) => { const d = b - a; if(Math.abs(d) > 1e-3 * (Math.abs(b) + 1)) moving = true; return a + d * k; };
    const rest = restingView(R, S.t);
    sc = {hi: rest.hi, lo: rest.lo};
    /* a different number of years has no bars to glide from: those snap */
    if(!disp.init || disp.bars.length !== rest.bars.length){ disp.bars = [...rest.bars]; disp.wearBars = [...rest.wearBars]; disp.caps = [...rest.caps]; }
    if(!disp.init){ Object.assign(disp, {hi: rest.hi, lo: rest.lo, n: rest.n, tau: rest.tau, c: rest.c, rev: rest.rev, init: true}); disp.curve.set(rest.curve); }
    disp.hi = m(disp.hi, rest.hi); disp.lo = m(disp.lo, rest.lo); disp.n = m(disp.n, rest.n);
    for(let i = 0; i < rest.bars.length; i++){ disp.bars[i] = m(disp.bars[i], rest.bars[i]); disp.wearBars[i] = m(disp.wearBars[i], rest.wearBars[i]); disp.caps[i] = m(disp.caps[i], rest.caps[i]); }
    for(let j = 0; j < BINS; j++) disp.curve[j] = m(disp.curve[j], rest.curve[j]);
    disp.tau = m(disp.tau, rest.tau); disp.c = m(disp.c, rest.c); disp.rev = m(disp.rev, rest.rev);
    frame = rest;
    return moving;
  }

  /* ---- painting ---- */
  let C = {}, P = {}, W = 0, H = 0, dpr = 1;
  const hex = s => /^#[0-9a-f]{6}$/i.test(s) ? [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)) : null;
  const mixHex = (a, b, t) => { const x = hex(a), y = hex(b); return x && y ? '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('') : a; };
  function colours(){
    const c = themeColors();
    C = {ink: c.ink, muted: c.muted, bg: c.bg, line: c.border, hair: mixHex(c.border, c.bg, .55), accent: c.accent, accentInk: c.accentInk};
    P = palette(isDark());
  }
  function size(){
    const r = cv.getBoundingClientRect(); W = r.width; H = r.height; dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); draw();
  }
  const view = () => ({hi: disp.hi, lo: disp.lo, n: disp.n, t: S.t, curve: disp.curve, two: frame.two, bars: disp.bars, wearBars: disp.wearBars, caps: disp.caps, tau: disp.tau, c: disp.c, warr: frame.warr});
  function draw(){
    if(!W || !frame) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintCanvas(ctx, scene(R, view(), {width: W, height: H, C, P, measure, font: String(SANS), numberFont: String(MONO_FONT)}));
  }
  let lastLive = '';
  function readouts(){
    const y = Math.max(0, Math.min(S.p.years - 1, Math.round(S.t)));
    $('price').textContent = gbp(disp.tau);
    $('yr').textContent = 'in year ' + (y + 1);
    $('cycles').textContent = count(disp.c);
    $('earned').textContent = money(disp.rev);
    $('bfill').setAttribute('width', (33 * Math.max(0, Math.min(1, frame.soh))).toFixed(1));
    const yT = Math.round(S.tT), key = yT + '|' + R.Y[yT].tau + '|' + R.npv;
    if(key !== lastLive && !playing && booted){ lastLive = key; $('live').textContent = summary(R, yT); }
  }

  /* ---- the motion loop ---- */
  let raf = 0, last = 0, snapTimer = 0;
  function kick(){
    if(!booted) return;
    if(!raf){ last = performance.now(); raf = requestAnimationFrame(tick); }
    /* a throttled or hidden page still ends on the true picture */
    clearTimeout(snapTimer);
    snapTimer = setTimeout(() => { if(!playing){ S.t = S.tT; glide(1); draw(); readouts(); } }, 500);
  }
  function tick(now){
    raf = 0; const dt = Math.min(64, now - last); last = now;
    const end = S.p.years - 1;
    if(playing){ S.t = Math.min(end, S.t + dt / PLAY_MS * end); S.tT = S.t; if(S.t >= end){ stopPlay(); resumeAt = null; } }
    else if(!dragging){ S.t += (S.tT - S.t) * (still.matches ? 1 : 1 - Math.exp(-dt / 90)); if(Math.abs(S.tT - S.t) < .003) S.t = S.tT; }
    const moving = glide(still.matches ? 1 : 1 - Math.exp(-dt / 110));
    draw(); readouts();
    if(moving || playing || S.t !== S.tT) raf = requestAnimationFrame(tick);
  }

  /* ---- interaction: the years scrub, arrows step ---- */
  const tAt = e => yearAtX(geometry(W, H, S.p.years), e.clientX - cv.getBoundingClientRect().left, S.p.years);
  cv.addEventListener('pointerdown', e => {
    const g = geometry(W, H, S.p.years), x = e.clientX - cv.getBoundingClientRect().left;
    if(x < g.dx0 - g.gap / 2) return;
    stopPlay(); dragging = true; S.t = S.tT = tAt(e); kick();
  });
  addEventListener('pointermove', e => { if(dragging){ S.t = S.tT = tAt(e); kick(); } });
  const endDrag = () => { if(!dragging) return; dragging = false; S.tT = Math.round(S.t); kick(); save(); };
  addEventListener('pointerup', endDrag); addEventListener('pointercancel', endDrag);
  cv.addEventListener('keydown', e => {
    const step = {ArrowLeft: -1, ArrowRight: 1, Home: -99, End: 99}[e.key];
    if(!step) return;
    e.preventDefault(); stopPlay(); S.tT = Math.max(0, Math.min(S.p.years - 1, Math.round(S.tT) + step)); kick(); save();
  });
  for(const r of ROWS){
    const ks = keysOf(r);
    for(const k of ks) $('k-' + k).addEventListener('input', e => {
      let v = +e.target.value;
      if(ks.length === 2){ const [lo, hi] = ks; if(k === lo && v > S.p[hi]) v = S.p[hi]; if(k === hi && v < S.p[lo]) v = S.p[lo]; e.target.value = v; }
      S.p[k] = v;
      if(k === 'years') $('k-augAt').max = v;
      update();
    });
  }
  $('best').addEventListener('click', () => { if(!R.worthIt) return; S.p.augAt = R.best; syncKnobs(); update(); });
  $('scenes').addEventListener('click', e => { const b = e.target.closest('.chip'); if(b) useScene(b.dataset.s); });
  $('panes').addEventListener('click', e => { if(e.target.closest('[data-reset]')) useScene(S.scene); });
  function setPlayUI(){
    $('play').setAttribute('aria-pressed', playing);
    $('playicon').setAttribute('d', playing ? 'M3 1.5h3v11H3zM8 1.5h3v11H8z' : 'M3 1.5v11l9-5.5z');
    $('playtxt').textContent = playing ? 'Pause' : 'Play the life';
    $('play').setAttribute('aria-label', playing ? 'Pause' : 'Play the life');
  }
  function stopPlay(){ resumeAt = null; if(playing){ playing = false; S.tT = Math.round(S.t); setPlayUI(); kick(); save(); } }
  $('play').addEventListener('click', () => {
    if(playing){ const at = S.t; stopPlay(); resumeAt = at; return; }
    /* a fresh press plays the whole life from year 1; after a pause it carries on */
    S.t = resumeAt ?? 0; resumeAt = null;
    S.tT = S.t; playing = true; setPlayUI(); kick();
  });

  /* ---- phone held upright: the controls are a bottom sheet under the sticky instrument ---- */
  const sheetMQ = matchMedia('(max-width:900px) and (orientation:portrait)');
  let open = false;
  const setTop = () => document.documentElement.style.setProperty('--toph', $('top').offsetHeight + 'px');
  function setSheet(o){
    open = !!o && sheetMQ.matches;
    if(open){
      setTop();
      const g = $('top').parentElement.getBoundingClientRect().top + scrollY;
      if(scrollY < g - 1) scrollTo({top: g, behavior: still.matches ? 'auto' : 'smooth'});
    }
    $('knobs').classList.toggle('open', open);
    $('panes').inert = sheetMQ.matches && !open;
    for(const t of TABS) $('tab-' + t.k).setAttribute('aria-expanded', sheetMQ.matches ? String(open && S.tab === t.k) : 'true');
  }
  sheetMQ.addEventListener('change', () => setSheet(false));
  $('close').addEventListener('click', () => setSheet(false));
  $('tabs').addEventListener('click', e => {
    const b = e.target.closest('[role=tab]'); if(!b) return;
    if(sheetMQ.matches && open && S.tab === b.dataset.t) return setSheet(false);
    showTab(b.dataset.t); setSheet(true);
  });
  $('tabs').addEventListener('keydown', e => {
    if(e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const i = TABS.findIndex(t => t.k === S.tab), n = TABS[(i + (e.key === 'ArrowLeft' ? TABS.length - 1 : 1)) % TABS.length].k;
    showTab(n); $('tab-' + n).focus();
  });
  new ResizeObserver(() => { size(); setTop(); }).observe(cv);
  new ResizeObserver(setTop).observe($('top'));

  /* ---- URL, share, save, examples ---- */
  let hashTimer = 0;
  const state = () => encodeState({scene: S.scene, p: S.p, year: S.tT});
  function save(){
    if(!booted || playing || dragging) return;
    clearTimeout(hashTimer);
    const saved = state();
    if(urlDirty(saved)) hashTimer = setTimeout(() => writeHashState(saved), 400);   // an untouched page leaves its URL clean
  }
  const shareLink = () => modelLink('cycles', state());
  wireModelLink(shareLink);
  provide({examples: SCENES.map(s => ({name: s.label, pick: () => useScene(s.key)}))});

  /* ---- exports: the resting picture, drawn in the house face ---- */
  const exportSvg = () => {
    if(!houseFontReady()) return null;
    const c = themeColors(), y = Math.round(S.tT), label = sceneOf(S.scene).label;
    const svg = toSVG(scene(R, restingView(R, y), {width: 1200, height: 540, C, P, measure, font: String(SANS), numberFont: String(MONO_FONT)}), {title: 'Cycle budget: ' + summary(R, y), bg: c.bg});
    return embedHouseFont(withReceipt(withHeader(svg, {kicker: 'Energy', title: 'Cycle budget', sub: summary(R, y), displayFont: String(SERIF), bodyFont: String(SANS), measure, date: exportDate(), colors: c}),
      {font: '13px ' + GENERIC, lines: receipt(R, label), limitation: 'A teaching model: one value per input, spreads on a lognormal curve, linear wear, perfect foresight of each day, no market depth.', link: shareLink(), colors: c, measure}));
  };
  wireExports({
    buttons: {dlsvg: $('dlsvg'), dlpng: $('dlpng'), copypng: $('copypng'), copymd: $('copydoc')},
    print: true,
    getSvg: exportSvg,
    getMarkdown: () => markdown(R, Math.round(S.tT), sceneOf(S.scene).label) + '\n\n[Open this model](' + shareLink() + ')',
    slug: () => 'cycle-budget',
  });

  /* ---- theme and font ---- */
  onThemeChange(() => { colours(); draw(); });
  visualType({setFaces, redraw: draw});
  loadHouseFont().then(() => { useHouseLive(); draw(); }, () => {
    const line = $('exportstatus');
    line.textContent = 'The font did not load, so exports are not available. Reload the page to try again.'; line.hidden = false;
  });

  /* ---- boot: a link's state, else a draft from the earlier tool, else the first battery ---- */
  const hash = await readHashState();
  const restored = decodeState(hash);
  noteUnreadableLink(restored);
  const note = text => { $('note').textContent = text; $('note').hidden = false; };
  const RANGES_NOTE = ' Values beyond the sliders moved to their nearest end.';
  if(restored){
    S = {...S, scene: restored.scene, p: restored.p, t: restored.year, tT: restored.year};
    if(restored.upgraded) note('This link is from the earlier Cycle budget, which took ranges. It opens at the middle of each range.' + (restored.clamped ? RANGES_NOTE : ''));
  }else if(!location.hash || location.hash.length < 2){
    const moved = await adoptDraft();
    if(moved){ S = {...S, p: moved.p}; note(moved.text); writeHashState(encodeState({scene: S.scene, p: S.p, year: 0})); }   // a reload keeps it
  }
  base = runLife(sceneP());
  await houseFontOrTimeout(300);
  colours(); showTab(lastView(TABS.map(t => t.k)) || S.tab); syncKnobs(); setSheet(false);
  booted = true;
  update(); size();
  document.querySelector('main').removeAttribute('data-boot');

  /* The earlier tool kept a draft of its source text in this browser. It opens here once, at the
     middle of each range, and moves into Your work as a saved copy (its text unchanged, so it can
     still be read), so a later visit opens the first battery as usual. */
  async function adoptDraft(){
    let text = null;
    try{ text = localStorage.getItem('cycles-src'); }catch{ return null; }
    const old = fromSource(text);
    if(!old) return null;
    const name = (text.match(/^title:\s*(.+)$/im)?.[1].trim() || 'Cycle budget draft').slice(0, 120);
    try{
      savedCopies().add({id: 'cycles-draft-' + Date.now().toString(36), tool: 'cycles', name, hash: await encodeHash({t: text}), savedAt: Date.now()});
      localStorage.removeItem('cycles-src');
      return {p: old.p, text: `Your draft from the earlier Cycle budget opens at the middle of each range. It is kept in Your work as “${name}”.` + (old.clamped ? RANGES_NOTE : '')};
    }catch{
      return {p: old.p, text: 'Your draft from the earlier Cycle budget opens at the middle of each range.' + (old.clamped ? RANGES_NOTE : '')};
    }
  }
}
