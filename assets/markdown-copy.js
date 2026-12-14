import {modelURL} from './series.js';

/* Every input to render belongs to the click, even if encoding or reference
   inspection finishes after the next edit. Start the clipboard write in the
   gesture for browsers that require transient activation. */
export async function copyMarkdown({state, maxLength, render, say, copied, fallback}){
  let omitted = '';
  const text = modelURL({getState: () => state, maxLength}).catch(() => null).then(url => {
    if(!url) omitted = ' Live link unavailable. Export the source to share the model.';
    return render(url?.href || '');
  });
  try{
    if(navigator.clipboard?.write && window.ClipboardItem){
      const blob = text.then(t => new Blob([t], {type: 'text/plain'}));
      await navigator.clipboard.write([new ClipboardItem({'text/plain': blob})]);
    }else await navigator.clipboard.writeText(await text);
    copied?.();
    say('Markdown copied.' + (omitted || ' Paste it into your document.'));
  }catch{
    let md;
    try{ md = await text; }catch{ say('Could not prepare Markdown. Export the source instead.'); return; }
    if(fallback) fallback(md, omitted);
    else{ say('Copy blocked. Copy the text from the box.' + omitted); prompt('Copy this:', md); }
  }
}
