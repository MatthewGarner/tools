import {previewFigure,viewPicker} from '../../volvelle/view-picker.js';
import {today} from '../../volvelle/notation.js';
import {embedFontCSS,FONT_FACES} from '../../assets/chapter-fonts.js';

const fonts=new WeakMap(),fontCSS=VOLVELLE_FONT_CSS;
// Each isolated SVG has to carry its own fonts. Match the actual visible
// text against the same unicode ranges the browser uses for these faces.
const faceRules=fontCSS.split('\n').map((rule,i)=>{
 const {unicodeRange}=FONT_FACES[i];
 const ranges=unicodeRange.replaceAll('U+','').replaceAll(',','').replace(/[\dA-F]{4}/g,'\\u$&');
 return {rule,covers:new RegExp('['+ranges+']','u')};
});
function posterFonts(text){
 // Retain both faces in each used range. Native alternatives can inherit
 // a font from a group or use a system stack without a literal family name.
 return faceRules.filter(f=>f.covers.test(text)).map(f=>f.rule).join('\n');
}
function acquireFonts(doc){
 let entry=fonts.get(doc);
 if(!entry){
  const style=doc.createElement('style');
  style.textContent=fontCSS;
  doc.head.append(style);
  const ready=Promise.allSettled(['DM Sans','Instrument Serif'].map(f=>doc.fonts.load('16px "'+f+'"','aČ')));
  const win=doc.defaultView;
  const soon=run=>win.queueMicrotask(run);
  // One subscription per document. Host applications frequently change
  // unrelated body classes (focus, panes, dragging) in a long note.
  const system=win.matchMedia('(prefers-color-scheme: dark)');
  const night=()=>doc.body.classList.contains('theme-dark')||
   (!doc.body.classList.contains('theme-light')&&system.matches);
  const listeners=new Set();
  let last=night();
  function change(event){
   const dark=night();
   if(dark===last&&event?.type!=='pageshow'&&event?.type!=='visibilitychange')return;
   last=dark;
   for(const update of listeners)update();
  }
  const theme=new win.MutationObserver(change);
  theme.observe(doc.body,{attributes:true,attributeFilter:['class']});
  system.addEventListener('change',change);
  win.addEventListener('pageshow',change);
  doc.addEventListener('visibilitychange',change);
  function stop(){
   theme.disconnect();
   system.removeEventListener('change',change);
   win.removeEventListener('pageshow',change);
   doc.removeEventListener('visibilitychange',change);
  }
  entry={style,ready,count:0,cache:new Map(),listeners,night,stop,
   first:drawQueue(win,soon,true),
   waiting:drawQueue(win,soon),
   resizing:drawQueue(win,run=>win.requestAnimationFrame(run))};
  fonts.set(doc,entry);
 }
 entry.count++;
 return entry;
}

// Measure before writing. Large notes otherwise make the first visible
// image wait for every offscreen SVG to be encoded and decoded. Start near
// the viewport, then yield between batches. Retain no cancelled callbacks.
// Only stagger initial mounts. A resize or theme change must refresh all
// existing posters together, or one can still show the previous pane size
// while its neighbours are already interactive at the new width.
function drawQueue(win,defer,initial=false){
 const pending=new Map();
 const limit=initial?6:Infinity;
 let order=[],next=0,scheduled=false;
 function run(){
  const first=next===order.length;
  if(first){
   order=[...pending.keys()];next=0;
   if(order.length>limit){
    const height=win.innerHeight;
    order=order.map(host=>{
     const {top,bottom}=host.getBoundingClientRect();
     return {host,distance:Math.max(0,-bottom,top-height)};
    }).sort((a,b)=>a.distance-b.distance).map(r=>r.host);
   }
  }
  const jobs=[];
  while(next<order.length&&jobs.length<limit){
   const host=order[next++];
   if(pending.has(host))jobs.push([host,host.clientWidth,next]);
  }
  const start=win.performance.now();
  for(const [host,width,resume] of jobs){
   const draw=pending.get(host);
   pending.delete(host);
   draw?.(width);
   // A single simulation can take the whole frame budget.
   if(initial&&win.performance.now()-start>=12){next=resume;break}
  }
  if(pending.size){
   // A chain of zero-delay timers can still run before WebKit paints.
   // Never wait for an animation frame in a background editor buffer.
   if(first&&!win.document.hidden)win.requestAnimationFrame(()=>win.setTimeout(run,0));
   else win.setTimeout(run,0);
   return;
  }
  scheduled=false;order=[];next=0;
 }
 return {
  schedule(host,draw){
   pending.set(host,draw);
   if(!scheduled){scheduled=true;defer(run)}
  },
  has:host=>pending.has(host),
  delete:host=>pending.delete(host)
 };
}

const css=`
:host{display:block;min-width:0;max-width:100%;font:inherit;color:inherit}
img{display:block;width:100%;height:auto}
img.compact{max-width:720px;margin-inline:auto}
details{margin:.5em 0;font-size:.9em}
summary{cursor:pointer}
[hidden],.controls[hidden],.controls:has(+div .paths-ui [data-path=close]){display:none}
@media screen{
 .pan{overflow-x:auto;overscroll-behavior-inline:contain;contain:inline-size}
 .pan img{width:var(--figure-width)}
}
.pan:focus-visible{outline:2px solid currentColor;outline-offset:-2px}
.controls{display:flex;align-items:center;gap:0 16px;flex-wrap:wrap;padding:4px clamp(16px,4.4%,40px);background:var(--paper,Canvas);color:var(--ink,CanvasText);border-bottom:1px solid color-mix(in srgb,currentColor 18%,transparent)}
.controls .vvl-picker{margin-right:auto}
.controls span{font:600 12px 'DM Sans',Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase;margin-right:auto}
.controls .cue{font:14px 'DM Sans',Arial,sans-serif;letter-spacing:0;text-transform:none}
.scale{border:0;min-height:44px;background:none;color:inherit;font:550 14px 'DM Sans',Arial,sans-serif;cursor:pointer;text-decoration:underline;text-underline-offset:4px}
.toggle{border:0;padding:0;background:none;color:var(--accent,currentColor);min-height:44px;font:650 15px 'DM Sans',Arial,sans-serif;cursor:pointer}
.toggle:hover{text-decoration:underline;text-underline-offset:4px}
.controls button:focus-visible{outline:2px solid currentColor}
.controls .scale{padding:0}
.toggle:focus-visible{outline-offset:3px}
:has(>.paths-ui [data-path=close])+div details{display:none}
@media print{.controls,.p-intro{display:none}.p-native{max-height:none;overflow:visible}}
`;

// Keep only isolated images, never live DOM or answers. Reopening a poster,
// resizing back, or redrawing the same note can reuse its exact SVG. All
// entries expire when the host disposes the final figure.
function posterFor(face,figure,ctx,render,win){
 const {tool,source,view,id,level,target}=figure;
 const key=JSON.stringify([tool,source,view,id,level,target,ctx.today,ctx.width,ctx.dark,ctx.article]);
 const cached=face.cache.get(key);
 if(cached)return cached;
 const {svg,warnings,view:resolved}=render(figure,ctx);
 const tree=new win.DOMParser().parseFromString(svg,'image/svg+xml');
 const el=tree.documentElement;
 if(el.localName!=='svg')throw Error('The diagram could not be rendered.');
 const {width,height}=el.viewBox.baseVal;
 const result={
  alt:el.getAttribute('aria-label')||tree.querySelector('title')?.textContent||'Volvelle · '+tool,
  src:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(embedFontCSS(svg,posterFonts(el.textContent))),
  width,height,warnings,view:resolved,layout:el.getAttribute('data-volvelle-layout'),
  paper:el.querySelector('rect')?.getAttribute('fill'),
  ink:el.getAttribute('data-ink'),accent:el.getAttribute('data-accent')
 };
 if(key.length+result.src.length<=350000){
  if(face.cache.size>=16)face.cache.delete(face.cache.keys().next().value);
  face.cache.set(key,result);
 }
 return result;
}

// The editor and portable package share one rendering lifecycle.
export function paint(host,figure,render,interaction,fail,review,engine){
 const doc=host.ownerDocument,win=doc.defaultView;
 const element=(name,text)=>{
  const node=doc.createElement(name);
  if(text!==undefined)node.textContent=text;
  return node;
 };
 const {source}=figure,day=today(),face=acquireFonts(doc);
 const frame=element('div'),root=frame.attachShadow({mode:'open'});
 const panel=element('div'),notes=element('div'),toggle=element('button');
 const isPaths=figure.tool==='paths',isMap=figure.tool==='map';
 const inline=interaction?.inline;
 const trial=figure.tool==='tree'&&interaction?element('div'):null;
 const draft=interaction?.start?element('div'):null;
 const style=element('style',css+(interaction?.css||''));
 const bar=element('div'),label=element('span'),edition=element('button'),scale=element('button');
 bar.className='controls';
 bar.hidden=true;
 edition.type=scale.type='button';
 edition.className=scale.className='scale';
 bar.append(label,edition,scale);
 // Only the available width drives layout. Observing the whole figure
 // also reports every change to its own height, even a host annotation
 // added during resize delivery. WebKit flags that as an observer loop.
 const ruler=element('div');
 ruler.setAttribute('aria-hidden','true');
 ruler.style.height='0';
 root.append(style,ruler,bar);
 if(draft||trial){
  toggle.className='toggle';
  toggle.type='button';
  toggle.setAttribute('aria-expanded','false');
  if(isPaths)toggle.dataset.path='open';
  bar.append(toggle);
 }
 if(trial)root.append(trial);
 if(inline)root.append(draft);
 root.append(panel,notes);
 if(draft&&!inline)root.append(draft);
 host.replaceChildren(frame);
 const canvas=element('canvas').getContext('2d');
 const measure=(t,font)=>{canvas.font=font;return canvas.measureText(t).width};
 function colours(paper,ink,accent){
  for(const [name,value] of Object.entries({paper,ink,accent})){
   for(const el of [bar,trial,draft]){
    if(!el)continue;
    if(ink&&/^#[0-9a-f]{6}$/i.test(value))el.style.setProperty('--'+name,value);
    else el.style.removeProperty('--'+name);
   }
  }
 }
 let picker,preview;
 let width,dark,ready=false,disposed=false,open=false,fit=false,full=false,state={};
 function draw(force=false,w=frame.clientWidth){
  const night=face.night();
  // Obsidian also mounts hidden editor buffers. ResizeObserver draws them
  // when they acquire a real width, without rendering a discarded 760px copy.
  if(!w||!ready||disposed||(!force&&width===w&&dark===night))return;
  width=w;dark=night;
  frame.style.colorScheme=dark?'dark':'light';
  try{
   // Even on a phone, the explicit wide action should open the actual board.
   // Keep it separate from the interaction, which needs the viewport width.
   const ctx={width:full&&(!open||inline)&&width<520?960:width,dark,today:day,measure,article:!full};
   if(open&&draft&&!inline){
    bar.hidden=isPaths;
    notes.replaceChildren();
    edition.hidden=scale.hidden=true;
    label.className='';
    label.textContent=isMap?'Map':'Decision paths';
    toggle.textContent='Return to figure';
    return colours(...state.draw(ctx));
   }
   const input=(trial||inline)&&open?{...figure,source:state.source??source}:figure;
   const shown=previewFigure(input,preview);
   const {src,alt,width:nativeWidth,height,warnings,paper,ink,accent,layout,view}=posterFor(face,shown,ctx,render,win);
   if(picker===undefined){
    picker=viewPicker(doc,figure.tool,view,value=>{
     preview=value;fit=false;
     draw(true);
    });
    if(picker)bar.prepend(picker);
   }
   colours(paper,ink,accent);
   const img=element('img');
   img.alt=alt;
   if(layout)img.className=layout;
   if(height&&nativeWidth){img.width=nativeWidth;img.height=height}
   img.src=src;
   // Some desktop layouts have a fixed canvas. Keep labels at native
   // size and scroll inside the figure, with a full overview on request.
   const wide=nativeWidth>width+1;
   label.hidden=!!picker&&!wide;
   edition.hidden=!full&&!layout&&!(isMap&&width>=520);
   bar.hidden=!picker&&!wide&&edition.hidden&&!draft&&!trial;
   edition.textContent=full?'Reading view':isMap?'Wide map':'Wide figure';
   scale.hidden=!wide;
   scale.textContent=fit?'Actual size':'Fit to width';
   label.className=wide?'cue':'';
   label.textContent=wide?(fit?'Full figure':'↔ Scroll across'):isPaths?'Decision paths':isMap?'Map':full?'Full figure':'Reading view';
   toggle.textContent=trial||inline?(open?'Close draft':inline||'Explore decision →'):isMap?'Explore positions →':'Explore outcomes →';
   if((trial||inline)&&!wide)label.textContent=width<420?'':inline?({why:'Opportunity tree',wardley:'Wardley map',timeline:'Timeline',roadmap:'Roadmap',bets:'Portfolio',case:'Decision brief'}[figure.tool]):'Decision tree';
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
   panel.replaceChildren(poster);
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
 edition.onclick=()=>{full=!full;fit=false;draw(true)};
 scale.onclick=()=>{fit=!fit;draw(true)};
 toggle.onclick=()=>{
  open=!open;
  state={};
  toggle.setAttribute('aria-expanded',String(open));
  if(draft){
   draft.replaceChildren();
   panel.inert=false;
   if(open)state=interaction.start(draft,panel,figure,review?.(figure.tool),()=>draw(true),day,()=>toggle.click(),engine);
  }
  if(trial){
   trial.replaceChildren();
   if(open){
    full=fit=false;
    return interaction.mount(trial,figure,text=>{
     state.source=text;
     draw(true);
    },review?.(figure.tool));
   }
  }
  draw(true);
  if(isPaths)(open?panel.querySelector('[data-path="page:ripple"]'):toggle)?.focus({preventScroll:true});
 };
 // During a continuous drag the poster scales fluidly. Rebuild it when
 // the pane settles, or sooner if it would shrink or grow by over 20%.
 const resize=new win.ResizeObserver(([entry])=>{
  const observed=Math.round(entry.contentRect.width);
  if(!observed||!ready||observed===width||face.first.has(frame)||face.waiting.has(frame))return;
  face.resizing.schedule(frame,w=>{
   // A fractional column can round differently at its two edges.
   if(Math.abs(w-observed)<=1||!width||open||Math.abs(w-width)>width*.2)draw(false,w);
  });
 });
 const paintAt=w=>draw(false,w);
 const change=()=>{if(ready&&!face.first.has(frame))face.waiting.schedule(frame,paintAt)};
 resize.observe(ruler);
 face.listeners.add(change);
 const print=()=>{if(face.first.has(frame)||face.waiting.has(frame)||face.resizing.has(frame))draw()};
 win.addEventListener('beforeprint',print);
 face.ready.then(()=>{if(!disposed){ready=true;face.first.schedule(frame,paintAt)}});
 return ()=>{
  if(disposed)return;
  disposed=true;
  resize.disconnect();
  face.first.delete(frame);
  face.waiting.delete(frame);
  face.resizing.delete(frame);
  face.listeners.delete(change);
  win.removeEventListener('beforeprint',print);
  // The host often replaces every section in one synchronous edit.
  if(!--face.count)win.queueMicrotask(()=>{
   if(!face.count){face.stop();face.style.remove();face.cache.clear();fonts.delete(doc)}
  });
  frame.remove();
 };
}
