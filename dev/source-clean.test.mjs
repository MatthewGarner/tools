/* Cleaning what a person pastes back from an assistant: wrapping code fence, a "Here is" lead-in, line endings,
   non-breaking spaces and (for the tools whose syntax is indentation) tab indents. Pure. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanSource, stripFence, INDENTED, noteFigure} from '../assets/source-clean.js';

const src = 'title: Lantern\nNow\n  Reading: Offline mode';
test('plain text is unchanged', () => assert.equal(cleanSource(src), src));
test('one fenced block, with and without a language tag', () => {
  assert.equal(cleanSource('```\n' + src + '\n```'), src);
  assert.equal(cleanSource('```dsl\n' + src + '\n```'), src);
  assert.equal(cleanSource('```roadmap tool=roadmap\n' + src + '\n```\n'), src);
  assert.equal(cleanSource('~~~\n' + src + '\n~~~'), src);
});
test('blank lines around the block are dropped', () => assert.equal(cleanSource('\n\n```text\n' + src + '\n```\n\n'), src));
test('a longer fence may contain a shorter one', () => {
  const inner = 'note\n```\nx\n```\nmore';
  assert.equal(cleanSource('````\n' + inner + '\n````'), inner);
});
test('a "Here is" sentence before exactly one block is dropped with the fence', () => {
  assert.equal(cleanSource('Here is the roadmap:\n\n```\n' + src + '\n```'), src);
  assert.equal(cleanSource("Sure, here's the source for Case:\n```dsl\n" + src + '\n```'), src);
  assert.equal(cleanSource('Here is the source.\n```\n' + src + '\n```\n\nLeft out: the budget table.'), src, 'notes underneath the block go too');
});
test('a sentence that is not a lead-in keeps the text whole', () => {
  const t = 'Reading: Offline mode\n```\nx\n```';
  assert.equal(cleanSource(t), t);
});
test('two blocks: the whole text is used', () => {
  const t = 'Here is one:\n```\na\n```\nand another:\n```\nb\n```';
  assert.equal(cleanSource(t), t);
});
test('a fence that does not wrap the text is left alone', () => {
  const t = 'title: A\n```\nx\n```\nNow';
  assert.equal(cleanSource(t), t);
  const open = '```\ntitle: A\nNow';
  assert.equal(cleanSource(open), open, 'an unclosed fence is not a block');
});
test('CRLF and lone CR become LF', () => assert.equal(cleanSource('a\r\nb\rc'), 'a\nb\nc'));
test('non-breaking spaces become spaces', () => assert.equal(cleanSource('a b\n  c'), 'a b\n  c'));
test('CRLF and non-breaking spaces inside a fenced block are cleaned too', () =>
  assert.equal(cleanSource('```\r\nNow\r\n  A: b\r\n```\r\n'), 'Now\n  A: b'));
test('empty and whitespace-only text stay empty-ish', () => {
  assert.equal(cleanSource(''), '');
  assert.equal(cleanSource(undefined), '');
  assert.equal(cleanSource('```\n```').trim(), '');
  assert.equal(cleanSource('  \n\n').trim(), '');
});
test('tab indents become two spaces a level, only when asked', () => {
  const t = 'group\n\tbet: stake 1\n\t\tkill: x\n\tkeep\ttabs inside';
  assert.equal(cleanSource(t), t);
  assert.equal(cleanSource(t, {tabs: true}), 'group\n  bet: stake 1\n    kill: x\n  keep\ttabs inside');
  assert.equal(cleanSource('\t \tx', {tabs: true}), '     x', 'a tab after spaces is still one level');
});
test('the tools that take tab normalisation are the indentation-based ones', () =>
  assert.deepEqual([...INDENTED].sort(), ['bets', 'case', 'paths', 'proxy', 'tree', 'why']));
test('stripFence alone does not touch line endings', () => assert.equal(stripFence('a\r\nb'), 'a\r\nb'));

test('returning a Volvelle figure preserves authored tabs, spaces, comments and view', async()=>{
  const body='outcome: Something\n\tOne\u00a0thing\n// Note';
  const block='```volvelle why id=mine view=map\n'+body+'\n```';
  assert.deepEqual(await noteFigure(block.replaceAll('\n','\r\n')+'\r\n','why'),
    {tool:'why',id:'mine',view:'map',source:body});
  assert.equal((await noteFigure('~~~volvelle-wardley\nA @ .125\n~~~','wardley')).source,'A @ .125');
  assert.equal(await noteFigure('```dsl\nA\n```','why'),null);
  await assert.rejects(noteFigure(block,'wardley'),/different tool/);
  for(const other of [block+'\n'+block,'Prose\n'+block,block+'\nOther text',block.slice(0,-3)])
    await assert.rejects(noteFigure(other,'why'),/just one|Unclosed/);
});

test('the paste scanner keeps every declared override when it conflicts with the body',async()=>{
  const {tools,specimen,describe,fence,check}=await import('../volvelle/api.js');
  for(const tool of tools){
    const modes=Object.keys(describe(tool).views);
    if(modes.length<2)continue;
    const {source}=specimen(tool);
    for(const view of modes){
      const f={tool,view,id:'team',source:source+'\n// Keep this note'};
      const incoming=await noteFigure(fence(f),tool);
      assert.equal(check(incoming).view,view,tool);
      assert.equal(incoming.id,f.id);
      assert.match(incoming.source,/\/\/ Keep this note$/);
      assert.equal(incoming.source,f.source);
    }
  }
});
