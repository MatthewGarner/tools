/* The assistant round trip (File > Copy syntax for an assistant, then Paste source) is on every tool with a section
   in DSL.md, and only there; each brief carries that tool's own worked example; the reference works offline. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {SHELL_MANIFEST} from './shell-manifest.mjs';
import {ENERGY_HOST, TOOLS_HOST} from './origins.mjs';
import {workers} from './gen-sw.mjs';
import {assistantBrief} from '../assets/assistant-brief.js';
import {assistantTarget} from '../assets/assistant-target.js';

const ROOT = new URL('..', import.meta.url).pathname;
const md = readFileSync(ROOT + 'DSL.md', 'utf8');
const sections = md.split('\n').filter(l => l.startsWith('## ')).map(l => l.slice(3).trim())
  .filter(h => h !== 'Shared conventions' && h !== 'What each tool supports');
const manifestKey = section => section.replace(/^energy\//, '');
const offering = Object.entries(SHELL_MANIFEST).filter(([, e]) => e.items.some(i => i.id === 'copy-syntax')).map(([dir]) => dir).sort();
const example = tool => {
  const m = new RegExp('```dsl\\s+tool=' + tool.replace('/', '\\/') + '\\s*\\n[\\s\\S]*?```').exec(md);
  assert.ok(m, 'DSL.md has a worked example for ' + tool);
  return m[0];
};

test('every tool with a section in DSL.md offers Copy syntax and Paste source, and no other tool does', () => {
  assert.equal(sections.length, 13);
  assert.deepEqual(offering, sections.map(manifestKey).sort());
  for(const dir of offering){
    const ids = SHELL_MANIFEST[dir].items.map(i => i.id), at = ids.indexOf('copy-syntax');
    assert.equal(ids[at + 1], 'paste-source', dir + ': Paste source sits directly after Copy syntax');
    assert.equal(SHELL_MANIFEST[dir].items[at + 1].label, 'Paste source');
    assert.equal(SHELL_MANIFEST[dir].items[at].label, 'Copy syntax for an assistant');
  }
});

for(const section of sections){
  test(`${section}: the brief names the tool, carries its own example and the shared conventions`, () => {
    const target = assistantTarget(section);
    assert.ok(target, 'the suite catalogue knows ' + section);
    assert.equal(target.name, SHELL_MANIFEST[manifestKey(section)].name, 'the name is the catalogue title the header shows');
    const host = section.startsWith('energy/') ? ENERGY_HOST : TOOLS_HOST;
    assert.equal(target.url, `https://${host}/${manifestKey(section)}/`);
    const brief = assistantBrief(md, target);
    assert.ok(brief, 'a brief');
    assert.ok(brief.startsWith(`Write source for the ${target.name} tool at ${target.url}.\n`));
    assert.ok(brief.includes(example(section)), 'its own worked example, verbatim');
    assert.ok(brief.includes('## Shared conventions'), 'the shared conventions');
    for(const other of sections.filter(s => s !== section)) assert.ok(!brief.includes('\n## ' + other + '\n'), 'not the section for ' + other);
    assert.ok(brief.endsWith('My material:\n\n'));
  });
  test(`${section}: its page mounts the round trip`, () => {
    const dir = manifestKey(section), page = section.startsWith('energy/') ? `energy/${dir}/app.js` : `${dir}/app.js`;
    assert.ok(existsSync(ROOT + page), page);
    assert.match(readFileSync(ROOT + page, 'utf8'), /mountAssistantItems\(\{tool: '[^']+'/, page + ' calls mountAssistantItems');
    assert.ok(readFileSync(ROOT + page, 'utf8').includes(`tool: '${section}'`), page + ' names its DSL.md section');
  });
}

test('the brief tells the assistant to reply with the source only and the person how it comes back', () => {
  const brief = assistantBrief(md, assistantTarget('roadmap'));
  assert.ok(brief.includes('Reply with the source only, in one code block, with no commentary inside the block.'));
  assert.ok(brief.includes('File > Paste source'));
});

test('an unknown tool has no target', () => assert.equal(assistantTarget('no-such-tool'), null));

test('both service workers precache DSL.md, so the brief works offline', () => {
  for(const {file, source} of workers()) assert.match(source, /'\/DSL\.md'/, file + ' lists /DSL.md');
});
