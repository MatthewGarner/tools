// A cut-paper coast for Lantern. Fixed seed keeps the print and the screen aligned.
import {mulberry32} from '../../assets/series.js';

function landscape(){
  const rnd=mulberry32(7284);
  function pine(x,y,h,fill){
    let d='M0 0';
    for(let k=1;k<=9;k++)d+=' L'+(k*1.8+rnd()*3)+' '+k*10+' l-'+(k*.9)+' -2';
    return `<g fill="${fill}" transform="translate(${x} ${y-h}) scale(${h/100})"><path d="${d}L2 88V100H0Z"/><path transform="scale(-1,1)" d="${d}L2 88V100H0Z"/></g>`;
  }
  function forest(start,count,ground,height,fill){
    return Array.from({length:count},(_,i)=>{
      const x=start+i*4;
      return pine(x,ground(x),height(x)*(.35+.7*rnd()),fill);
    }).join('');
  }
  const ripples=Array.from({length:170},()=> {
    const y=137+53*rnd(),x=rnd()*950;
    return `<path d="M${x} ${y}h${3+44*rnd()}" stroke="${rnd()>.45?'#f9f1d6':'#587f71'}" opacity="${.14+.36*rnd()}"/>`;
  }).join('');
  const shimmer=Array.from({length:46},()=>`<path d="M${465+rnd()*61} ${135+45*rnd()}h${12+rnd()*34}" stroke="#fff2cb" opacity=".84"/>`).join('');
  return `<svg class="coast" viewBox="0 0 1030 184" preserveAspectRatio="xMaxYMax meet" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#e6ece1"/><stop offset="1" stop-color="#ffedc7"/></linearGradient>
    <linearGradient id="lake" x2="0" y2="1"><stop stop-color="#e2e6cc"/><stop offset="1" stop-color="#8bb1a4"/></linearGradient>
    <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".67" numOctaves="3" stitchTiles="stitch"/></filter>
  </defs>
  <path fill="url(#sky)" d="M0 0H1030V184H0z"/>
  <circle cx="516" cy="86" r="45" fill="#f5b461"/>
  <g fill="#fff8e6" opacity=".9">
    <path d="M280 68q80-4 113-13t57 2l73 6zM575 47q40-8 64-3l92 5zM500 84l125-7 56 5zM66 38l194-4 39 5z"/>
  </g>
  <path fill="#c2d0bd" d="M0 98L154 64 200 79 278 70 335 88 372 83 406 95 440 92 471 108 535 115 566 101 596 99 628 82 676 91 747 57 795 60 862 36 998 85 1030 83V140H0Z"/>
  <path fill="#a0baaa" d="M0 82L110 72 239 102 281 95 317 103 370 103 414 115 460 111 501 122 606 116 665 91 760 117 815 74 920 51 1030 71V143H0Z"/>
  <path fill="#739889" d="M0 95L238 92 279 101 336 107 387 122 444 129 512 134H0ZM547 132L651 113 790 123 876 93 992 57 1030 69V137Z"/>
  <path fill="url(#lake)" d="M0 134H1030V184H0z"/>${ripples}${shimmer}
  <path fill="#4b786d" d="M50 132L270 113 348 128 371 138 412 147H0ZM811 147L901 102 1030 86V155Z"/>
  ${forest(160,50,x=>117+(x-240)*.17,x=>16+Math.abs(x-353)*.17,'#4b786d')}
  <g stroke="#284e49" stroke-width="1.8" fill="none" stroke-linecap="round"><path d="M380 41q9 1 12 6q3-6 11-7M405 30q6 0 9 4q2-4 8-5M423 50q4 0 7 3q2-4 7-5"/></g>
  <path fill="#376453" d="M570 154L599 145 615 142 646 128 692 121 729 124 764 117 804 131 838 140 875 153Z"/>
  ${forest(741,35,x=>123+(x-747)*.25,x=>35-(x-741)*.12,'#376453')}
  <g transform="translate(697,23)">
    <path fill="#173b36" d="M-20 106L-12 26H12L21 106Z"/>
    <path fill="#fff4d4" d="M-18 106L-11 28H8L14 106Z"/>
    <path fill="#c15736" d="M-13 47H10L11 62H-14Z"/>
    <path fill="#173b36" d="M-16 29L-19 23H19L16 29ZM-10 10L0 4L10 10V23H-10Z"/>
    <path d="M-18 23v-6h36v6M0 4V0" stroke="#173b36" fill="none"/>
    <path d="M-7 12H6V22H-7Z" fill="#ffcf65"/><path d="M-3 35h4v7h-4zM-4 76h4v7h-4zM-7 96h8v11h-8z" fill="#25443a"/>
    <path d="M-59 99v-12h29v12zM17 105V88h21l10 17" fill="#fff4d4"/>
    <path d="M-64 88l11-10h19l8 10ZM15 89l9-10h16l9 10Z" fill="#bc5737"/>
  </g>
  <path d="M538 160L580 155 637 129 674 120 706 122 755 127 810 149 885 161Z" fill="#294f44"/>
  <path fill="#789477" d="M605 145L639 125 670 119 698 126 676 126 663 133 640 132ZM724 130l29-3 32 14-39-8z"/>
  <path fill="#123b34" d="M728 184L795 174 824 162 873 153 905 129 970 117 1030 104V184Z"/>
  ${forest(856,46,x=>173-(x-852)*.32,x=>29+Math.max(0,x-851)*.64,'#173f36')}
  ${forest(916,25,x=>192-(x-916)*.3,x=>75+Math.max(0,x-913)*.7,'#102f2b')}
  <path d="M0 0H1030V184H0Z" filter="url(#grain)" opacity=".15" style="mix-blend-mode:multiply"/>
  </svg>`;
}
export const coast=landscape();
