import {el,action} from './review.js';
import {choice} from './selection.js';
import {posterFonts} from './fonts.js';
import {fitSlide,slideSizes,smallestType} from './slide.js';
import {embedFontCSS} from '../../assets/chapter-fonts.js';

export const css=`
.slide .fields{display:flex;flex-wrap:wrap;align-items:end;gap:4px 24px}
.slide .fields select{width:auto;max-width:100%}
.slide .dark{display:flex;align-items:center;gap:8px;min-height:44px}
.slide .dark input{flex:none;min-width:0;min-height:0;width:20px;height:20px}
.slide img{width:auto;max-width:100%;max-height:360px;margin:12px 0 4px;outline:1px solid color-mix(in srgb,currentColor 25%,transparent)}
.slide footer{border:0;margin:0}
`;
// Chromium encodes a PNG when the page is idle, which can take seconds in a
// busy note. Say so at once instead of leaving the button looking dead.
const working='Making the image…';
// Three pixels to each CSS pixel gives a full slide 3840 × 2160.
const density=3;

// PNG only. PowerPoint ignores fonts carried inside an SVG, so its labels
// would be redrawn in another face at widths this layout never measured.
async function raster(img,size){
 await img.decode();
 const canvas=img.ownerDocument.createElement('canvas');
 canvas.width=size.width*density;canvas.height=size.height*density;
 canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
 return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('No image')),'image/png'));
}

// draw(dark) returns a renderer for the figure as shown in the note.
export function slidePanel(host,name,draw){
 const doc=host.ownerDocument,win=doc.defaultView;
 const box=el(host,'section');box.className='trial slide';
 box.setAttribute('aria-label','Copy for slide');
 const fields=el(box,'div');fields.className='fields';
 const size=choice(fields,'Slide size',Object.entries(slideSizes).map(([key,s])=>[key,s.name]),'wide');
 const label=el(fields,'label'),dark=el(label,'input');
 label.className='dark';label.append('Dark background');dark.type='checkbox';
 const preview=el(box,'div');
 const about=el(box,'p');about.className='sub';
 const footer=el(box,'footer');
 const status=el(box,'p');status.className='status';status.setAttribute('role','status');
 let img;
 // Safari only accepts a write begun inside the click, so hand it the
 // pending image instead of waiting for the canvas first.
 const copy=action(footer,'Copy image',async()=>{
  status.textContent=working;
  try{
   const file=raster(img,slideSizes[size.value]);
   file.catch(()=>{});
   await win.navigator.clipboard.write([new win.ClipboardItem({'image/png':file})]);
   status.textContent='Copied. Paste it into your slide.';
  }catch{status.textContent='This app blocked the copy. Choose Save PNG instead.'}
 });
 const save=action(footer,'Save PNG',async()=>{
  status.textContent=working;
  try{
   const url=win.URL.createObjectURL(await raster(img,slideSizes[size.value]));
   const link=el(box,'a');link.href=url;link.download=name+'-slide.png';link.click();link.remove();
   win.setTimeout(()=>win.URL.revokeObjectURL(url),30000);
   status.textContent='Saved as '+name+'-slide.png.';
  }catch{status.textContent='Could not make the image.'}
 });
 function refresh(){
  const target=slideSizes[size.value];
  status.textContent='';
  try{
   const slide=fitSlide(draw(dark.checked),target);
   img=el(preview,'img');
   img.alt=target.name+' preview';
   img.width=target.width;img.height=target.height;
   img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(embedFontCSS(slide.svg,posterFonts(slide.svg)));
   preview.replaceChildren(img);
   copy.disabled=save.disabled=!slide.legible;
   const points=Math.floor(slide.points*10)/10;
   about.textContent=target.inches+' · Smallest text '+points+' pt'+(slide.legible?'':
    '. Below '+smallestType+' pt is too small to read on a slide. '+(size.value==='wide'?'Show less in the figure.':'Try Widescreen 16:9 or show less in the figure.'));
  }catch(error){
   preview.replaceChildren();copy.disabled=save.disabled=true;
   about.textContent=error.message;
  }
 }
 size.onchange=dark.onchange=refresh;
 refresh();
 return {refresh};
}
