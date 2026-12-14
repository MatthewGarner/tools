import {test} from 'node:test';
import assert from 'node:assert';

/* Fresh module state per test via cache-busting import (module holds a singleton). */
async function load(){
  const listeners = [];
  globalThis.addEventListener = (type, fn) => listeners.push({type, fn});
  const mod = await import('../assets/mobile.js?' + Math.random());
  return {mod, fire: (type, event) => listeners.filter(l => l.type === type).forEach(l => l.fn(event))};
}

test('autoloadExample fires on first run and suppresses persistence until first interaction', async () => {
  const {mod, fire} = await load();
  let called = 0;
  const ret = mod.autoloadExample(() => called++);
  assert.equal(ret, true);
  assert.equal(called, 1);                      // the example was loaded
  assert.equal(mod.shouldPersist(), false);     // suppressed while the example is untouched
  fire('pointerdown');
  assert.equal(mod.shouldPersist(), true);      // first real interaction re-enables persistence
});

test('a keydown also re-enables persistence', async () => {
  const {mod, fire} = await load();
  mod.autoloadExample(() => {});
  assert.equal(mod.shouldPersist(), false);
  fire('keydown');
  assert.equal(mod.shouldPersist(), true);
});

test('shouldSaveSource refuses the untouched example, then saves once the text has differed', async () => {
  const {mod, fire} = await load();
  mod.autoloadExample(() => {}, () => 'EXAMPLE');
  assert.equal(mod.shouldSaveSource('EXAMPLE'), false);   // suppressed
  fire('pointerdown');
  assert.equal(mod.shouldSaveSource('EXAMPLE'), false);   // a tap alone does not make the untouched example the reader's work
  assert.equal(mod.shouldSaveSource('EXAMPLE'), false);
  assert.equal(mod.shouldSaveSource('EXAMPLE!'), true);   // edited
  assert.equal(mod.shouldSaveSource('EXAMPLE'), true);    // sticky: undoing back still saves
});

test('shouldSaveSource without a reader behaves as shouldPersist', async () => {
  const {mod, fire} = await load();
  mod.autoloadExample(() => {});
  assert.equal(mod.shouldSaveSource('x'), false);
  fire('keydown');
  assert.equal(mod.shouldSaveSource('x'), true);
});

test('after a tap the URL is still not written while the source is the untouched example: a reload would boot from that hash and save it as work', async () => {
  const {mod, fire} = await load();
  let text = 'EXAMPLE';
  mod.autoloadExample(() => {}, () => text);
  fire('pointerdown');                                    // a tap that only re-renders (theme, view, zoom, rotation)
  assert.equal(mod.shouldPersist(), false);
  text = 'EXAMPLE!';                                       // a real edit
  assert.equal(mod.shouldPersist(), true);
  assert.equal(mod.shouldSaveSource(text), true);         // the save forgets the example...
  text = 'EXAMPLE';                                        // ...so undoing back to it keeps writing the URL
  assert.equal(mod.shouldPersist(), true);
});

test('a page whose state is not text can hand over its own reader; the URL write still waits for a change', async () => {
  const {mod, fire} = await load();
  let state = '{"f":"a*b"}';
  mod.autoloadExample(() => {}, () => state);
  fire('keydown');
  assert.equal(mod.shouldPersist(), false);
  state = '{"f":"a*c"}';
  assert.equal(mod.shouldPersist(), true);
});

/* An example that arrives through the URL (a reload after a view change, a shared link) is not the reader's work either. */
test('adoptExample: a document that equals a built-in example is not saved, until its text first differs', async () => {
  const {mod} = await load();
  let text = 'EXAMPLE B';
  mod.adoptExample(() => text, ['EXAMPLE A', 'EXAMPLE B']);
  assert.equal(mod.shouldSaveSource(text), false);        // the reload after a rail collapse
  assert.equal(mod.shouldSaveSource(text), false);
  text = 'EXAMPLE B!';
  assert.equal(mod.shouldSaveSource(text), true);         // a real edit
  assert.equal(mod.shouldSaveSource('EXAMPLE B'), true);  // sticky: undoing back to the example is still the reader's work
});

test('adoptExample leaves a document that is not an example alone', async () => {
  const {mod} = await load();
  mod.adoptExample(() => 'MY WORK', ['EXAMPLE']);
  assert.equal(mod.shouldSaveSource('MY WORK'), true);
});

test('adoptExample never suppresses URL writes: view state keeps round-tripping on an adopted example', async () => {
  const {mod} = await load();
  mod.adoptExample(() => 'EXAMPLE', ['EXAMPLE']);
  assert.equal(mod.shouldPersist(), true);                // a style, zoom or rail change is written
  assert.equal(mod.shouldSaveSource('EXAMPLE'), false);   // and the reload after it still saves nothing
});

test('adoptExample after the rail-tab exception: the tab press writes the URL, the reload does not save', async () => {
  const {mod, fire} = await load();
  let text = 'EXAMPLE';
  mod.autoloadExample(() => {}, () => text);              // first visit
  fire('pointerdown');
  assert.equal(mod.shouldPersist(), false);               // a tap alone writes nothing
  fire('click', {target: {closest: sel => sel === '#railtab' ? {} : null}});
  assert.equal(mod.shouldPersist(), true);                // chosen view is written
  const reload = await load();                            // the reload: a new page, booted from that URL
  reload.mod.adoptExample(() => text, ['EXAMPLE']);
  assert.equal(reload.mod.shouldSaveSource(text), false);
});

test('picking an example from the File menu is not the reader\'s work, and the reader\'s earlier work is untouched', async () => {
  const {mod, fire} = await load();
  let text = 'MY WORK';
  mod.adoptExample(() => text, ['EXAMPLE']);
  assert.equal(mod.shouldSaveSource(text), true);         // their work, saved
  text = 'EXAMPLE';                                         // the menu's own handler loads the example...
  fire('click', {target: {closest: sel => sel === '[data-shell-examples-list] button' ? {} : null}});   // ...then the click bubbles up
  assert.equal(mod.shouldSaveSource(text), false);
  text = 'EXAMPLE!';
  assert.equal(mod.shouldSaveSource(text), true);
});

test('a click elsewhere is not a menu pick', async () => {
  const {mod, fire} = await load();
  let text = 'EXAMPLE';
  mod.adoptExample(() => text, []);
  text = 'TYPED';
  fire('click', {target: {closest: () => null}});
  assert.equal(mod.shouldSaveSource(text), true);
});

test('a click on an Examples button that loads nothing never adopts the reader\'s own text', async () => {
  const {mod, fire} = await load();
  const own = 'MY OWN WORK';
  mod.adoptExample(() => own, ['EXAMPLE']);
  fire('click', {target: {closest: sel => sel === '[data-shell-examples-list] button' ? {} : null}});   // cancelled or failed pick: text unchanged
  assert.equal(mod.shouldSaveSource(own), true);
});

test('a pick is adopted only when the text afterwards is one of the tool\'s examples, also on the autoload path', async () => {
  const {mod, fire} = await load();
  let text = 'EXAMPLE A';
  mod.autoloadExample(() => {}, () => text, ['EXAMPLE A', 'EXAMPLE B']);
  text = 'EXAMPLE B';
  fire('click', {target: {closest: sel => sel === '[data-shell-examples-list] button' ? {} : null}});
  assert.equal(mod.shouldSaveSource('EXAMPLE B'), false);
});

test('adoptExample from a link: text that arrives through the URL is the sender\'s until the reader first changes it', async () => {
  const {mod} = await load();
  let text = 'SOMEONE ELSE\'S DOCUMENT';
  mod.adoptExample(() => text, ['EXAMPLE'], true);
  assert.equal(mod.shouldSaveSource(text), false);        // looked at, not changed
  assert.equal(mod.shouldSaveSource(text), false);        // a re-render or a reload of the link changes nothing
  text += '!';
  assert.equal(mod.shouldSaveSource(text), true);         // the first real change is the reader's work
  text = 'SOMEONE ELSE\'S DOCUMENT';
  assert.equal(mod.shouldSaveSource(text), true);         // sticky: undoing back is still the reader's work
});

test('adoptExample without a link leaves a document that is not an example alone (a saved draft is the reader\'s)', async () => {
  const {mod} = await load();
  mod.adoptExample(() => 'MY DRAFT', ['EXAMPLE'], false);
  assert.equal(mod.shouldSaveSource('MY DRAFT'), true);
});

test('rememberSource saves a changed document and says once, through the status note, when the browser will not keep it', async () => {
  const {mod} = await load();
  const row = {shellOffers: [], dispatchEvent(){}};
  const notes = row.shellOffers;
  globalThis.document = {querySelector: sel => sel === '[data-shell-row]' ? row : null};
  const stored = {};
  const good = {getItem: k => stored[k] ?? null, setItem: (k, v) => { stored[k] = v; }, removeItem: k => { delete stored[k]; }};
  let full = false;
  const store = {...good, setItem: (k, v) => { if(full) throw new DOMException('full', 'QuotaExceededError'); stored[k] = v; }};
  mod.adoptExample(() => 'A', ['EXAMPLE'], true);
  mod.rememberSource('x-src', 'A', store);
  assert.equal(stored['x-src'], undefined);               // the link's own text is not saved
  mod.rememberSource('x-src', 'B', store);
  assert.equal(stored['x-src'], 'B');
  assert.deepEqual(notes, []);                            // saving worked: nothing said
  full = true;
  mod.rememberSource('x-src', 'C', store);
  mod.rememberSource('x-src', 'D', store);
  assert.equal(notes.length, 1);                          // said once, not on every keystroke
  assert.match(notes[0].note, /cannot keep the draft/i);
  full = false;
  mod.rememberSource('x-src', 'E', store);
  full = true;
  mod.rememberSource('x-src', 'F', store);
  assert.equal(notes.length, 2);                          // failing again after it had worked: said again
  delete globalThis.document;
});

/* Link safety Phase B (2026-12-12): the first edit of a linked document would replace the reader's earlier draft. */
function phaseB(){
  const row = {shellOffers: [], dispatchEvent(){}};
  globalThis.document = {querySelector: sel => sel === '[data-shell-row]' ? row : null, documentElement: {dataset: {mgSection: 'tools'}}};
  const stored = {};
  const storage = {getItem: k => stored[k] ?? null, setItem: (k, v) => { stored[k] = String(v); }, removeItem: k => { delete stored[k]; },
    get length(){ return Object.keys(stored).length; }, key: i => Object.keys(stored)[i] ?? null};
  const copies = () => Object.keys(stored).filter(k => k.startsWith('mg:recent:v1:tools:')).map(k => JSON.parse(stored[k]));
  return {notes: row.shellOffers, stored, storage, copies};
}
test('blocked storage acquisition leaves refresh running and warns once until recovery', async t => {
  const {mod} = await load(), {notes, storage, stored} = phaseB();
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {configurable: true, get(){ throw new DOMException('Blocked', 'SecurityError'); }});
  t.after(() => original ? Object.defineProperty(globalThis, 'localStorage', original) : delete globalThis.localStorage);
  t.after(() => { delete globalThis.document; });
  assert.equal(mod.rememberSource('x-src', 'A'), false);
  assert.equal(mod.rememberSource('x-src', 'B'), false);
  assert.equal(notes.length, 1);
  assert.equal(mod.rememberSource('x-src', 'C', storage), true);
  assert.equal(stored['x-src'], 'C');
  assert.equal(mod.rememberSource('x-src', 'D'), false);
  assert.equal(notes.length, 2);
});

const tick = () => new Promise(r => setTimeout(r, 30));   // the copy store is a lazy chunk, fetched when a link arrives
const decode = hash => JSON.parse(decodeURIComponent(escape(atob(hash))));

test('Phase B: the first edit of a linked document keeps the earlier draft as a saved copy in Your work, and says so once', async () => {
  const {mod} = await load(), {notes, stored, storage, copies} = phaseB();
  stored['why-src'] = 'title: My own plan\nA -> B';
  mod.adoptExample(() => 'THEIR LINK', ['EXAMPLE'], true);
  await tick();
  assert.equal(mod.rememberSource('why-src', 'THEIR LINK', storage), false);   // looking changes nothing
  assert.equal(copies().length, 0);
  assert.equal(mod.rememberSource('why-src', 'THEIR LINK!', storage), true);
  assert.equal(stored['why-src'], 'THEIR LINK!');
  const [copy] = copies();
  assert.equal(copy.tool, 'why');
  assert.equal(copy.name, 'My own plan');
  assert.deepEqual(decode(copy.hash), {t: 'title: My own plan\nA -> B'});   // opens as the earlier draft
  assert.equal(notes.length, 1);
  assert.match(notes[0].note, /earlier draft is kept in Your work as “My own plan”/);
  mod.rememberSource('why-src', 'THEIR LINK!!', storage);
  assert.equal(copies().length, 1);                                         // once, not on every keystroke
  assert.equal(notes.length, 1);
  delete globalThis.document;
});

test('Phase B: nothing is copied when there is no earlier draft, it is the link itself, or it is an example', async () => {
  for(const earlier of [null, 'THEIR LINK', 'EXAMPLE']){
    const {mod} = await load(), {notes, stored, storage, copies} = phaseB();
    if(earlier !== null) stored['map-src'] = earlier;
    mod.adoptExample(() => 'THEIR LINK', ['EXAMPLE'], true);
  await tick();
    mod.rememberSource('map-src', 'THEIR LINK!', storage);
    assert.equal(stored['map-src'], 'THEIR LINK!');
    assert.equal(copies().length, 0, String(earlier));
    assert.equal(notes.length, 0, String(earlier));
    delete globalThis.document;
  }
});

test('Phase B: a draft the reader opened without a link is saved over as before (no copy)', async () => {
  const {mod} = await load(), {stored, storage, copies} = phaseB();
  stored['tree-src'] = 'OLD';
  mod.adoptExample(() => 'OLD', ['EXAMPLE'], false);
  mod.rememberSource('tree-src', 'OLD!', storage);
  assert.equal(stored['tree-src'], 'OLD!');
  assert.equal(copies().length, 0);
  delete globalThis.document;
});

test('Phase B: when Your work is full the earlier draft stays saved and the linked document is kept only in its link', async () => {
  const {mod} = await load(), {notes, stored, storage, copies} = phaseB();
  for(let i = 0; i < 20; i++) stored['mg:recent:v1:tools:c' + i] = JSON.stringify({v: 1, scope: 'tools', id: 'c' + i, tool: 'why', name: 'Copy ' + i, hash: 'e30=', savedAt: 1 + i});
  stored['why-src'] = 'MY DRAFT';
  mod.adoptExample(() => 'THEIR LINK', ['EXAMPLE'], true);
  await tick();
  assert.equal(mod.rememberSource('why-src', 'THEIR LINK!', storage), false);
  assert.equal(mod.rememberSource('why-src', 'THEIR LINK!!', storage), false);
  assert.equal(stored['why-src'], 'MY DRAFT');
  assert.equal(copies().length, 20);
  assert.equal(notes.length, 1);
  assert.match(notes[0].note, /earlier draft stays saved here\. Your work holds 20 saved copies\..*kept only in its link/);
  delete globalThis.document;
});

test('Phase B: an earlier draft already kept as the same copy is not copied twice', async () => {
  const first = await load(), {stored, storage, copies} = phaseB();
  stored['why-src'] = 'MY DRAFT';
  first.mod.adoptExample(() => 'LINK ONE', [], true);
  await tick();
  await tick();
  first.mod.rememberSource('why-src', 'LINK ONE!', storage);
  stored['why-src'] = 'MY DRAFT';                                           // back to the same draft, then another link
  const second = await load();
  second.mod.adoptExample(() => 'LINK TWO', [], true);
  await tick();
  await tick();
  second.mod.rememberSource('why-src', 'LINK TWO!', storage);
  assert.equal(copies().length, 1);
  delete globalThis.document;
});

test('Phase B: an edit made before the copy store has loaded is saved once it loads, after the earlier draft is kept', async () => {
  const {mod} = await load(), {stored, storage, copies} = phaseB();
  stored['why-src'] = 'MY DRAFT';
  mod.adoptExample(() => 'THEIR LINK', [], true);
  assert.equal(mod.rememberSource('why-src', 'THEIR LINK!', storage), false);
  assert.equal(mod.rememberSource('why-src', 'THEIR LINK!!', storage), false);
  assert.equal(stored['why-src'], 'MY DRAFT');                                // not replaced before the copy exists
  await tick();
  assert.equal(copies().length, 1);
  assert.equal(stored['why-src'], 'THEIR LINK!!');                            // the latest edit, saved
  delete globalThis.document;
});
