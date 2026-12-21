/* The continuation page for a cover whose left-out list does not fit on one line (chart.js brief()). Fetched
   once a plan needs it, so a forecast that fits pays nothing for it. */
import {scope} from './forecast.js';
import {esc} from './ui.js';
import {faces, portableMeasure} from '../../assets/typography.js';
import {leftLine,scopeFits} from './chart.js';

/* The cover names left-out work; when the names do not fit, every one is listed here, grouped by reason, in two
   columns. A reader of the deck or the picture cannot open the Register, so nothing points there. */
export function scopePage(f,c,measure){
  const sc=scope(f),whole=leftLine(sc);
  if(!whole||scopeFits(f,whole,measure))return null;
  const {sans,serif}=faces(f.model.type,f.model);
  measure=portableMeasure(measure,f.model.type);
  const rows=[];
  const groups=[...sc.groups,...sc.through.length?[{reason:'Counted through a dependency',items:sc.through}]:[]];
  for(const g of groups){rows.push({head:g.reason});for(const t of g.items)rows.push({t});}
  const per=20,cap=per*2,shown=rows.length>cap?rows.slice(0,cap-1):rows;
  const more=rows.slice(shown.length).filter(r=>r.t).length;
  const fitTo=(t,max)=>{if(measure(t,'28px '+sans)<=max)return esc(t);let a=t;while(a.length>1&&measure(a+'…','28px '+sans)>max)a=a.slice(0,-1);return esc(a+'…');};
  const cell=(r,k)=>{
    const x=k<per?92:980,y=222+(k%per)*38;
    return r.head?`<text x="${x}" y="${y}" font-size="24" font-weight="600" fill="${c.muted}">${fitTo(r.head,828)}</text>`:`<text x="${x}" y="${y}" font-size="28">${fitTo(r.t,828)}</text>`;
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
  <rect width="1920" height="1080" fill="${c.bg}"/>
  <g font-family="${esc(sans)}" fill="${c.ink}">
    <text x="92" y="105" font-size="38" font-family="${esc(serif)}">What the forecast leaves out</text>
    <text x="1828" y="105" text-anchor="end" font-size="30">${esc(sc.line)}</text>
    <path d="M92 153H1828" stroke="${c.border}" stroke-width="2"/>
    ${shown.map(cell).join('')}
    ${more?`<text x="980" y="${222+(per-1)*38}" font-size="28" fill="${c.muted}">and ${more} more</text>`:''}
  </g></svg>`;
}
