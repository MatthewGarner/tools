import {download, slugify} from './app-common.js';
import {markdownBlock} from './markdown-block.js';

export function previewMarkdown(tool, source, model, say, view){
  if(document.getElementById('mdpreview')) return;
  const menu = document.getElementById('exportmd').closest('details');
  if(menu) menu.open = false;
  menu?.querySelector('summary').focus({preventScroll:true});
  say('');
  const spec = {
    roadmap: ['roadmap','Includes authored work and dependencies. Private planning notes and trials stay here.'],
    timeline: ['timeline','Includes authored dates'+(view?.view?' and forecast settings':'')+'. Trial shifts stay here.'],
    bets: ['portfolio','Includes the stakes, odds and payoffs used to model the portfolio.'],
    case: ['decision-brief','Includes the decision, reviews and any reference links. Check them before sharing.'],
    tree: ['decision-tree', 'Paste this block into a note. Volvelle draws it as an editable tree.'],
    why: ['opportunity-tree', 'Opens '+(view==='map'?'Delivery lens':'Branches')+' with the current statuses. Saved comparisons stay here.'],
    wardley: ['wardley-map', 'Includes component positions and dependencies. Saved comparisons stay here.'],
    map: ['map', 'Volvelle draws the current positions in your note. Saved comparisons stay here.'],
    paths: ['conditional-plan', 'Volvelle draws the plan in your note. Recorded answers and assumptions are included. Trial choices stay here.'],
  };
  const name=document.querySelector('[data-shell-row] h1').textContent;
  const [fallback, explanation] = spec[tool];
  if(!model.groups?.some(g=>g.bets.length) && !(tool==='case'&&source.trim()) && !model.outcomes?.length && !model.components?.size && !model.root && !model.items?.length && !model.decisions?.length){
    say('Add '+({case:'a decision',bets:'a bet',timeline:'a milestone',roadmap:'work',why:'an outcome',wardley:'a component',tree:'a decision', map:'a map item', paths:'a question or some work'}[tool])+' before exporting Markdown.');
    return;
  }
  const header = view?.view==='forecast' ? ' view=forecast target='+view.target+' level='+view.level
    : view==='map'||view==='quadrant'||view==='ripple' ? ' view='+view : '';
  const note = tool==='tree' && /^ {0,3}[`~]{3,}[ \t]*volvelle/m.test(source);
  const text = note ? source : markdownBlock('volvelle '+tool+header, source);
  const dialog = document.createElement('dialog');
  dialog.className = 'model-link-dialog';
  dialog.id = 'mdpreview';
  dialog.setAttribute('aria-labelledby','mdtitle');
  dialog.innerHTML = `
    <style>
#mdpreview{max-height:90dvh;overflow:auto}
#mdpreview h2{margin-bottom:8px}
#mdpreview h2:focus{outline:none}
#mdpreview p{margin:8px 0 16px}
#mdpreview textarea{font:15px/1.5 ui-monospace,monospace;resize:vertical;height:min(38dvh,320px);padding:10px;white-space:pre-wrap}
#mdpreview .method{font:14px/1.45 var(--ui);color:var(--muted);margin-bottom:4px}
#mdpreview .md-actions{display:flex;align-items:center;gap:0 10px;flex-wrap:wrap}
#mdpreview .md-actions button{margin-top:10px}
#mdpreview #mdclose{margin-left:auto}
#mdpreview #mdstatus:empty{display:none}
@media(max-width:520px){
 #mdpreview{width:calc(100vw - 24px);padding:16px}
 #mdpreview textarea{font-size:16px}
 #mdpreview #mdcopy{width:100%}
}
@media(max-height:745px){
 #mdpreview{padding:14px;max-height:96dvh}
 #mdpreview p{font-size:14px;line-height:1.4;margin:4px 0 10px}
 #mdpreview textarea{min-height:100px;height:clamp(100px,calc(100dvh - 413px),27dvh)}
}
    </style>
    <h2 id="mdtitle" tabindex="-1" autofocus>Export Markdown</h2>
    <p>${note ? 'The whole note, with its estimates and links.' : explanation}</p>
    <label>${name} source, including comments
      <textarea id="mdtext" readonly spellcheck="false" rows="10"></textarea>
    </label>
    <p class="method">Reopen it here with File → Paste source.</p>
    <div class="md-actions">
      <button class="btn primary" type="button" id="mdcopy">Copy Markdown</button>
      <button class="btn" type="button" id="mdsave">Download .md</button>
      <button class="btn" type="button" id="mdclose">Close</button>
    </div>
    <p id="mdstatus" role="status"></p>`;
  const field = dialog.querySelector('textarea'), status = dialog.querySelector('#mdstatus');
  field.value = text;
  field.setSelectionRange(0,0);
  dialog.querySelector('#mdcopy').onclick = async () => {
    try{
      await navigator.clipboard.writeText(text);
      status.textContent = 'Markdown copied.';
    }catch{
      field.focus();
      field.select();
      status.textContent = 'Copy the selected block manually.';
    }
  };
  dialog.querySelector('#mdsave').onclick = () => download(slugify(model.title, fallback)+'.md',
    new Blob([text], {type:'text/markdown;charset=utf-8'}));
  dialog.querySelector('#mdclose').onclick = () => dialog.close();
  dialog.onkeydown = event => { if(event.key === 'Escape') event.stopPropagation(); };
  dialog.onclose = () => dialog.remove();
  document.body.append(dialog);
  dialog.showModal();
}
