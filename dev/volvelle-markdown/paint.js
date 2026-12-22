import {figureNames} from '../../assets/figure-views.js';
import {acquireFonts,releaseFonts,posterFonts,embedNoteFonts,readerType} from './fonts.js';
import {typography} from '../../volvelle/typography.js';
import {previewFigure,viewPicker} from '../../volvelle/view-picker.js';
import {today} from '../../volvelle/notation.js';
import {embedFontCSS} from '../../assets/chapter-fonts.js';
import {slidePanel,onWhite,css as slideCSS} from '../../volvelle/slide-panel.js';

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
.controls{display:flex;align-items:center;gap:0 16px;flex-wrap:wrap;padding:4px clamp(16px,4.4%,40px);background:var(--paper,Canvas);color:var(--ink,CanvasText);border-bottom:1px solid color-mix(in srgb,currentColor 18%,transparent)}
.controls .vvl-picker{margin-right:auto}
.controls span{font:600 12px var(--vvl-body);letter-spacing:.08em;text-transform:uppercase;margin-right:auto}
.controls .cue{font:14px var(--vvl-body);letter-spacing:0;text-transform:none}
.scale{border:0;min-height:44px;background:none;color:inherit;font:550 14px var(--vvl-body);cursor:pointer;text-decoration:underline;text-underline-offset:4px}
.toggle,.to-slide{border:0;padding:0;background:none;color:var(--accent,currentColor);min-height:44px;font:650 15px var(--vvl-body);cursor:pointer}
:is(.toggle,.to-slide):hover{text-decoration:underline;text-underline-offset:4px}
.controls button:focus-visible{outline:2px solid currentColor}
.controls .scale{padding:0}
:is(.toggle,.to-slide):focus-visible{outline-offset:3px}
:has(>.paths-ui [data-path=close])+div details:not(.author){display:none}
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
 const {svg,warnings,notes:findings=[],view:resolved}=render(figure,ctx);
 const tree=new win.DOMParser().parseFromString(svg,'image/svg+xml');
 const el=tree.documentElement;
 if(el.localName!=='svg')throw Error('The diagram could not be rendered.');
 const {width,height}=el.viewBox.baseVal;
 const result={
  alt:el.getAttribute('aria-label')||tree.querySelector('title')?.textContent||'Volvelle · '+tool,
  src:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(embedFontCSS(svg,posterFonts(el.textContent))),
  width,height,warnings,findings,view:resolved,layout:el.getAttribute('data-volvelle-layout'),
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
 // Only a note host passes a review. A published page has no slide to fill.
 const slides=review?element('div'):null,slideToggle=element('button','Copy for slide →');
 const style=element('style',css+(interaction?.css||'')+(slides?slideCSS:''));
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
 if(slides){
  slideToggle.type='button';slideToggle.className='to-slide';
  slideToggle.setAttribute('aria-expanded','false');
  bar.append(slideToggle);root.append(slides);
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
   for(const el of [bar,trial,draft,slides]){
    if(!el)continue;
    if(ink&&/^#[0-9a-f]{6}$/i.test(value))el.style.setProperty('--'+name,value);
    else el.style.removeProperty('--'+name);
   }
  }
 }
 let picker,preview,slide;
 let width,dark,ready=false,disposed=false,open=false,fit=false,full=false,state={};
 // The note itself is read by others. Findings appear only beside a draft,
 // and stay unfolded while each edit redraws them.
 function annotate(findings,unfolded){
  if(!open||!findings.length)return;
  const details=element('details');
  details.className='author';
  details.open=unfolded;
  details.append(element('summary',findings.length===1?'1 note for you':findings.length+' notes for you'));
  for(const {message,line} of findings)details.append(element('p',(line?'Line '+line+' · ':'')+message));
  notes.append(details);
 }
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
   const unfolded=!!notes.querySelector('.author')?.open;
   if(open&&draft&&!inline){
    bar.hidden=isPaths;
    notes.replaceChildren();
    edition.hidden=scale.hidden=true;
    label.className='';
    label.textContent=isMap?'Map':'Conditional plan';
    toggle.textContent='Return to figure';
    colours(...state.draw(ctx));
    return annotate(engine?.check({...figure,source:state.read()},{today:day}).notes||[],unfolded);
   }
   const input=(trial||inline)&&open?{...figure,source:state.source??source}:figure;
   const shown=previewFigure(input,preview);
   readerType(frame,typography(shown.source));
   const {src,alt,width:nativeWidth,height,warnings,findings,paper,ink,accent,layout,view}=posterFor(face,shown,ctx,render,win);
   if(picker===undefined){
    picker=viewPicker(doc,figure.tool,view,value=>{
     preview=value;fit=false;
     draw(true);
     slide?.refresh();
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
   bar.hidden=!picker&&!wide&&edition.hidden&&!draft&&!trial&&!slides;
   edition.textContent=full?'Reading view':isMap?'Wide map':'Wide figure';
   scale.hidden=!wide;
   scale.textContent=fit?'Actual size':'Fit to width';
   label.className=wide?'cue':'';
   label.textContent=wide?(fit?'Full figure':'↔ Scroll across'):isPaths?'Conditional plan':isMap?'Map':full?'Full figure':'Reading view';
   toggle.textContent=trial||inline?(open?'Close draft':inline||'Explore decision →'):isMap?'Explore positions →':'Explore outcomes →';
   if((trial||inline)&&!wide)label.textContent=width<420?'':inline?figureNames[figure.tool]:'Decision tree';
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
   annotate(findings,unfolded);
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
 // The slide always holds the note's saved figure in the view on screen.
 // A draft is a separate decision, so the two panels never open together.
 function showSlide(on){
  slides.replaceChildren();
  const brand=on&&engine.readBrand(figure);
  slide=on?slidePanel(slides,figure.tool,!!(brand.paper||brand.palette||brand.accent),({background,title})=>{
   const shown=previewFigure(figure,preview);
   const drawn=onWhite(background)?engine.withBrand(shown,{...engine.readBrand(shown),paper:'#ffffff'}):shown;
   return size=>render(drawn,{...size,title,dark:background==='dark',today:day,measure});
  },embedNoteFonts):null;
  slideToggle.setAttribute('aria-expanded',String(on));
  slideToggle.textContent=on?'Close slide':'Copy for slide →';
 }
 slideToggle.onclick=()=>showSlide(!slide);
 toggle.onclick=()=>{
  open=!open;
  state={};
  if(slides){showSlide(false);slideToggle.hidden=open}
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
 const paintAt=w=>draw(false,w);
 const unwatch=face.watch(frame,ruler,()=>open?null:width,paintAt);
 const print=()=>draw();
 win.addEventListener('beforeprint',print);
 face.ready.then(()=>{ready=true});
 face.first.schedule(frame,paintAt,face.ready);
 return ()=>{
  if(disposed)return;
  disposed=true;
  unwatch();
  win.removeEventListener('beforeprint',print);
  releaseFonts(doc);
  frame.remove();
 };
}
