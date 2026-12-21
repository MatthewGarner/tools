import {parse,markdown} from './model.js';
import {render} from './render.js';
import {faces} from '../typography.js';

// A reader borrows its host's typography. It never fetches fonts or visits a
// note path. A page with custom controls can reuse just the responsive drawing.
export function surface(slot,measure,onDraw,observe){
 const doc=slot.ownerDocument,win=doc.defaultView;
 const system=win.matchMedia('(prefers-color-scheme: dark)');
 const ruler=doc.createElement('div');
 ruler.style.height='0';
 const panel=doc.createElement('div');
 panel.style.overflowX='auto';
 slot.replaceChildren(ruler,panel);
 if(!measure){
  const ctx=doc.createElement('canvas').getContext('2d');
  measure=(value,font)=>{ctx.font=font;return ctx.measureText(value).width*1.015};
 }
 let model,lastWidth,lastMode,attachment,disposed=false;
 function draw(force=false,measured){
  if(disposed||!model)return;
  // A note can measure a whole batch before any one diagram writes.
  const width=measured??ruler.clientWidth;
  if(!width)return;
  attachment?.disconnect();attachment=null;
  const classes=doc.body.classList;
  const mode=classes.contains('theme-dark')?'dark':classes.contains('theme-light')?'light':
   doc.documentElement.dataset.theme||(system.matches?'dark':'light');
  if(!force&&width===lastWidth&&mode===lastMode)return;
  lastWidth=width;lastMode=mode;
  const svg=render(model,width,mode,measure);
  const chart=new win.DOMParser().parseFromString(svg,'image/svg+xml').documentElement;
  if(chart.localName!=='svg')throw Error('Check the characters in this diagram.');
  onDraw?.(chart,mode);
  chart.style.display='block';
  panel.replaceChildren(doc.importNode(chart,true));
 }
 // Readers coordinate width and colour changes across a whole document.
 // Interactive pages can still use the surface on its own.
 function watch(){
  const refresh=()=>draw();
  const observer=new win.ResizeObserver(refresh);
  observer.observe(ruler);
  const theme=new win.MutationObserver(refresh);
  theme.observe(doc.body,{attributes:true,attributeFilter:['class']});
  theme.observe(doc.documentElement,{attributes:true,attributeFilter:['data-theme']});
  // Inline analysis charts have no note-level scheduler. A suspended
  // ResizeObserver may miss a pane resize until the reader returns.
  doc.addEventListener('visibilitychange',refresh);
  win.addEventListener('pageshow',refresh);
  system.addEventListener('change',refresh);
  return ()=>{
   observer.disconnect();theme.disconnect();
   doc.removeEventListener('visibilitychange',refresh);
   win.removeEventListener('pageshow',refresh);
   system.removeEventListener('change',refresh);
  };
 }
 const stop=observe?observe(ruler,()=>lastWidth,w=>draw(false,w)):watch();
 const reload=()=>draw(true);
 doc.fonts.ready.then(reload);
 doc.fonts.addEventListener('loadingdone',reload);
 return {
  set(next,measured){
   model=next;
   if(!model){panel.replaceChildren();return}
   draw(true,measured);
   // Obsidian virtualises long notes. Several tasks can pass between
   // processing a block and attaching it. Background panes may suspend
   // ResizeObserver. Watch only until first insertion, never poll.
   if(lastWidth===undefined&&!attachment&&!ruler.isConnected){
    attachment=new win.MutationObserver(()=>{
     if(disposed||!attachment||!ruler.isConnected)return;
     attachment.disconnect();attachment=null;
     draw();
    });
    attachment.observe(doc.body,{childList:true,subtree:true});
   }
  },
  dispose(){
   disposed=true;attachment?.disconnect();stop();
   doc.fonts.removeEventListener('loadingdone',reload);
   ruler.remove();panel.remove();
  }
 };
}

const css=`
:host{display:block;min-width:0;color:inherit;font:inherit;overflow-wrap:anywhere}
summary,button{font:600 15px var(--vvl-body,system-ui,sans-serif);min-height:44px;color:inherit;cursor:pointer}
summary{line-height:44px}
button{border:none;padding:0;margin-right:14px;background:none;text-decoration:underline;text-underline-offset:4px}
button:disabled{opacity:.6;cursor:default;text-decoration:none}
textarea{box-sizing:border-box;display:block;min-height:200px;width:100%;margin:8px 0;background:transparent;color:inherit;border:1px solid currentColor;padding:10px;font:16px/1.5 ui-monospace,monospace;resize:vertical}
p{font-size:14px;margin:0 0 6px}
@media print{details{display:none}}`;
const mounts=new WeakMap();
export function mount(host,info,source){
 mounts.get(host)?.();
 const doc=host.ownerDocument;
 const frame=doc.createElement('div'),root=frame.attachShadow({mode:'open'});
 host.replaceChildren(frame);
 root.innerHTML=`<style>${css}</style><div></div><p role="alert"></p>
 <details><summary>Try a change</summary><p>Edits stay in this preview. Copy the Markdown to keep them.</p>
 <textarea aria-label="Diagram source" spellcheck="false"></textarea>
 <button type="button">Copy Markdown</button><button type="button">Undo</button><button type="button">Reset</button>
 <p role="status"></p></details>`;
 const get=s=>root.querySelector(s);
 const slot=surface(get('div')),input=get('textarea'),status=get('[role=status]'),error=get('[role=alert]');
 const [copy,undo,reset]=root.querySelectorAll('button');
 let previous=source,editing=false;
 const history=[];
 function update(value){
  previous=value;status.textContent='';error.textContent='';
  undo.disabled=!history.length;
  reset.disabled=value===source;
  try{
   const model=parse(info,value);
   frame.style.setProperty('--vvl-body',faces(model.type).sans);
   slot.set(model);copy.disabled=false;
  }
  catch(e){slot.set(null);error.textContent=e.message;copy.disabled=true}
 }
 input.value=source;
 update(source);
 if(copy.disabled)get('details').open=true;
 input.oninput=()=>{
  if(!editing){history.push(previous);if(history.length>40)history.shift()}
  update(input.value);editing=true;
 };
 input.onblur=()=>{editing=false};
 undo.onclick=()=>{if(history.length)update(input.value=history.pop())};
 reset.onclick=()=>{history.push(previous);update(input.value=source)};
 copy.onclick=async()=>{
  const text=markdown(info,previous);
  try{
   await doc.defaultView.navigator.clipboard.writeText(text);
   status.textContent='Markdown copied.';
  }catch{
   status.textContent='Clipboard unavailable. Copy the block below.';
   const fallback=doc.createElement('textarea');
   fallback.setAttribute('aria-label','Copy this Markdown');
   fallback.readOnly=true;fallback.value=text;status.append(fallback);fallback.select();
  }
 };
 function dispose(){
  if(mounts.get(host)!==dispose)return;
  mounts.delete(host);slot.dispose();frame.remove();
 }
 mounts.set(host,dispose);
 return dispose;
}
