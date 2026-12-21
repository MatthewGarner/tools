import {symbol} from './art.js';
import {month,lunarDay,ageAt,nearestDay,shortTurn,wrap} from './lunar.js';

const $=selector=>document.querySelector(selector);
$('.wordmark').insertAdjacentHTML('afterbegin',symbol);
const dial=$('.dial');
const repeat=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
const star='M0 -7Q1 0 6 0Q1 0 0 7Q-1 0 -6 0Q-1 0 0 -7Z';
$('.dial svg').innerHTML=`
 <circle r="196" fill="none" stroke="currentColor" stroke-width="2"/>
 <circle r="191" fill="none" stroke="currentColor"/>
 <circle r="150" fill="none" stroke="currentColor"/>
 <circle id="index" cy="-176" r="13"/>
 <g id="scale">
 <circle r="174" stroke="transparent" stroke-width="45" fill="none"/>
 ${repeat(59,i=>{
  const angle=180*i/month;
  // The day 29 label needs extra room at the half-day join with 0.
  return `<g transform="rotate(${angle})">
   <path d="M0 -150V-${i%2?155:161}" stroke="currentColor" stroke-width="${i%2?1:1.6}"/>
   ${i%2===0?`<text transform="translate(${i===58?-2:i===0?2:0} -176) rotate(${-angle})" y="6">${i/2}</text>`:''}
  </g>`;
 })}
 </g>
 <circle cy="2" r="146" fill="currentColor" opacity=".14"/>
 <g id="disc">
  <circle r="145" fill="var(--night)" stroke="currentColor"/>
  <g stroke="var(--gold)" fill="none">
   <circle r="140"/><circle r="133"/>
   ${repeat(48,i=>`<path transform="rotate(${7.5*i})" d="M0 -133v-7" opacity=".7"/>`)}
   ${repeat(12,i=>`<path transform="rotate(${30*i})" d="M-32 -129Q0 -102 32 -129" opacity=".65"/>`)}
  </g>
  <g fill="var(--gold)">
   ${repeat(11,i=>`<path d="${star}" transform="rotate(${30*(i+1)}) translate(0 -104)"/>`)}
   ${repeat(19,i=>`<circle cy="-80" r="2" transform="rotate(${15*(i+3)})"/>`)}
   ${repeat(16,i=>`<path d="M-6 -26L0 -${i%2?43:49}L6 -26Z" transform="rotate(${22.5*i})"/>`)}
   <circle r="28" stroke="var(--night)" stroke-width="3"/>
   <circle r="23" stroke="var(--night)" fill="none"/>
   <circle r="6" fill="var(--night)"/>
   <path d="M-15 -133L0 -163L15 -133Z" stroke="var(--night)" stroke-width="2"/>
  </g>
  <g transform="translate(0 -91)">
   <circle r="43" fill="var(--night)" stroke="var(--gold)"/>
   <circle r="38" fill="var(--night)" stroke="var(--gold)"/>
   <path id="moon" fill="var(--gold)"/>
  </g>
 </g>`;

// Only the reading is quantised. The disc, its pointer and the light in the
// window all follow the same fractional age, including across day zero.
const disc=$('#disc'),moon=$('#moon'),index=$('#index');
const caption=$('output strong'),reading=$('output span');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let current,position=5,target=5,grab,glide,frame;
function draw(age){
 position=age;
 const {angle,lit}=lunarDay(age);
 disc.setAttribute('transform',`rotate(${angle})`);
 index.setAttribute('transform',`rotate(${angle})`);
 moon.setAttribute('transform',`rotate(${-angle})`);
 moon.setAttribute('d',lit);
 if(grab)read(nearestDay(age));
}
function read(day){
 if(day===current)return;
 current=day;
 const {name,percent}=lunarDay(day);
 const light=percent===100?'≈100':!percent&&day?'<1':percent;
 reading.textContent=`Day ${day} · ${light}% lit`;
 if(caption.textContent!==name)caption.textContent=name;
 dial.setAttribute('aria-valuenow',day);
 dial.setAttribute('aria-valuetext',`Day ${day}, ${name}, ${light}% lit`);
}

function paint(now){
 frame=null;
 if(glide&&!reduced.matches){
  const t=Math.max(0,(now-glide.start)/glide.duration);
  if(t<1){
   draw(wrap(target+glide.offset*(1-t)**3*(1+2*t)));
   frame=requestAnimationFrame(paint);
   return;
  }
 }
 glide=null;
 draw(target);
}
// Ease the remaining distance from the displayed position. Repeated taps
// can change the destination without queuing turns or rewinding the wheel.
function turnTo(age){
 target=age;
 const offset=shortTurn(target,position);
 cancelAnimationFrame(frame);
 glide=offset&&!reduced.matches?{start:performance.now(),offset,duration:100+60*Math.sqrt(Math.abs(offset))}:null;
 if(glide)frame=requestAnimationFrame(paint);
 else paint();
}
function choose(day){
 grab=null;
 read(day);
 turnTo(day);
}
function point(e,rect){
 return ageAt((e.clientX-rect.left)/rect.width-.5,(e.clientY-rect.top)/rect.height-.5);
}
dial.onpointerdown=e=>{
 if(!e.isPrimary||e.button!==0||grab)return;
 const rect=dial.getBoundingClientRect(),start=point(e,rect);
 if(start===null)return;
 dial.setPointerCapture(e.pointerId);
 dial.focus({preventScroll:true});
 cancelAnimationFrame(frame);
 frame=glide=null;
 target=position;
 read(nearestDay(position));
 grab={id:e.pointerId,rect,x:e.clientX,y:e.clientY,last:start,drag:false,scale:$('#scale').contains(e.target)};
};
function move(e){
 if(!grab||grab.id!==e.pointerId)return;
 if(!grab.drag&&Math.hypot(e.clientX-grab.x,e.clientY-grab.y)<3)return;
 const age=point(e,grab.rect);
 // There's no useful angle at the pivot. Re-grip on exit instead of
 // flipping the disc half a turn if the finger crosses the centre.
 if(age!==null&&grab.last!==null){
  // A number on the fixed scale selects an absolute angle. A star on
  // the moving disc must stay under the finger, wherever the hand is.
  if(!grab.drag&&grab.scale)turnTo(age);
  else{
   target=wrap(target+shortTurn(grab.last,age));
   if(!frame)frame=requestAnimationFrame(paint);
  }
 }
 grab.drag=true;
 grab.last=age;
}
dial.onpointermove=move;
dial.onpointerup=e=>{
 if(grab?.id!==e.pointerId)return;
 move(e);
 choose(nearestDay(grab.drag?target:grab.last));
};
dial.onpointercancel=dial.onlostpointercapture=e=>{
 if(grab?.id===e.pointerId)choose(nearestDay(target));
};
dial.onkeydown=e=>{
 const days={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1,PageDown:-5,PageUp:5};
 if(e.key==='Home')choose(0);
 else if(e.key==='End')choose(29);
 else if(Object.hasOwn(days,e.key))choose(Math.max(0,Math.min(29,current+days[e.key])));
 else return;
 e.preventDefault();
};
$('#prev').onclick=()=>choose((current+29)%30);
$('#next').onclick=()=>choose((current+1)%30);
draw(position);
read(position);
