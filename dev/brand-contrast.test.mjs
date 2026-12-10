/* WCAG contrast of the one brand's pairs, computed from the pinned identity values and the status colours in
   assets/identity-tools.css, in both themes on the tools and Energy origins. A failing pair is reported, never adjusted here. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const identity = read('assets/identity/identity.css'), tools = read('assets/identity-tools.css');
const grab = (css, re) => { const m = css.match(re); assert.ok(m, 'not found: ' + re); return m[1]; };
const vars = text => Object.fromEntries([...text.matchAll(/--([a-z-]+):(#[0-9a-f]{6})/gi)].map(m => [m[1], m[2].toLowerCase()]));
const light = vars(grab(identity, /:root\{([^}]*--mg-paper:#faf8f2[^}]*)\}/)), dark = vars(grab(identity, /:root\[data-theme='dark'\]\{([^}]*)\}/));
const energy = {light: grab(identity, /:root\[data-mg-section='energy'\]\{--mg-accent:(#[0-9a-f]{6})\}/), dark: grab(identity, /:root\[data-mg-section='energy'\]\[data-theme='dark'\]\{--mg-accent:(#[0-9a-f]{6})\}/)};
const statusLight = vars(grab(tools, /html:root:root\{([^}]*)\}/)), statusDark = vars(grab(tools, /html:root:root\[data-theme=dark\]\{([^}]*)\}/));
const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
for(const [origin, accents] of [['tools', {light: light['mg-accent'], dark: dark['mg-accent']}], ['energy', energy]])
for(const theme of ['light', 'dark']){
  test(`${origin} ${theme}: brand pairs meet WCAG`, () => {
    const id = theme === 'light' ? light : dark, st = {...statusLight, ...(theme === 'dark' ? statusDark : {})};
    const paper = id['mg-paper'], surface = id['mg-surface'], ink = id['mg-ink'], accent = accents[theme], track = st.track;
    const fg = {ink, muted: id['mg-muted'], accent, err: st.err, 'done-ink': st['st-done-ink'], 'risk-ink': st['st-risk-ink']};
    for(const [name, c] of Object.entries(fg)) for(const [bn, b] of Object.entries({paper, surface, track}))
      assert.ok(ratio(c, b) >= 4.5, `${origin} ${theme}: ${name} ${c} on ${bn} ${b} is ${ratio(c, b).toFixed(2)}:1`);
    for(const [bn, b] of Object.entries({accent, ink})) assert.ok(ratio(paper, b) >= 4.5, `${origin} ${theme}: paper on ${bn} is ${ratio(paper, b).toFixed(2)}:1`);
    assert.ok(ratio(accent, paper) >= 3, `${origin} ${theme}: focus ring (accent) vs paper is ${ratio(accent, paper).toFixed(2)}:1`);
  });
}
