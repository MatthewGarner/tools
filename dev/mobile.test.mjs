import {test} from 'node:test';
import assert from 'node:assert';

/* Fresh module state per test via cache-busting import (module holds a singleton). */
async function load(){
  const listeners = [];
  globalThis.addEventListener = (type, fn) => listeners.push({type, fn});
  const mod = await import('../assets/mobile.js?' + Math.random());
  return {mod, fire: (type) => listeners.filter(l => l.type === type).forEach(l => l.fn())};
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
