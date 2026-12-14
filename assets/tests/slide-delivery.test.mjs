import {test} from 'node:test';
import assert from 'node:assert/strict';

// The browser suites exercise real raster output. These stand-ins let image
// encoding and clipboard permission fail independently in the same click path.
let encode = true;
globalThis.document = {
  createElement(){
    let drawn;
    return {
      getContext: () => ({drawImage(image){ drawn = image.svg; }}),
      toBlob: callback => callback(encode ? new Blob([drawn], {type: 'image/png'}) : null),
    };
  },
  getElementById: () => null,
};
globalThis.Image = class { set src(url){ this.svg = Buffer.from(url.split(',')[1], 'base64'); queueMicrotask(() => this.onload()); } };
globalThis.ClipboardItem = class { constructor(content){ this.png = content['image/png']; } };
const clipboard = {};
Object.defineProperty(globalThis, 'navigator', {configurable: true, value: {clipboard}});
const {copySlide, slideFile, wireSlideDelivery} = await import('../slide-delivery.js');
const svg = '<svg width="1600" height="900"><style data-chapter-fonts="embedded">fonts</style>one</svg>';
const pages = [{svg}, {svg: svg.replace('one', 'two')}];

test('failed PNG encoding reports a PNG error even when the clipboard wraps it in a denial', async () => {
  encode = false;
  clipboard.write = async ([item]) => item.png.catch(() => { throw new Error('NotAllowed'); });
  try{ await assert.rejects(copySlide(() => svg), /PNG.*SVG/); }
  finally{ encode = true; }
});

test('a clipboard refusal after successful PNG encoding offers a download', async () => {
  clipboard.write = async ([item]) => { await item.png; throw new Error('NotAllowed'); };
  await assert.rejects(copySlide(() => svg), /blocked copying.*Download/);
});

test('an async Case snapshot starts clipboard.write in the click gesture', async () => {
  let started = false;
  clipboard.write = async ([item]) => {
    started = true;
    assert.equal((await item.png).type, 'image/png');
  };
  const copying = copySlide(async () => svg);
  assert.equal(started, true);
  await copying;
});

// Read the uncompressed local ZIP entries, including their actual payloads.
async function contents(blob){
  const bytes = Buffer.from(await blob.arrayBuffer()), files = {};
  let at = 0;
  while(bytes.readUInt32LE(at) === 0x04034b50){
    const size = bytes.readUInt32LE(at + 18), start = at + 30;
    const end = start + bytes.readUInt16LE(at + 26);
    const offset = end + bytes.readUInt16LE(at + 28);
    files[bytes.toString('utf8', start, end)] = bytes.toString('utf8', offset, offset + size);
    at = offset + size;
  }
  return files;
}

test('one slide downloads directly and multiple slides arrive together in order', async () => {
  const one = await slideFile({slug: 'field', pages: [pages[0]]}, 'png', () => {});
  assert.equal(one.name, 'field-slide-01.png');
  assert.equal(one.blob.type, 'image/png');
  const progress = [];
  const all = await slideFile({slug: 'field', pages}, 'png', (n, total) => progress.push([n, total]));
  assert.deepEqual(progress, [[1, 2], [2, 2]]);
  assert.equal(all.name, 'field-slides.zip');
  assert.deepEqual(await contents(all.blob), {'field-slide-01.png': pages[0].svg, 'field-slide-02.png': pages[1].svg});
});

test('the Case archive includes the portable source and detached fonts even for one page', async () => {
  const source = {name: 'case-source.txt', text: 'The decision'};
  const file = await slideFile({slug: 'review', pages: [{svg}], source}, 'svg', () => {});
  assert.equal(file.name, 'review-svg-slides.zip');
  assert.deepEqual(await contents(file.blob), {'review-01.svg': svg, 'case-source.txt': source.text});
});

test('navigation and copy follow the opened deck while the preview uses local fonts', async () => {
  const controls = Object.fromEntries(['dialog','canvas','position','prev','next','png','copy','status','error'].map(key =>
    [key, {addEventListener(type, fn){ this[type] = fn; }, showModal(){ this.open = true; }}]));
  const {canvas, position, prev, next, png, copy, status, error} = controls;
  const deck = wireSlideDelivery(controls);
  const input = pages.map(page => page.svg);
  deck.open({slug:'field', pages:input});
  assert.equal(prev.disabled, true);
  assert.equal(png.textContent, 'Download 2-slide ZIP');
  input[1] = 'later edit';
  canvas.scrollLeft = canvas.scrollTop = 300;
  next.click();
  assert.equal(position.textContent, 'Slide 2 of 2');
  assert.equal(next.disabled, true);
  assert.equal(canvas.scrollLeft + canvas.scrollTop, 0);
  assert.match(canvas.innerHTML, /two/);
  assert.doesNotMatch(canvas.innerHTML, /embedded/);
  clipboard.write = async ([item]) => item.png;
  await copy.click();
  assert.match(status.textContent, /Slide 2 copied/);
  // While one deck is rasterising, a change to export detail opens a new deck.
  encode = false;
  try{
    const first = png.click();
    deck.open({slug:'field', pages:[svg]});
    await first;
    assert.equal(png.textContent, 'Download slide PNG');
    assert.equal(png.disabled, false);
    assert.equal(status.hidden, true);
  }finally{ encode = true; }
  deck.open({slug:'field'});
  assert.equal(error.hidden, false);
  assert.equal(copy.hidden, true);
  assert.equal(png.hidden, true);
});
