/* An offer taken or turned down: the promise fills its hour, then the reachable range draws in (or opens out)
   from where it was. The dashed outline of the range before stays where it is. */
import {moves,along,mix} from '/assets/change.js';

const FILL=280,WAIT=200,NARROW=560,ROOM='.energy-chart path[fill="var(--accent-soft)"]';
const numbers=d=>d.match(/-?[\d.]+/g).map(Number);

/* read as drawn, so a second offer carries on from wherever the first had got to */
export function readRange(root){
  return {range:root.querySelector(ROOM)?.getAttribute('d'),
    hours:[...root.querySelectorAll('.power-bars')].map(row=>Object.fromEntries([...row.children].map(el=>[el.className,parseFloat(el.style.width)])))};
}
export function narrowParts(before,root){
  const room=root.querySelector(ROOM),parts=[];
  root.querySelectorAll('.power-bars').forEach((row,i)=>{
    const m=moves(),was=before.hours[i]||{};
    for(const el of row.children){
      const own=el.style.width,now=parseFloat(own),from=was[el.className]??0;
      if(Math.abs(now-from)>.01)m.add(t=>{el.style.width=mix(from,now,along(t,0,FILL))+'%';},()=>{el.style.width=own;});
    }
    parts.push(...m.part(row,FILL));
  });
  if(room&&before.range){
    const d=room.getAttribute('d'),a=numbers(before.range),b=numbers(d),m=moves();
    if(a.length===b.length&&a.some((v,i)=>Math.abs(v-b[i])>.01)){
      m.add(t=>{const k=along(t,WAIT,NARROW);let i=0;room.setAttribute('d',d.replace(/-?[\d.]+/g,()=>mix(a[i],b[i++],k).toFixed(2)));},()=>room.setAttribute('d',d));
      parts.push(...m.part(room.ownerSVGElement,WAIT+NARROW));
    }
  }
  return parts;
}
