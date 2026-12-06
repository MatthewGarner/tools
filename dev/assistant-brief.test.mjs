/* The text an assistant is given to write a tool's source: the preamble, DSL.md's shared conventions and one
   tool's own section, then a place for the person's material. Run against the real DSL.md. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {assistantBrief} from '../assets/assistant-brief.js';

const md = readFileSync(new URL('../DSL.md', import.meta.url), 'utf8');
const roadmap = {tool: 'roadmap', name: 'Roadmap', url: 'https://tools.matthewgarner.me/roadmap/'};
const lines = md.split('\n');
const section = heading => {
  const start = lines.indexOf('## ' + heading);
  let end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  if(end < 0) end = lines.length;
  return lines.slice(start, end).join('\n').trimEnd();
};

test('the brief opens with the preamble, names the tool and its address', () => {
  const brief = assistantBrief(md, roadmap);
  assert.ok(brief.startsWith(
    'Write source for the Roadmap tool at https://tools.matthewgarner.me/roadmap/.\n' +
    'Follow the reference below exactly: the tool reads your text as written and warns about anything it cannot place.\n' +
    'Reply with the source only, in one code block, with no commentary inside the block. Underneath, list anything from my material that you left out or could not express in the syntax.\n' +
    'I will paste the block back into the tool with File > Paste source.\n'));
});

test('the brief carries the shared conventions and the tool section verbatim, and nothing else', () => {
  const brief = assistantBrief(md, roadmap);
  assert.ok(brief.includes(section('Shared conventions')), 'shared conventions verbatim');
  assert.ok(brief.includes(section('roadmap')), 'roadmap section verbatim');
  assert.ok(brief.includes('## roadmap\n\n**`/roadmap`**'));
  for(const other of ['## wardley', '## bets', '## What each tool supports', '| Tool | `title`'])
    assert.ok(!brief.includes(other), 'must not include ' + other);
});

test('the brief ends where the person pastes their material', () => {
  assert.ok(assistantBrief(md, roadmap).endsWith('\nMy material:\n\n'));
});

test('an unknown tool, or a missing shared section, gives null', () => {
  assert.equal(assistantBrief(md, {...roadmap, tool: 'no-such-tool'}), null);
  assert.equal(assistantBrief(md.replace('## Shared conventions', '## Something else'), roadmap), null);
  assert.equal(assistantBrief('', roadmap), null);
});

test('a ## line inside a code fence does not split a section', () => {
  const fake = '## Shared conventions\n\nshared\n\n## demo\n\ntext\n```\n## not a heading\nmore\n```\nlast line\n\n## other\n\nx\n';
  const brief = assistantBrief(fake, {tool: 'demo', name: 'Demo', url: 'https://example.test/demo/'});
  assert.ok(brief.includes('## not a heading\nmore\n```\nlast line'));
  assert.ok(!brief.includes('## other'));
});

test('every tool with a section in DSL.md yields a brief, so other tools can adopt it', () => {
  const tools = lines.filter(l => l.startsWith('## ')).map(l => l.slice(3))
    .filter(h => h !== 'Shared conventions' && h !== 'What each tool supports');
  assert.ok(tools.length >= 10, 'found the tool sections');
  for(const tool of tools){
    const brief = assistantBrief(md, {tool, name: tool, url: 'https://tools.matthewgarner.me/' + tool + '/'});
    assert.ok(brief && brief.includes('## ' + tool + '\n'), tool);
  }
});

test('DSL.md is served: it is not in .vercelignore', () => {
  const ignored = readFileSync(new URL('../.vercelignore', import.meta.url), 'utf8')
    .split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
  assert.ok(!ignored.includes('DSL.md'));
  assert.ok(ignored.includes('ARCHITECTURE.md') && ignored.includes('README.md'), 'the others stay off the site');
});
