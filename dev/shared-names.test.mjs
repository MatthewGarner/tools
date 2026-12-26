/* Tools, article embeds, Volvelle and the Obsidian plugin show the same figures. Each name below has one definition;
   this fails when one of them starts writing its own again. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {CONDITIONS} from '../bets/format.js';
import {LABELS, labelFor} from '../case/labels.js';
import {specimen, render, change} from '../volvelle/api.js';
import {parse} from '../case/parse.js';
import {briefSections} from './volvelle-markdown/case-model.js';
import {reviewPortfolio} from './volvelle-markdown/bets-model.js';

const root = new URL('../', import.meta.url);
const sources = (...dirs) => dirs.flatMap(dir => readdirSync(new URL(dir + '/', root), {recursive: true})
  .filter(file => file.endsWith('.js') && !/(^|\/)(tests|dist|node_modules|vendor)\//.test(file)).map(file => dir + '/' + file));
const read = file => readFileSync(new URL(file, root), 'utf8');
const words = svg => String(svg.svg ?? svg).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
/* a name typed out as a string or as the text of an element */
const typed = (code, name) => ["'" + name + "'", '"' + name + '"', '`' + name + '`', '>' + name + '<', "'" + name + ':'].some(form => code.includes(form));

const OWNERS = [
  ['Portfolio of bets', 'bets/format.js', Object.values(CONDITIONS).map(c => c.label), ['Independent baseline', 'Shared-outcome stress'],
    sources('bets', 'volvelle', 'dev/volvelle-markdown', 'dev/volvelle-package', 'embed')],
  /* one-word names such as Status mean other things elsewhere, so only the distinctive ones can be looked for */
  ['Decision brief', 'case/labels.js', Object.values(LABELS).filter(name => name.includes(' ')).concat('Limits'), ['Qualification', 'Authorised now', 'Hard constraints', 'Reconsider when', 'Reconsider if'],
    [...sources('case'), 'volvelle/case-article.js', 'volvelle/figures/case.js', 'dev/volvelle-markdown/case.js', 'dev/volvelle-markdown/case-model.js', 'embed/definitions/case.js']],
];
for(const [tool, owner, names, retired, files] of OWNERS) test(tool + ': names are written once, in ' + owner, () => {
  const again = files.filter(file => file !== owner).flatMap(file => { const code = read(file).replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
    return [...names, ...retired].filter(name => typed(code, name)).map(name => file + ' writes “' + name + '”. Import it from ' + owner + '.'); });
  assert.deepEqual(again, []);
});

test('Portfolio of bets reads the same in its page, Volvelle, embeds and Obsidian', () => {
  const figure = specimen('bets'), shown = [render(figure, {article: true, width: 760}), render(figure, {article: true, width: 340}), render(figure, {}), render(change(figure, 'view', 'quadrant'), {})].map(words);
  shown.push(reviewPortfolio(figure.source, figure.source), read('bets/index.html'));
  for(const text of shown) for(const {label} of Object.values(CONDITIONS)) assert.ok(text.includes(label), label + ' is missing from: ' + text.slice(0, 200));
});

test('Decision brief: every field the Obsidian form offers has a name', () => {
  for(const {key: part, keys, record} of briefSections(parse(specimen('case').source))) for(const key of keys)
    assert.ok(labelFor(key, part === 'review' ? 'review' : record.kind === 'claim' ? 'claim' : 'option'), key + ' has no name in case/labels.js');
});
