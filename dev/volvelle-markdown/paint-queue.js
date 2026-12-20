// Both the embedded SVGs and the isolated posters compete for the same
// first frame. A note can interleave them in any order. Keep this module
// free of engine or font imports for hosts loading one diagram at a time.
const queues=new WeakMap();
export function noteQueues(doc){
 if(queues.has(doc))return queues.get(doc);
 const win=doc.defaultView,soon=run=>win.queueMicrotask(run);
 const first=firstQueue(doc,soon),waiting=drawQueue(win,soon);
 const resizing=drawQueue(win,run=>win.requestAnimationFrame(run));

 // A single subscription per document, including notes with no posters.
 // Ignore unrelated body class changes (focus, dragging, pane changes).
 const listeners=new Set(),system=win.matchMedia('(prefers-color-scheme: dark)');
 const night=()=>doc.body.classList.contains('theme-dark')||
  (!doc.body.classList.contains('theme-light')&&
   (doc.documentElement.dataset.theme?doc.documentElement.dataset.theme==='dark':system.matches));
 let last;
 function change(event){
  const dark=night();
  if(dark===last&&event?.type!=='pageshow'&&event?.type!=='visibilitychange')return;
  last=dark;
  for(const update of listeners)update();
 }
 const theme=new win.MutationObserver(change);
 function watch(frame,ruler,previous,draw){
  if(!listeners.size){
   last=night();
   theme.observe(doc.body,{attributes:true,attributeFilter:['class']});
   theme.observe(doc.documentElement,{attributes:true,attributeFilter:['data-theme']});
   system.addEventListener('change',change);
   win.addEventListener('pageshow',change);
   doc.addEventListener('visibilitychange',change);
  }
  const refresh=()=>{if(!first.pending(frame))waiting.schedule(frame,draw)};
  listeners.add(refresh);
  // Scale during a drag and reflow at rest (within a fractional pixel),
  // or sooner after a large jump or with a live instrument open.
  const resize=new win.ResizeObserver(([entry])=>{
   const observed=Math.round(entry.contentRect.width);
   if(!observed||observed===previous()||first.pending(frame)||waiting.has(frame))return;
   resizing.schedule(frame,w=>{
    const width=previous();
    if(!width||Math.abs(w-observed)<=1||Math.abs(w-width)>width*.2)draw(w);
   });
  });
  resize.observe(ruler);
  return ()=>{
   resize.disconnect();
   first.delete(frame);waiting.delete(frame);resizing.delete(frame);
   listeners.delete(refresh);
   if(!listeners.size){
    theme.disconnect();
    system.removeEventListener('change',change);
    win.removeEventListener('pageshow',change);
    doc.removeEventListener('visibilitychange',change);
   }
  };
 }
 const shared={first,watch,night};
 queues.set(doc,shared);
 return shared;
}

function firstQueue(doc,defer){
 const win=doc.defaultView,detached=new Map();
 let observer;
 const batch=drawQueue(win,defer,true);

 // Obsidian can attach a processed section several turns later. Some
 // background panes suspend ResizeObserver entirely. Watch insertions
 // only while waiting, with a single observer for the whole document.
 function forget(host){
  if(detached.delete(host)&&!detached.size){
   observer.disconnect();observer=null;
  }
 }
 function attach(host){
  if(!host.isConnected)return;
  const draw=detached.get(host);
  forget(host);schedule(host,draw);
 }
 function attached(){
  for(const host of detached.keys())attach(host);
 }
 // Insertion into a shadow tree can trigger ResizeObserver without a
 // mutation on document.body. Give either notification the first move.
 function pending(host){
  if(detached.has(host))attach(host);
  return batch.has(host)||detached.has(host);
 }
 function schedule(host,draw,ready){
  batch.schedule(host,width=>{
   if(width||host.isConnected)return draw(width);
   detached.set(host,draw);
   if(!observer){
    observer=new win.MutationObserver(attached);
    observer.observe(doc.body,{childList:true,subtree:true});
   }
  },ready);
 }
 return {schedule,pending,delete:host=>{forget(host);batch.delete(host)}};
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
 let order=[],next=0,scheduled=false,fonts,added=false;
 function run(){
  // A new batch can arrive between frames. Only wait for the bundled
  // fonts requested by those posters, never the host's other web fonts.
  if(fonts){const ready=fonts;fonts=null;ready.then(run);return}
  const first=next===order.length;
  // Scrolling in a virtualised note can insert a new visible section
  // while older offscreen work is still waiting.
  if(first||added){
   order=[...pending.keys()];next=0;added=false;
   if(initial&&order.length>1){
    const height=win.innerHeight;
    order=order.map(host=>{
     const {top,bottom,width}=host.getBoundingClientRect();
     return {host,distance:width?Math.max(0,-bottom,top-height):Infinity};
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
   // A pane can go into the background and suspend that frame even
   // after checking visibility. Bound this first yield without polling.
   if(first&&!win.document.hidden){
    const timer=win.setTimeout(()=>{win.cancelAnimationFrame(frame);run()},64);
    const frame=win.requestAnimationFrame(()=>{win.clearTimeout(timer);win.setTimeout(run,0)});
   }else win.setTimeout(run,0);
   return;
  }
  scheduled=false;order=[];next=0;
 }
 return {
  schedule(host,draw,ready){
   if(ready)fonts=ready;
   added=true;
   pending.set(host,draw);
   if(!scheduled){scheduled=true;defer(run)}
  },
  has:host=>pending.has(host),
  delete:host=>pending.delete(host)
 };
}
