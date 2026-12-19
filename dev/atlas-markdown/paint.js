import {today} from '../../atlas/notation.js';
import {embedFontCSS} from '../../assets/chapter-fonts.js';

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
:host{display:block;min-width:0;max-width:100%;font:inherit;color:inherit}
img{display:block;width:100%;height:auto}
details{margin:.5em 0;font-size:.9em}
summary{cursor:pointer}
[hidden],.controls[hidden],.controls:has(+div .paths-ui [data-path=close]){display:none}
@media screen{
 .pan{overflow-x:auto;overscroll-behavior-inline:contain;contain:inline-size}
 .pan img{width:var(--figure-width)}
}
.pan:focus-visible{outline:2px solid currentColor;outline-offset:-2px}
.controls{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:10px clamp(14px,4%,36px);background:var(--background-secondary,Canvas);color:var(--text-normal,CanvasText)}
.controls span{font:600 12px ui-monospace,monospace;letter-spacing:.07em;text-transform:uppercase;margin-right:auto}
.controls .cue{font:14px 'DM Sans',Arial,sans-serif;letter-spacing:0;text-transform:none}
.scale{border:0;min-height:44px;background:none;color:inherit;font:550 14px 'DM Sans',Arial,sans-serif;cursor:pointer;text-decoration:underline;text-underline-offset:4px}
.toggle{border:none;border-radius:4px;padding:6px 10px;background:var(--text-normal,CanvasText);color:var(--background-secondary,Canvas);min-height:44px;font:550 14px 'DM Sans',Arial,sans-serif;cursor:pointer}
.toggle:focus-visible{outline-offset:3px}
:has(>.paths-ui [data-path=close])+div details{display:none}
@media print{.controls,.p-intro{display:none}.p-native{max-height:none;overflow:visible}}
`;

// The editor and the portable package share one rendering lifecycle. Only
// Paths and Map pass an interaction module, with its own styles.
export function paint(host,figure,render,interaction,fail){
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
 const style=element('style',css+(interaction?.css||''));
 const bar=element('div'),label=element('span'),scale=element('button');
 bar.className='controls';
 bar.hidden=true;
 scale.type='button';
 scale.className='scale';
 bar.append(label,scale);
 root.append(style,bar);
 if(isMap){
  toggle.className='toggle';
  toggle.type='button';
  toggle.setAttribute('aria-expanded','false');
  bar.append(toggle);
 }
 root.append(panel,notes);
 host.replaceChildren(frame);
 const canvas=element('canvas').getContext('2d');
 const measure=(t,font)=>{canvas.font=font;return canvas.measureText(t).width};
 const system=win.matchMedia('(prefers-color-scheme: dark)');
 let width,dark,ready=false,disposed=false,mapOpen=false,fit=false,state=isPaths?interaction.newState():{};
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
   // Some desktop layouts have a fixed canvas. Keep labels at native
   // size and scroll inside the figure, with a full overview on request.
   const nativeWidth=tree.documentElement.viewBox.baseVal.width;
   const wide=!mapOpen&&nativeWidth>width+1;
   bar.hidden=!wide&&!isMap;
   scale.hidden=!wide;
   scale.textContent=fit?'Actual size':'Fit to width';
   label.className=wide?'cue':'';
   label.textContent=wide?(fit?'Full figure':'↔ Scroll across'):'Map';
   let poster=img;
   if(wide&&!fit){
    poster=element('div');
    poster.className='pan';
    poster.tabIndex=0;
    poster.setAttribute('role','region');
    poster.setAttribute('aria-label','Scroll figure horizontally');
    poster.style.setProperty('--figure-width',nativeWidth+'px');
    poster.append(img);
   }
   if(isPaths)interaction.mount(panel,interaction.plan(source,day),state,{closed:!state.open,context:ctx,poster:poster.outerHTML});
   else if(isMap&&mapOpen)interaction.mount(panel,source,state,ctx);
   else panel.replaceChildren(poster);
   notes.replaceChildren();
   if(warnings.length){
    const details=element('details');
    details.append(element('summary',warnings.length===1?'1 source warning':warnings.length+' source warnings'));
    for(const message of warnings)details.append(element('p',message.message||message));
    notes.append(details);
   }
  }catch(error){fail(error)}
 }
 // WebKit doesn't consistently pass arrow keys to a shadow scroll area.
 // Paths replaces the poster on close, so listen on the stable root.
 root.addEventListener('keydown',event=>{
  if(!event.target.matches('.pan')||event.altKey||event.metaKey||event.ctrlKey||event.shiftKey)return;
  if(event.key!=='ArrowLeft'&&event.key!=='ArrowRight')return;
  event.preventDefault();
  event.target.scrollLeft+=(event.key==='ArrowRight'?1:-1)*Math.round(width/4);
 });
 scale.onclick=()=>{fit=!fit;draw(true)};
 toggle.onclick=()=>{
  mapOpen=!mapOpen;
  if(!mapOpen)state={};
  toggle.textContent=mapOpen?'Return to figure':'Explore positions →';
  toggle.setAttribute('aria-expanded',String(mapOpen));
  draw(true);
 };
 // Replacing an image changes the observed height. Defer the width edit
 // beyond the observer callback to avoid a nested resize delivery.
 let pending;
 const resize=new win.ResizeObserver(()=>{
  if(!pending&&frame.clientWidth!==width){
   pending=win.requestAnimationFrame(()=>{pending=0;draw()});
  }
 });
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
  if(pending)win.cancelAnimationFrame(pending);
  theme.disconnect();
  system.removeEventListener('change',change);
  if(!--face.count){face.style.remove();fonts.delete(doc)}
  frame.remove();
 };
}
