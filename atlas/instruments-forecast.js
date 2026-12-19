// Keep Timeline's full field below the forecast, as its native export does.
// A 1920px slide shrinks the ruler below reading size inside a document, so
// compose the same live curve, queried date and inverse on the available paper.
import {esc,wrapText} from '../assets/svg.js';
import {observatoryColors} from '../timeline/observatory.js';
import {dateAt,fmtDay,scope} from '../timeline/forecast/forecast.js';
import {cursor,density,score,windowFor} from '../timeline/forecast/chart.js';

export function withForecast(field,p,ctx){
 const root=field.slice(0,field.indexOf('>'));
 const width=Number(root.match(/\bwidth="([\d.]+)"/)?.[1]),height=Number(root.match(/\bheight="([\d.]+)"/)?.[1]);
 if(!width||!height)throw Error('Could not size the Timeline forecast.');
 const c=observatoryColors(p.model,ctx),span=windowFor(p,p.target),sc=scope(p),day=dateAt(p,p.level);
 const phone=width<760,pad=phone?20:32,inner=width-pad*2;
 const left=phone?inner:Math.min(360,Math.round(inner*.38));
 const x=phone?pad:pad+left+24,w=width-pad-x;
 const fill=w*(p.target-span.start)/(span.end-span.start);
 const curve=density(p,p,span,w,c).svg.replace('id="filled" height','height').replace('width="0"',`width="${fill}"`);
 const parts=[];
 let y=phone?14:22;
 function line(s,size,colour=c.ink,max=inner){
  for(const row of wrapText(s,size+'px DM Sans',max,ctx.measure)){
   y+=Math.ceil(size*1.35);
   parts.push(`<text x="${pad}" y="${y}" font-size="${size}" fill="${colour}">${esc(row)}</text>`);
  }
 }
 line('Forecast as of '+fmtDay(p.today),14,c.muted,left);
 line(score(p,p.target),phone?44:68,c.accent,left);
 line(sc.names.length?'Chance of finishing modelled work':'Chance of finishing',phone?17:20,c.ink,left);
 line('by '+fmtDay(p.target),phone?17:20,c.ink,left);
 const chartTop=phone?y+18:28;
 parts.push(`<g transform="translate(${x} ${chartTop})">${curve}${cursor(span,p.target,w,c)}</g>`);
 y=Math.max(y+16,chartTop+204);
 line(p.level+'% confidence by '+(day==null?'—':fmtDay(day)),phone?17:21);
 y+=8;
 const notes=[sc.line,p.stats.sharedWork?'Lower bound with shared work':'Assumes independent workstreams','Individual deadlines assessed separately'];
 for(const note of phone?notes:[notes.join(' · ')])line(note,14,c.muted);
 for(const detail of [...sc.left,...sc.through])line(detail,14,c.muted);
 const top=y+pad;
 return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${top+height}" viewBox="0 0 ${width} ${top+height}">
 <rect width="${width}" height="${top}" fill="${c.bg}"/>
 <g font-family="DM Sans,sans-serif">${parts.join('')}</g>
 <path d="M${pad} ${top-1}h${inner}" stroke="${c.border}"/>
 <g transform="translate(0 ${top})">${field}</g></svg>`;
}
