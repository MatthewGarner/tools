/* Shared exports: getSvg is exhaustive native output; getCopy is an optional
   presentation PNG source. */
import {download, pngRasterPlan, svgToCanvas} from './app-common.js';

const buttonText = (btn, fallback) => btn.textContent || fallback;
const buttonDescriptions = new WeakMap();
const restingLabels = new WeakMap(), restingWidths = new WeakMap(), flashTimers = new WeakMap();

// Repeated taps restart the timer without changing the resting width.
export function flashButton(btn, msg, ms = 2000){
  if(!flashTimers.has(btn)){
    restingLabels.set(btn, btn.textContent);
    const w = btn.getBoundingClientRect ? btn.getBoundingClientRect().width : 0;
    restingWidths.set(btn, btn.style ? btn.style.minWidth : '');
    if(w && btn.style) btn.style.minWidth = Math.ceil(w) + 'px';
  }
  const rest = restingLabels.get(btn);
  clearTimeout(flashTimers.get(btn));
  // Announce the full message and show its first sentence.
  btn.textContent = /^(Copied|Saved)\b/.test(msg) ? msg.split('. ')[0].replace(/\.$/, '') : msg;
  if(btn.setAttribute) btn.setAttribute('aria-label', msg);
  flashTimers.set(btn, setTimeout(() => {
    flashTimers.delete(btn);
    btn.textContent = rest;
    if(btn.style) btn.style.minWidth = restingWidths.get(btn) || '';
    if(btn.setAttribute) btn.setAttribute('aria-label', buttonDescriptions.get(btn) || rest);
  }, ms));
}

const rasterMessage = error => {
  if(error?.code === 'side' || error?.code === 'area') return 'PNG too large, even at 1x. Download the SVG.';
  if(error?.code === 'dimensions' || error?.code === 'root') return 'The PNG has no valid size. Download the SVG.';
  if(error?.code === 'decode' || error?.code === 'encode') return 'The browser cannot make a PNG from this SVG. Download the SVG.';
  return 'The PNG cannot be made. Download the SVG.';
};

const describe = (btn, description) => {
  if(!btn) return;
  buttonDescriptions.set(btn, description);
  btn.title = description;
  if(btn.setAttribute){
    btn.setAttribute('aria-label', description);
    btn.setAttribute('aria-live', 'polite');
  }
};

// Announce page-specific copy results to screen readers.
export function announceExport(text, line = typeof document !== 'undefined' && document.getElementById ? document.getElementById('exportstatus') : null){
  if(line){ line.textContent = text || ''; line.hidden = !text; }
}
/* `print`: the page prints its exported figure alone, on one landscape sheet. Loaded once the page has settled; with
   no figure yet, or before it loads, the page prints as it stands. */
function printLater(getSvg){
  const load = () => import('./print-artefact.js').then(({wirePrintArtefact, lightTheme}) => {
    const link = Object.assign(document.createElement('link'), {rel: 'stylesheet', media: 'print', href: new URL('./print-artefact.css', import.meta.url).href});
    document.head.append(link);
    wirePrintArtefact({getSvg: () => lightTheme(getSvg), fitOne: true});
  }).catch(() => {});
  if(document.readyState === 'complete') setTimeout(load, 300);
  else addEventListener('load', () => setTimeout(load, 300), {once: true});
}
export function wireExports({buttons, getSvg, getCopy, getSlide, getMarkdown, editable, slug, labels = {}, descriptions = {}, status, print = false}){
  if(print) printLater(getSvg);
  // A status line, where the page has one, keeps what happened until the next export action; the button
  // label alone reverts after two seconds. Pages without one keep the label.
  const line = status || (typeof document !== 'undefined' && document.getElementById ? document.getElementById('exportstatus') : null);
  const say = text => { if(line){ line.textContent = text || ''; line.hidden = !text; } };
  if(editable) editable.button.onclick = async () => {
    const source = editable.read(), view = editable.view?.();
    try{
      const {previewMarkdown} = await import('./markdown-export.js');
      previewMarkdown(editable.tool, source, editable.parse(source), say, view);
    }catch{ say('Markdown preview unavailable. Copy the source from the editor instead.'); }
  };
  const scaleNote = (plan, what) => plan.reduced ? `${what} at ${plan.scale}x, not 2x. The picture is too large for 2x in this browser.` : '';
  const flash = (btn, msg) => flashButton(btn, msg);
  const copyLabel = labels.copypng || 'Copy PNG';
  if(buttons.copypng && labels.copypng) buttons.copypng.textContent = copyLabel;
  describe(buttons.copypng, descriptions.copypng || (getCopy
    ? 'Copy the whole figure as a 16:9 slide.'
    : 'Copy a PNG with full detail.'));
  describe(buttons.copyslide, descriptions.copyslide || 'Copy a 16:9 slide as a PNG.');
  describe(buttons.copymd, descriptions.copymd || 'Copy the full detail as Markdown.');
  describe(buttons.dlpng, descriptions.dlpng || 'Download a PNG with full detail. The PNG is available only inside the raster limit.');
  describe(buttons.dlsvg, descriptions.dlsvg || 'Download an SVG with full detail. It works at any supported size.');
  if(buttons.dlsvg) buttons.dlsvg.addEventListener('click', () => {
    const svg = getSvg();
    if(svg) download(slug() + '.svg', new Blob([svg], {type: 'image/svg+xml'}));
  });
  if(buttons.dlpng) buttons.dlpng.addEventListener('click', () => {
    const svg = getSvg();
    if(!svg) return;
    const revert = buttonText(buttons.dlpng, 'Download PNG');
    say('');
    const plan = pngRasterPlan(svg);
    const fail = msg => { flash(buttons.dlpng, msg, revert); say(msg); };
    if(!plan.ok) return fail(rasterMessage(plan));
    svgToCanvas(svg, c => {
      try {
        c.toBlob(b => { if(b){ download(slug() + '.png', b); say(scaleNote(plan, 'PNG saved')); } else fail('The PNG cannot be made. Download the SVG.'); }, 'image/png');
      }catch(_){
        fail('The PNG cannot be made. Download the SVG.');
      }
    }, error => fail(rasterMessage(error)));
  });
  const wireCopy = (btn, source, what, label) => btn.addEventListener('click', () => {
    const svg = source();
    const revert = buttonText(btn, label);
    say('');
    const fail = msg => { flash(btn, msg, revert); say(msg); };
    if(!svg) return fail(what + ' is unavailable. Download the SVG.');
    if(!navigator.clipboard || !window.ClipboardItem)
      return fail('The clipboard is unavailable. Use Download.');
    const plan = pngRasterPlan(svg);
    if(!plan.ok) return fail(rasterMessage(plan));

    // clipboard.write remains in this synchronous click turn: awaiting Image
    // decode first loses Safari's transient-activation window.
    let rasterError = null;
    const blobPromise = new Promise((resolve, reject) =>
      svgToCanvas(svg, c => {
        try {
          c.toBlob(b => {
            if(b) resolve(b);
            else {
              rasterError = {ok: false, code: 'canvas', detail: 'PNG encoding returned no data.'};
              reject(new Error(rasterError.detail));
            }
          }, 'image/png');
        }catch(error){
          rasterError = {ok: false, code: 'canvas', detail: error?.message || 'PNG encoding failed.'};
          reject(error);
        }
      }, error => { rasterError = error; reject(error); }));
    try {
      navigator.clipboard.write([new ClipboardItem({'image/png': blobPromise})])
        .then(() => { flash(btn, 'Copied. Paste it into your deck.', revert); say(scaleNote(plan, 'PNG copied') || 'PNG copied. Paste it into your deck.'); })
        .catch(() => fail(rasterError ? rasterMessage(rasterError) : 'Copy blocked. Use Download.'));
    }catch(_){
      fail('Copy blocked. Use Download.');
    }
  });
  if(buttons.copypng) wireCopy(buttons.copypng, getCopy || getSvg, 'Copy PNG', copyLabel);
  if(buttons.copyslide && getSlide) wireCopy(buttons.copyslide, getSlide, 'Copy slide', 'Copy slide');
  if(buttons.copymd) buttons.copymd.addEventListener('click', () => {
    const md = getMarkdown();
    say('');
    if(!md || !navigator.clipboard){ flash(buttons.copymd, 'Clipboard unavailable'); return say('Clipboard unavailable.'); }
    navigator.clipboard.writeText(md)
      .then(() => { flash(buttons.copymd, 'Copied. Paste it into your document.'); say('Markdown copied. Paste it into your document.'); })
      .catch(() => { flash(buttons.copymd, 'Copy blocked'); say('Copy blocked.'); });
  });
}
