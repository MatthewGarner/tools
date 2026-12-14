/* The preview and every file use one snapshot. Layout and completeness checks
   stay with the tool that knows what belongs on each page. */
import {download, svgToCanvas} from './app-common.js';
import {stripEmbeddedFonts} from './chapter-fonts.js';
import {createSlideZip} from './export-zip.js';

function slidePNG(svg){
  return new Promise((resolve, reject) => {
    const fail = () => reject(new Error('The browser could not make the slide PNG. Use the SVG instead.'));
    svgToCanvas(svg, canvas => canvas.toBlob(blob => blob ? resolve(blob) : fail(), 'image/png'), fail);
  });
}

export async function copySlide(getSvg){
  if(!navigator.clipboard?.write || typeof ClipboardItem === 'undefined')
    throw new Error('This browser cannot copy images. Download the slide instead.');

  // Start writing in the click gesture, even when Case is still checking references.
  // A rejected image promise can surface from write() as a clipboard error.
  const png = Promise.resolve(getSvg()).then(slidePNG);
  try{
    const item = new ClipboardItem({'image/png': png});
    await Promise.all([navigator.clipboard.write([item]), png]);
  }catch{
    await png;
    throw new Error('The browser blocked copying this slide. Download the slide instead.');
  }
}

export async function slideFile({pages, slug, source}, format, progress){
  const files = [], encoder = new TextEncoder();
  for(const [index, {svg}] of pages.entries()){
    progress(index + 1, pages.length);
    const number = String(index + 1).padStart(2, '0');
    const name = slug + (source ? '-' : '-slide-') + number + '.' + format;
    if(format === 'png'){
      const blob = await slidePNG(svg);
      if(pages.length === 1 && !source) return {name, blob};
      files.push({name, bytes: new Uint8Array(await blob.arrayBuffer())});
    }else files.push({name, bytes: encoder.encode(svg)});
  }
  if(source) files.push({name: source.name, bytes: encoder.encode(source.text)});
  return {name: slug + (source ? '-' + format : '') + '-slides.zip', blob: createSlideZip(files)};
}

const byId = id => document.getElementById(id);
export function wireSlideDelivery({
  dialog = byId('slidepreviewdialog'), canvas = byId('slidecanvas'), position = byId('slideposition'),
  prev = byId('slideprev'), next = byId('slidenext'), close = byId('slideclose'),
  png = byId('slidedownload'), svg, copy = byId('slidecopyimage'),
  status = byId('slidestatus'), error = byId('slideerror'),
} = {}){
  let deck, index;
  const labels = {png: png.textContent, svg: svg?.textContent};
  const say = text => { status.textContent = text; status.hidden = !text; };

  function show(i){
    const {pages} = deck;
    index = Math.max(0, Math.min(i, pages.length - 1));
    const page = pages[index];
    canvas.innerHTML = stripEmbeddedFonts(page.svg);
    canvas.scrollLeft = canvas.scrollTop = 0;
    position.textContent = page.title ? `${index+1} / ${pages.length} · ${page.title}` : `Slide ${index+1} of ${pages.length}`;
    prev.disabled = index === 0;
    next.disabled = index === pages.length - 1;
  }

  function open({pages = [], slug, source}){
    deck = {slug, source: source && {...source}, pages: pages.map(page => typeof page === 'string' ? {svg: page} : {...page})};
    say('');
    if(error) error.hidden = !!pages.length;
    for(const el of [canvas, position, prev, next, copy, png, svg]) if(el) el.hidden = !pages.length;
    if(pages.length){
      show(0);
      if(!svg) labels.png = pages.length === 1 ? 'Download slide PNG' : `Download ${pages.length}-slide ZIP`;
      png.textContent = labels.png;
      if(svg) svg.textContent = labels.svg;
    }
    if(!dialog.open) dialog.showModal();
  }

  prev.addEventListener('click', () => show(index - 1));
  next.addEventListener('click', () => show(index + 1));
  close?.addEventListener('click', () => dialog.close());
  copy?.addEventListener('click', async () => {
    const current = deck, page = index;
    say('');
    try{
      await copySlide(() => current.pages[page].svg);
      if(deck === current) say(`Slide ${page + 1} copied. Paste it into your deck.`);
    }catch(err){ if(deck === current) say(err.message); }
  });

  async function save(button, format){
    const current = deck;
    say('');
    button.disabled = true;
    try{
      const file = await slideFile(current, format, (n, count) => {
        if(deck === current) button.textContent = `Preparing ${n} of ${count}`;
      });
      download(file.name, file.blob);
      if(deck === current) say(current.source ? 'Slide set downloaded with the portable source.' : 'Download started.');
    }catch(err){
      if(deck === current) say(err.message + ' Nothing was downloaded.');
    }finally{
      // An export-detail change may already have replaced the preview.
      button.textContent = labels[format];
      button.disabled = false;
    }
  }
  png.addEventListener('click', () => save(png, 'png'));
  svg?.addEventListener('click', () => save(svg, 'svg'));

  // Embedded browsers do not consistently cycle Tab inside a native modal.
  dialog.addEventListener('keydown', event => {
    if(event.key !== 'Tab') return;
    const controls = [...dialog.querySelectorAll('button, [href], input, select, textarea, [tabindex]')]
      .filter(el => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length);
    if(!controls.length) return;
    const first = controls[0], last = controls.at(-1);
    if(event.shiftKey && document.activeElement === first){ event.preventDefault(); last.focus(); }
    else if(!event.shiftKey && document.activeElement === last){ event.preventDefault(); first.focus(); }
  });

  return {open, get pages(){ return deck.pages; }};
}
