/* A swap, shown as one: the two errors change places, then each forecast bar moves by its new error, and a decision
   and its loss change as the bar passes the threshold. Other edits to the same moments move the bars alone. */
import {moves,along,mix} from '/assets/change.js';

const CROSS=460,AFTER=400,GROW=560;
const kindText=(row,c)=>row.kind==='miss'?c.missLabel:row.kind==='falseAlarm'?c.falseLabel:'Right decision';

/* where the error tiles stood before the repaint */
export const errorPlaces=root=>[...root.querySelectorAll('.error-tile button')].map(el=>{const r=el.getBoundingClientRect();return {x:r.left+scrollX,y:r.top+scrollY};});

/* `judge(errors)` is the tool's own evaluation; `held` is the moment whose error was just dropped by hand */
export function tradeParts(root,before,after,c,judge,places,held){
  const was=before.rows.map(r=>r.error),now=after.rows.map(r=>r.error),parts=[];
  const swapped=now.map((v,i)=>i).filter(i=>was[i]!==now[i]);
  if(!swapped.length)return [];
  const pair=swapped.length===2&&was[swapped[0]]===now[swapped[1]]&&was[swapped[1]]===now[swapped[0]]?swapped:null;
  const start=pair?AFTER:0,ms=start+GROW,mid=t=>judge(was.map((v,i)=>mix(v,now[i],along(t,start,GROW))));
  const cards=root.querySelectorAll('.moment'),tiles=root.querySelectorAll('.error-tile button');
  if(pair)pair.forEach((i,n)=>{
    if(i===held)return;
    const from=places[pair[1-n]],to=errorPlaces(root)[i],own=places[i],el=tiles[i],m=moves();
    /* measured against its own place, so a message that pushed the board down does not count */
    const dx=from.x-own.x,dy=from.y-own.y,style=el.getAttribute('style'),lift=(n?1:-1)*14;
    if(!to)return;
    m.add(t=>{const k=along(t,0,CROSS);el.style.transform=`translate(${dx*(1-k)}px,${dy*(1-k)+(dy?0:lift*Math.sin(Math.PI*k))}px)`;el.style.position='relative';el.style.zIndex='2';},
      ()=>style===null?el.removeAttribute('style'):el.setAttribute('style',style));
    parts.push(...m.part(el,CROSS));
  });
  for(const i of swapped){
    const card=cards[i],bar=card.querySelector('.forecast'),height=bar.style.height,m=moves(),named=card.className;
    m.add(t=>{const row=mid(t).rows[i];bar.style.height=row.forecast/120*100+'%';card.className='moment '+row.kind;},()=>{bar.style.height=height;card.className=named;});
    m.text(bar.querySelector('span'),t=>String(Math.round(mid(t).rows[i].forecast)));
    m.text(card.querySelector('.decision'),t=>{const row=mid(t).rows[i];return row.act?c.act:c.wait;});
    m.text(card.querySelector(':scope > span'),t=>kindText(mid(t).rows[i],c));
    m.text(card.querySelector(':scope > b'),t=>'Loss '+mid(t).rows[i].cost);
    parts.push(...m.part(card.querySelector('.bars'),ms));
  }
  const [,,loss,wrong]=root.querySelectorAll('.metric');
  for(const [el,say] of [[loss.querySelector('strong'),r=>String(r.loss)],[wrong.querySelector('strong'),r=>r.misses+r.falseAlarms+'/8'],
    [wrong.querySelector('small'),r=>`${r.misses} missed · ${r.falseAlarms} unnecessary`]]){const m=moves();m.text(el,t=>say(mid(t)));parts.push(...m.part(el,ms));}
  return parts;
}
