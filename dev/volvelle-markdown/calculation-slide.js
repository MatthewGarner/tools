import {typography} from '../../volvelle/typography.js';
import {canSlide,drawEntry} from './calculation-drawing.js';
import {readerType} from './fonts.js';
import {slidePanel,css as slideCSS} from './slide-panel.js';
import {el,action} from './review.js';
import draftCSS from './tree.css';

// The figure redraws whenever a linked input changes. That also closes this
// panel, so an open slide never holds an earlier number.
export function offerSlide(host,entry){
 const box=host.shadowRoot?.querySelector('article');
 if(!box||!canSlide(entry))return;
 const foot=box.querySelector('footer')??el(box,'footer'),doc=host.ownerDocument;
 const model=entry.now?.model??entry.model;
 const ruler=doc.createElement('canvas').getContext('2d');
 const measure=(value,font)=>{ruler.font=font;return ruler.measureText(value).width*1.015};
 let slot;
 const toggle=action(foot,'Copy for slide →',()=>{
  if(slot){slot.remove();slot=null}
  else{
   slot=el(box,'div');
   readerType(slot,typography(entry.source));
   const root=slot.attachShadow({mode:'open'});
   el(root,'style',draftCSS+slideCSS);
   slidePanel(root,entry.tool,!!(model.paper||model.palette||model.accent),({background,title})=>
    ({width})=>drawEntry(entry,{width,title,measure,dark:background==='dark',white:background==='white'||background==='clear'}));
  }
  toggle.setAttribute('aria-expanded',String(!!slot));
  toggle.textContent=slot?'Close slide':'Copy for slide →';
 });
 toggle.className='to-slide';
 toggle.setAttribute('aria-expanded','false');
}
