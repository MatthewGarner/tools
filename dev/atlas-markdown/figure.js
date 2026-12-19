import {today} from '../../atlas/library.js';
import {parseFence,render} from '../../atlas/api.js';
import {embedFontCSS} from '../../assets/chapter-fonts.js';
import {mount as paths,newState} from '../../atlas/path-reader.js';
import {plan} from '../../atlas/ripple.js';
import {mount as map} from '../../atlas/map-reader.js';
import pathsCSS from '../../atlas/paths.css';
import mapCSS from '../../atlas/map.css';

const fonts=new WeakMap(),fontCSS=ATLAS_FONT_CSS;
function acquireFonts(doc){
 let entry=fonts.get(doc);
 if(!entry){
  const style=doc.createElement('style');
  style.textContent=fontCSS;
  doc.head.append(style);
  const ready=Promise.allSettled(['DM Sans','Instrument Serif'].map(f=>doc.fonts.load('16px "'+f+'"','aČ')));
  entry={style,ready,count:0};
  fonts.set(doc,entry);
 }
 entry.count++;
 return entry;
}

const css=`
:host{display:block;font:inherit;color:inherit}
img{display:block;width:100%;height:auto}
details{margin:.5em 0;font-size:.9em}
summary{cursor:pointer}
.controls{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:10px clamp(14px,4%,36px);background:var(--background-secondary,Canvas);color:var(--text-normal,CanvasText)}
.controls span{font:600 12px ui-monospace,monospace;letter-spacing:.07em;text-transform:uppercase}
.toggle{border:none;border-radius:4px;padding:6px 10px;background:var(--text-normal,CanvasText);color:var(--background-secondary,Canvas);min-height:44px;font:550 14px 'DM Sans',Arial,sans-serif;cursor:pointer}
.toggle:focus-visible{outline-offset:3px}
:has(>.paths-ui [data-path=close])+div details{display:none}
@media print{.controls,.p-intro{display:none}.p-native{max-height:none;overflow:visible}}
`;

function fallback(host,source,message){
 const doc=host.ownerDocument;
 const pre=doc.createElement('pre'),code=doc.createElement('code');
 code.textContent=source;
 pre.append(code);
 host.replaceChildren(pre);
 if(message){
  const warning=doc.createElement('p');
  warning.textContent=message;
  warning.setAttribute('role','alert');
  host.prepend(warning);
 }
 return ()=>{};
}

// Markdown processors supply the info string and code body separately.
export function mount(host,info,source){
 let meta;
 try{meta=info.trim()==='atlas'?null:parseFence(info)}
 catch(error){return fallback(host,source,error.message)}
 if(!meta)return fallback(host,source,/^atlas\b/.test(info)?
  'Name the diagram in the fence. Use “atlas-paths” if this preview hides the fence attributes.':'');
 return mountFigure(host,{...meta,source});
}

// A document reader can pass the figure returned by blocks or readDocument.
export function mountFigure(host,figure){
 const doc=host.ownerDocument,win=doc.defaultView;
 const element=(name,text)=>{
  const node=doc.createElement(name);
  if(text!==undefined)node.textContent=text;
  return node;
 };
 const {source}=figure,day=today(),face=acquireFonts(doc);
 const frame=element('div'),root=frame.attachShadow({mode:'open'});
 const panel=element('div'),notes=element('div'),toggle=element('button','Explore positions →');
 const isPaths=figure.tool==='paths',isMap=figure.tool==='map';
 const style=element('style',css+(isPaths?pathsCSS:isMap?mapCSS:''));
 root.append(style);
 if(isMap){
  toggle.className='toggle';
  toggle.type='button';
  toggle.setAttribute('aria-expanded','false');
  const bar=element('div');
  bar.className='controls';
  bar.append(element('span','Map'),toggle);
  root.append(bar);
 }
 root.append(panel,notes);
 host.replaceChildren(frame);
 const canvas=element('canvas').getContext('2d');
 const measure=(t,font)=>{canvas.font=font;return canvas.measureText(t).width};
 const system=win.matchMedia('(prefers-color-scheme: dark)');
 let width,dark,ready=false,disposed=false,mapOpen=false,state=isPaths?newState():{};
 function draw(force=false){
  const classes=doc.body.classList;
  const night=classes.contains('theme-dark')||(!classes.contains('theme-light')&&system.matches);
  const w=frame.clientWidth||760;
  if(!ready||disposed||(!force&&width===w&&dark===night))return;
  width=w;dark=night;
  frame.style.colorScheme=dark?'dark':'light';
  try{
   const ctx={width,dark,today:day,measure};
   const {svg,warnings}=render(figure,ctx);
   // Keep poster markup isolated from the note's DOM and other SVG ids.
   const img=element('img');
   const tree=new win.DOMParser().parseFromString(svg,'image/svg+xml');
   img.alt=tree.documentElement.getAttribute('aria-label')||tree.querySelector('title')?.textContent||'Atlas · '+figure.tool;
   img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(embedFontCSS(svg,fontCSS));
   if(isPaths)paths(panel,plan(source,day),state,{closed:!state.open,context:ctx,poster:img.outerHTML});
   else if(isMap&&mapOpen)map(panel,source,state,ctx);
   else panel.replaceChildren(img);
   notes.replaceChildren();
   if(warnings.length){
    const details=element('details');
    details.append(element('summary',warnings.length===1?'1 source warning':warnings.length+' source warnings'));
    for(const message of warnings)details.append(element('p',message.message||message));
    notes.append(details);
   }
  }catch(error){fallback(host,source,error.message)}
 }
 toggle.onclick=()=>{
  mapOpen=!mapOpen;
  if(!mapOpen)state={};
  toggle.textContent=mapOpen?'Return to figure':'Explore positions →';
  toggle.setAttribute('aria-expanded',String(mapOpen));
  draw(true);
 };
 const resize=new win.ResizeObserver(()=>draw());
 const theme=new win.MutationObserver(()=>draw());
 const change=()=>draw();
 resize.observe(frame);
 theme.observe(doc.body,{attributes:true,attributeFilter:['class']});
 system.addEventListener('change',change);
 face.ready.then(()=>{ready=true;draw()});
 return ()=>{
  if(disposed)return;
  disposed=true;
  resize.disconnect();
  theme.disconnect();
  system.removeEventListener('change',change);
  if(!--face.count){face.style.remove();fonts.delete(doc)}
  frame.remove();
 };
}
