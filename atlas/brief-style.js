import {links,revision} from './document.js';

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
