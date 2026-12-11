/* DM Sans for charts: await, embed in exports; a failed face rejects (no silent substitution) */
const FACES = [
  {file: 'dm-sans-latin-ext.woff2', range: 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF', optional: true},
  {file: 'dm-sans-latin.woff2', range: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'},
];
const covers = (range, text) => range.split(',').some(p => {
  const [a, z = a] = p.replace('U+', '').split('-').map(h => parseInt(h, 16));
  for(const ch of text){ const c = ch.codePointAt(0); if(c >= a && c <= z) return true; }
  return false;
});
let pending, data;
export const houseFontReady = () => data !== undefined;
export function loadHouseFont(){
  return pending ||= (async () => {
    if(!globalThis.FontFace || !document.fonts) throw new Error('no Font Loading API');
    data = new Map(await Promise.all(FACES.map(async face => {
      const r = await fetch(new URL('./fonts/' + face.file, import.meta.url).href);
      if(!r.ok) throw new Error(face.file + ' HTTP ' + r.status);
      const buf = await r.arrayBuffer(), u = new Uint8Array(buf);
      if(String.fromCharCode(...u.slice(0, 4)) !== 'wOF2') throw new Error(face.file + ' is not WOFF2');
      const font = new FontFace('DM Sans', buf, {weight: '100 1000', style: 'normal', unicodeRange: face.range});
      await font.load(); document.fonts.add(font);
      let s = ''; for(let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192));
      return [face, btoa(s)];
    })));
  })().catch(e => { pending = data = undefined; throw new Error('The house typeface is unavailable: ' + e.message, {cause: e}); });
}
export const houseFontOrTimeout = (ms = 300) => Promise.race([loadHouseFont().catch(() => {}), new Promise(r => setTimeout(r, ms))]);
export function embedHouseFont(svg){
  if(!houseFontReady()) throw new Error('The house typeface is not ready.');
  const css = [...data].filter(([f]) => !f.optional || covers(f.range, svg)).map(([f, b]) =>
    "@font-face{font-family:'DM Sans';font-style:normal;font-weight:100 1000;font-display:block;src:url('data:font/woff2;base64," + b + "') format('woff2');unicode-range:" + f.range + ';}').join('\n');
  return svg.replace(/<style\b[^>]*data-chapter-fonts="embedded"[^>]*>[\s\S]*?<\/style>/g, '').replace(/(<svg\b[^>]*>)/, '$1<style data-chapter-fonts="embedded"><![CDATA[' + css + ']]></style>');
}
