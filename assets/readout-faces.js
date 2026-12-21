import {isNumberLabel} from './typography.js';

// Standalone illustrations and experiment downloads share the same role
// rules. Restrict these to the rendered result, never the host controls.
export function paintReadout(fragment, families){
  for(const root of fragment.children)root.style.fontFamily=families.sans;
  for(const el of fragment.querySelectorAll('text,tspan,h1,h2,h3,strong,td,th,b,span,output')){
    const display=el.matches('h1,h2,h3') || Number(el.getAttribute('font-size'))>=21;
    const value=!el.childElementCount && readoutQuantity(el.textContent);
    el.style.fontFamily=value ? families.number : display ? families.serif : families.sans;
    if(!value && !display && families.number!==families.sans && el.matches('text') && !el.childElementCount){
      // The compact experiment SVG often puts an entire row in one text
      // node (“8/30 handoffs pass”). Preserve its exact text and positions.
      const label=el.textContent, parts=[];
      let end=0;
      for(const match of label.matchAll(/(?<![\p{L}\p{N}_])[£$€+−-]?\d+(?:[.,:/–]\d+)*%?(?![\p{L}\p{N}_])/gu)){
        const span=el.ownerDocument.createElementNS(el.namespaceURI,'tspan');
        span.style.fontFamily=families.number;
        span.textContent=match[0];
        parts.push(label.slice(end,match.index),span);
        end=match.index+match[0].length;
      }
      if(parts.length)el.replaceChildren(...parts,label.slice(end));
    }
  }
}

// Small compound readings use two quantities, sometimes with a verdict.
export function readoutQuantity(text){
  if(isNumberLabel(text))return true;
  const pair=text.trim().split(/ (?:→|·|to) /);
  return pair.length===2 && isNumberLabel(pair[0]) && (isNumberLabel(pair[1]) || /^(?:yes|no)$/.test(pair[1]));
}
