/* /merit-order (E4): the browser shell around the day instrument. day.js and instrument.js are
   pure; this module owns the DOM, the canvas, motion, the controls sheet, the URL and exports.
   Motion: the hour is continuous, so playing the day is one sweep in which the weather, the
   offers and the price glide; every displayed value eases toward its target, and the price
   axis is fixed for the day so nothing rescales mid-sweep. Reduced motion snaps. */
import {SCENES, sceneOf, RANGES, runDay, windAt, sunAt, demandAt, solarNoon} from './day.js';
import {scales, frameAt, restingView, scene, paintCanvas, toSVG, summary, palette, geometry, hourAtX, gbp, gw, hr, SAMPLES, markdown, receipt} from './instrument.js';
import {encodeStateV3, decodeState} from './state.js';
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

const HOURS = Array.from({length: 24}, (_, h) => h);
const fmt = (v, d = 0) => (+v).toLocaleString('en-GB', {maximumFractionDigits: d, minimumFractionDigits: d});
/* The controls, by tab. Each row names a parameter of day.js; its range comes from RANGES. */
const TABS = [
  {k: 'day', n: 'Day', rows: [
    {k: 'wind', n: 'Wind', v: p => gw(windAt(18, p)) + ' at 18:00'},
    {k: 'sun', n: 'Sun', v: p => gw(Math.max(...HOURS.map(h => sunAt(h, p)))) + ' at most'},
    {k: 'light', n: 'Daylight', v: p => hr(solarNoon(p.light) - p.light / 2) + ' to ' + hr(solarNoon(p.light) + p.light / 2)},
    {k: 'dem', n: 'Demand', v: p => gw(demandAt(18, p)) + ' at 18:00'},
    {k: 'swing', n: 'Evening peak', v: p => gw(demandAt(18, p) - Math.min(...HOURS.map(h => demandAt(h, p)))) + ' above the night'},
    {k: 'gas', n: 'Gas price', v: p => fmt(p.gas) + 'p/therm'},
    {k: 'carbon', n: 'Carbon price', v: p => '£' + fmt(p.carbon) + '/t'},
    {k: 'windBid', n: "Wind's offer", v: p => gbp(p.windBid) + '/MWh'},
  ]},
  {k: 'plants', n: 'Plants', rows: [
    {h: 'Weather-driven'},
    {k: 'windCap', n: 'Wind fleet', v: p => gw(p.windCap)},
    {k: 'solarCap', n: 'Solar fleet', v: p => gw(p.solarCap)},
    {h: 'Firm'},
    {k: 'nuclear', n: 'Nuclear', v: p => gw(p.nuclear)},
    {k: 'biomass', n: 'Biomass', v: p => gw(p.biomass)},
    {h: 'Interconnectors'},
    {k: 'imp', n: 'Imports', v: p => 'up to ' + gw(p.imp)},
    {k: 'exp', n: 'Exports', v: p => p.exp ? 'up to ' + gw(p.exp) : 'none'},
    {k: ['impLo', 'impHi'], n: "Neighbours' prices", v: p => `£${fmt(p.impLo)}–${fmt(p.impHi)}`},
    {h: 'Gas'},
    {k: 'ccgt', n: 'CCGT', v: p => gw(p.ccgt)},
    {k: ['ccLo', 'ccHi'], n: 'CCGT efficiency', v: p => `${p.ccLo}–${p.ccHi}%`},
    {k: 'ocgt', n: 'OCGT peakers', v: p => gw(p.ocgt)},
    {k: ['ocLo', 'ocHi'], n: 'OCGT efficiency', v: p => `${p.ocLo}–${p.ocHi}%`},
    {h: 'Low-carbon backup'},
    {k: 'ccs', n: 'Gas with CCS', v: p => gw(p.ccs)},
    {k: 'h2', n: 'Hydrogen', v: p => gw(p.h2)},
    {k: 'dsr', n: 'Demand response', v: p => gw(p.dsr)},
  ]},
  {k: 'bat', n: 'Batteries', rows: [
    {h: 'On the grid'},
    {k: 'fleet', n: 'Power', v: p => gw(p.fleet)},
    {k: 'fleetH', n: 'Duration', v: p => p.fleetH + ' h'},
    {h: 'Yours'},
    {k: 'myMW', n: 'Power', v: p => fmt(p.myMW) + ' MW'},
    {k: 'myH', n: 'Duration', v: p => p.myH + ' h'},
    {k: 'myRTE', n: 'Round-trip efficiency', v: p => p.myRTE + '%'},
  ]},
];
const ROWS = TABS.flatMap(t => t.rows.filter(r => r.k));
const keysOf = r => Array.isArray(r.k) ? r.k : [r.k];
const BASELINE = runDay(SCENES[0].p);
const TRIES = [
  {n: '18:00 under £50', ok: d => d.prices[18] < 50, w: 'Wind or batteries push gas out of the evening.'},
  {n: 'Your battery earns nothing', ok: d => d.you.earn < 1, w: 'No gap between hours, no money.'},
  {n: "Double the day's spread", ok: d => d.spread >= 2 * BASELINE.spread, w: 'Wide gaps pay: dear evenings, cheap nights.'},
  {n: 'Gas never sets the price', ok: d => d.set.every(o => !/CGT|CCS|Shortage/.test(o.name)), w: 'Then the gas price stops mattering.'},
  {n: 'A negative price', ok: d => d.prices.some(v => v < 0), w: 'Subsidised wind pays to keep running. Your battery is paid to charge.'},
  {n: 'Britain runs short', ok: d => d.set.some(o => o.name === 'Shortage'), w: 'Batteries and demand response are what fill this gap.'},
];
const PLAY_MS = 9000;

if(typeof document !== 'undefined') boot();

async function boot(){
  const $ = id => document.getElementById(id);
  const cv = $('cv'), ctx = cv.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let S = {scene: 'jan', p: {...SCENES[0].p}, t: 18, tT: 18, tab: 'day'};
  let day = runDay(S.p), base = day, booted = false, playing = false, dragging = false, resumeAt = null;   // resumeAt: where a paused sweep picks up
  const urlDirty = stateChangedFromBoot();

  /* ---- controls ---- */
  $('scenes').innerHTML = SCENES.map(s => `<button class="chip" type="button" data-s="${s.key}" aria-pressed="false">${s.label}</button>`).join('');
  $('tabs').innerHTML = TABS.map(t => `<button type="button" role="tab" id="tab-${t.k}" aria-controls="pane-${t.k}" data-t="${t.k}">${t.n}<sup></sup></button>`).join('');
  const range = k => `min="${RANGES[k][0]}" max="${RANGES[k][1]}" step="${RANGES[k][2]}"`;
  $('panes').innerHTML = TABS.map(t => `<div class="ins-pane" role="tabpanel" id="pane-${t.k}" aria-labelledby="tab-${t.k}">${t.rows.map(r => r.h ? `<p class="ins-sub">${r.h}</p>` : Array.isArray(r.k)
    ? `<div class="knob" id="row-${r.k[0]}"><div class="lbl"><span>${r.n}</span><output id="o-${r.k[0]}"></output></div><div class="dual">${r.k.map((k, i) => `<input type="range" id="k-${k}" ${range(k)} aria-label="${r.n}, ${i ? 'high' : 'low'}">`).join('')}</div></div>`
    : `<div class="knob" id="row-${r.k}"><label for="k-${r.k}">${r.n}<output id="o-${r.k}" for="k-${r.k}"></output></label><input type="range" id="k-${r.k}" ${range(r.k)}></div>`).join('')}<button class="btn ins-reset" type="button" data-reset>Reset to this day</button></div>`).join('');
  $('tries').innerHTML = TRIES.map((t, i) => `<li id="try${i}">${t.n}<small>${t.w}</small></li>`).join('');
  const sceneP = () => sceneOf(S.scene).p;
  function showTab(k){
    S.tab = k; keepView(k);
    for(const t of TABS){ const b = $('tab-' + t.k); b.setAttribute('aria-selected', t.k === k); b.tabIndex = t.k === k ? 0 : -1; $('pane-' + t.k).hidden = t.k !== k; }
  }
  function syncKnobs(){
    for(const r of ROWS) for(const k of keysOf(r)) $('k-' + k).value = S.p[k];
    for(const c of document.querySelectorAll('#scenes .chip')){ const on = c.dataset.s === S.scene; c.setAttribute('aria-pressed', on); c.classList.toggle('on', on); }
  }
  function useScene(k){ stopPlay(); S.scene = sceneOf(k).key; S.p = {...sceneOf(k).p}; base = runDay(sceneP()); $('note').hidden = true; syncKnobs(); update(); }

  /* ---- the model ---- */
  let sc = scales(day);
  function update(){
    day = runDay(S.p); sc = scales(day);
    for(const r of ROWS){ const ks = keysOf(r); $('o-' + ks[0]).textContent = r.v(S.p); $('row-' + ks[0]).classList.toggle('changed', ks.some(k => S.p[k] !== sceneP()[k])); }
    for(const t of TABS){ const n = t.rows.filter(r => r.k && keysOf(r).some(k => S.p[k] !== sceneP()[k])).length; $('tab-' + t.k).querySelector('sup').textContent = n || ''; }
    const d = Math.round(day.you.earn - base.you.earn);
    $('delta').textContent = Math.abs(d) >= 1 ? `${d > 0 ? '+' : '−'}£${fmt(Math.abs(d))} vs start` : '';
    $('permw').textContent = gbp(day.you.perMW);
    TRIES.forEach((t, i) => $('try' + i).classList.toggle('done', t.ok(day)));
    const changed = Object.keys(S.p).filter(k => S.p[k] !== sceneP()[k]).length;
    paintMetrics($('metrics'), sceneOf(S.scene).label, [changed ? `${changed} ${changed === 1 ? 'change' : 'changes'}` : '', `Your battery ${fmt(S.p.myMW)} MW, ${S.p.myH} h`]);
    lastLive = ''; kick(); save();
  }

  /* ---- display values glide toward their targets ---- */
  const disp = {hi: 0, lo: 0, xm: 0, curve: new Float64Array(SAMPLES), bars: new Float64Array(24), ghost: new Float64Array(24), earn: 0, init: false};
  let frame = null;
  function glide(k){
    let moving = false;
    const m = (a, b) => { const d = b - a; if(Math.abs(d) > 1e-3 * (Math.abs(b) + 1)) moving = true; return a + d * k; };
    const rest = restingView(day, S.t);
    if(!disp.init){ Object.assign(disp, {hi: sc.hi, lo: sc.lo, xm: sc.xm, earn: day.you.earn, init: true}); disp.bars.set(rest.bars); disp.ghost.set(rest.ghost); }
    disp.hi = m(disp.hi, sc.hi); disp.lo = m(disp.lo, sc.lo); disp.xm = m(disp.xm, sc.xm); disp.earn = m(disp.earn, day.you.earn);
    for(let h = 0; h < 24; h++){ disp.bars[h] = m(disp.bars[h], rest.bars[h]); disp.ghost[h] = m(disp.ghost[h], rest.ghost[h]); }
    frame = frameAt(day, S.t, disp.xm);
    for(let j = 0; j < SAMPLES; j++){ const v = frame.curve[j]; disp.curve[j] = Number.isNaN(v) || Number.isNaN(disp.curve[j]) ? v : m(disp.curve[j], v); }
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
  const view = () => ({hi: disp.hi, lo: disp.lo, xm: disp.xm, t: S.t, curve: disp.curve, bars: disp.bars, ghost: disp.ghost, frame});
  function draw(){
    if(!W || !frame) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintCanvas(ctx, scene(day, view(), {width: W, height: H, C, P, measure, font: String(SANS), numberFont: String(MONO_FONT)}));
  }
  let lastLive = '';
  function readouts(){
    $('earn').textContent = gbp(disp.earn);
    /* the battery icon: energy stored at this moment of a repeating day */
    const act = new Array(24).fill(0); day.you.buy.forEach(h => act[h] = 1); day.you.sell.forEach(h => act[h] = -1);
    let s = 0, low = 0; const level = act.map(a => { s += a; low = Math.min(low, s); return s; });
    const h0 = Math.max(0, Math.min(23, Math.floor(S.t))), f = Math.min(1, S.t - h0), prev = (h0 ? level[h0 - 1] : 0);
    const now = prev + act[h0] * f - low, full = Math.max(1, S.p.myH);
    $('bfill').setAttribute('width', (33 * Math.max(0, Math.min(1, now / full))).toFixed(1));
    const h = Math.round(S.tT), key = h + '|' + day.prices[h] + '|' + day.you.earn;
    if(key !== lastLive && !playing && booted){ lastLive = key; $('live').textContent = summary(day, h); }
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
    if(playing){ S.t = Math.min(23, S.t + dt / PLAY_MS * 23); S.tT = S.t; if(S.t >= 23){ stopPlay(); resumeAt = null; } }
    else if(!dragging){ S.t += (S.tT - S.t) * (still.matches ? 1 : 1 - Math.exp(-dt / 90)); if(Math.abs(S.tT - S.t) < .003) S.t = S.tT; }
    const moving = glide(still.matches ? 1 : 1 - Math.exp(-dt / 110));
    draw(); readouts();
    if(moving || playing || S.t !== S.tT) raf = requestAnimationFrame(tick);
  }

  /* ---- interaction: the day scrubs, arrows step ---- */
  const tAt = e => hourAtX(geometry(W, H), e.clientX - cv.getBoundingClientRect().left);
  cv.addEventListener('pointerdown', e => {
    const g = geometry(W, H), x = e.clientX - cv.getBoundingClientRect().left;
    if(x < g.dx0 - g.gap / 2) return;
    stopPlay(); dragging = true; S.t = S.tT = tAt(e); kick();
  });
  addEventListener('pointermove', e => { if(dragging){ S.t = S.tT = tAt(e); kick(); } });
  const endDrag = () => { if(!dragging) return; dragging = false; S.tT = Math.round(S.t); kick(); save(); };
  addEventListener('pointerup', endDrag); addEventListener('pointercancel', endDrag);
  cv.addEventListener('keydown', e => {
    const step = {ArrowLeft: -1, ArrowRight: 1, Home: -24, End: 24}[e.key];
    if(!step) return;
    e.preventDefault(); stopPlay(); S.tT = Math.max(0, Math.min(23, Math.round(S.tT) + step)); kick(); save();
  });
  for(const r of ROWS){
    const ks = keysOf(r);
    for(const k of ks) $('k-' + k).addEventListener('input', e => {
      let v = +e.target.value;
      if(ks.length === 2){ const [lo, hi] = ks; if(k === lo && v > S.p[hi]) v = S.p[hi]; if(k === hi && v < S.p[lo]) v = S.p[lo]; e.target.value = v; }
      S.p[k] = v; update();
    });
  }
  $('scenes').addEventListener('click', e => { const b = e.target.closest('.chip'); if(b) useScene(b.dataset.s); });
  $('panes').addEventListener('click', e => { if(e.target.closest('[data-reset]')) useScene(S.scene); });
  function setPlayUI(){
    $('play').setAttribute('aria-pressed', playing);
    $('playicon').setAttribute('d', playing ? 'M3 1.5h3v11H3zM8 1.5h3v11H8z' : 'M3 1.5v11l9-5.5z');
    $('playtxt').textContent = playing ? 'Pause' : 'Play the day';
    $('play').setAttribute('aria-label', playing ? 'Pause' : 'Play the day');
  }
  function stopPlay(){ resumeAt = null; if(playing){ playing = false; S.tT = Math.round(S.t); setPlayUI(); kick(); save(); } }
  $('play').addEventListener('click', () => {
    if(playing){ const at = S.t; stopPlay(); resumeAt = at; return; }
    /* a fresh press plays the whole day from midnight; after a pause it carries on */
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
  const state = () => encodeStateV3({scene: S.scene, p: S.p, hour: S.tT});
  function save(){
    if(!booted || playing || dragging) return;
    clearTimeout(hashTimer);
    const saved = state();
    if(urlDirty(saved)) hashTimer = setTimeout(() => writeHashState(saved), 400);   // an untouched page leaves its URL clean
  }
  const shareLink = () => modelLink('merit-order', state());
  wireModelLink(shareLink);
  provide({examples: SCENES.map(s => ({name: s.label, pick: () => useScene(s.key)}))});

  /* ---- exports: the resting picture, drawn in the house face ---- */
  const exportSvg = () => {
    if(!houseFontReady()) return null;
    const c = themeColors(), h = Math.round(S.tT), label = sceneOf(S.scene).label;
    const svg = toSVG(scene(day, restingView(day, h), {width: 1200, height: 520, C, P, measure, font: String(SANS), numberFont: String(MONO_FONT)}), {title: 'Merit order: ' + summary(day, h), bg: c.bg});
    return embedHouseFont(withReceipt(withHeader(svg, {kicker: 'Energy', title: 'Merit order', sub: summary(day, h), displayFont: String(SERIF), bodyFont: String(SANS), measure, date: exportDate(), colors: c}),
      {font: '13px ' + GENERIC, lines: receipt(day, label), limitation: 'A teaching model: one illustrative day, a uniform price, perfect foresight, no network constraints, start-up costs or strategic bidding.', link: shareLink(), colors: c, measure}));
  };
  wireExports({
    buttons: {dlsvg: $('dlsvg'), dlpng: $('dlpng'), copypng: $('copypng'), copymd: $('copydoc')},
    print: true,
    getSvg: exportSvg,
    getMarkdown: () => markdown(day, Math.round(S.tT), sceneOf(S.scene).label) + '\n\n[Open this model](' + shareLink() + ')',
    slug: () => 'merit-order',
  });

  /* ---- theme and font ---- */
  onThemeChange(() => { colours(); draw(); });
  visualType({setFaces, redraw: draw});
  loadHouseFont().then(() => { useHouseLive(); draw(); }, () => {
    const line = $('exportstatus');
    line.textContent = 'The font did not load, so exports are not available. Reload the page to try again.'; line.hidden = false;
  });

  /* ---- boot: a link's state, else the still January day ---- */
  const restored = decodeState(await readHashState());
  noteUnreadableLink(restored);
  if(restored){
    S = {...S, scene: restored.scene, p: restored.p, t: restored.hour, tT: restored.hour};
    if(restored.upgraded){
      $('note').textContent = restored.upgraded === 'intraday'
        ? 'This link is from Intraday, which is now part of Merit order. It opens as the nearest day.'
        : 'This link is from the earlier Merit order, which showed one moment. It opens as the nearest day.';
      $('note').hidden = false;
    }
  }
  base = runDay(sceneP());
  await houseFontOrTimeout(300);
  colours(); showTab(lastView(TABS.map(t => t.k)) || S.tab); syncKnobs(); setSheet(false);
  booted = true;
  update(); size();
  document.querySelector('main').removeAttribute('data-boot');
}
