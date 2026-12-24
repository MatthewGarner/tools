/* The Map's Swiss field. The plane carries the placement claim; the factual
   margin says what deserves attention. It deliberately does not invent a
   status palette, owners, deadlines, or an operational workflow. */
import {chartColors} from '../assets/accent.js';
import {SANS, SERIF, MONO_FONT, FIG, useFace} from './face.js';
import {esc, editTarget, btnAttrs} from '../assets/svg.js';
import {clipLines} from '../assets/clip-lines.js';
import {effectiveBoundaries, labelAnchors, zoneFor} from './zones.js';
import {svgVerdict} from '../assets/verdict-svg.js';
import {layoutPlaced, measuredLines, sourceItems} from './layout.js';

const n = value => (Math.round(value * 100) / 100).toString();
/* zone names read as names: "test first" becomes "Test first", an authored "Q4 bets" is untouched */
const named = value => { const s = String(value || ''); return s.charAt(0).toUpperCase() + s.slice(1); };
const LABEL = '500 14px ', LINE = 17;
const lines = (value, font, width, measure) => measuredLines(value || '', font, width, measure);
/* a long title wraps inside the plate; past four lines it is cut at a word and ends in an ellipsis */
const titleLines = (value, font, width, measure) => clipLines(lines(value, font, width, measure), 4, font, width, measure).lines;

const palette = chartColors;
function flagSet(ro){ return new Set(ro.flagged.map(flag => flag.item.srcLine)); }
function marker(x, y, bad, C, r = 5){
  return '<rect x="' + n(x-r) + '" y="' + n(y-r) + '" width="' + n(2*r) + '" height="' + n(2*r) +
    '" fill="' + (bad ? C.err : C.ink) + '" transform="rotate(45 ' + n(x) + ' ' + n(y) + ')"/>';
}
function zoneInk(zone, C){ return zone.tone === 'bad' ? C.err : C.muted; }
function cardOpen(item, edit){
  if(!edit) return '<g data-line="' + item.srcLine + '">';
  const firstField = item.fields[0];
  return '<g data-edit="cardmenu" data-line="' + item.srcLine + '"' + btnAttrs('More options: ' + item.label) +
    (firstField ? ' data-field-raw="' + esc(firstField.val) + '" data-key="' + esc(firstField.key) + '"' : '') +
    ' data-menu="">';
}

function directMenuOverlap(records){
  for(let i=0;i<records.length;i++) for(let j=i+1;j<records.length;j++){
    const a=records[i], b=records[j];
    const ax=a.x, ay=a.y+a.h/2-Math.max(44,a.h)/2, aw=a.w+16, ah=Math.max(44,a.h);
    const bx=b.x, by=b.y+b.h/2-Math.max(44,b.h)/2, bw=b.w+16, bh=Math.max(44,b.h);
    if(Math.min(ax+aw,bx+bw)>Math.max(ax,bx) && Math.min(ay+ah,by+bh)>Math.max(ay,by)) return true;
  }
  return false;
}

/* A zone's name sits at the zone's centre, or at the nearest place inside the zone where it covers no point and no grid line. */
function zoneNameAt(resolved, zone, at, labelW, size, px, py, w, h, points){
  const cols=resolved.grid?.cols||0, rows=resolved.grid?.rows||0, stepX=w*.05, stepY=size*1.1;
  const free=(x,y)=>{
    const x0=x-labelW/2-6,x1=x+labelW/2+6,y0=y-size*.8,y1=y+size*.3;
    if(points.some(q=>q.x1>x0&&q.x0<x1&&q.y1>y0&&q.y0<y1)) return false;
    const gx=v=>(v-px(0))/w*100, gy=v=>100-(v-py(100))/h*100;
    for(let col=1;col<cols;col++) if(px(col*100/cols)>x0&&px(col*100/cols)<x1) return false;
    for(let row=1;row<rows;row++) if(py(row*100/rows)>y0&&py(row*100/rows)<y1) return false;
    return [[x0,y0],[x1,y0],[x0,y1],[x1,y1]].every(([a,b])=>gx(a)>0&&gx(a)<100&&gy(b)>0&&gy(b)<100&&zoneFor(resolved,gx(a),gy(b)).id===zone.id);
  };
  const x=px(at[0]), y=py(at[1]), tries=[];
  for(let i=-6;i<=6;i++) for(let j=-6;j<=6;j++) tries.push([i*stepX,j*stepY]);
  tries.sort((a,b)=>Math.hypot(...a)-Math.hypot(...b));
  const spot=tries.find(([dx,dy])=>free(x+dx,y+dy))||[0,0];
  return [x+spot[0],y+spot[1]];
}

function drawPlane(out, model, resolved, C, x, y, w, h, edit, measure){
  const px = value => x + value / 100 * w;
  const py = value => y + (1-value/100) * h;
  out.push('<rect data-plane="1" data-map-field="coordinates" x="' + n(x) + '" y="' + n(y) + '" width="' + n(w) + '" height="' + n(h) + '" fill="' + C.bg + '" stroke="' + C.border + '"/>');
  /* A Map needs its zones legible. The geometry is a hairline, not a coloured
     panel; red belongs solely to the test-first / flagged semantic. */
  for(const {from, to} of effectiveBoundaries(resolved)){
    out.push('<line data-map-boundary="" x1="' + n(px(from[0])) + '" y1="' + n(py(from[1])) +
      '" x2="' + n(px(to[0])) + '" y2="' + n(py(to[1])) + '" stroke="' + C.border + '" stroke-width="1"/>');
  }
  if(resolved.grid){
    for(let col=1; col<resolved.grid.cols; col++) out.push('<line x1="' + n(px(col*100/resolved.grid.cols)) + '" y1="' + y + '" x2="' + n(px(col*100/resolved.grid.cols)) + '" y2="' + n(y+h) + '" stroke="' + C.border + '"/>');
    for(let row=1; row<resolved.grid.rows; row++) out.push('<line x1="' + x + '" y1="' + n(py(row*100/resolved.grid.rows)) + '" x2="' + n(x+w) + '" y2="' + n(py(row*100/resolved.grid.rows)) + '" stroke="' + C.border + '"/>');
  }
  const anchors = labelAnchors(resolved), obstacles = [];
  const points = model.items.filter(item => item.x != null).map(item => ({x0:px(item.x)-10, x1:px(item.x)+10, y0:py(item.y)-10, y1:py(item.y)+10}));
  for(const zone of resolved.zones){
    if(zone.kind === 'unzoned' || zone.anonymous) continue;
    const at = anchors.get(zone.id); if(!at) continue;
    const label = named(zone.name), labelW = measure(label,'400 22px '+SERIF);
    const [zx, zy] = zoneNameAt(resolved, zone, at, labelW, 22, px, py, w, h, points);
    const visible = '<text x="' + n(zx) + '" y="' + n(zy) + '" text-anchor="middle" font-family="' + SERIF + '" font-size="22" font-weight="400" fill="' + zoneInk(zone,C) + '">' + esc(label) + '</text>';
    if(edit && (zone.kind === 'cell' || (zone.kind === 'rule' && zone.srcLine != null))){
      const ref = zone.kind === 'cell' ? 'c:' + zone.col + ',' + zone.row : 'r:' + zone.name;
      out.push(editTarget(visible, {x:zx-22,y:zy-22,w:44,h:44,bg:C.bg}, {kind:'zonename',line:zone.srcLine ?? -1,raw:zone.name,extra:'data-zone="' + esc(ref) + '"',label:'Rename zone: '+zone.name}));
    } else out.push(visible);
    obstacles.push({x:zx-labelW/2,y:zy-18,w:labelW,h:24,fixed:true});
  }
  const ax = resolved.x, ay = resolved.y, cx = x+w/2, cy = y+h/2;
  const atext = ' font-size="14" font-weight="600" fill="' + C.ink + '"';
  const xAxis = '<text x="'+n(cx)+'" y="'+n(y+h+24)+'" text-anchor="middle"'+atext+'>'+esc(ax.label)+'</text>';
  const yAxis = '<text x="'+n(x-28)+'" y="'+n(cy)+'" text-anchor="middle" transform="rotate(-90 '+n(x-28)+' '+n(cy)+')"'+atext+'>'+esc(ay.label)+'</text>';
  out.push(edit ? editTarget(xAxis, {x:cx-22,y:y+h+8,w:44,h:44,bg:C.bg}, {kind:'axis',line:ax.srcLine ?? -1,raw:ax.label,extra:'data-axis="x"',label:'Edit x-axis label: '+ax.label}) : xAxis);
  out.push(edit ? editTarget(yAxis, {x:Math.max(0,x-50),y:cy-22,w:44,h:44,bg:C.bg}, {kind:'axis',line:ay.srcLine ?? -1,raw:ay.label,extra:'data-axis="y"',label:'Edit y-axis label: '+ay.label}) : yAxis);
  if(ax.low){
    out.push('<text x="'+x+'" y="'+n(y+h+24)+'" font-size="14" fill="'+C.muted+'">'+esc(ax.low)+'</text>');
    out.push('<text x="'+n(x+w)+'" y="'+n(y+h+24)+'" text-anchor="end" font-size="14" fill="'+C.muted+'">'+esc(ax.high)+'</text>');
  }
  if(ay.low){
    for(const [label,baseline,step] of [[ay.low,y+h-2,-17],[ay.high,y+11,17]]){
      const words=[];   // an end label breaks after a hyphen or a space before it breaks inside a word
      for(const part of label.split(/(?<=[-\s])/)){
        const joined=(words.at(-1)||'')+part;
        if(words.length&&measure(joined.trim(),'14px '+SANS)<=x-10) words[words.length-1]=joined; else words.push(part);
      }
      words.splice(0,Infinity,...words.flatMap(word=>lines(word.trim(),'14px '+SANS,x-10,measure)));
      if(step<0)words.reverse();
      words.forEach((line,i)=>out.push('<text x="'+n(x-9)+'" y="'+n(baseline+step*i)+'" text-anchor="end" font-size="14" fill="'+C.muted+'">'+esc(line)+'</text>'));
    }
  }
  return {px,py,obstacles};
}

function drawPlaced(out, plan, flags, C, edit, diff){
  const newly = label => !!diff?.newLabels?.has(String(label).toLowerCase().replace(/\s+/g, ' ').trim());
  if(plan.mode === 'keyed') for(const record of plan.records){
    out.push(marker(record.cx,record.cy,flags.has(record.item.srcLine),C));
    if(newly(record.item.label)) out.push('<circle cx="'+n(record.cx)+'" cy="'+n(record.cy)+'" r="10" fill="none" stroke="'+C.ink+'" stroke-width="1"/><text x="'+n(record.cx+11)+'" y="'+n(record.cy-7)+'" font-size="13" fill="'+C.muted+'">New</text>');
    out.push('<text pointer-events="none" x="'+n(record.cx+10)+'" y="'+n(record.cy+4)+'" font-family="'+MONO_FONT+'" font-size="14" font-weight="600" fill="'+C.ink+'">'+record.sourceOrder+'</text>');
    continue;
  }
  if(plan.mode === 'keyed') return;
  /* a halo of the page colour lets a zone's edge pass behind a label without crossing its letters */
  const halo = ' font-size="14" font-weight="500" fill="'+C.ink+'" paint-order="stroke" stroke="'+C.bg+'" stroke-width="5" stroke-linejoin="round"';
  for(const record of plan.records){
    const middle = record.y + record.h/2;
    const hitH = Math.max(44,record.h);
    out.push(cardOpen(record.it,edit).replace('>', ' data-display-id="'+record.id+'" data-geometry="'+[record.cx,record.cy,record.x,record.y,record.w,record.h].map(n).join(',')+'">'));
    if(edit) out.push('<rect data-hit="" x="'+n(record.x)+'" y="'+n(middle-hitH/2)+'" width="'+n(record.w+16)+'" height="'+n(hitH)+'" fill="'+C.card+'" fill-opacity="0"/>');
    out.push(marker(record.cx,record.cy,flags.has(record.it.srcLine),C));
    if(newly(record.it.label)) out.push('<circle cx="'+n(record.cx)+'" cy="'+n(record.cy)+'" r="10" fill="none" stroke="'+C.ink+'" stroke-width="1"/><text x="'+n(record.cx+11)+'" y="'+n(record.cy-7)+'" font-size="13" fill="'+C.muted+'">New</text>');
    const tx=record.x+8, base=record.y+16;
    out.push('<text'+(edit?' data-edit="label" data-line="'+record.it.srcLine+'" data-raw="'+esc(record.it.label)+'"':'')+' x="'+n(tx)+'" y="'+n(base)+'"'+halo+(edit?btnAttrs('Rename: '+record.it.label):'')+'>'+esc(record.lines[0])+'</text>');
    record.lines.slice(1).forEach((line,index)=>out.push('<text pointer-events="none" x="'+n(tx)+'" y="'+n(base+(index+1)*LINE)+'"'+halo+'>'+esc(line)+'</text>'));
    out.push('</g>');
  }
}

function priority(ro){
  return ro.zones.filter(entry=>entry.items.length||entry.advice).slice().sort((a,b)=>Number(b.zone.tone==='bad')-Number(a.zone.tone==='bad')||b.items.length-a.items.length)[0] || null;
}

/* The reading beside the field: what the busiest warning zone asks for, what is missing, what is still to place. */
function drawMargin(out, model, ro, C, x, y, w, measure, edit, plan, diff){
  let cy=y;
  const text=(value,size,fill=C.ink,weight='400')=>out.push('<text x="'+n(x)+'" y="'+n(cy)+'" font-size="'+size+'"'+(weight==='400'?'':' font-weight="'+weight+'"')+' fill="'+fill+'">'+esc(value)+'</text>');
  const prose=(value,fill,max=4)=>{for(const line of lines(value,'400 14px '+SANS,w,measure).slice(0,max)){text(line,14,fill);cy+=19;}};
  const section=value=>{out.push('<line x1="'+n(x)+'" y1="'+n(cy-18)+'" x2="'+n(x+w)+'" y2="'+n(cy-18)+'" stroke="'+C.border+'"/>');cy+=4;text(value,14,C.ink,'600');cy+=22;};
  const action=priority(ro);
  if(action){
    out.push('<text x="'+n(x)+'" y="'+n(cy)+'" font-family="'+SERIF+'" font-size="22" font-weight="400" fill="'+C.ink+'">'+esc(named(action.zone.name)+': '+action.items.length)+'</text>'); cy+=24;
    prose(action.advice||'This zone has no action rule.',C.muted);
    cy+=26;
  }
  /* the same missing thing is said once, above the items that miss it */
  const missing=new Map(); for(const flag of ro.flagged) missing.set(flag.msg,[...(missing.get(flag.msg)||[]),flag.item]);
  for(const [msg,items] of missing){
    out.push('<line x1="'+n(x)+'" y1="'+n(cy-18)+'" x2="'+n(x+w)+'" y2="'+n(cy-18)+'" stroke="'+C.border+'"/>'); cy+=4;
    prose(named(msg),C.err); cy+=5;
    for(const item of items){
      const label=lines(item.label,'400 14px '+SANS,w-20,measure).slice(0,3);
      out.push(marker(x+5,cy-5,true,C,4));
      label.forEach((line,index)=>out.push('<text x="'+n(x+20)+'" y="'+n(cy+index*LINE)+'" font-size="14" fill="'+C.ink+'">'+esc(line)+'</text>'));
      cy+=label.length*LINE+7;
    }
    cy+=20;
  }
  if(plan.mode==='keyed'){
    section('Items by number');
    for(const record of plan.records){
      const item=record.item,label=lines(item.label,LABEL+SANS,w-30,measure),bad=ro.flagged.some(f=>f.item.srcLine===item.srcLine),rowH=Math.max(edit?44:0,label.length*LINE+9);
      out.push(cardOpen(item,edit).replace('>', ' data-display-id="'+record.id+'">'));
      if(edit) out.push('<rect data-hit="" x="'+n(x-4)+'" y="'+n(cy-16)+'" width="'+n(w+4)+'" height="'+rowH+'" fill="'+C.bg+'" fill-opacity="0"/>');
      out.push('<text pointer-events="none" x="'+n(x)+'" y="'+n(cy)+'" font-family="'+MONO_FONT+'" font-size="14" font-weight="600" fill="'+(bad?C.err:C.ink)+'">'+record.sourceOrder+'</text>');
      label.forEach((line,index)=>out.push('<text'+(edit?' data-edit="label" data-line="'+item.srcLine+'" data-raw="'+esc(item.label)+'"':'')+' x="'+n(x+30)+'" y="'+n(cy+index*LINE)+'" font-size="14" font-weight="500" fill="'+C.ink+'"'+(edit?(index?' pointer-events="none"':btnAttrs('Rename: '+item.label)):'')+'>'+esc(line)+'</text>'));
      out.push('</g>'); cy+=rowH;
    }
    cy+=20;
  }
  if(ro.unplaced.length){
    section('Not placed yet: '+ro.unplaced.length);
    for(const item of ro.unplaced){
      const label=lines(item.label,LABEL+SANS,w-20,measure),firstField=item.fields[0],rowH=Math.max(edit?44:24,label.length*LINE+9);
      out.push('<g data-line="'+item.srcLine+'" data-tray="1"'+(edit?' data-edit="cardmenu"'+btnAttrs('More options: '+item.label)+(firstField?' data-field-raw="'+esc(firstField.val)+'" data-key="'+esc(firstField.key)+'"':'')+' data-menu=""':'')+'>');
      if(edit) out.push('<rect data-hit="" x="'+n(x-4)+'" y="'+n(cy-16)+'" width="'+n(w+4)+'" height="'+rowH+'" fill="'+C.bg+'" fill-opacity="0"/>');
      out.push('<rect x="'+n(x+1)+'" y="'+n(cy-9)+'" width="8" height="8" fill="none" stroke="'+C.muted+'" transform="rotate(45 '+n(x+5)+' '+n(cy-5)+')"/>');
      out.push('<text'+(edit?' data-edit="label" data-line="'+item.srcLine+'" data-raw="'+esc(item.label)+'"':'')+' x="'+n(x+20)+'" y="'+n(cy)+'" font-size="14" font-weight="500" fill="'+C.ink+'"'+(edit?btnAttrs('Rename: '+item.label):'')+'>'+esc(label[0])+'</text>');
      label.slice(1).forEach((line,index)=>out.push('<text pointer-events="none" x="'+n(x+20)+'" y="'+n(cy+(index+1)*LINE)+'" font-size="14" font-weight="500" fill="'+C.ink+'">'+esc(line)+'</text>'));
      out.push('</g>'); cy+=rowH;
    }
    cy+=20;
  }
  if(diff){
    prose(diff.sinceLine,C.muted,Infinity); cy+=22;
    if(diff.dropped.length) section('Dropped since '+diff.since);
    for(const dropped of diff.dropped){
      out.push('<text x="'+n(x)+'" y="'+n(cy)+'" font-size="14" fill="'+C.muted+'" text-decoration="line-through">'+esc(dropped)+'</text>');
      cy+=20;
    }
    cy+=7;
  }
  if(edit){
    out.push(editTarget('<text class="quiet-add" x="'+n(x)+'" y="'+n(cy+12)+'" font-size="14" font-weight="500" fill="'+C.muted+'">＋ Add item</text>', {x:x-8,y:cy-12,w:112,h:44,bg:C.bg}, {kind:'additem',line:-1,raw:'',label:'Add item'}));
    cy+=38;
  }
  return cy;
}

/* Title, then the answer. With no answer to introduce, the title leads in ink. */
function header(model,ro,C,{W,p,top,size,small,fallback='',edit,measure}){
  const out=[],shown=ro.verdict,titleSize=shown?small:24,step=titleSize*1.2;let y=top;
  const title=model.title||fallback;
  for(const [index,line] of (title?titleLines(title,'400 '+titleSize+'px '+SERIF,W-p*2,measure):[]).entries()){
    out.push('<text data-title-line="'+(index+1)+'" x="'+p+'" y="'+n(y)+'" font-family="'+SERIF+'" font-size="'+titleSize+'" font-weight="400" fill="'+(shown?C.muted:C.ink)+'">'+esc(line)+'</text>');y+=step;
  }
  const block=svgVerdict({numberFont:String(MONO_FONT)===String(SANS)?SERIF:MONO_FONT,x:p,y:y+4,width:W-p*2,line:shown,fig:ro.verdictFig,ink:C.ink,muted:C.muted,brandText:C.brandText||C.ink,font:SERIF,measure,size,scale:1,edit:edit?{raw:model.verdict??''}:undefined});
  if(shown) out.push(block.svg);
  return {svg:out.join(''),y:y+(shown?4+block.height:0)};
}

/* Phone: the same field, small, with numbered points, then one row for each item in the order it was written. */
function narrow(model,resolved,ro,ctx,C,diff){
  const W=Math.max(300,Math.min(519,Math.round(ctx.width)||390)),p=18,measure=ctx.measure,edit=!!ctx.edit,out=[];
  const head=header(model,ro,C,{W,p,top:30,size:28,small:18,fallback:model.preset||'Assumption map',edit,measure});
  out.push('',head.svg);
  let y=head.y+(ro.verdict?0:6);
  const ends=v=>v.low||v.high?' ('+(v.low||'low')+' to '+(v.high||'high')+')':'';
  for(const line of lines('Up: '+resolved.y.label+ends(resolved.y),'400 14px '+SANS,W-p*2,measure)){ out.push('<text x="'+p+'" y="'+n(y)+'" font-size="14" fill="'+C.muted+'">'+esc(line)+'</text>'); y+=19; }
  const px=p,py=n(y-6),pw=W-p*2,ph=Math.round(pw*.66),X=v=>px+v/100*pw,Y=v=>+py+(1-v/100)*ph;
  out.push('<rect data-plane="1"'+(edit?' data-position-hit=""':'')+' x="'+px+'" y="'+py+'" width="'+pw+'" height="'+ph+'" fill="'+C.bg+'" stroke="'+C.border+'"/>');
  const rule=(x1,y1,x2,y2)=>out.push('<line x1="'+n(x1)+'" y1="'+n(y1)+'" x2="'+n(x2)+'" y2="'+n(y2)+'" stroke="'+C.border+'"/>');
  for(const {from,to} of effectiveBoundaries(resolved)) rule(X(from[0]),Y(from[1]),X(to[0]),Y(to[1]));
  if(resolved.grid){for(let col=1;col<resolved.grid.cols;col++)rule(X(col*100/resolved.grid.cols),+py,X(col*100/resolved.grid.cols),+py+ph);for(let row=1;row<resolved.grid.rows;row++)rule(px,Y(row*100/resolved.grid.rows),px+pw,Y(row*100/resolved.grid.rows));}
  const points=model.items.filter(item=>item.x!=null).map(item=>{const right=item.x<=90;return {x0:X(item.x)-(right?7:26),x1:X(item.x)+(right?26:7),y0:Y(item.y)-8,y1:Y(item.y)+8};});
  const anchors=labelAnchors(resolved),room=pw/Math.max(2,resolved.grid?.cols||2)-12;
  for(const zone of resolved.zones){
    const at=anchors.get(zone.id); if(zone.kind==='unzoned'||zone.anonymous||!at) continue;
    const label=named(zone.name); const labelW=measure(label,'400 16px '+SERIF); if(labelW>room) continue;   // the rows below name every zone
    const [zx,zy]=zoneNameAt(resolved,zone,at,labelW,16,X,Y,pw,ph,points);
    out.push('<text x="'+n(zx)+'" y="'+n(zy)+'" text-anchor="middle" font-family="'+SERIF+'" font-size="16" fill="'+zoneInk(zone,C)+'">'+esc(label)+'</text>');
  }
  const flags=flagSet(ro),records=sourceItems(model,ro);
  const halo=' paint-order="stroke" stroke="'+C.bg+'" stroke-width="4" stroke-linejoin="round"';
  for(const record of records) if(record.item.x!=null) out.push(marker(X(record.item.x),Y(record.item.y),flags.has(record.item.srcLine),C,4));
  for(const record of records) if(record.item.x!=null){
    const right=record.item.x<=90;
    out.push('<text pointer-events="none" x="'+n(X(record.item.x)+(right?9:-9))+'" y="'+n(Y(record.item.y)+5)+'"'+(right?'':' text-anchor="end"')+' font-family="'+MONO_FONT+'" font-size="14" font-weight="600" fill="'+C.ink+'"'+halo+'>'+record.sourceOrder+'</text>');
  }
  y=+py+ph+20;
  for(const line of lines('Across: '+resolved.x.label+ends(resolved.x),'400 14px '+SANS,W-p*2,measure)){ out.push('<text x="'+p+'" y="'+n(y)+'" font-size="14" fill="'+C.muted+'">'+esc(line)+'</text>'); y+=19; }
  y+=5; rule(p,y,W-p,y); y+=26;
  const offset=Math.max(30,Math.ceil(measure(String(records.length),'600 14px '+SANS))+18),labelW=W-p*2-offset-44;   // a label and its rename hit end before the 44 wide menu hit
  for(const record of records){
    const item=record.item,bad=flags.has(item.srcLine),entry=item.x==null?null:ro.zones.find(z=>z.items.some(value=>value.srcLine===item.srcLine)),firstField=item.fields[0];
    const label=lines(item.label,'500 16px '+SANS,labelW,measure);
    const zone=item.x==null?'Not placed yet':entry?named(entry.zone.name):'';
    const facts=lines(bad?(zone?zone+'. ':'')+named(ro.flagged.find(f=>f.item.srcLine===item.srcLine).msg):zone||'No zone','400 14px '+SANS,labelW,measure);
    const rowH=label.length*21+facts.length*19+22;
    out.push('<g data-line="'+item.srcLine+'"'+(item.x==null?' data-tray="1"':'')+(edit?' data-edit="cardmenu"'+btnAttrs('More options: '+item.label)+(firstField?' data-field-raw="'+esc(firstField.val)+'" data-key="'+esc(firstField.key)+'"':'')+' data-menu=""':'')+'>');
    if(edit)out.push('<rect data-hit="" x="'+(W-p-44)+'" y="'+n(y-26)+'" width="44" height="44" fill="'+C.bg+'" fill-opacity="0"/>');
    out.push('<line x1="'+p+'" y1="'+n(y+rowH-26)+'" x2="'+(W-p)+'" y2="'+n(y+rowH-26)+'" stroke="'+C.border+'"/>','<text x="'+p+'" y="'+n(y)+'" font-family="'+MONO_FONT+'" font-size="14" font-weight="600" fill="'+(item.x==null?C.muted:C.ink)+'">'+record.sourceOrder+'</text>');
    if(edit) out.push('<g data-edit="label" data-line="'+item.srcLine+'" data-raw="'+esc(item.label)+'"'+btnAttrs('Rename: '+item.label)+' data-title-hit="">');
    label.forEach((line,index)=>out.push('<text pointer-events="none" x="'+(p+offset)+'" y="'+n(y+index*21)+'" font-size="16" font-weight="500" fill="'+C.ink+'">'+esc(line)+'</text>'));
    if(edit) out.push('<rect data-title-hit="" x="'+(p+offset-6)+'" y="'+n(y-24)+'" width="'+(labelW+4)+'" height="'+Math.max(44,label.length*21+12)+'" fill="'+C.bg+'" fill-opacity="0"/></g>');
    facts.forEach((line,index)=>out.push('<text pointer-events="none" x="'+(p+offset)+'" y="'+n(y+label.length*21+index*19)+'" font-size="14" fill="'+(bad?C.err:C.muted)+'">'+esc(line)+'</text>'));
    if(edit)out.push('<text pointer-events="none" x="'+(W-p)+'" y="'+n(y)+'" text-anchor="end" font-size="18" fill="'+C.muted+'">⋯</text>');
    out.push('</g>');
    y+=rowH;
  }
  if(edit){out.push(editTarget('<text class="quiet-add" x="'+p+'" y="'+n(y+4)+'" font-size="14" font-weight="500" fill="'+C.muted+'">＋ Add item</text>',{x:p-8,y:y-24,w:112,h:44,bg:C.bg},{kind:'additem',line:-1,raw:'',label:'Add item'}));y+=30;}
  const H=Math.ceil(y);
  out[0]='<svg data-map-layout="zone-map-phone" data-narrow="" xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" font-family="'+SANS+'"'+FIG+'><rect width="'+W+'" height="'+H+'" fill="'+C.bg+'"/>';
  out.push('</svg>');return out.join('');
}

export function renderZoneMap(model,resolved,ro,ctx,diff=null){
  ctx = useFace(ctx, model);
  const C=palette(model,ctx); if(ctx.width&&ctx.width<520)return narrow(model,resolved,ro,ctx,C,diff);
  const out=[],measure=ctx.measure,edit=!!ctx.edit,p=30,planeX=92,planeW=808,planeH=540,marginX=936,marginW=268,W=1234;
  const head=header(model,ro,C,{W,p,top:36,size:42,small:20,edit,measure});
  const y=Math.ceil(model.title||ro.verdict?head.y+(ro.verdict?-6:6):28);
  const geom=drawPlane(out,model,resolved,C,planeX,y,planeW,planeH,edit,measure),flags=flagSet(ro),records=sourceItems(model,ro);
  if(diff)for(const ghost of diff.ghosts){const gx=geom.px(ghost.from[0]),gy=geom.py(ghost.from[1]),tx=geom.px(ghost.to[0]),ty=geom.py(ghost.to[1]);out.push('<line x1="'+n(gx)+'" y1="'+n(gy)+'" x2="'+n(tx)+'" y2="'+n(ty)+'" stroke="'+C.muted+'" stroke-width="1" stroke-dasharray="3 4"/><circle cx="'+n(gx)+'" cy="'+n(gy)+'" r="4" fill="none" stroke="'+C.muted+'" stroke-dasharray="2 2"/>');}
  const planArgs={planeX,planeY:y,planeW,planeH,measure,font:LABEL+SANS,lineH:LINE,maxLabelW:200,zoneObstacles:geom.obstacles,interactionHeight:44};
  let plan=layoutPlaced(records,planArgs);
  /* When 44px menus would collide, the factual source index is the only honest
     disambiguation: do not quietly make the editable targets smaller. */
  if(plan.mode==='direct' && directMenuOverlap(plan.records)) plan=layoutPlaced(records,{...planArgs,forceKeyed:true});
  drawPlaced(out,plan,flags,C,edit,diff);
  const marginEnd=drawMargin(out,model,ro,C,marginX,y+18,marginW,measure,edit,plan,diff),end=Math.max(y+planeH+48,marginEnd+12);
  const H=Math.ceil(end),slideScale=ctx.slide?1.35:1,physicalW=Math.round(W*slideScale),physicalH=Math.round(H*slideScale),start=['<svg data-map-layout="zone-map" xmlns="http://www.w3.org/2000/svg" width="'+physicalW+'" height="'+physicalH+'" viewBox="0 0 '+W+' '+H+'" font-family="'+SANS+'"'+FIG+'>','<rect width="'+W+'" height="'+H+'" fill="'+C.bg+'"/>'];
  start.push(head.svg);
  return start.concat(out,['</svg>']).join('');
}
