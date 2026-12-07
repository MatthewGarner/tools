import {test} from 'node:test';
import assert from 'node:assert/strict';
// app-common.js builds a canvas context when it loads; a stub is enough to call renderWarningList.
const made = [];
globalThis.document = {createElement: tag => tag === 'canvas' ? {getContext: () => ({})} : (made.push({tag}), made.at(-1))};
const {renderWarningList} = await import('../warning-list.js');

test('renderWarningList: a short quote is left alone in every position, a long one is clipped', () => {
  const el = {children: [], appendChild(c){ this.children.push(c); }, set textContent(v){ this.children = []; }};
  const long = 'x'.repeat(200);
  renderWarningList(el, ['line 1: unknown type "prob"', 'line 2: unknown type "money"', 'line 3: unknown type "quantity weeks"', 'line 4: "' + long + '" is odd']);
  assert.deepEqual(el.children.slice(0, 3).map(li => li.textContent), ['line 1: unknown type "prob"', 'line 2: unknown type "money"', 'line 3: unknown type "quantity weeks"']);
  assert.equal(el.children[3].textContent, 'line 4: "' + 'x'.repeat(60) + '…" is odd');
});
