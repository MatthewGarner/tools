import {symbol,icon} from './art.js';
import {month,lunarDay,dayAt} from './lunar.js';

const $=selector=>document.querySelector(selector);
$('.wordmark').insertAdjacentHTML('afterbegin',symbol);
$('.mg-appearance').innerHTML=icon('theme',21);
const dial=$('.dial');
const repeat=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
const star='M0 -7Q1 0 6 0Q1 0 0 7Q-1 0 -6 0Q-1 0 0 -7Z';
$('.dial svg').innerHTML=`
 <circle r="196" fill="none" stroke="currentColor" stroke-width="2"/>
 <circle r="191" fill="none" stroke="currentColor"/>
 <circle r="150" fill="none" stroke="currentColor"/>
 ${repeat(59,i=>{
  const angle=180*i/month;
  // The day 29 label needs extra room at the half-day join with 0.
  return `<g transform="rotate(${angle})">
   <path d="M0 -150V-${i%2?155:161}" stroke="currentColor" stroke-width="${i%2?1:1.6}"/>
   ${i===0?'<circle cy="-176" r="11" fill="var(--accent)"/>':''}
   ${i%2===0?`<text class="${i===0?'origin':''}" transform="translate(${i===58?-5:0} -176) rotate(${-angle})" y="6">${i/2}</text>`:''}
  </g>`;
 })}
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
let current;
function show(day){
 if(day===null||day===current)return;
 current=day;
 const {angle,name,percent,lit}=lunarDay(day);
 $('#disc').setAttribute('transform',`rotate(${angle})`);
 // Keep the lit edge on the same side of the window as its carrier turns.
 $('#moon').setAttribute('transform',`rotate(${-angle})`);
 $('#moon').setAttribute('d',lit);
 const light=percent===100?'≈100':!percent&&day?'<1':percent;
 $('output span').textContent=`Day ${day} · ${light}% lit`;
 $('output strong').textContent=name;
 dial.setAttribute('aria-valuenow',day);
 dial.setAttribute('aria-valuetext',`Day ${day}, ${name}, ${light}% lit`);
}
function point(e){
 const r=dial.getBoundingClientRect();
 show(dayAt((e.clientX-r.left)/r.width-.5,(e.clientY-r.top)/r.height-.5));
}
dial.onpointerdown=e=>{
 if(!e.isPrimary||e.button!==0)return;
 dial.setPointerCapture(e.pointerId);
 dial.focus({preventScroll:true});
 point(e);
};
dial.onpointermove=e=>{if(dial.hasPointerCapture(e.pointerId))point(e)};
dial.onkeydown=e=>{
 const days={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1,PageDown:-5,PageUp:5};
 if(e.key==='Home')show(0);
 else if(e.key==='End')show(29);
 else if(Object.hasOwn(days,e.key))show(Math.max(0,Math.min(29,current+days[e.key])));
 else return;
 e.preventDefault();
};
$('#prev').onclick=()=>show((current+29)%30);
$('#next').onclick=()=>show((current+1)%30);
show(5);
