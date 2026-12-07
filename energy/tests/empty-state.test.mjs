/* Cycles and Risk paint the placeholder line in their static HTML until the first calculation lands.
   That line must be true while an example loads: "Type in the editor" is for an empty editor only, and app.js paints it then. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = rel => readFileSync(new URL(rel, import.meta.url), 'utf8');
export const placeholderOf = html => (html.match(/<div class="preview" id="preview"><p class="placeholder">([^<]*)<\/p>/) || [])[1];

for(const tool of ['cycles', 'risk']){
  test(tool + ': the line shown while the example calculates says so, and is not the empty-editor line', () => {
    assert.equal(placeholderOf(read(`../${tool}/index.html`)), 'The tool calculates the result.');
  });
  test(tool + ': the empty-editor line is painted by app.js, for an editor with no text', () => {
    const js = read(`../${tool}/app.js`);
    assert.match(js, /\.trim\(\)\s*\n?\s*\?[\s\S]*?: 'Type in the editor or load an example\.'/);
  });
}
