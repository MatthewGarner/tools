/* The wording of the line File > Paste source leaves in the status area. Pure. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {pasteStatus} from '../assets/paste-status.js';

const base = {lines: 12};
test('no warnings: what happened and how to undo it', () => {
  assert.equal(pasteStatus(base), 'Source replaced (12 lines). Undo restores the earlier source.');
  assert.equal(pasteStatus({lines: 1}), 'Source replaced (1 line). Undo restores the earlier source.');
});
test('warnings with the list on screen are counted and nothing more', () => {
  assert.equal(pasteStatus({...base, warnings: 2}), 'Source replaced (12 lines). Undo restores the earlier source. 2 warnings.');
  assert.equal(pasteStatus({...base, warnings: 1}), 'Source replaced (12 lines). Undo restores the earlier source. 1 warning.');
});
test('warnings with the list hidden tell the person to open the source, when the page has such a control', () => {
  assert.equal(pasteStatus({...base, warnings: 2, listVisible: false, canOpen: true}), 'Source replaced (12 lines). Undo restores the earlier source. 2 warnings: open the source to read them.');
  assert.equal(pasteStatus({...base, warnings: 1, listVisible: false, canOpen: true}), 'Source replaced (12 lines). Undo restores the earlier source. 1 warning: open the source to read them.');
  assert.equal(pasteStatus({...base, warnings: 2, listVisible: false, canOpen: false}), 'Source replaced (12 lines). Undo restores the earlier source. 2 warnings.', 'no such control: the plain form');
});
test('a visible list never says "below the editor" or "open the source"', () => {
  for(const canOpen of [true, false]) assert.doesNotMatch(pasteStatus({...base, warnings: 3, canOpen}), /below|open the source/);
});
test('mostly unread says so before the undo sentence, and the warning count still follows', () => {
  assert.equal(pasteStatus({lines: 12, unread: true, name: 'Case file'}), 'Source replaced (12 lines). The tool did not read most of it as Case file syntax. Undo restores the earlier source.');
  assert.equal(pasteStatus({lines: 12, unread: true, name: 'Case file', warnings: 6, listVisible: false, canOpen: true}),
    'Source replaced (12 lines). The tool did not read most of it as Case file syntax. Undo restores the earlier source. 6 warnings: open the source to read them.');
  assert.equal(pasteStatus({lines: 12, unread: false, name: 'Case file'}).includes('not read'), false);
});
