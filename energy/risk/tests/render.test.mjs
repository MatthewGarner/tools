import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {simulate} from '../engine.js';
import {render, toMarkdown} from '../render.js';

const ctx = {colors: {card: '#fff', border: '#ddd', ink: '#222', muted: '#667',
  accent: '#C05621', bg: '#f7f8f6', err: '#b33', track: '#edf0ee',
  status: {done: '#1D7A3E', doing: '#0C7FAE', risk: '#9A6A00', blocked: '#B3403A'}},
  measure: t => t.length * 7};

const DOC = 'title: Route to market\nmerchant: 60..180\nfloor: 70 share 60% fee 5\ntoll: 95\ninsure: premium 6 attach 65 limit 30';
const svg = (opts = {}) => { const m = parse(DOC); return render(m, simulate(m), ctx, opts); };

test('renders one row per structure + merchant on a shared axis', () => {
  const out = svg();
  assert.ok(out.startsWith('<svg'));
  assert.ok(render(parse(DOC), simulate(parse(DOC)), {...ctx, readerFloor:.75}).includes("data-min-readable-scale='0.75'"),
    'risk keeps 16px authoring labels above its 75% reader floor');
  assert.ok(out.includes('Merchant') && out.includes('Floor 70 / 60%') &&
            out.includes('Toll 95') && out.includes('Insure @65'));
  assert.ok(out.includes('£k/MW/yr'));
});

test('edit mode marks every parameter with data-edit/line/raw/field', () => {
  const out = svg({edit: true});
  for(const f of ['level', 'share', 'fee', 'fixed', 'premium', 'attach', 'limit', 'merchantLo', 'merchantHi'])
    assert.ok(out.includes("data-field='" + f + "'"), 'missing field ' + f);
  assert.ok(out.includes("data-edit='num'") && out.includes("data-line='"), 'edit plumbing attrs');
  assert.ok(out.includes("data-focus='"), 'row focus targets');
});

test('verdict for the focused row appears; focus switches it', () => {
  assert.match(svg(), /The floor binds/);            // default focus = first structure
  assert.match(svg({focus: 2}), /The toll beats merchant/);
});

test('no diagram without merchant; markdown export carries the table + verdicts', () => {
  const m = parse('floor: 70');
  assert.equal(render(m, simulate(m), ctx), '');
  const full = parse(DOC);
  const md = toMarkdown(full, simulate(full));
  assert.match(md, /\| *Structure *\|/);
  assert.match(md, /The floor binds/);
});

test('narrow + edit: per-structure ⋯ menus, title Rename targets, ＋ Add structure; wide/non-edit stay clean', () => {
  const m = parse(DOC);
  const narrow = render(m, simulate(m), {...ctx, width: 360}, {edit: true, focus: null});
  // three structures get a ⋯ card menu carrying their kind; merchant does NOT
  assert.equal((narrow.match(/data-edit="cardmenu"/g) || []).length, 3, 'three structure ⋯ menus (not merchant)');
  for(const k of ['floor', 'toll', 'insure']) assert.ok(narrow.includes('data-kind="' + k + '"'), 'menu for ' + k);
  assert.ok(narrow.includes('data-menu=""'), 'card menu entry point');
  // rename targets on the structure titles (3, one per structure)
  assert.equal((narrow.match(/data-edit='label'/g) || []).length, 3, 'three Rename targets');
  // one ＋ Add structure picker capsule
  assert.equal((narrow.match(/data-edit="addleg"/g) || []).length, 1, 'one Add-structure capsule');
  // the golden paths carry NONE of this
  assert.ok(!render(m, simulate(m), {...ctx, width: 360}).includes('data-edit'), 'narrow non-edit stays clean');
  const wideEdit = render(m, simulate(m), ctx, {edit: true, focus: 2});
  assert.ok(!wideEdit.includes('data-menu') && !wideEdit.includes('data-edit="addleg"') && !wideEdit.includes("data-edit='label'"),
    'wide edit (the golden path) has no card menu / capsule / rename');
});

test('every tag is well-formed XML (single-root, quoted attributes)', () => {
  const out = svg({edit: true});
  const outN = render(parse(DOC), simulate(parse(DOC)), {...ctx, width: 360}, {edit: true, focus: null});
  const TAG = /^<[a-zA-Z][\w:-]*((\s+[\w:-]+=("[^"<]*"|'[^'<]*'))*)\s*\/?>$/;
  for(const src of [out, outN])
    for(const tag of src.match(/<[^!/][^>]*>/g) || [])
      assert.match(tag, TAG, 'malformed tag ' + tag.slice(0, 120));
});

/* ---------- `verdict:` on the artefact (2026-07-31) ---------- */
test('verdict: off drops the trade band; authored text replaces it', () => {
  const off = parse('verdict: off\n' + DOC);
  assert.ok(!render(off, simulate(off), ctx).includes('THE TRADE'));
  const auth = parse('verdict: We take the floor and live with the cap\n' + DOC);
  assert.ok(render(auth, simulate(auth), ctx).includes('We take the floor and live with the cap'));
});

test('verdict: reaches the MARKDOWN export too, not just the artefact', () => {
  const off = parse('verdict: off\n' + DOC);
  assert.ok(!/floor binds/.test(toMarkdown(off, simulate(off))));
  const auth = parse('verdict: We take the floor\n' + DOC);
  const md = toMarkdown(auth, simulate(auth));
  assert.ok(md.includes('We take the floor'));
  /* the authored line is about the author's model, not any computed row — it
     appears ONCE, unattributed, never repeated per structure */
  assert.equal(md.split('We take the floor').length - 1, 1, 'authored verdict appears exactly once');
  assert.ok(!/\*\*[^*]+:\*\* We take the floor/.test(md), 'authored verdict is never row-attributed');
});

test('palette: and accent: set the chart colours; without them the chart keeps the page colours', () => {
  const draw = (head, c = ctx) => { const m = parse(head + DOC); return render(m, simulate(m), c); };
  assert.ok(!draw('').includes('#1F4FD8'), 'no palette: nothing of the ocean hue');
  assert.ok(draw('').includes("fill='#f7f8f6'"), 'no palette: the page paper');
  const ocean = draw('palette: ocean\n');
  assert.ok(ocean.includes('#1F4FD8'), 'palette: ocean draws the accent role in the ocean hue');
  assert.ok(!ocean.includes('#C05621'), 'and nothing is left in the page accent');
  assert.ok(!ocean.includes("fill='#f7f8f6'"), 'the paper takes the palette wash');
  assert.ok(draw('palette: ocean\n', {...ctx, dark: true}).includes('#7C97FF'), 'dark theme takes the dark hue');
  const both = draw('palette: ocean\naccent: #2F7D4F\n');
  assert.ok(both.includes('#2F7D4F') && !both.includes('#1F4FD8'), 'accent: wins the accent role');
});
