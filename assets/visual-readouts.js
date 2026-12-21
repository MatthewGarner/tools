import {readoutQuantity} from './readout-faces.js';
import {visualType} from './visual-type.js';

export function readoutType(options){
  visualType({...options, identifyValues});
}

// Bespoke HTML lab models and decision analyses redraw readouts in place.
// Label only quantity leaves, including SVG ticks. Leave prose, authored
// content, controls and independently styled Volvelle figures alone.
// No observation or DOM walk on the ordinary, single-body-font path.
let changes;
function identifyValues(enabled){
  if(enabled === !!changes) return;
  const main = document.querySelector('main');
  if(!enabled){
    changes.disconnect();
    changes = undefined;
    main.querySelectorAll('[data-visual-value]').forEach(el => el.removeAttribute('data-visual-value'));
    return;
  }
  const fields = 'output,strong,b,td,th,span,svg text';
  const classify = el => {
    if(!el.matches(fields) || el.closest('button,summary,pre,code,[contenteditable],[style*="--calculation-body"]')) return;
    const text = !el.childElementCount && el.textContent.trim();
    el.toggleAttribute('data-visual-value', !!text && readoutQuantity(text));
  };
  const visit = node => {
    if(node.nodeType !== 1) return;
    classify(node);
    node.querySelectorAll(fields).forEach(classify);
  };
  visit(main);
  changes = new MutationObserver(records => {
    for(const entry of records){
      classify(entry.target.nodeType === 1 ? entry.target : entry.target.parentElement || main);
      entry.addedNodes.forEach(visit);
    }
  });
  changes.observe(main, {subtree:true, childList:true, characterData:true});
}
