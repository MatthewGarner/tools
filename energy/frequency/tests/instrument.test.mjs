/* /frequency: the model's parts, the starting grids and goals, the link state, the picture and its words. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {simulate} from '../engine.js';
import {runGrid, SCENES, TRIES, PARTS, DEFAULTS, RANGES, normalise, sceneOf, STEP, SHED_HZ} from '../grid.js';
import {scene, restingView, palette, summary, outcome, markdown, receipt, toSVG, at, timeAtX, across, TU, UT, inkOn} from '../instrument.js';
import {encodeState, decodeState} from '../state.js';

const C = {ink: '#1d1b22', muted: '#6b6573', bg: '#faf8f2', line: '#d8d2c8', hair: '#e9e5dd', accent: '#b04e1e', accentInk: '#a34413'};
const measure = (s, font) => s.length * (parseFloat(font.split(' ')[1]) || 12) * .56;
const S = k => runGrid(sceneOf(k).p);
const build = (R, width, height = 560, t) => scene(R, restingView(R, t), {width, height, C, P: palette(false), measure});

test('the parts cover exactly the power lost at every moment, and the frequency is the engine\'s', () => {
  for(const s of SCENES){
    const R = runGrid(s.p), r = simulate({eSync: s.p.sync, trip: s.p.trip, drMw: s.p.dr, dmMw: s.p.dm, dcMw: s.p.dc, eGfm: s.p.gfm, battMW: Math.max(1, s.p.dr + s.p.dm + s.p.dc), load: 30});
    assert.equal(R.nadir.f, r.nadir.f, s.key); assert.equal(R.settle, r.settle, s.key);
    for(let i = 0; i < R.n; i++){
      assert.ok(Math.abs(PARTS.reduce((a, k) => a + R.parts[k][i], 0) - s.p.trip) < 1e-9, `${s.key} at ${i}`);
      assert.equal(R.f[i], r.f[i]);
    }
  }
});
test('spinning mass takes all of the first instant and none of the lowest point; grid-forming shares it in proportion', () => {
  const R = S('stack');
  assert.ok(Math.abs(R.parts.sync[0] + R.parts.gfm[0] - R.p.trip) < 1e-9);
  assert.ok(Math.abs(R.parts.gfm[0] / R.parts.sync[0] - R.gfm / R.p.sync) < 1e-9);
  const i = Math.round(R.nadir.t / STEP);
  assert.ok(Math.abs(R.parts.sync[i]) < .02, 'inertia near zero at the lowest point: ' + R.parts.sync[i]);
  assert.ok(R.parts.sync.some(v => v < -.01), 'after it, the responses spin the grid back up');
});
test('the starting grids say what the page says: 2030 alone cuts demand, the batteries catch it', () => {
  assert.equal(S('g2010').shed, 0);
  assert.ok(S('g2030').shed > 0 && S('g2030').nadir.f <= SHED_HZ);
  for(const k of ['stack', 'x3']){ assert.equal(S(k).shed, 0); assert.ok(S(k).nadir.f > 49.2, k); }
  assert.deepEqual(sceneOf('nope').p, DEFAULTS);
});
test('the page opens on a grid that meets no goal, and every goal can be met', () => {
  assert.deepEqual(TRIES.map(t => t.ok(runGrid(DEFAULTS))), TRIES.map(() => false));
  for(const t of TRIES) assert.ok(SCENES.some(s => t.ok(runGrid(s.p))), t.n);
});
test('inputs land on the sliders\' grid and inside their ranges', () => {
  const n = normalise({sync: 999, trip: .23, dc: -1, dm: NaN, dr: '1', gfm: 7.4});
  assert.deepEqual(n, {sync: 300, trip: .2, dc: 0, dm: DEFAULTS.dm, dr: DEFAULTS.dr, gfm: 7});
  for(const [k, [lo, hi]] of Object.entries(RANGES)) assert.ok(n[k] >= lo && n[k] <= hi, k);
});

test('every earlier link opens at its own settings, at the lowest point', () => {
  assert.deepEqual(decodeState({i: 80, tr: 1.8, dr: .5, dm: .5, dc: 1.5, g: 20}), {scene: 'stack', p: sceneOf('stack').p, at: null});
  assert.deepEqual(decodeState({i: 120, tr: 1, dc: 1, g: 0}).p, {sync: 120, trip: 1, dc: 1, dm: 0, dr: 0, gfm: 0}, 'links from before DR and DM');
  assert.equal(decodeState({i: 400, tr: 9, dr: 0, dm: 0, dc: 0, g: 0}).p.sync, 300, 'out of range moves to the end');
  assert.equal(decodeState({i: 120, tr: 1, dr: 0, dm: 0, dc: 1, g: 0}).scene, 'g2030', 'no grid of its own opens under the 2030 grid');
});
test('the link state round-trips, and anything unreadable is refused', () => {
  const s = {scene: 'x3', p: {...sceneOf('x3').p, sync: 95}, at: 2.4};
  const d = decodeState(JSON.parse(JSON.stringify(encodeState(s))));
  assert.deepEqual(d, s);
  assert.equal(encodeState({scene: 'g2030', p: DEFAULTS}).s, undefined, 'the default grid is left out');
  for(const bad of [null, [], 'x', {i: 'x', tr: 1, dc: 0, g: 0}, {i: 80, tr: Infinity, dc: 0, g: 0}, {i: 80, tr: 1, dc: 0}, {i: 80, tr: 1, dc: 0, g: 0, s: 'mars'},
    {i: 80, tr: 1, dc: 0, g: 0, at: -1}, {i: 80, tr: 1, dc: 0, g: 0, at: 1.5}, {i: 80, tr: 1, dc: 0, g: 0, s: {toString: () => 'x3'}}]) assert.equal(decodeState(bad), null, JSON.stringify(bad));
});

test('the cursor, key and text see the same demand cut on its first simulation step', () => {
  const R = S('g2030'), t = R.shedAt[0].t;
  assert.equal(at(R.parts.ufls, t), 1.5);
  assert.equal(at(R.parts.ufls, t - .01), 0);
  assert.equal(at(R.f, t), R.nadir.f);
  assert.match(summary(R, t), /demand cut 1\.50/);
  assert.doesNotMatch(summary(R, t - .01), /its lowest|demand cut/);
  for(const s of SCENES){
    const r = runGrid(s.p);
    assert.equal(at(r.f, r.nadir.t), r.nadir.f, s.key);
  }
});

test('an edited 2030 grid keeps its reset point even if the sliders match another grid', () => {
  const state = {scene: 'g2030', p: sceneOf('stack').p, at: 0};
  assert.deepEqual(decodeState(encodeState(state)), state);
});

test('time is drawn as its square root, and a pointer maps back to the same second', () => {
  for(const t of [0, .5, 1, 5, 30]) assert.ok(Math.abs(UT(TU(t)) - t) < 1e-12);
  const g = across(800);
  assert.ok(Math.abs(timeAtX(800, g.l + g.w * TU(2)) - 2) < 1e-9);
  assert.equal(timeAtX(800, -50), 0); assert.equal(timeAtX(800, 5000), 30);
  assert.ok(TU(1) > .18 && TU(1) < .19, 'the first second takes nearly a fifth of the width');
});
test('the picture names the limit and the demand-cut line, the power lost, and each part present in its key', () => {
  for(const width of [320, 375, 1200]){
    const R = S('stack'), sc = build(R, width), texts = sc.items.filter(i => i.k === 'text').map(i => i.s);
    assert.ok(texts.some(s => /^49\.2 (Hz FRCR )?limit$/.test(s)), width);
    assert.ok(texts.some(s => /^48\.8 (demand cut|Hz: demand starts to be cut)$/.test(s)), width);
    assert.ok(texts.includes('1.80 GW lost'));
    assert.ok(texts.some(s => / the lowest point$/.test(s)), 'the moment rests on the lowest point');
    for(const k of R.present) assert.ok(texts.some(s => s === (width < 560 ? {sync: 'inertia', gfm: 'grid-forming', dc: 'DC', dm: 'DM', dr: 'DR', gov: 'generators', damp: 'demand', ufls: 'demand cut'} : {sync: 'spinning inertia', gfm: 'grid-forming', dc: 'Containment', dm: 'Moderation', dr: 'Regulation', gov: 'generators', damp: 'demand easing', ufls: 'demand cut'})[k]), `${k} at ${width}`);
  }
});
test('no text runs off the picture, and no two labels overlap, at phone and desk widths', () => {
  for(const s of SCENES) for(const [width, height] of [[936, 540], [240, 420], [304, 290], [320, 410], [375, 410], [760, 300], [1200, 640]]) for(const t of [null, 0, .3, 3, 12, 30]){
    const R = runGrid(s.p), sc = build(R, width, height, t ?? R.nadir.t);
    const boxes = sc.items.filter(i => i.k === 'text').map(i => { const x0 = i.align === 'right' ? i.x - i.w : i.align === 'center' ? i.x - i.w / 2 : i.x; return {s: i.s, b: [x0, i.y - i.size * .8, x0 + i.w, i.y + i.size * .2]}; });
    for(const {s: str, b} of boxes) assert.ok(b[0] >= 0 && b[2] <= width + .5 && b[1] >= 0 && b[3] <= height, `${str} off the ${width} picture (${s.key}, t ${t})`);
    const loss = sc.items.find(mark => mark.k === 'line' && mark.dash?.[0] === 5);
    for(const {b, s: label} of boxes){
      if(b[0] >= loss.x1 && b[2] <= loss.x2) assert.ok(b[3] < loss.y1 || b[1] > loss.y1, `lost-power line through ${label} at ${width}`);
    }
    for(let i = 0; i < boxes.length; i++) for(let j = i + 1; j < boxes.length; j++){
      const a = boxes[i].b, b = boxes[j].b;
      assert.ok(!(a[0] < b[2] - .5 && b[0] < a[2] - .5 && a[1] < b[3] - .5 && b[1] < a[3] - .5), `"${boxes[i].s}" overlaps "${boxes[j].s}" (${s.key}, ${width}, t ${t})`);
    }
  }
});
test('the key reads the parts at the moment, and its rows never change as the moment moves', () => {
  const R = S('g2030'), rows = t => new Set(build(R, 375, 410, t).items.filter(i => i.k === 'rect' && i.h === 10).map(i => Math.round(i.y)));
  assert.deepEqual([...rows(0)], [...rows(R.nadir.t)]); assert.deepEqual([...rows(30)], [...rows(R.nadir.t)]);
  const v = restingView(R, 3);
  assert.ok(Math.abs(at(v.parts.gov, 3) - R.parts.gov[3 / STEP]) < 1e-12);
});
test('band names wear the text token that reads best on the band', () => {
  assert.equal(inkOn('#6a4ce2', .85, C), C.bg, 'light text on the dark violet');
  assert.equal(inkOn('#00a396', .95, C), C.ink, 'dark text on the teal');
  assert.equal(inkOn('#00a396', .38, C), C.ink);
  const D = {...C, ink: '#ecece8', bg: '#24212c'};
  assert.equal(inkOn('#00a888', .95, D), D.bg, 'dark text on the teal in the dark theme too');
  assert.equal(inkOn('nope', 1, C), C.ink);
});
test('the export is the same scene as SVG, and hostile-looking titles are escaped', () => {
  const R = S('stack'), svg = toSVG(build(R, 1200, 640), {title: 'a <b> & "c"'});
  assert.match(svg, /^<svg [^>]*width="1200" height="640"/);
  assert.match(svg, /<title>a &lt;b&gt; &amp; &quot;c&quot;<\/title>/);
  assert.ok(!/NaN|Infinity|undefined/.test(svg));
});

test('the words: the moment, the outcome, the receipt and the table', () => {
  const R = S('g2030');
  assert.match(summary(R), /^At 5\.7 s the grid is at 48\.80 Hz, its lowest\. Of the 1\.80 GW lost: .*demand cut 1\.\d\d.* GW\. \d\.\d\d GW of that is spinning the grid back up\.$/);
  assert.match(summary(R, 0), /^At 0\.0 s the grid is at 50\.00 Hz\. Of the 1\.80 GW lost: spinning inertia 1\.80 GW\.$/);
  assert.equal(outcome(R), 'Losing 1.80 GW, the grid falls at 0.56 Hz/s to 48.80 Hz at 5.7 s. 5% of demand is cut.');
  assert.match(outcome(S('stack')), /It stays above the 49\.2 Hz limit\.$/);
  assert.deepEqual(receipt(S('stack'), '2030 with batteries'), ['2030 with batteries: 80 GVA·s of spinning inertia and 20 GVA·s grid-forming = 100 GVA·s effective inertia; 1.80 GW lost; 30 GW of demand.',
    'Battery services: Containment 1.5 GW, Moderation 0.5 GW, Regulation 0.5 GW.', 'Grid-forming basis: 2.5 GW.',
    'Shed load stays off for the 30 seconds shown. Damping uses the demand from before the shedding.']);
  assert.match(outcome(runGrid({...DEFAULTS, sync: 90})), /below the 49\.2 Hz limit without cutting demand/);
  assert.match(outcome(runGrid({...DEFAULTS, sync: 200, trip: .6})), /0\.08 Hz\/s/);
  assert.match(markdown(runGrid({...DEFAULTS, sync: 40}), 0, 'Grid'), /loss-of-mains/);
  assert.doesNotMatch(markdown(runGrid({...DEFAULTS, sync: 45}), 0, 'Grid'), /loss-of-mains/);
  const md = markdown(R, R.nadir.t, 'A 2030 grid');
  assert.match(md, /\| Moment \| Hz \| spinning inertia \| demand cut \| generators \| demand easing \|/);
  assert.match(md, /\| Lowest point, 5\.7 s \| 48\.80 \|/);
  assert.match(md, /No battery services\.\nShed load stays off/);
});
test('the page keeps its sources: the inertia floor, the limit\'s report and Ofgem\'s approval', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /minimum inertia requirement is 120 GVA·s\. In May 2026 Ofgem approved a reduction to 102 GVA·s/);
  assert.ok(html.includes('The 49.2 Hz line is the lower bound in the Frequency Risk and Control Report 2025 policy, which Ofgem approved on 28 May 2026.'));
});

test('a quantity and a label are measured and drawn in their respective families', () => {
  const R = S('stack'), calls = new Map();
  const output = scene(R,restingView(R),{width:370,height:580,C,P:palette(false),
    font:'Verdana',numberFont:'monospace',measure(text,font){
      calls.set(String(text),font);
      return measure(text,font);
    }});
  const tick = output.items.find(it => it.k==='text' && /^\d+\.\d$/.test(it.s));
  const unit = output.items.find(it => it.k==='text' && it.s==='Hz');
  assert.equal(tick.family,'monospace');
  assert.ok(calls.get(String(tick.s)).endsWith('px monospace'));
  assert.equal(unit.family,'Verdana');
  assert.ok(calls.get('Hz').endsWith('px Verdana'));
  const svg = toSVG(output);
  assert.match(svg,/<svg [^>]*font-family="Verdana"/);
  assert.match(svg,/<text [^>]*font-family="monospace"[^>]*>\d+\.\d<\/text>/);
});
