import {links,revision} from './document.js';
import {brandKeys,validateBrand} from './brand.js';
import {typography,faces} from './typography.js';
import {guard,schemeRoles,luminance} from '../assets/schemes.js';
import {mix} from '../assets/series.js';
import {esc} from './text.js';

// Read just the explicit, unindented headers written by withBrand. A
// brief can open before its remaining engines arrive. Don't infer a theme
// from one chart's defaults, an indented label or an invalid directive.
function profile({source}){
 const colors={};
 for(const [,name,value] of source.matchAll(/^(palette|ink|paper|accent)[ \t]*:([^\r\n]*)/gmi)){
  colors[name.toLowerCase()]=value.split('//')[0].trim();
 }
 const {warnings,...type}=typography(source);
 if(warnings.length)return null;
 try{return validateBrand({...colors,...type})}catch{return null}
}
export function briefAppearance(figures){
 const p=figures.length&&profile(figures[0]);
 if(!p||!Object.keys(p).length)return '';
 for(const f of figures.slice(1)){
  const next=profile(f);
  if(!next||brandKeys.some(k=>next[k]!==p[k]))return '';
 }
 const {serif,sans,number}=faces(p);
 const style=[];
 if(p['display-font'])style.push('--title-face:'+serif);
 if(p['body-font'])style.push('--body-face:'+sans);
 if(p['number-font'])style.push('--number-face:'+number);
 const colored=p.palette||p.ink||p.accent||p.paper;
 if(colored){
  for(const dark of [false,true]){
   const s=schemeRoles(p,dark),bg=s.paper,ink=guard(s.ink,[bg]);
   const roles={bg,ink,accent:guard(s.accent,[bg]),muted:guard(mix(bg,ink,.72),[bg]),scheme:luminance(bg)<.18?'dark':'light'};
   for(const [key,value] of Object.entries(roles))style.push('--'+(dark?'night':'day')+'-'+key+':'+value);
  }
 }
 return ' data-brief-style="'+(colored?'colour':'type')+'" style="'+esc(style.join(';'))+'"';
}

// Prepare the complete edit before touching any live editor. Carry forward
// only reviews of the exact previous source. An old, unreviewed dependency
// must not be marked current just because the author changed the palette.
export function styleFigures(figures,profile,forTool){
 const next=figures.map(f=>forTool(f.tool).withBrand(f,profile));
 for(const {id,from,to,status} of links(figures)){
  if(status!=='reviewed'||figures[from].source===next[from].source)continue;
  const before=id+'@'+revision(figures[from]);
  const after=id+'@'+revision(next[from]);
  next[to].from=next[to].from.split(',').map(ref=>ref===before?after:ref).join(',');
 }
 return next;
}

// Reordering and editing prose are independent of a style transaction.
// Never replace a subsequent source or link edit with an old snapshot.
export function restorable(figures,edits){
 if(!edits||edits.length!==figures.length)return false;
 const current=new Set(figures);
 return edits.every(({figure,next})=>current.has(figure)&&next.source===figure.source&&next.from===figure.from);
}
