/* Pure Wardley layout. Authored evolution x is immutable: density changes
   card treatment and vertical allocation only. */
import {wrapText} from '../assets/svg.js';
import {stageOf} from './parse.js';
import {SANS, useFace} from './face.js';

const ROW_GAP = 100;
const CARD_GAP = 12;
/* half a point's own plane, and that plane plus the gaps either side of a label */
export const POINT_ROOM = 14;
const LABEL_ROOM = POINT_ROOM * 2 + 12;
const AXIS_CLEAR = 74;
const fallbackMeasure = text => String(text).length * 7;

function optionsOf(options){
  /* Backwards-compatible geometry form for old embeds while every production
     caller uses {measure,intent,geom}. */
  if(options && ('w' in options || 'pad' in options) && !options.geom && !options.measure && !options.intent)
    return {measure:fallbackMeasure,intent:'native',geom:options};
  return {measure:options?.measure || fallbackMeasure,intent:options?.intent || 'native',
    geom:options?.geom || {w:1200,pad:32,rowGap:ROW_GAP}};
}
/* A named stage is a compact claim; a direct `@ 0.3333` is an exact coordinate
   and must never be rounded into a different one. */
export function stageText(value){
  const node = value && typeof value === 'object' ? value : null;
  const x = node ? node.x : value;
  if(x === null || x === undefined) return 'Unplaced';
  const position = node && !node.stage && node.positionRaw !== null && node.positionRaw !== undefined
    ? node.positionRaw : Number(x).toFixed(2);
  const name = stageOf(x).name;
  return name[0].toUpperCase() + name.slice(1) + ' · ' + position;
}
function overlaps(a,b){
  return a.cardX < b.cardX+b.cardW+CARD_GAP && a.cardX+a.cardW+CARD_GAP > b.cardX;
}
/* Where a name and its stage can stand around their point, best first. */
const LABEL_SIDES = ['right','left','above-right','above-left','below-right','below-left','below','above'];
function labelAt(node, side){
  const w = node.labelW, h = 23 + node.lines.length * 17, level = side === 'right' || side === 'left';
  const x = level ? (side === 'right' ? node.px + POINT_ROOM : node.px - POINT_ROOM - w)
    : side.endsWith('right') ? node.px + 4 : side.endsWith('left') ? node.px - 4 - w : node.px - w / 2;
  const y = level ? node.pointY - 12 : side.startsWith('above') ? node.pointY - 8 - h : node.pointY + 8;
  const top = Math.min(y, node.pointY - (level ? 18 : POINT_ROOM)), left = Math.min(x, node.px - POINT_ROOM);
  return {side, label:{x, y, w, h}, cardX:left, cardW:Math.max(x + w, node.px + POINT_ROOM) - left,
    cardH:Math.max(y + h, node.pointY + POINT_ROOM) - top, top};
}
/* does the segment touch the rectangle (Liang-Barsky) */
function crosses([x1,y1,x2,y2], box){
  const dx = x2 - x1, dy = y2 - y1; let from = 0, to = 1;
  for(const [p, q] of [[-dx, x1 - box.x], [dx, box.x + box.w - x1], [-dy, y1 - box.y], [dy, box.y + box.h - y1]]){
    if(p === 0){ if(q < 0) return false; continue; }
    const t = q / p;
    if(p < 0) from = Math.max(from, t); else to = Math.min(to, t);
    if(from > to) return false;
  }
  return true;
}
/* Each label takes the first place around its point that crosses the fewest dependencies, stays inside the
   field and keeps clear of every other label. The point itself never moves. */
function placeLabels(nodes, edges, w, bottom){
  const ends = edges.map(edge => { const a = nodes.get(edge.from), b = nodes.get(edge.to);
    return [a.px, a.anchor ? a.y + a.cardH / 2 : a.pointY, b.px, b.anchor ? b.y - b.cardH / 2 : b.pointY]; });
  const all = [...nodes.values()];
  for(const node of all.filter(n => !n.anchor).sort(sourceCmp)){
    let best = null;
    for(const side of LABEL_SIDES){
      const at = labelAt(node, side);
      if(at.cardX < 4 || at.cardX + at.cardW > w - 4 || at.top < 0 || at.top + at.cardH > bottom) continue;
      if(side !== node.side && all.some(other => other !== node && at.cardX < other.cardX + other.cardW + 6 && at.cardX + at.cardW + 6 > other.cardX &&
        at.top < other.y + other.cardH / 2 + 6 && at.top + at.cardH + 6 > other.y - other.cardH / 2)) continue;
      const cost = ends.filter(line => crosses(line, at.label)).length;
      if(!best || cost < best.cost) best = {...at, cost};
    }
    const {top, cost, ...at} = best || labelAt(node, node.side);
    Object.assign(node, at, {y:top + at.cardH / 2});
  }
}
function sourceCmp(a,b){ return a.srcLine-b.srcLine || (a.order ?? 0)-(b.order ?? 0) || a.name.localeCompare(b.name); }

/* `wrapText` deliberately preserves an unbroken token for normal prose. A map
   label is a physical claim, though: an identifier or URL must never quietly
   leave its label plane. Split only after its measured width proves it cannot
   fit, preserving every source character in deterministic chunks. */
function labelWrap(text, font, width, measure){
  const initial = wrapText(text, font, width, measure);
  const out = [];
  for(const line of initial){
    if(measure(line, font) <= width){ out.push(line); continue; }
    let bit = '';
    for(const ch of line){
      if(bit && measure(bit + ch, font) > width){ out.push(bit); bit = ch; }
      else bit += ch;
    }
    if(bit) out.push(bit);
  }
  return out.length ? out : [''];
}

export function layoutMap(model, options = {}){
  options = useFace(options, model);
  const {measure,intent,geom}=optionsOf(options),w=geom.w||1200,pad=geom.pad??32,rowGap=geom.rowGap||ROW_GAP;
  const px=x=>pad+x*(w-2*pad);
  const names=new Map(),anchorKeys=new Set(model.anchors.map(a=>a.name.toLowerCase()));
  model.anchors.forEach(a=>names.set(a.name.toLowerCase(),a.name));
  model.components.forEach((c,k)=>names.set(k,c.name));

  const out=new Map([...names.keys()].map(k=>[k,[]]));
  model.edges.forEach(edge=>out.get(edge.from)?.push(edge));
  const colour=new Map(),dropped=new Set();
  function dfs(key){
    colour.set(key,1);
    for(const edge of out.get(key)||[]){
      const state=colour.get(edge.to)||0;
      if(state===1)dropped.add(edge); else if(state===0)dfs(edge.to);
    }
    colour.set(key,2);
  }
  for(const key of names.keys())if(!colour.get(key))dfs(key);
  const activeEdges=model.edges.filter(e=>!dropped.has(e));

  const depth=new Map();
  function depthOf(key){
    if(depth.has(key))return depth.get(key);
    if(anchorKeys.has(key)){depth.set(key,0);return 0;}
    const parents=activeEdges.filter(e=>e.to===key);
    const value=parents.length?1+Math.max(...parents.map(e=>anchorKeys.has(e.from)?0:depthOf(e.from))):1;
    depth.set(key,value);return value;
  }
  for(const key of names.keys())depthOf(key);
  const touched=new Set();model.edges.forEach(e=>{touched.add(e.from);touched.add(e.to);});
  const orphanKeys=[...model.components.keys()].filter(k=>!touched.has(k));
  const maxDepth=Math.max(0,...depth.values()),orphanRow=orphanKeys.length?maxDepth+1:null;
  orphanKeys.forEach(k=>depth.set(k,orphanRow));

  /* Two ghosts can be introduced by separate segments on the same edge line.
     Parser insertion order is then the only truthful source order—alphabetising
     them makes the phone ledger claim an order the author never wrote. */
  const componentOrder=new Map([...model.components.keys()].map((key,index)=>[key,index]));
  const orderedComponents=[...model.components.values()].sort((a,b) =>
    a.srcLine-b.srcLine || componentOrder.get(a.name.toLowerCase())-componentOrder.get(b.name.toLowerCase()) || a.name.localeCompare(b.name));
  const ids=new Map(orderedComponents.map((component,index)=>[component.name.toLowerCase(),'W'+String(index+1).padStart(2,'0')]));
  const density=orderedComponents.length<=10?'direct':orderedComponents.length<=16?'hybrid':'stacked';

  const nodes=new Map();
  for(const [key,component] of model.components){
    const id=ids.get(key),rawW=measure(component.name,'650 14px '+SANS)+26;
    const fullLines=labelWrap(component.name,'650 14px '+SANS,184,measure);
    /* A field may grow vertically, but it must never replace the actual claim
       with an opaque W-number and a remote key. All views carry the label. */
    const useKey=false;
    const lines=fullLines;
    const cardW=Math.max(96,Math.min(184+LABEL_ROOM,Math.max(measure(stageText(component),'12px '+SANS),...lines.map(line=>measure(line,'650 14px '+SANS)))+LABEL_ROOM));
    /* The point sits at the exact position with its name and stage beside it, so
       a dependency can run from point to point. The label takes the right-hand
       side, and the left where the right would leave the field. */
    const cardH=30 + lines.length * 17;
    const authoredPx=component.x===null?pad+84:px(component.x);
    const side=authoredPx-POINT_ROOM+cardW>w-4?'left':'right';
    const cardX=side==='left'?authoredPx+POINT_ROOM-cardW:authoredPx-POINT_ROOM;
    nodes.set(key,{name:component.name,id,x:component.x,stage:component.stage,ghost:component.ghost,
      anchor:false,srcLine:component.srcLine,order:componentOrder.get(key),positionRaw:component.positionRaw,
      row:depth.get(key),px:authoredPx,y:0,
      cardX,cardW,cardH,side,labelW:cardW-POINT_ROOM*2,lines,useKey,leaderX:authoredPx});
  }
  for(const anchor of model.anchors){
    const key=anchor.name.toLowerCase(),kids=activeEdges.filter(e=>e.from===key).map(e=>nodes.get(e.to)).filter(Boolean);
    const authoredPx=kids.length?kids.reduce((sum,node)=>sum+node.px,0)/kids.length:w/2;
    const lines=labelWrap(anchor.name,'650 14px '+SANS,220,measure);
    const cardW=Math.max(100,Math.min(246,Math.max(...lines.map(line=>measure(line,'650 14px '+SANS)))+26));
    nodes.set(key,{name:anchor.name,id:'A'+String(model.anchors.indexOf(anchor)+1).padStart(2,'0'),x:null,
      stage:null,ghost:false,anchor:true,srcLine:anchor.srcLine,order:-1,positionRaw:null,row:0,px:authoredPx,y:0,
      cardX:Math.max(4,Math.min(w-cardW-4,authoredPx-cardW/2)),cardW,cardH:14+lines.length*18,
      lines,useKey:false,leaderX:authoredPx});
  }

  /* A user need has no authored position, so needs that would meet stand side by side. Only a row too long for
     the field falls back to stacking. */
  const needsRow=[...nodes.values()].filter(node=>node.anchor).sort((a,b)=>a.px-b.px||sourceCmp(a,b));
  if(needsRow.reduce((sum,node)=>sum+node.cardW+CARD_GAP*2,0)<=w-8){
    needsRow.forEach((node,i)=>{ if(i)node.cardX=Math.max(node.cardX,needsRow[i-1].cardX+needsRow[i-1].cardW+CARD_GAP*2); });
    let limit=w-4;
    for(const node of [...needsRow].reverse()){ node.cardX=Math.min(node.cardX,limit-node.cardW);limit=node.cardX-CARD_GAP*2;node.px=node.leaderX=node.cardX+node.cardW/2; }
  }

  /* Allocate collision levels inside each dependency row, then let each row's
     real occupied height determine where the next begins. */
  const rowGroups=new Map();
  for(const node of nodes.values()){const list=rowGroups.get(node.row)||[];list.push(node);rowGroups.set(node.row,list);}
  let base=model.anchors.length?24:12;
  for(const row of [...rowGroups.keys()].sort((a,b)=>a-b)){
    const list=rowGroups.get(row).sort((a,b)=>a.px-b.px||sourceCmp(a,b)),levels=[];
    for(const node of list){
      let level=0;
      while((levels[level]||[]).some(other=>overlaps(node,other)))level++;
      (levels[level]||(levels[level]=[])).push(node);node.level=level;
    }
    const levelH=levels.map(level=>Math.max(...level.map(node=>node.cardH)));
    const offsets=[];let cursor=0;
    levelH.forEach(height=>{offsets.push(cursor);cursor+=height+CARD_GAP;});
    list.forEach(node=>{node.y=base+offsets[node.level]+node.cardH/2;if(!node.anchor)node.pointY=base+offsets[node.level]+18;});
    base+=Math.max(rowGap,cursor+26);
  }
  const axisY=base+22,planeH=axisY+AXIS_CLEAR;
  placeLabels(nodes,model.edges,w,axisY-12);

  const links=model.edges.map(edge=>{
    const from=nodes.get(edge.from),to=nodes.get(edge.to),isDropped=dropped.has(edge);
    const y1=from.y+from.cardH/2,y2=to.y-to.cardH/2;
    return {x1:from.px,y1:from.y,x2:to.px,y2:to.y,from:edge.from,to:edge.to,dropped:isDropped,
      fromNode:from,toNode:to};
  });

  const needs=new Map();activeEdges.forEach(edge=>needs.set(edge.to,(needs.get(edge.to)||0)+1));

  /* Deepest dependency spine, then in-degree, then source order. */
  const deepest=[...nodes.entries()].filter(([,node])=>!node.anchor)
    .sort((a,b)=>(depth.get(b[0])-depth.get(a[0]))||((needs.get(b[0])||0)-(needs.get(a[0])||0))||sourceCmp(a[1],b[1]))[0];
  const spine=[];
  if(deepest){
    let key=deepest[0];
    while(key){
      spine.unshift(nodes.get(key));
      const parents=activeEdges.filter(edge=>edge.to===key).map(edge=>edge.from);
      key=parents.sort((a,b)=>(depth.get(b)-depth.get(a))||((needs.get(b)||0)-(needs.get(a)||0))||
        sourceCmp(nodes.get(a),nodes.get(b)))[0];
    }
  }

  const keyEntries=orderedComponents.map(component=>{
    const node=nodes.get(component.name.toLowerCase());
    return {id:node.id,name:node.name,x:node.x,stage:node.stage,ghost:node.ghost,srcLine:node.srcLine,
      lines:labelWrap(node.name,'600 12px '+SANS,380,measure)};
  });
  const loopCallouts=[...dropped].map((edge,index)=>{
    const link=links.find(item=>item.from===edge.from&&item.to===edge.to);
    return {id:'L'+String(index+1).padStart(2,'0'),from:names.get(edge.from),to:names.get(edge.to),
      x:(link.x1+link.x2)/2,y:(link.y1+link.y2)/2};
  });

  return {nodes:[...nodes.values()],links,rows:(orphanRow??maxDepth)+1,h:planeH,axisY,w,pad,intent,density,
    needs,droppedEdges:[...dropped].map(edge=>({from:names.get(edge.from),to:names.get(edge.to)})),
    loopCallouts,keyEntries:keyEntries.filter(entry=>nodes.get(entry.name.toLowerCase()).useKey),
    allKeyEntries:keyEntries,spine,orphans:orphanKeys.map(key=>names.get(key))};
}
