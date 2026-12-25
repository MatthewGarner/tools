/* /frequency (E3): the browser shell around the frequency instrument. engine.js, grid.js and
   instrument.js are pure; this module owns the DOM, the canvas, motion, the controls sheet, the URL
   and exports.
   Motion: the moment is continuous. It rests at the lowest point and follows it as the grid
   changes, until the reader moves it. Replay runs the trip in slow motion, evenly in the stretched
   time, so the first seconds take longest. Every displayed series eases toward its target; the
   scales are fixed for an input set. Reduced motion snaps. */
import {SCENES, START, sceneOf, RANGES, KEYS, runGrid, TRIES, gfmCap, PARTS, sample, T_END} from './grid.js';
import {restingView, scene, paintCanvas, toSVG, summary, outcome, palette, at, atLowest, timeAtX, TU, UT, hz, sec, markdown, receipt, rateWarning, hueOf, shade} from './instrument.js';
import {LOM_ROCOF} from './engine.js';
import {encodeState, decodeState} from './state.js';
import {modelLink, withReceipt} from '../../assets/energy-receipt.js';
import {withHeader, exportDate} from '../../assets/energy-header.js';
import {wireModelLink} from '../../assets/energy-interaction.js';
import {readHashState, writeHashState} from '../../assets/series.js';
import {keepView, lastView} from '../../assets/last-view.js';
import {stateChangedFromBoot, noteUnreadableLink} from '../../assets/hash-boot.js';
import {measure, themeColors, onThemeChange, isDark} from '../../assets/app-common.js';
import {wireExports} from '../../assets/exports.js';
import {loadHouseFont, houseFontReady, embedHouseFont, houseFontOrTimeout} from '../../assets/house-font.js';
import {offer as provide} from '../../assets/recent-ui.js';
import {paintMetrics} from '../../assets/verdict.js';
import './face-house.js';
import {visualType} from '../../assets/tool-visual-type.js';
import {useHouseLive, SANS, GENERIC, setFaces, SERIF, MONO_FONT} from './face.js';

const gwText = v => v ? v.toFixed(1) + ' GW' : 'None';
/* The controls, by tab. Each row names an input of grid.js; its range comes from RANGES. */
const TABS = [
  {k: 'grid', n: 'Grid', rows: [
    {k: 'sync', n: 'Spinning inertia', c: 'sync', v: p => p.sync + ' GVA·s'},
    {h: 'The energy in spinning generators. Less of it, and the same loss falls faster.'},
    {k: 'trip', n: 'Power lost', v: p => p.trip.toFixed(1) + ' GW'},
    {h: 'A large generator or interconnector trips without warning.'},
  ]},
  {k: 'batt', n: 'Batteries', rows: [
    {k: 'dc', n: 'Dynamic Containment', c: 'dc', v: p => gwText(p.dc)},
    {h: 'Acts after a fault: full output by 0.5 Hz below 50, within a second.'},
    {k: 'dm', n: 'Dynamic Moderation', c: 'dm', v: p => gwText(p.dm)},
    {h: 'Fast: full output by 0.2 Hz below 50, within a second.'},
    {k: 'dr', n: 'Dynamic Regulation', c: 'dr', v: p => gwText(p.dr)},
    {h: 'Slow: full output in about ten seconds.'},
    {k: 'gfm', n: 'Grid-forming inertia', c: 'gfm', v: p => !p.gfm ? 'None' : p.gfm > gfmCap(p) ? `${p.gfm} GVA·s (capped at ${gfmCap(p)})` : p.gfm + ' GVA·s'},
    {h: 'Acts like spinning mass from the start. The cap is 20 GVA·s per GW of battery services, with a minimum allowance of 20 GVA·s.'},
  ]},
];
const ROWS = TABS.flatMap(t => t.rows.filter(r => r.k));
const PLAY_MS = 10000;

if(typeof document !== 'undefined') boot();

async function boot(){
  const $ = id => document.getElementById(id);
  const cv = $('cv'), ctx = cv.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let S = {scene: START, p: {...sceneOf(START).p}, t: 0, tT: 0, tab: 'grid', follow: true};
  let R = runGrid(S.p), booted = false, playing = false, paused = false, dragging = false;
  const urlDirty = stateChangedFromBoot();

  /* ---- controls ---- */
  let P = palette(isDark());
  const swatch = k => `<i class="fq-sw" data-part="${k}"></i>`;
  $('scenes').innerHTML = SCENES.map(s => `<button class="chip" type="button" data-s="${s.key}" aria-pressed="false">${s.label}</button>`).join('');
  $('tabs').innerHTML = TABS.map(t => `<button type="button" role="tab" id="tab-${t.k}" aria-controls="pane-${t.k}" data-t="${t.k}">${t.n}<sup></sup></button>`).join('');
  const range = k => `min="${RANGES[k][0]}" max="${RANGES[k][1]}" step="${RANGES[k][2]}"`;
  $('panes').innerHTML = TABS.map(t => `<div class="ins-pane" role="tabpanel" id="pane-${t.k}" aria-labelledby="tab-${t.k}">${t.rows.map(r =>
    r.h ? `<p class="fq-hint">${r.h}</p>`
    : `<div class="knob" id="row-${r.k}"><label for="k-${r.k}"><span>${r.c ? swatch(r.c) : ''}${r.n}</span><output id="o-${r.k}" for="k-${r.k}"></output></label><input type="range" id="k-${r.k}" ${range(r.k)}></div>`).join('')}`
    + '<button class="btn ins-reset" type="button" data-reset>Reset to this grid</button></div>').join('');
  $('pane-grid').insertAdjacentHTML('afterbegin', '<p class="fq-hint" role="status" id="warning"></p>');
  $('tries').innerHTML = TRIES.map((t, i) => `<li id="try${i}">${t.n}<small>${t.w}</small></li>`).join('');
  function paintSwatches(){
    for(const e of document.querySelectorAll('.fq-sw')){
      e.style.background = hueOf(P, e.dataset.part);
      e.style.opacity = shade(e.dataset.part);
    }
  }
  const sceneP = () => sceneOf(S.scene).p;
  const changed = k => S.p[k] !== sceneP()[k];
  function showTab(k){
    S.tab = k; keepView(k);
    for(const t of TABS){ const b = $('tab-' + t.k); b.setAttribute('aria-selected', t.k === k); b.tabIndex = t.k === k ? 0 : -1; $('pane-' + t.k).hidden = t.k !== k; }
  }
  function syncKnobs(){
    for(const r of ROWS) $('k-' + r.k).value = S.p[r.k];
    for(const c of document.querySelectorAll('#scenes .chip')){ const on = c.dataset.s === S.scene; c.setAttribute('aria-pressed', on); c.classList.toggle('on', on); }
  }
  function useScene(k){ endPlay(); S.scene = sceneOf(k).key; S.p = {...sceneOf(k).p}; S.follow = true; syncKnobs(); update(); }

  /* ---- the model ---- */
  function update(){
    R = runGrid(S.p);
    for(const r of ROWS){
      const value = r.v(S.p);
      $('o-' + r.k).textContent = value;
      $('k-' + r.k).setAttribute('aria-valuetext', value);
      $('row-' + r.k).classList.toggle('changed', changed(r.k));
    }
    for(const t of TABS) $('tab-' + t.k).querySelector('sup').textContent = t.rows.filter(r => r.k && changed(r.k)).length || '';
    $('warning').textContent = R.rocof > LOM_ROCOF ? rateWarning : '';
    $('rocof').textContent = hz(R.rocof);
    $('shed').textContent = Math.round(R.shed * 100) + '%';
    TRIES.forEach((t, i) => $('try' + i).classList.toggle('done', t.ok(R)));
    const n = KEYS.filter(changed).length;
    paintMetrics($('metrics'), sceneOf(S.scene).label, [n ? `${n} ${n === 1 ? 'change' : 'changes'}` : '', `${R.E} GVA·s effective inertia, ${S.p.trip.toFixed(1)} GW lost`]);
    if(S.follow){ S.tT = R.nadir.t; if(!disp.init) S.t = S.tT; }
    lastLive = null; kick(); save();
  }

  /* ---- display values glide toward their targets ---- */
  const disp = {init: false};
  let rest = null, restFor = null;   // the target picture, once per input set
  function glide(k){
    let moving = false;
    const m = (a, b) => { const d = b - a; if(Math.abs(d) > 1e-4 * (Math.abs(b) + 1)) moving = true; return a + d * k; };
    if(restFor !== R){ rest = restingView(R, S.t); restFor = R; }
    if(!disp.init){ Object.assign(disp, restingView(R, S.t), {init: true}); return false; }
    if(disp.settled === R) return false;
    for(const key of ['fhi', 'flo', 'phi', 'plo', 'trip']) disp[key] = m(disp[key], rest[key]);
    for(let i = 0; i < R.n; i++){ disp.f[i] = m(disp.f[i], rest.f[i]); for(const q of PARTS) disp.parts[q][i] = m(disp.parts[q][i], rest.parts[q][i]); }
    if(k === 1) disp.settled = R;
    return moving && k !== 1;
  }

  /* ---- painting ---- */
  let C = {}, W = 0, H = 0, dpr = 1;
  const hex = s => /^#[0-9a-f]{6}$/i.test(s) ? [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)) : null;
  const mixHex = (a, b, t) => { const x = hex(a), y = hex(b); return x && y ? '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('') : a; };
  function colours(){
    const c = themeColors();
    C = {ink: c.ink, muted: c.muted, bg: c.bg, line: c.border, hair: mixHex(c.border, c.bg, .55), accent: c.accent, accentInk: c.accentInk};
    P = palette(isDark()); paintSwatches();
  }
  function size(){
    const r = cv.getBoundingClientRect(); W = r.width; H = r.height; dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); draw();
  }
  const view = () => ({fhi: disp.fhi, flo: disp.flo, phi: disp.phi, plo: disp.plo, trip: disp.trip, t: S.t, f: disp.f, parts: disp.parts});
  function draw(){
    if(!W || !disp.init) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintCanvas(ctx, scene(R, view(), {width: W, height: H, C, P, measure, live: true, font: String(SANS), numberFont: String(MONO_FONT)}));
  }
  let lastLive = null;
  function readouts(){
    if(!disp.init) return;
    const t = R.t[sample(S.t)], low = atLowest(R, t);
    $('fnow').textContent = hz(at(disp.f, t)); $('tnow').textContent = 'at ' + sec(t);
    $('tag').textContent = low ? 'the lowest point' : t < R.nadir.t ? 'falling' : 'lowest ' + hz(R.nadir.f) + ' Hz';
    cv.setAttribute('aria-valuenow', sample(t) / 100);
    cv.setAttribute('aria-valuetext', `${sec(t)}, ${hz(at(disp.f, t))} Hz`);
    const key = sample(S.tT);
    if(key !== lastLive && !playing && booted){ lastLive = key; $('live').textContent = summary(R, S.tT); }
  }

  /* ---- the motion loop ---- */
  let raf = 0, last = 0, snapTimer = 0;
  function kick(){
    if(!booted) return;
    if(!raf){ last = performance.now(); raf = requestAnimationFrame(tick); }
    /* a throttled or hidden page still ends on the true picture */
    clearTimeout(snapTimer);
    snapTimer = setTimeout(() => { if(!playing){ S.t = S.tT; glide(1); draw(); readouts(); } }, 600);
  }
  function tick(now){
    raf = 0; const dt = Math.max(0, Math.min(64, now - last)); last = now;
    if(playing){ const u = Math.min(1, TU(S.t) + dt / PLAY_MS); S.t = S.tT = UT(u); if(u >= 1){ endPlay(); } }
    else if(!dragging){ S.t += (S.tT - S.t) * (still.matches ? 1 : 1 - Math.exp(-dt / 90)); if(Math.abs(S.tT - S.t) < .002) S.t = S.tT; }
    const moving = glide(still.matches ? 1 : 1 - Math.exp(-dt / 110));
    draw(); readouts();
    if(moving || playing || S.t !== S.tT) raf = requestAnimationFrame(tick);
  }

  /* ---- interaction: either panel scrubs the moment, arrows step it in the drawn time ---- */
  const tAt = e => timeAtX(W, e.clientX - cv.getBoundingClientRect().left);
  const moveTo = t => { S.follow = false; S.t = S.tT = t; kick(); };
  cv.addEventListener('pointerdown', e => { endPlay(); dragging = true; moveTo(tAt(e)); });
  addEventListener('pointermove', e => { if(dragging) moveTo(tAt(e)); });
  const endDrag = () => { if(!dragging) return; dragging = false; S.tT = Math.round(S.t * 100) / 100; kick(); save(); };
  addEventListener('pointerup', endDrag); addEventListener('pointercancel', endDrag);
  cv.addEventListener('keydown', e => {
    const d = {ArrowLeft: -.01, ArrowRight: .01, ArrowDown: -.01, ArrowUp: .01, PageDown: -.1, PageUp: .1}[e.key];
    let u = null;
    if(d !== undefined) u = TU(S.tT) + (e.shiftKey ? d * 10 : d);
    else if(e.key === 'Home') u = 0; else if(e.key === 'End') u = 1;
    if(u === null) return;
    e.preventDefault(); endPlay(); S.follow = false;
    // Near zero a step in the stretched time can round back to the current hundredth.
    const next = sample(UT(Math.max(0, Math.min(1, u))));
    S.tT = R.t[next === sample(S.tT) && d ? Math.max(0, Math.min(R.n - 1, next + Math.sign(d))) : next];
    kick(); save();
  });
  for(const r of ROWS) $('k-' + r.k).addEventListener('input', e => { S.p[r.k] = +e.target.value; update(); });
  $('scenes').addEventListener('click', e => { const b = e.target.closest('.chip'); if(b) useScene(b.dataset.s); });
  $('panes').addEventListener('click', e => { if(e.target.closest('[data-reset]')) useScene(S.scene); });
  function setPlayUI(){
    const label = playing ? 'Pause' : paused ? 'Resume' : 'Replay the trip';
    $('play').setAttribute('aria-pressed', playing);
    $('playicon').setAttribute('d', playing ? 'M3 1.5h3v11H3zM8 1.5h3v11H8z' : 'M3 1.5v11l9-5.5z');
    $('playtxt').textContent = label; $('play').setAttribute('aria-label', label);
  }
  /* stop playing; a pause keeps its place for Resume, anything else forgets it */
  function endPlay(keep = false){
    paused = keep && playing;
    if(playing){ playing = false; S.tT = Math.round(S.t * 100) / 100; kick(); save(); }
    setPlayUI();
  }
  $('play').addEventListener('click', () => {
    if(playing) return endPlay(true);
    S.follow = false;
    if(!paused || S.t >= T_END) S.t = 0;   // a fresh press replays the trip from its start
    paused = false; S.tT = S.t; playing = true; setPlayUI(); kick();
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
    for(const t of TABS) $('tab-' + t.k).setAttribute('aria-expanded', sheetMQ.matches ? String(open && S.tab === t.k) : String(S.tab === t.k));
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
    e.preventDefault(); showTab(n); setSheet(true); $('tab-' + n).focus();
  });
  new ResizeObserver(() => { size(); setTop(); }).observe(cv);
  new ResizeObserver(setTop).observe($('top'));

  /* ---- URL, share, examples ---- */
  let hashTimer = 0;
  const state = () => encodeState({scene: S.scene, p: S.p, at: S.follow ? null : S.tT});
  function save(){
    if(!booted || playing || dragging) return;
    clearTimeout(hashTimer);
    const saved = state();
    if(urlDirty(saved)) hashTimer = setTimeout(() => writeHashState(saved), 400);   // an untouched page leaves its URL clean
  }
  const shareLink = () => modelLink('frequency', state());
  wireModelLink(shareLink);
  provide({examples: SCENES.map(s => ({name: s.label, pick: () => useScene(s.key)}))});

  /* ---- exports: the resting picture, drawn in the house face ---- */
  const exportSvg = () => {
    if(!houseFontReady()) return null;
    const c = themeColors(), t = S.tT, label = sceneOf(S.scene).label;
    const svg = toSVG(scene(R, restingView(R, t), {width: 1200, height: 640, C, P, measure, font: String(SANS), numberFont: String(MONO_FONT)}), {title: 'Frequency & inertia: ' + outcome(R), bg: c.bg});
    return embedHouseFont(withReceipt(withHeader(svg, {kicker: 'Energy', title: 'Frequency & inertia', sub: outcome(R), displayFont: String(SERIF), bodyFont: String(SANS), measure, date: exportDate(), colors: c}),
      {font: '13px ' + GENERIC, lines: receipt(R, label), limitation: 'A teaching model: one grid with one frequency, illustrative constants, no network and no forecast.', link: shareLink(), colors: c, measure}));
  };
  wireExports({
    buttons: {dlsvg: $('dlsvg'), dlpng: $('dlpng'), copypng: $('copypng'), copymd: $('copydoc')},
    print: true,
    getSvg: exportSvg,
    getMarkdown: () => markdown(R, S.tT, sceneOf(S.scene).label) + '\n\n[Open this model](' + shareLink() + ')',
    slug: () => 'frequency-inertia',
  });

  /* ---- theme and font ---- */
  onThemeChange(() => { colours(); draw(); });
  visualType({setFaces, redraw: draw});
  loadHouseFont().then(() => { useHouseLive(); draw(); }, () => {
    const line = $('exportstatus');
    line.textContent = 'The font did not load, so exports are not available. Reload the page to try again.'; line.hidden = false;
  });

  /* ---- boot: a link's state, else the 2030 grid ---- */
  const restored = decodeState(await readHashState());
  noteUnreadableLink(restored);
  if(restored) S = {...S, scene: restored.scene, p: restored.p, follow: restored.at == null, t: restored.at ?? 0, tT: restored.at ?? 0};
  await houseFontOrTimeout(300);
  colours(); showTab(lastView(TABS.map(t => t.k)) || S.tab); syncKnobs(); setSheet(false); setPlayUI();
  booted = true;
  update(); glide(1); size(); readouts();
  document.querySelector('main').removeAttribute('data-boot');
}
