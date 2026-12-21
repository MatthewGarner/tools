/* Pure geometry and density decisions for Map. Display IDs exist for one
   composition only and never enter the parser model or URL state. */
import {wrapText} from '../assets/svg.js';

export const MAP_DIRECT_CAPACITY = 9;

export function measuredLines(text, font, maxWidth, measure){
  const out = [];
  for(const line of wrapText(String(text || ''), font, maxWidth, measure)){
    if(measure(line, font) <= maxWidth){ out.push(line); continue; }
    let current = '';
    for(const ch of line){
      const next = current + ch;
      if(current && measure(next, font) > maxWidth){ out.push(current); current = ch; }
      else current = next;
    }
    if(current) out.push(current);
  }
  return out.length ? out : [''];
}

export function sourceItems(model, ro){
  const flagged = new Set((ro?.flagged || []).map(f => f.item.srcLine));
  const digits = Math.max(2, String(model.items.length).length);
  return model.items.map((item, index) => ({
    id: 'M' + String(index + 1).padStart(digits, '0'),
    sourceOrder: index + 1,
    item,
    flagged: flagged.has(item.srcLine),
  }));
}

export function nudge(boxes, x0, y0, x1, y1, iters = 64){
  const b = boxes.map(o => ({...o}));
  for(let it = 0; it < iters; it++){
    let moved = false;
    for(let i = 0; i < b.length; i++) for(let j = i + 1; j < b.length; j++){
      const a = b[i], c = b[j];
      if(a.fixed && c.fixed) continue;
      const ox = Math.min(a.x + a.w, c.x + c.w) - Math.max(a.x, c.x);
      const oy = Math.min(a.y + a.h, c.y + c.h) - Math.max(a.y, c.y);
      if(ox <= 0 || oy <= 0) continue;
      moved = true;
      const aShare = a.fixed ? 0 : (c.fixed ? 1 : 0.5);
      if(oy <= ox){
        const total = oy + 2, dir = a.y <= c.y ? -1 : 1;
        a.y += dir * total * aShare; c.y -= dir * total * (1 - aShare);
      } else {
        const total = ox + 2, dir = a.x <= c.x ? -1 : 1;
        a.x += dir * total * aShare; c.x -= dir * total * (1 - aShare);
      }
    }
    for(const o of b){
      if(o.fixed) continue;
      o.x = Math.min(Math.max(o.x, x0), x1 - o.w);
      o.y = Math.min(Math.max(o.y, y0), y1 - o.h);
    }
    if(!moved) break;
  }
  return b;
}

export function layoutPlaced(records, {planeX, planeY, planeW, planeH, scale = 1,
  measure, font, maxLabelW = 190, zoneObstacles = [], forceKeyed = false, interactionHeight = 0}){
  const placed = records.filter(record => record.item.x != null);
  const prepared = placed.map(record => ({...record,
    lines: measuredLines(record.item.label, font, maxLabelW * scale, measure)}));
  const keyed = forceKeyed || prepared.length > MAP_DIRECT_CAPACITY || prepared.some(record => record.lines.length > 2);
  const px = x => planeX + x / 100 * planeW;
  const py = y => planeY + (1 - y / 100) * planeH;
  if(keyed) return {mode: 'keyed', records: prepared.map(record => ({...record, it: record.item,
    cx: px(record.item.x), cy: py(record.item.y)}))};

  const boxes = prepared.map(record => {
    const w = Math.max(...record.lines.map(line => measure(line, font))) + 16 * scale;
    const h = record.lines.length * 13 * scale + 7 * scale;
    const cx = px(record.item.x), cy = py(record.item.y);
    let x = cx + 7 * scale;
    /* the nudge clamps the label with its 16px menu inside the plane; a label that only fits without the menu would slide onto its marker */
    if(x + w > planeX + planeW - (interactionHeight ? 18 * scale : 4)) x = cx - 7 * scale - w;
    return {...record, it: record.item, w, h, x, y: cy - h / 2, cx, cy};
  });
  const nudged = nudge([...boxes.map(({x, y, w, h}) => {
    const targetH = Math.max(h, interactionHeight * scale);
    return {x, y:y+h/2-targetH/2, w:w+(interactionHeight ? 16*scale : 0), h:targetH};
  }), ...zoneObstacles],
    planeX + 2, planeY + 2, planeX + planeW - 2, planeY + planeH - 2);
  boxes.forEach((box, i) => {
    box.x = nudged[i].x;
    box.y = nudged[i].y + nudged[i].h / 2 - box.h / 2;
  });
  return {mode: 'direct', records: boxes};
}

export const overlaps=(a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;

// Combine keys, never coordinates. Bound the entire group so a chain of
// neighbours cannot turn into a single label spanning the field.
function keyGroups(points,reach){
 const groups=[];
 for(const r of points){
  const {cx,cy}=r;
  let group=groups.find(g=>cx>=g.right-reach&&cx<=g.left+reach&&cy>=g.bottom-reach&&cy<=g.top+reach);
  if(!group){
   group={left:cx,right:cx,top:cy,bottom:cy,items:[]};
   groups.push(group);
  }
  group.items.push(r);
  group.left=Math.min(group.left,cx);group.right=Math.max(group.right,cx);
  group.top=Math.min(group.top,cy);group.bottom=Math.max(group.bottom,cy);
 }
 return groups.sort((a,b)=>b.items.length-a.items.length);
}

export const pinBoxes=points=>points.map(({cx,cy})=>({x:cx-9,y:cy-9,w:18,h:18}));

// Points are in source order. A label belongs to the first ID in a group.
// Coordinates are the text baseline, ready to use in both SVG surfaces.
export function placeMapKeys(points,{w,h,measure,font,obstacles=[],x:p=0,y:top=0}){
 const occupied=[...pinBoxes(points),...obstacles],labels=new Map(),near=new Map();
 for(const g of keyGroups(points,Math.min(44,w*.09))){
  const first=g.items[0],last=g.items.at(-1),extra=g.items.length-1;
  const consecutive=last.sourceOrder-first.sourceOrder===extra;
  const key=first.id+(!extra?'':consecutive?'–'+last.id:' +'+extra);
  const tw=measure(key,font)+6;
  const x=Math.max(p+2,Math.min((g.left+g.right-tw)/2,p+w-tw-2));
  // The 18 px label box already includes breathing room around the ink.
  // Keep the last band available beside a corner pin on a short phone field.
  const y=Math.max(top,Math.min((g.top+g.bottom)/2-9,top+h-18));
  const candidates=[[g.right+12,y],[g.left-tw-12,y],[x,g.bottom+12],[x,g.top-30]]
   .map(([x,y])=>({x,y,w:tw,h:18})).filter(b=>b.x>=p&&b.x+tw<=p+w&&b.y>=top&&b.y+18<=top+h&&!occupied.some(a=>overlaps(a,b)));
  // An ID between two diamonds can read as belonging to the wrong one.
  const box=candidates.find(b=>!points.some(r=>r.cx>b.x-18&&r.cx<b.x+tw+18&&r.cy>b.y-18&&r.cy<b.y+36&&!g.items.includes(r)))||candidates[0];
  if(!box)continue;
  occupied.push(box);labels.set(first.id,{x:box.x+3,y:box.y+13,key});
  if(!consecutive)for(const {id,cx,cy} of g.items.slice(1))near.set(id,(cx===first.cx&&cy===first.cy?'with ':'near ')+first.id);
 }
 return {labels,near,occupied};
}

// A shared key names neighbours, never a merged position. Keep the
// individual coordinates and any comparison flag in the source index.
export function indexDetail({item,id},keys,added){
 if(!keys)return '';
 return [added?'NEW':'',item.x==null?'Unplaced':'@ '+item.x+', '+item.y,keys.near.get(id)].filter(Boolean).join(' · ');
}
