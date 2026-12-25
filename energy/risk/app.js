/* /risk (E2): the browser shell around the payoff instrument. deal.js and instrument.js are pure;
   this module owns the DOM, the canvas, motion, the controls sheet, the URL and exports.
   Motion: the year's rank is continuous, so playing the years is one sweep from the worst to the
   best; every displayed curve eases toward its target, and the axis is fixed for an input set so
   nothing rescales mid-sweep. Reduced motion snaps. */
import {SCENES, sceneOf, RANGES, KINDS, FEE, CONTRACT, runDeal, TRIES} from './deal.js';
import {restingView, scene, paintCanvas, toSVG, summary, palette, geometry, rankAtX, atRank, rankName, k$, signed, pct, BINS, XS, R0, R1, markdown, receipt} from './instrument.js';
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

const fmt = v => (+v).toLocaleString('en-GB', {maximumFractionDigits: 0});
const feeText = p => k => p[k] ? k$(p[k]) + ' a year' : 'None';
/* The controls, by tab. Each row names an input of deal.js; its range comes from RANGES. A row
   with `only` belongs to one kind of contract. */
const TABS = [
  {k: 'market', n: 'Market', rows: [
    {k: ['lo', 'hi'], n: 'Merchant revenue in most years', v: p => `£${fmt(p.lo)}k–${fmt(p.hi)}k`},
    {h: '9 years in 10 fall between these two, per MW of battery a year.'},
    {k: 'debt', n: 'Debt service', v: p => p.debt ? k$(p.debt) + ' a year' : 'None'},
    {h: 'What the loan needs each year. A year below it is short.'},
  ]},
  {k: 'deal', n: 'Contract', rows: [
    {kinds: true},
    {only: 'floor', h: 'You are paid at least the floor. Above it you keep a share of what the market pays.'},
    {only: 'floor', k: 'F', n: 'Floor', v: p => k$(p.F)},
    {only: 'floor', k: 'keep', n: 'You keep above it', v: p => p.keep + '%'},
    {only: 'floor', k: 'ffee', n: 'Fee', v: p => feeText(p)('ffee')},
    {only: 'floor', fair: true},
    {only: 'toll', h: 'One fixed payment every year, whatever the market pays.'},
    {only: 'toll', k: 'T', n: 'Fixed payment', v: p => k$(p.T)},
    {only: 'toll', k: 'tfee', n: 'Fee', v: p => feeText(p)('tfee')},
    {only: 'toll', fair: true},
    {only: 'insure', h: 'You stay merchant. Below a level, the cover pays the shortfall, up to a limit.'},
    {only: 'insure', k: 'A', n: 'Pays below', v: p => k$(p.A)},
    {only: 'insure', k: 'L', n: 'Pays at most', v: p => k$(p.L)},
    {only: 'insure', k: 'prem', n: 'Premium', v: p => feeText(p)('prem')},
    {only: 'insure', fair: true},
  ]},
];
const ROWS = TABS.flatMap(t => t.rows.filter(r => r.k));
const keysOf = r => Array.isArray(r.k) ? r.k : [r.k];
const PLAY_MS = 9000, START = .1;

if(typeof document !== 'undefined') boot();

async function boot(){
  const $ = id => document.getElementById(id);
  const cv = $('cv'), ctx = cv.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let S = {scene: SCENES[0].key, p: {...SCENES[0].p}, t: START, tT: START, tab: 'deal', pin: null};
  let R = runDeal(S.p), booted = false, playing = false, dragging = false, resumeAt = null;
  const urlDirty = stateChangedFromBoot();

  /* ---- controls ---- */
  $('scenes').innerHTML = SCENES.map(s => `<button class="chip" type="button" data-s="${s.key}" aria-pressed="false">${s.label}</button>`).join('');
  $('tabs').innerHTML = TABS.map(t => `<button type="button" role="tab" id="tab-${t.k}" aria-controls="pane-${t.k}" data-t="${t.k}">${t.n}<sup></sup></button>`).join('');
  const range = k => `min="${RANGES[k][0]}" max="${RANGES[k][1]}" step="${RANGES[k][2]}"`;
  const only = r => r.only ? ` data-only="${r.only}"` : '';
  const isFee = k => Object.values(FEE).includes(k);
  $('panes').innerHTML = TABS.map(t => `<div class="ins-pane" role="tabpanel" id="pane-${t.k}" aria-labelledby="tab-${t.k}">${t.rows.map(r =>
    r.kinds ? `<div class="rk-kinds" role="radiogroup" aria-label="Contract">${Object.entries(KINDS).map(([k, n]) => `<button type="button" role="radio" data-kind="${k}" aria-checked="false">${n}</button>`).join('')}</div>`
    : r.fair ? `<p class="rk-hint" id="fair-${r.only}"${only(r)}></p>`
    : r.h ? `<p class="rk-hint"${only(r)}>${r.h}</p>`
    : Array.isArray(r.k)
    ? `<div class="knob" id="row-${r.k[0]}"><div class="lbl"><span>${r.n}</span><output id="o-${r.k[0]}"></output></div><div class="dual">${r.k.map((k, i) => `<input type="range" id="k-${k}" ${range(k)} aria-label="${r.n}, ${i ? 'high' : 'low'}">`).join('')}</div></div>`
    : `<div class="knob" id="row-${r.k}"${only(r)}><label for="k-${r.k}">${r.n}<output id="o-${r.k}" for="k-${r.k}"></output></label><span class="rk-slot"><input type="range" id="k-${r.k}" ${range(r.k)}>${isFee(r.k) ? `<i class="rk-tick" id="tick-${r.k}" hidden></i>` : ''}</span></div>`).join('')}`
    + (t.k === 'deal' ? '<button class="btn ins-reset" type="button" id="pin" aria-pressed="false">Pin to compare</button>' : '')
    + '<button class="btn ins-reset" type="button" data-reset>Reset to this contract</button></div>').join('');
  $('tries').innerHTML = TRIES.map((t, i) => `<li id="try${i}">${t.n}<small>${t.w}</small></li>`).join('');
  const sceneP = () => sceneOf(S.scene).p;
  const changed = k => S.p[k] !== sceneP()[k];
  function showTab(k){
    S.tab = k; keepView(k);
    for(const t of TABS){ const b = $('tab-' + t.k); b.setAttribute('aria-selected', t.k === k); b.tabIndex = t.k === k ? 0 : -1; $('pane-' + t.k).hidden = t.k !== k; }
  }
  function syncKnobs(){
    for(const r of ROWS) for(const k of keysOf(r)) $('k-' + k).value = S.p[k];
    for(const c of document.querySelectorAll('#scenes .chip')){ const on = c.dataset.s === S.scene; c.setAttribute('aria-pressed', on); c.classList.toggle('on', on); }
    for(const b of document.querySelectorAll('[data-kind]')){ const on = b.dataset.kind === S.p.kind; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; }
    for(const e of document.querySelectorAll('#panes [data-only]')) e.hidden = e.dataset.only !== S.p.kind;
  }
  function useScene(k){ stopPlay(); S.scene = sceneOf(k).key; S.p = {...sceneOf(k).p}; $('note').hidden = true; syncKnobs(); update(); }

  /* ---- the model ---- */
  function update(){
    R = runDeal(S.p, S.pin);
    for(const r of ROWS){ const ks = keysOf(r); $('o-' + ks[0]).textContent = r.v(S.p); $('row-' + ks[0]).classList.toggle('changed', ks.some(changed)); }
    const counts = {market: ['lo', 'hi'].some(changed) + changed('debt'), deal: changed('kind') + ROWS.filter(r => r.only === S.p.kind && changed(r.k)).length};
    for(const t of TABS) $('tab-' + t.k).querySelector('sup').textContent = counts[t.k] || '';
    $('avg').textContent = signed(-R.cost);
    $('avgpin').textContent = R.pin ? 'pinned ' + signed(-R.pin.cost) : '';
    $('shortstat').hidden = !(S.p.debt > 0);
    $('short').textContent = pct(R.shortC);
    $('shortwas').textContent = Math.abs(R.shortC - R.shortM) >= .005 ? 'was ' + pct(R.shortM) : '';
    /* the fee at which the contract costs nothing on average, and its mark on the fee's slider */
    const fk = FEE[S.p.kind], word = S.p.kind === 'insure' ? 'premium' : 'fee', [lo, hi] = RANGES[fk], f = (R.fair - lo) / (hi - lo);
    $('fair-' + S.p.kind).textContent = R.fair >= .05 ? `Break-even ${word}: ${k$(R.fair)} a year.` : `Break-even ${word}: none. The terms alone cost you ${k$(-R.fair)} a year.`;
    for(const k of Object.values(FEE)){ const t = $('tick-' + k); t.hidden = k !== fk || !(f >= 0 && f <= 1); t.style.setProperty('--f', Math.max(0, Math.min(1, f))); }
    $('pin').textContent = S.pin ? 'Unpin' : 'Pin to compare'; $('pin').setAttribute('aria-pressed', !!S.pin);
    TRIES.forEach((t, i) => $('try' + i).classList.toggle('done', t.ok(R)));
    const n = Object.keys(S.p).filter(changed).length;
    paintMetrics($('metrics'), sceneOf(S.scene).label, [n ? `${n} ${n === 1 ? 'change' : 'changes'}` : '', `merchant £${fmt(S.p.lo)}k–${fmt(S.p.hi)}k a year`]);
    lastLive = ''; kick(); save();
  }

  /* ---- display values glide toward their targets ---- */
  const disp = {hi: 0, lo: 0, xlo: 0, xhi: 0, mer: new Float64Array(BINS), con: new Float64Array(BINS), pay: new Float64Array(XS),
    gcon: new Float64Array(BINS), gpay: new Float64Array(XS), pinOn: false, init: false};
  function glide(k){
    let moving = false;
    const m = (a, b) => { const d = b - a; if(Math.abs(d) > 1e-3 * (Math.abs(b) + 1)) moving = true; return a + d * k; };
    const rest = restingView(R, S.t), first = !disp.init;
    for(const key of ['hi', 'lo', 'xlo', 'xhi']) disp[key] = first ? rest[key] : m(disp[key], rest[key]);
    for(const key of ['mer', 'con', 'pay']) for(let i = 0; i < rest[key].length; i++) disp[key][i] = first ? rest[key][i] : m(disp[key][i], rest[key][i]);
    /* a pin that has just appeared has no ghost to glide from: it snaps */
    if(rest.gcon){ const snap = !disp.pinOn || first; for(let j = 0; j < BINS; j++) disp.gcon[j] = snap ? rest.gcon[j] : m(disp.gcon[j], rest.gcon[j]); for(let i = 0; i < XS; i++) disp.gpay[i] = snap ? rest.gpay[i] : m(disp.gpay[i], rest.gpay[i]); }
    disp.pinOn = !!rest.gcon; disp.init = true;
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
  const view = () => ({hi: disp.hi, lo: disp.lo, xlo: disp.xlo, xhi: disp.xhi, t: S.t, mer: disp.mer, con: disp.con, pay: disp.pay,
    gcon: disp.pinOn ? disp.gcon : null, gpay: disp.pinOn ? disp.gpay : null});
  function draw(){
    if(!W || !disp.init) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintCanvas(ctx, scene(R, view(), {width: W, height: H, C, P, measure, font: String(SANS), numberFont: String(MONO_FONT)}));
  }
  let lastLive = '';
  function readouts(){
    if(!disp.init) return;
    $('you').textContent = k$(atRank(disp.con, S.t));
    $('merch').textContent = k$(atRank(disp.mer, S.t));
    { const n = rankName(S.t); $('yr').innerHTML = `<span class="rk-l">in ${n}</span><span class="rk-s">${n.replace(/^the | year in 100$/g, m => m === 'the ' ? '' : ' of 100')}</span>`; }
    const r = Math.round(S.tT * 100) / 100, key = r + '|' + R.cost + '|' + R.shortC + '|' + (R.pin?.cost ?? '');
    if(key !== lastLive && !playing && booted){ lastLive = key; $('live').textContent = summary(R, r); }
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
    if(playing){ S.t = Math.min(R1, S.t + dt / PLAY_MS * (R1 - R0)); S.tT = S.t; if(S.t >= R1){ stopPlay(); resumeAt = null; } }
    else if(!dragging){ S.t += (S.tT - S.t) * (still.matches ? 1 : 1 - Math.exp(-dt / 90)); if(Math.abs(S.tT - S.t) < .0005) S.t = S.tT; }
    const moving = glide(still.matches ? 1 : 1 - Math.exp(-dt / 110));
    draw(); readouts();
    if(moving || playing || S.t !== S.tT) raf = requestAnimationFrame(tick);
  }

  /* ---- interaction: either panel scrubs the year, arrows step it ---- */
  const rAt = e => rankAtX(geometry(W, H), e.clientX - cv.getBoundingClientRect().left, view());
  cv.addEventListener('pointerdown', e => { stopPlay(); dragging = true; S.t = S.tT = rAt(e); kick(); });
  addEventListener('pointermove', e => { if(dragging){ S.t = S.tT = rAt(e); kick(); } });
  const endDrag = () => { if(!dragging) return; dragging = false; S.tT = Math.round(S.t * 100) / 100; kick(); save(); };
  addEventListener('pointerup', endDrag); addEventListener('pointercancel', endDrag);
  cv.addEventListener('keydown', e => {
    const d = {ArrowLeft: -.01, ArrowRight: .01, ArrowDown: -.01, ArrowUp: .01, PageDown: -.1, PageUp: .1}[e.key];
    let v = null;
    if(d !== undefined) v = Math.round(S.tT * 100) / 100 + (e.shiftKey ? d * 10 : d);
    else if(e.key === 'Home') v = R0; else if(e.key === 'End') v = R1;
    if(v === null) return;
    e.preventDefault(); stopPlay(); S.tT = Math.max(R0, Math.min(R1, Math.round(v * 100) / 100)); kick(); save();
  });
  for(const r of ROWS){
    const ks = keysOf(r);
    for(const k of ks) $('k-' + k).addEventListener('input', e => {
      let v = +e.target.value;
      if(ks.length === 2){ const [lo, hi] = ks; if(k === lo && v > S.p[hi]) v = S.p[hi]; if(k === hi && v < S.p[lo]) v = S.p[lo]; e.target.value = v; }
      S.p[k] = v; update();
    });
  }
  const kinds = document.querySelector('.rk-kinds');
  const setKind = k => { S.p.kind = k; syncKnobs(); update(); document.querySelector(`[data-kind="${k}"]`).focus(); };
  kinds.addEventListener('click', e => { const b = e.target.closest('[data-kind]'); if(b && b.dataset.kind !== S.p.kind) setKind(b.dataset.kind); });
  kinds.addEventListener('keydown', e => {
    if(!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const ks = Object.keys(KINDS), i = ks.indexOf(S.p.kind), back = e.key === 'ArrowLeft' || e.key === 'ArrowUp';
    setKind(ks[(i + (back ? ks.length - 1 : 1)) % ks.length]);
  });
  $('pin').addEventListener('click', () => { S.pin = S.pin ? null : Object.fromEntries(CONTRACT.map(k => [k, S.p[k]])); update(); });
  $('scenes').addEventListener('click', e => { const b = e.target.closest('.chip'); if(b) useScene(b.dataset.s); });
  $('panes').addEventListener('click', e => { if(e.target.closest('[data-reset]')) useScene(S.scene); });
  function setPlayUI(){
    $('play').setAttribute('aria-pressed', playing);
    $('playicon').setAttribute('d', playing ? 'M3 1.5h3v11H3zM8 1.5h3v11H8z' : 'M3 1.5v11l9-5.5z');
    $('playtxt').textContent = playing ? 'Pause' : 'Play the years';
    $('play').setAttribute('aria-label', playing ? 'Pause' : 'Play the years');
  }
  function stopPlay(){ resumeAt = null; if(playing){ playing = false; S.tT = Math.round(S.t * 100) / 100; setPlayUI(); kick(); save(); } }
  $('play').addEventListener('click', () => {
    if(playing){ const at = S.t; stopPlay(); resumeAt = at; return; }
    /* a fresh press plays every year from the worst; after a pause it carries on */
    S.t = resumeAt ?? R0; resumeAt = null;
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
  const state = () => encodeState({scene: S.scene, p: S.p, rank: S.tT, pin: S.pin});
  function save(){
    if(!booted || playing || dragging) return;
    clearTimeout(hashTimer);
    const saved = state();
    if(urlDirty(saved)) hashTimer = setTimeout(() => writeHashState(saved), 400);   // an untouched page leaves its URL clean
  }
  const shareLink = () => modelLink('risk', state());
  wireModelLink(shareLink);
  provide({examples: SCENES.map(s => ({name: s.label, pick: () => useScene(s.key)}))});

  /* ---- exports: the resting picture, drawn in the house face ---- */
  const exportSvg = () => {
    if(!houseFontReady()) return null;
    const c = themeColors(), r = Math.round(S.tT * 100) / 100, label = sceneOf(S.scene).label;
    const svg = toSVG(scene(R, restingView(R, r), {width: 1200, height: 540, C, P, measure, font: String(SANS), numberFont: String(MONO_FONT)}), {title: 'Risk transfer: ' + summary(R, r), bg: c.bg});
    return embedHouseFont(withReceipt(withHeader(svg, {kicker: 'Energy', title: 'Risk transfer', sub: summary(R, r), displayFont: String(SERIF), bodyFont: String(SANS), measure, date: exportDate(), colors: c}),
      {font: '13px ' + GENERIC, lines: receipt(R, label), limitation: 'A teaching model: one representative year on a lognormal range, no counterparty credit, no availability terms, deductibles or basis risk.', link: shareLink(), colors: c, measure}));
  };
  wireExports({
    buttons: {dlsvg: $('dlsvg'), dlpng: $('dlpng'), copypng: $('copypng'), copymd: $('copydoc')},
    print: true,
    getSvg: exportSvg,
    getMarkdown: () => markdown(R, Math.round(S.tT * 100) / 100, sceneOf(S.scene).label) + '\n\n[Open this model](' + shareLink() + ')',
    slug: () => 'risk-transfer',
  });

  /* ---- theme and font ---- */
  onThemeChange(() => { colours(); draw(); });
  visualType({setFaces, redraw: draw});
  loadHouseFont().then(() => { useHouseLive(); draw(); }, () => {
    const line = $('exportstatus');
    line.textContent = 'The font did not load, so exports are not available. Reload the page to try again.'; line.hidden = false;
  });

  /* ---- boot: a link's state, else a draft from the earlier tool, else the first contract ---- */
  const hash = await readHashState();
  const restored = decodeState(hash);
  noteUnreadableLink(restored);
  const note = text => { $('note').textContent = text; $('note').hidden = false; };
  const RANGES_NOTE = ' Values beyond the sliders moved to their nearest end.';
  const upgradeNote = (o, what) => o.unit ? `${what} priced in another unit. Risk transfer works in £k per MW a year, so it opens at its first contract.`
    : `${what} opens with its merchant range and its first contract${o.pin ? ', with its second pinned to compare' : ''}.` + (o.clamped ? RANGES_NOTE : '');
  if(restored){
    S = {...S, scene: restored.scene, p: restored.p, t: restored.rank, tT: restored.rank, pin: restored.pin};
    if(restored.upgraded) note(upgradeNote(restored, 'This link from the earlier Risk transfer'));
  }else if(!location.hash || location.hash.length < 2){
    const moved = await adoptDraft();
    if(moved){ S = {...S, p: moved.p, pin: moved.pin}; note(moved.text); writeHashState(state()); }   // a reload keeps it
  }
  await houseFontOrTimeout(300);
  colours(); showTab(lastView(TABS.map(t => t.k)) || S.tab); syncKnobs(); setSheet(false);
  booted = true;
  update(); size();
  document.querySelector('main').removeAttribute('data-boot');

  /* The earlier tool kept a draft of its source text in this browser. It opens here once and moves
     into Your work as a saved copy (its text unchanged, so it can still be read), so a later visit
     opens the first contract as usual. */
  async function adoptDraft(){
    let text = null;
    try{ text = localStorage.getItem('risk-src'); }catch{ return null; }
    const old = fromSource(text);
    if(!old) return null;
    const name = (text.match(/^title:\s*(.+)$/im)?.[1].trim() || 'Risk transfer draft').slice(0, 120);
    const opens = upgradeNote(old, 'Your draft from the earlier Risk transfer');
    try{
      savedCopies().add({id: 'risk-draft-' + Date.now().toString(36), tool: 'risk', name, hash: await encodeHash({t: text}), savedAt: Date.now()});
      localStorage.removeItem('risk-src');
      return {p: old.p, pin: old.pin, text: opens + ` It is kept in Your work as “${name}”.`};
    }catch{
      return {p: old.p, pin: old.pin, text: opens};
    }
  }
}
