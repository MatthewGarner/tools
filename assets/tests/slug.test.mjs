import {test} from 'node:test';
import assert from 'node:assert/strict';
import {slugify, SLUG_MAX_BYTES} from '../slug.js';

const bytes = s => new TextEncoder().encode(s).length;

test('a short title is unchanged by the cap', () => {
  assert.equal(slugify('Q3 bet portfolio', 'bets'), 'q3-bet-portfolio');
  assert.equal(slugify('', 'bets'), 'bets');
  assert.equal(slugify('!!!', 'bets'), 'bets');
});

test('a 300-character Latin title gives a name well under the 255-byte file limit, cut at a word', () => {
  const title = 'Quarterly review of the reading app growth bets and the platform work behind them '.repeat(4).trim().slice(0, 300);
  const slug = slugify(title, 'bets');
  assert.ok(bytes(slug) <= SLUG_MAX_BYTES, slug.length + ' characters');
  assert.ok(bytes(slug + '-receipt.png') < 120);
  assert.doesNotMatch(slug, /-$/);
  assert.ok(title.toLowerCase().replace(/[^a-z0-9]+/g, '-').startsWith(slug), 'a prefix of the full slug');
  assert.match(slug, /-(?:the|and|of|app|work|bets|growth|behind|them|platform)$/, 'ends on a whole word: ' + slug);
});

test('one unbroken 300-character word is cut where it is, not emptied', () => {
  const slug = slugify('w'.repeat(300), 'bets');
  assert.equal(slug, 'w'.repeat(SLUG_MAX_BYTES));
});

test('a cut never ends on a hyphen', () => {
  const title = 'a'.repeat(SLUG_MAX_BYTES - 1) + ' ' + 'b'.repeat(40);
  const slug = slugify(title, 'x');
  assert.doesNotMatch(slug, /-$/);
  assert.equal(slug, 'a'.repeat(SLUG_MAX_BYTES - 1));
});

test('CJK and emoji titles stay in bytes: a name is the fallback, or at most the cap', () => {
  const cjk = '四半期の読書アプリ成長ベット'.repeat(30);
  const emoji = '🚀📚'.repeat(100);
  for(const title of [cjk, emoji, cjk + ' Plan ' + emoji]){
    const slug = slugify(title, 'bets');
    assert.ok(bytes(slug) <= SLUG_MAX_BYTES, JSON.stringify(slug));
    assert.ok(bytes(slug + '-receipt.png') < 120);
    assert.doesNotMatch(slug, /^-|-$/);
  }
  assert.equal(slugify(cjk, 'bets'), 'bets');
  assert.equal(slugify(cjk + ' Plan ' + emoji, 'bets'), 'plan');
});
