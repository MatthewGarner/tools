import {el,action,choice} from './form-parts.js';
import {fitSlide,slideArea,slideSizes,inches,smallestType} from './slide.js';

export const css=`
.slide .fields{display:flex;flex-wrap:wrap;align-items:end;gap:4px 24px}
.slide .fields select{width:auto;max-width:100%}
.slide .title{display:flex;align-items:center;gap:8px;min-height:44px}
.slide .title input{flex:none;min-width:0;min-height:0;width:20px;height:20px}
.slide img{display:block;width:auto;height:auto;max-width:100%;max-height:360px;margin:12px 0 4px;outline:1px solid color-mix(in srgb,currentColor 25%,transparent)}
.slide .clear{background:repeating-conic-gradient(#e4e4e4 0 25%,#fff 0 50%) 0 0/20px 20px}
.slide footer{border:0;margin:0}
`;
// Chromium encodes a PNG when the page is idle, which can take seconds in a
// busy note. Say so at once instead of leaving the button looking dead.
const working='Making the image…';
// Three pixels to each CSS pixel gives a full slide 3840 × 2160.
const density=3;

// PNG only. PowerPoint ignores fonts carried inside an SVG, so its labels
// would be redrawn in another face at widths this layout never measured.
// Safari 26 draws an SVG at the shape of its element on the page, rounded to
// whole pixels. A small preview then leaves clear strips at the sides, so
// draw from a separate copy at the slide's own size.
async function raster(preview,size){
 const doc=preview.ownerDocument,img=doc.createElement('img');
 img.width=size.width;img.height=size.height;img.src=preview.src;
 await img.decode();
 const canvas=doc.createElement('canvas');
 canvas.width=size.width*density;canvas.height=size.height*density;
 canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
 return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('No image')),'image/png'));
}

const backgrounds={white:'White',own:'Figure’s own',clear:'None, for light slides',dark:'Dark'};
// A deck usually wants the same settings for every figure. Keep the last
// choices until the note app closes. They never enter the note.
const last={size:'wide',title:true};

// Dark type needs light paper under it, even when that paper is left out.
export const onWhite=background=>background==='white'||background==='clear';

// draw({background,title}) returns a renderer for the figure in the note.
// An authored style keeps its paper until someone picks another background.
// embed(svg) adds the fonts, because an image cannot reach the page's own.
export function slidePanel(host,name,styled,draw,embed){
 const doc=host.ownerDocument,win=doc.defaultView;
 const box=el(host,'section');box.className='trial slide';
 box.setAttribute('aria-label','Copy for slide');
 const fields=el(box,'div');fields.className='fields';
 const size=choice(fields,'Slide size',Object.entries(slideSizes).map(([key,s])=>[key,s.name]),last.size);
 const background=choice(fields,'Background',Object.entries(backgrounds),last.background??(styled?'own':'white'));
 const label=el(fields,'label'),title=el(label,'input');
 label.className='title';label.append('Include title');
 title.type='checkbox';title.checked=last.title;
 const preview=el(box,'div');
 const about=el(box,'p');about.className='sub';
 const footer=el(box,'footer');
 const status=el(box,'p');status.className='status';status.setAttribute('role','status');
 let img,target;
 // Safari only accepts a write begun inside the click, so hand it the
 // pending image instead of waiting for the canvas first.
 const copy=action(footer,'Copy image',async()=>{
  status.textContent=working;
  try{
   const file=raster(img,target);
   file.catch(()=>{});
   await win.navigator.clipboard.write([new win.ClipboardItem({'image/png':file})]);
   status.textContent='Copied. Paste it into your slide.';
  }catch{status.textContent='The copy was blocked. Choose Save PNG instead.'}
 });
 const save=action(footer,'Save PNG',async()=>{
  status.textContent=working;
  try{
   const url=win.URL.createObjectURL(await raster(img,target));
   const link=el(box,'a');link.href=url;link.download=name+'-slide.png';link.click();link.remove();
   win.setTimeout(()=>win.URL.revokeObjectURL(url),30000);
   status.textContent='Saved as '+name+'-slide.png.';
  }catch{status.textContent='Could not make the image.'}
 });
 function refresh(){
  target=slideArea(size.value,title.checked);
  status.textContent='';
  try{
   const transparent=background.value==='clear';
   const slide=fitSlide(draw({background:background.value,title:title.checked}),target,{transparent});
   img=el(preview,'img');
   img.alt=target.name+' preview';
   if(transparent)img.className='clear';
   img.width=target.width;img.height=target.height;
   img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(embed(slide.svg));
   preview.replaceChildren(img);
   copy.disabled=save.disabled=!slide.legible;
   const points=Math.floor(slide.points*10)/10;
   about.textContent=inches(target)+(title.checked?'':', with room for your slide title')+' · Smallest text '+points+' pt'+(slide.legible?'':
    '. Below '+smallestType+' pt is too small to read on a slide. '+(!title.checked?'Include the title to use the whole slide, or show less in the figure.':size.value==='wide'?'Show less in the figure.':'Try Widescreen 16:9 or show less in the figure.'));
  }catch(error){
   preview.replaceChildren();copy.disabled=save.disabled=true;
   about.textContent=error.message;
  }
 }
 size.onchange=()=>{last.size=size.value;refresh()};
 background.onchange=()=>{last.background=background.value;refresh()};
 title.onchange=()=>{last.title=title.checked;refresh()};
 refresh();
 return {refresh,hold:()=>{copy.disabled=save.disabled=true;status.textContent=''}};
}
