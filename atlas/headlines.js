import {wrapText} from '../assets/svg.js';

// Balance short display headings using actual glyph widths. Keep the
// greedy line count and never put spaces back into a broken identifier.
export function headlineLines(text,font,max,measure){
 const value=String(text).trim().replace(/\s+/g,' ');
 const lines=wrapText(value,font,max,measure);
 if(lines.length<2||lines.length>6||lines.join(' ')!==value)return lines;
 const words=value.split(' ');
 if(words.length>32)return lines;
 // At a fixed line count, minimising squared unused space favours
 // similarly sized lines. Prefer a slightly shorter final line on ties.
 let starts=new Map([[0,{cost:0,rows:[]}]]);
 const widths=new Map();
 for(let row=0;row<lines.length;row++){
  const next=new Map(),left=lines.length-row-1;
  for(const [i,before] of starts){
   for(let j=left?i+1:words.length;j<=words.length-left;j++){
    const part=words.slice(i,j).join(' ');
    if(!widths.has(part))widths.set(part,measure(part,font));
    const space=max-widths.get(part);
    if(space<0)break;
    const cost=before.cost+space*space*(left?1:.9);
    if(!next.has(j)||cost<next.get(j).cost)next.set(j,{cost,rows:[...before.rows,part]});
   }
  }
  starts=next;
 }
 return starts.get(words.length)?.rows||lines;
}
