/* Density-aware Tree renderer. Geometry comes entirely from layoutTree(); edit
   affordances are overlays and therefore cannot change live/native bounds. */
import {chartColors} from '../assets/accent.js';
import {fmtBig as fmt} from '../assets/big-number.js';
import {esc, btnAttrs, wrapText} from '../assets/svg.js';
import {svgVerdict} from '../assets/verdict-svg.js';
import {layoutTree, TREE_GEOM, clipLines} from './layout.js';
import {SANS, SERIF, MONO_FONT, FIG, useFace} from './face.js';
import {decisionComparisonProjection, pairCertain, unvalued} from './comparison.js';
import {evalDet, probabilityMean, HEAD_TO_HEAD_ALL} from './engine.js';
import {amountIn, spanIn, flipCopy, flipProbability, seamCopy, sharePct, sharedStep} from './format.js';

export const NARROW = 520;
const T = {pad:32, bottom:24};
const e = s => esc(String(s));
const n2 = n => Math.round(n * 100) / 100;

function clippedLines(text, font, width, measure, maxLines){
  return clipLines(wrapText(text, font, width, measure), maxLines, font, width, measure);
}

function intent(ctx){
  if(ctx.intent) return ctx.intent;
  if(ctx.width && ctx.width < NARROW) return 'live-narrow';
  return ctx.slide ? 'presentation' : (ctx.edit ? 'live-wide' : 'native');
}
function values(model){
  const money = amountIn(model.currency, fmt), span = spanIn(model.currency, fmt);
  return {
    money,
    pair: (a, b) => span(...sharedStep(a, b), ' … '),
    value: node => node.noValue ? 'no value' : (!node.value ? '' : node.value.lo === node.value.hi ? money(node.value.lo) : span(node.value.lo, node.value.hi, ' … ')),
    range: v => !v ? '' : v.lo === v.hi ? money(v.lo) : span(v.lo, v.hi, ' … '),
    prob: p => p == null ? '' : p === 'rest' ? 'rest' : p.lo === p.hi ? 'p=' + Number(p.lo.toPrecision(3)) : 'p=' + Number(p.lo.toPrecision(3)) + '–' + Number(p.hi.toPrecision(3)),
  };
}
function topLines(root){
  const out = new Map();
  root.children.forEach(option => (function walk(node){ out.set(node, option.srcLine); node.children.forEach(walk); })(option));
  return out;
}
function status(node, root, policy, results, neutral){
  if(node === root) return root.kind === 'chance' ? 'CHANCE' : 'DECISION';
  if(node.p !== null && node.p !== undefined){
    const effective = results.effectiveProbability?.get(node);
    const authoredZero = node.p !== 'rest' && node.p.lo === 0 && node.p.hi === 0;
    if(effective === 0 || (effective === undefined && authoredZero)) return 'EXCLUDED · ZERO PROBABILITY';
    return 'POSSIBLE OUTCOME';
  }
  if(policy.has(node)) return node.kind === 'leaf' ? 'CHOSEN OUTCOME' : 'ON POLICY';
  return node.kind === 'leaf' ? 'OUTCOME' : neutral ? 'OPTION' : 'ALTERNATIVE';
}
function field(kind, node, raw, text, label, edit, hot = false){
  return '<tspan' + (edit ? ' data-edit="' + kind + '" data-line="' + node.srcLine + '" data-raw="' + e(raw || '') + '"' +
    btnAttrs(label) + (hot ? ' data-hot=""' : '') : '') + '>' + e(text) + '</tspan>';
}
function menu(node, x, y, C, root){
  const kind = node === root ? 'cardmenu-root-' + (node.implicit ? 'decision' : node.kind) : 'cardmenu-' + node.kind;
  const pRaw = node.pRaw || (node.p === 'rest' ? 'rest' : '');
  return '<g data-edit="' + kind + '" data-line="' + (node.implicit ? -1 : node.srcLine) + '" data-raw=""' +
    ' data-label-raw="' + e(node.label || '') + '" data-value-raw="' + e(node.valueRaw || '') +
    '" data-prob-raw="' + e(pRaw) + '" data-menu=""' +
    btnAttrs('More options: ' + (node.label || 'node')) + '><text x="' + x + '" y="' + (y + 4) +
    '" text-anchor="middle" font-size="13" font-weight="700" fill="' + C.muted + '">⋯</text>' +
    '<rect data-hit="" x="' + (x - 22) + '" y="' + (y - 22) + '" width="44" height="44" fill="' + C.bg + '" fill-opacity="0" pointer-events="all"/></g>';
}
function marker(node, x, y, C, active){
  const c = active ? C.accent : C.muted;
  if(node.kind === 'decision') return '<rect x="' + (x - 7) + '" y="' + (y - 7) + '" width="14" height="14" rx="2" fill="' + C.card + '" stroke="' + c + '" stroke-width="1.5"/>';
  if(node.kind === 'chance') return '<circle cx="' + x + '" cy="' + y + '" r="7" fill="' + C.card + '" stroke="' + c + '" stroke-width="1.5"/>';
  return '<line x1="' + x + '" y1="' + (y - 7) + '" x2="' + x + '" y2="' + (y + 7) + '" stroke="' + c + '" stroke-width="1.5"/>';
}

function head(model, results, ctx, C, W, verdictParts, presentation = false){
  const pad = presentation ? 72 : W < NARROW && intent(ctx) === 'live-narrow' ? TREE_GEOM.narrowPad : T.pad, vp = verdictParts(model, results);
  /* with no verdict to introduce, the title is the lead line and keeps the ink */
  const titleSize = presentation ? 34 : vp.line ? 20 : 22;
  const date = ctx.today || new Date().toISOString().slice(0, 10), dateSize = presentation ? 18 : 12;
  /* the title keeps clear of the date: the date's own width and a gap, never more than the old fixed 150 */
  const titleFont = '400 ' + titleSize + 'px ' + SERIF, titleW = W - pad * 2 - Math.min(150, Math.ceil(ctx.measure(date, dateSize + 'px ' + MONO_FONT)) + 24);
  /* a long title wraps and pushes down what is below it; only past four lines is it cut, at a word, with its full text in the SVG title */
  const lines = model.title ? clipLines(wrapText(model.title, titleFont, titleW, ctx.measure), 4, titleFont, titleW, ctx.measure).lines : [];
  const out = [];
  /* the phone gutter is narrower than a line of title is tall */
  const top = lines.length ? Math.max(pad, titleSize + 8) : pad;
  let y = top;
  lines.forEach(line => { out.push('<text x="' + pad + '" y="' + y + '" font-family="' + SERIF + '" font-size="' + titleSize + '" font-weight="400" fill="' + (vp.line ? C.muted : C.ink) + '">' + e(line) + '</text>'); y += titleSize * 1.18; });
  if(!lines.length) y = presentation ? 54 : 20;
  out.push('<text font-family="' + MONO_FONT + '" x="' + (W - pad) + '" y="' + top + '" text-anchor="end" font-size="' + dateSize + '" fill="' + C.muted + '">' + date + '</text>');
  const vy = y + (presentation ? 6 : 4);
  if(!vp.line) return {svg:out.join(''), h:vy + 10};
  const block = svgVerdict({x:pad, y:vy, width:W-pad*2, line:vp.line, fig:vp.fig, ink:C.ink, muted:C.muted,
    brandText:C.brandText || C.ink, font:String(SERIF), measure:ctx.measure, size:36,
    scale:presentation ? 1.3 : 1, edit:ctx.edit ? {raw:model.verdict ?? ''} : undefined});
  const authored = model.verdict != null && String(model.verdict).trim() !== '';
  const rec = results.policy.get(model.root), st = results.stats.get(model.root), v = values(model);
  let ev = '', evHeight=0;
  if(!authored && !ctx.neutral && rec && st && model.root.kind === 'decision'){
    const [lo10, hi90] = sharedStep(st.p10, st.p90);
    let msg = 'P10 ' + v.money(lo10) + ' · P90 ' + v.money(hi90);
    const recMean = results.stats.get(rec)?.mean;
    const rival = model.root.children.filter(x => x !== rec && results.stats.has(x)).reduce((best, option) => {
      if(!best) return option;
      return Math.abs(results.stats.get(option).mean - recMean) <
        Math.abs(results.stats.get(best).mean - recMean) ? option : best;
    }, null);
    const h = rival && (results.headToHead || []).find(x =>
      (x.aNode === rec && x.bNode === rival) || (x.aNode === rival && x.bNode === rec) ||
      (!x.aNode && ((x.a === rec.label && x.b === rival.label) || (x.a === rival.label && x.b === rec.label))));
    if(h){
      const recIsA = h.aNode ? h.aNode === rec : h.a === rec.label;
      const share = recIsA ? h.aShare : 1-h.aShare;
      msg += ' · ' + (model.min ? 'lower' : 'higher') + ' expected value than ' + rival.label + ' in ' + sharePct(share, pairCertain(results, rec, rival)) + ' of runs';
    }
    if(model.root.children.length > HEAD_TO_HEAD_ALL) msg += ' · Head-to-head shows the recommended option only.';
    const size=presentation ? 18 : 13, lineHeight=presentation ? 24 : 18;
    const lines=wrapText(msg+' · This compares model assumptions. It does not give the probability of success.',size+'px '+SANS,presentation?W-pad*2:Math.min(W-pad*2,720),ctx.measure || ((text)=>text.length*size*.55));
    ev=lines.map((line,i)=>'<text x="'+pad+'" y="'+(vy+block.height+(presentation?3:-7)+i*lineHeight)+'" font-size="'+size+'" fill="'+C.muted+'">'+e(line)+'</text>').join('');
    evHeight=lines.length*lineHeight+(presentation?10:12);
  }
  out.push((ctx.edit ? '<g data-verdict="">' : '') + block.svg + ev + (ctx.edit ? '</g>' : ''));
  return {svg:out.join(''), h:vy + block.height + (ev ? evHeight : 18)};
}

/* +1 when the expected value lies above the top of its own P10-P90 range (a wide authored range), -1 below the bottom, else 0 */
function evSide(st){
  const eps=1e-9*Math.max(1,Math.abs(st.mean),Math.abs(st.p90),Math.abs(st.p10));
  return st.mean>st.p90+eps?1:st.mean<st.p10-eps?-1:0;
}
/* a leaf still waiting for its value has nothing to expect */
const evOf=(results,node)=>node.noValue&&!node.children.length?undefined:results.stats.get(node);
const evRowsFor=results=>node=>{ const st=evOf(results,node); return st?2+(evSide(st)?1:0):1; };

/* How often each branch is walked: chances multiply along the path, a choice passes the whole flow to every option. The branch is
   drawn that thick, so the likely story is the widest line on the page. */
const FLOW = {most: 14, least: 1.5};
function reach(root){
  const out=new Map([[root,1]]);
  (function walk(node){
    const flow=out.get(node), chance=node.kind==='chance', known=chance?node.children.filter(c=>c.p&&c.p!=='rest'):[];
    const sum=known.reduce((n,c)=>n+probabilityMean(c.p),0), rest=node.children.some(c=>c.p==='rest');
    for(const c of node.children){
      const share=!chance?1:c.p==='rest'?Math.max(0,1-sum):c.p&&sum>0?probabilityMean(c.p)/(rest?Math.max(1,sum):sum):0;
      out.set(c,flow*share); walk(c);
    }
  })(root);
  return out;
}
/* Where each branch leaves its card. A chance splits its flow, so its branches lie side by side and add up to the line that came in;
   the options of a choice all leave from the middle. */
const thick=flow=>Math.max(FLOW.least,FLOW.most*flow);
function departures(edges,flow){
  const out=new Map(), by=new Map();
  for(const k of edges) by.set(k.from,[...(by.get(k.from)||[]),k]);
  for(const [from,list] of by){
    if(from.node.kind!=='chance'){ for(const k of list) out.set(k,0); continue; }
    let y=-list.reduce((n,k)=>n+thick(flow.get(k.to.node)),0)/2;
    for(const k of [...list].sort((a,b)=>a.to.y-b.to.y)){ const t=thick(flow.get(k.to.node)); out.set(k,y+t/2); y+=t; }
  }
  return out;
}
const keyLines=(layout,at,measure,w)=>{
  const says=[layout.branch?.edges.some(k=>k.from.node.kind==='chance')?'A thicker branch is more likely.':'',
    at?'On each card, the dot is the expected value and the bar runs from P10 to P90, all on one scale.':''].filter(Boolean).join(' ');
  return says?wrapText(says,'12px '+SANS,w,measure):[];
};
/* One scale for every value on the tree, so two cards can be compared by eye. It always holds zero. */
function valueScale(items,results){
  const all=items.map(i=>evOf(results,i.node)).filter(Boolean);
  const lo=Math.min(0,...all.map(s=>Math.min(s.p10,s.mean))), hi=Math.max(0,...all.map(s=>Math.max(s.p90,s.mean)));
  return hi>lo?x=>(x-lo)/(hi-lo):null;
}
function strip(st,at,x,y,w,C,active){
  const X=value=>n2(x+at(value)*w), c=active?C.accent:C.muted;
  return '<g data-value-strip="" aria-hidden="true"><line x1="'+x+'" y1="'+y+'" x2="'+n2(x+w)+'" y2="'+y+'" stroke="'+C.border+'"/>'+
    '<line x1="'+X(0)+'" y1="'+(y-5)+'" x2="'+X(0)+'" y2="'+(y+5)+'" stroke="'+C.muted+'"/>'+
    (st.p90>st.p10?'<line x1="'+X(st.p10)+'" y1="'+y+'" x2="'+X(st.p90)+'" y2="'+y+'" stroke="'+c+'" stroke-opacity=".45" stroke-width="6"/>':'')+
    '<circle cx="'+X(st.mean)+'" cy="'+y+'" r="4" fill="'+c+'"/></g>';
}

function card(item, model, results, ctx, C, layout, v, tops, at){
  const node=item.node, x=item.x, y=item.y, active=layout.policy.has(node), hot=ctx.hot || new Set();
  const out=['<g data-tree-node="'+node.srcLine+'" data-policy-state="'+(active?'recommended':ctx.neutral?'neutral':'alternative')+'"'+(ctx.edit&&tops.has(node)?' data-opt="'+tops.get(node)+'"':'')+'>'];
  if(item.clipped) out.push('<title>'+e(node.label)+'</title>');
  out.push('<rect x="'+x+'" y="'+y+'" width="'+item.w+'" height="'+item.h+'" fill="'+C.bg+'" stroke="'+C.border+'"/>');
  out.push('<line x1="'+x+'" y1="'+y+'" x2="'+x+'" y2="'+(y+item.h)+'" stroke="'+(active?C.accent:C.border)+'" stroke-width="3"/>');
  out.push(marker(node,x,y+21,C,active));
  /* one baseline per row, on the steps layout.js cardFor adds up: the name, what was typed in, then what it comes to */
  const G=TREE_GEOM, tx=x+16;
  let ty=y+G.labelTop-G.labelLeading;
  item.lines.forEach((line,i)=>{ ty+=G.labelLeading; out.push('<text x="'+tx+'" y="'+ty+'" font-size="'+G.labelSize+'" font-weight="650" fill="'+C.ink+'">'+field('label',node,node.label,line,'Edit label: '+node.label,ctx.edit&&!node.implicit&&i===0)+'</text>'); });
  const input=(kind,raw,text,label,hot)=>{
    ty+=G.detailLeading;
    out.push('<text font-family="' + MONO_FONT + '" x="'+tx+'" y="'+ty+'" font-size="12" fill="'+C.muted+'">'+field(kind,node,raw,text,label+node.label,ctx.edit,hot)+'</text>');
    if(hot) out.push('<line x1="'+tx+'" y1="'+(ty+3.5)+'" x2="'+n2(tx+ctx.measure(text,'12px '+MONO_FONT))+'" y2="'+(ty+3.5)+'" stroke="'+C.accent+'" stroke-dasharray="1.5,2"/>');
  };
  if(node.p!=null) input('prob',node.pRaw||(node.p==='rest'?'rest':''),v.prob(node.p),'Edit probability: ',ctx.edit&&hot.has('prob:'+node.srcLine));
  if(node.value) input('value',node.valueRaw||'',v.value(node),'Edit payoff: ',ctx.edit&&!node.noValue&&hot.has('value:'+node.srcLine));
  const st=evOf(results,node);
  if(st){
    ty+=G.evGap;
    /* the value first, then as much of its label as the card has room for: a goal in minutes or people is a long figure */
    const mean=v.money(st.mean), room=item.w-16-G.cardPad, wide=(size,label)=>ctx.measure(mean,'650 '+size+'px '+MONO_FONT)+ctx.measure(label,'12px '+SANS)<=room;
    const labels=active?[' expected','']:[' expected · alternative',' · alternative',''];
    const size=wide(16,labels.at(-2))?16:13, says=labels.find(label=>wide(size,label))??'';
    out.push('<text font-family="' + MONO_FONT + '" x="'+tx+'" y="'+ty+'" font-size="'+size+'" font-weight="650" fill="'+(active?C.ink:C.muted)+'"'+(ctx.edit?' data-mc=""':'')+'>'+e(mean)+(says?'<tspan font-family="'+SANS+'" font-size="12" font-weight="400" fill="'+C.muted+'">'+says+'</tspan>':'')+'</text>');
    ty+=G.detailLeading;
    out.push('<text font-family="' + MONO_FONT + '" x="'+tx+'" y="'+ty+'" font-size="12" fill="'+C.muted+'">'+e(v.pair(st.p10,st.p90))+'</text>');
    if(at) out.push(strip(st,at,tx,y+item.h-G.cardPad-4,item.w-16-G.cardPad-(ctx.edit?28:0),C,active));
    const side=evSide(st);
    if(side){
      ty+=G.detailLeading;
      const a=tx, b=tx+8, m=tx+4, tri=side>0?a+','+(ty-1)+' '+b+','+(ty-1)+' '+m+','+(ty-8):a+','+(ty-8)+' '+b+','+(ty-8)+' '+m+','+(ty-1);
      out.push('<polygon points="'+tri+'" fill="'+C.err+'"/><text x="'+(tx+13)+'" y="'+ty+'" font-size="12" font-weight="650" fill="'+C.err+'">'+(side>0?'above its own range':'below its own range')+'</text>');
    }
  }
  if(ctx.edit) out.push(menu(node,x+item.w-18,y+item.h-18,C,model.root));
  out.push('</g>'); return out.join('');
}

/* The flip list is computed at the average of every range (evalDet). When that story and the simulated
   policy name different options, the list is labelled as the call at average values and — wherever the page's
   own #seam line is not already beside it (ctx.edit) — carries the sentence that says so, so every
   export says what the page says (TR-5). */
function seamLine(model,results){
  if(!model.root||model.root.kind!=='decision') return '';
  const det=evalDet(model).rec,mc=results.policy.get(model.root);
  return seamCopy(det&&det.label,mc&&mc.label);
}
function flips(results,v,C,x,y,w,measure,seam='',showSeam=true){
  /* a flip that is not a possible probability (above 1, below 0) is not printed */
  const rows=(results.flips||[]).map(f=>f.kind==='prob'?flipCopy(f):f.label+': the recommendation changes inside its '+v.range({lo:f.lo,hi:f.hi})+' range').filter(Boolean);
  if(!rows.length) return {svg:'',h:0};
  const out=['<text x="'+x+'" y="'+y+'" font-size="13" font-weight="650" fill="'+C.muted+'">'+(seam?'Flip points at average values':'Flip points')+'</text>']; let cy=y+24;
  if(seam&&showSeam){ wrapText(seam,'12px '+SANS,w,measure).forEach(line=>{out.push('<text x="'+x+'" y="'+cy+'" font-size="12" font-style="italic" fill="'+C.muted+'">'+e(line)+'</text>');cy+=18;}); cy+=4; }
  rows.forEach(msg=>{ wrapText('– '+msg,'12px '+SANS,w,measure).forEach(line=>{out.push('<text x="'+x+'" y="'+cy+'" font-size="12" fill="'+C.muted+'">'+e(line)+'</text>');cy+=18;}); });
  return {svg:out.join(''),h:cy-y};
}

function register(layout,model,results,ctx,C,v,x,y){
  const W=layout.width,pX=x+W*.48,valX=x+W*.60,evX=x+W*.75,statusX=x+W-18;
  const out=['<g data-options-register=""><line x1="'+x+'" y1="'+y+'" x2="'+(x+W)+'" y2="'+y+'" stroke="'+C.border+'"/>','<text x="'+x+'" y="'+(y+22)+'" font-size="12" font-weight="650" letter-spacing="1.5" fill="'+C.muted+'">OPTIONS REGISTER · FULL MODEL</text>','<text x="'+pX+'" y="'+(y+22)+'" font-size="12" fill="'+C.muted+'">PROBABILITY</text><text x="'+valX+'" y="'+(y+22)+'" font-size="12" fill="'+C.muted+'">PAYOFF</text>'+(ctx.neutral?'':'<text x="'+evX+'" y="'+(y+22)+'" font-size="12" fill="'+C.muted+'">EXPECTED VALUE</text>')+'<text x="'+statusX+'" y="'+(y+22)+'" text-anchor="end" font-size="12" fill="'+C.muted+'">'+(ctx.neutral?'STATUS':'POLICY STATUS')+'</text>'];
  layout.rows.forEach(row=>{ const ry=y+row.y, mirror=layout.branch.items.some(i=>i.node===row.node), editable=ctx.edit&&!mirror&&!row.node.implicit; out.push('<g data-register-row="'+row.node.srcLine+'"'+(mirror?' data-mirror=""':'')+'><line x1="'+x+'" y1="'+(ry+row.h)+'" x2="'+(x+W)+'" y2="'+(ry+row.h)+'" stroke="'+C.border+'"/><text font-family="' + MONO_FONT + '" x="'+x+'" y="'+(ry+18)+'" font-size="12" font-weight="700" fill="'+C.accent+'">'+row.id+'</text>'); let py=ry+18; row.pathLines.forEach((line,i)=>{out.push('<text x="'+(x+36)+'" y="'+py+'" font-size="12" fill="'+C.ink+'">'+field('label',row.node,row.node.label,line,'Edit label: '+row.node.label,editable&&i===row.pathLines.length-1)+'</text>');py+=15;}); const mid=ry+row.h/2+4; if(row.node.p!=null) out.push('<text font-family="' + MONO_FONT + '" x="'+pX+'" y="'+mid+'" font-size="12" fill="'+C.ink+'">'+field('prob',row.node,row.node.pRaw||(row.node.p==='rest'?'rest':''),v.prob(row.node.p),'Edit probability: '+row.node.label,editable)+'</text>'); if(row.node.value) out.push('<text font-family="' + MONO_FONT + '" x="'+valX+'" y="'+mid+'" font-size="12" fill="'+(row.node.noValue?C.muted:C.ink)+'">'+field('value',row.node,row.node.valueRaw||'',v.value(row.node),'Edit payoff: '+row.node.label,editable)+'</text>'); const st=results.stats.get(row.node); if(st) out.push('<text font-family="' + MONO_FONT + '" x="'+evX+'" y="'+mid+'" font-size="12" font-weight="650" fill="'+C.ink+'">'+e(v.money(st.mean))+'</text>'); out.push('<text x="'+statusX+'" y="'+mid+'" text-anchor="end" font-size="12" font-weight="650" fill="'+(layout.policy.has(row.node)?C.accent:C.muted)+'">'+status(row.node,model.root,layout.policy,results,ctx.neutral)+'</text>'); if(editable) out.push(menu(row.node,x+W-140,mid-4,C,model.root)); out.push('</g>'); }); out.push('</g>'); return out.join('');
}

/* The root's marker is centred on the card's left edge, so it reaches 12px left of the cards. The right margin is made equal to
   the ink that sticks out on the left: both sides of the picture are the same distance from the paper's edge. */
function leftInkMargin(model){ return T.pad-(model.root&&model.root.kind!=='leaf'?7.75:0.75); }

function wide(model,results,ctx,C,layout,verdictParts){
  const v=values(model), W=Math.ceil(Math.max(480,layout.width+T.pad+leftInkMargin(model)+0.5)), h=head(model,results,ctx,C,W,verdictParts), ox=T.pad,oy=h.h+(layout.mode==='continuation'?48:0), at=ctx.neutral?null:valueScale(layout.branch.items,results),keyed=keyLines(layout,at,ctx.measure,W-T.pad*2),treeBottom=oy+layout.height,bottom=treeBottom+(keyed.length?14+keyed.length*17:0), seam=seamLine(model,results),f=flips(results,v,C,T.pad,bottom+34,W-T.pad*2,ctx.measure,seam,!ctx.edit), inkBottom=f.h?bottom+34+f.h-15:bottom,H=Math.ceil(inkBottom+T.bottom);   // the last ink, then the house margin: no band of empty paper
  const out=['<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" font-family="'+SANS+'"'+FIG+'>'+(model.title?'<title>'+e(model.title)+'</title>':'')+'<rect width="'+W+'" height="'+H+'" fill="'+C.bg+'"/>',h.svg],tops=topLines(model.root),flow=reach(model.root),leaves=departures(layout.branch.edges,flow);
  /* the path to take lies over the ones not taken */
  const onPath=k=>layout.policy.has(k.from.node)&&layout.policy.has(k.to.node);
  [...layout.branch.edges].sort((a,b)=>onPath(a)-onPath(b)).forEach(k=>{const x1=ox+k.from.x+k.from.w,y1=oy+k.from.y+k.from.h/2+leaves.get(k),x2=ox+k.to.x,y2=oy+k.to.y+k.to.h/2,b=Math.min(42,(x2-x1)*.42),active=onPath(k);out.push('<path data-tree-edge="" d="M '+n2(x1)+' '+n2(y1)+' C '+n2(x1+b)+' '+n2(y1)+', '+n2(x2-b)+' '+n2(y2)+', '+n2(x2)+' '+n2(y2)+'" fill="none" stroke="'+(active?C.accent:C.border)+'" stroke-width="'+n2(thick(flow.get(k.to.node)))+'"/>');});
  layout.branch.items.forEach(i=>out.push(card({...i,x:ox+i.x,y:oy+i.y},model,results,ctx,C,layout,v,tops,at)));
  if(layout.mode==='continuation') out.push(register(layout,model,results,ctx,C,v,T.pad,oy+layout.branch.height+TREE_GEOM.registerGap));
  keyed.forEach((line,i)=>out.push('<text x="'+T.pad+'" y="'+(treeBottom+28+i*17)+'" font-size="12" fill="'+C.muted+'">'+e(line)+'</text>'));
  out.push(f.svg,'</svg>'); return out.join('');
}

function narrow(model,results,ctx,C,layout,verdictParts){
  const v=values(model),W=Math.ceil(layout.width),h=head(model,results,ctx,C,W,verdictParts),x0=TREE_GEOM.narrowPad,start=h.h+4,seam=seamLine(model,results),at=ctx.neutral?null:valueScale(layout.rows,results),keyed=keyLines(layout,at,ctx.measure,W-x0*2),
    /* one scale down the whole list: every strip starts and ends at the same place, clear of the deepest indent and the longest value */
    figure=node=>{const st=evOf(results,node);return st?ctx.measure(v.money(st.mean),'650 16px '+MONO_FONT)+ctx.measure(' expected','12px '+SANS):0;},
    stripX=x0+Math.max(0,...layout.rows.map(r=>r.x))+14,stripW=x0+layout.width-x0*2-14-Math.max(0,...layout.rows.map(r=>figure(r.node)))-18-stripX,
    listEnd=start+layout.height+(keyed.length?12+keyed.length*17:0),f=flips(results,v,C,x0,listEnd+32,W-x0*2,ctx.measure,seam,!ctx.edit),H=Math.ceil(listEnd+(f.h?54+f.h:26)+T.bottom),tops=topLines(model.root);
  const out=['<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" font-family="'+SANS+'"'+FIG+'><rect width="'+W+'" height="'+H+'" fill="'+C.bg+'"/>',h.svg];
  layout.rows.forEach(row=>{const x=x0+row.x,y=start+row.y,node=row.node,inlineEdit=ctx.edit&&!ctx.coarse,pathState=row.onPolicy||ctx.neutral?status(node,model.root,layout.policy,results,ctx.neutral):'ALTERNATIVE PATH · '+status(node,model.root,layout.policy,results);out.push('<g data-memo-row="'+node.srcLine+'" data-policy-state="'+(row.onPolicy?'recommended':ctx.neutral?'neutral':'alternative')+'"'+(row.indentCapped?' data-indent-capped=""':'')+(ctx.coarse&&ctx.edit?' data-menu-only=""':'')+(ctx.edit&&tops.has(node)?' data-opt="'+tops.get(node)+'"':'')+'><rect x="'+x+'" y="'+y+'" width="'+row.w+'" height="'+row.h+'" fill="'+C.bg+'" stroke="'+(row.onPolicy?C.accent:C.border)+'"'+(!row.onPolicy&&!ctx.neutral?' stroke-dasharray="4,3"':'')+'/><line x1="'+x+'" y1="'+y+'" x2="'+x+'" y2="'+(y+row.h)+'" stroke="'+(row.onPolicy?C.accent:C.border)+'" stroke-width="3"/><text x="'+(x+14)+'" y="'+(y+18)+'" font-size="12" font-weight="650" fill="'+C.muted+'">'+e(row.id+' · '+pathState)+'</text>');let ty=y+42;if(row.ancestryLines.length){out.push('<g data-ancestry="'+e(row.ancestry)+'" aria-label="Continues from '+e(row.ancestry)+'">');row.ancestryLines.forEach(line=>{out.push('<text x="'+(x+14)+'" y="'+ty+'" font-size="12" font-weight="550" fill="'+C.muted+'">'+e(line)+'</text>');ty+=14;});out.push('</g>');ty+=4;}row.labelLines.forEach((line,i)=>{out.push('<text x="'+(x+14)+'" y="'+ty+'" font-size="14" font-weight="650" fill="'+C.ink+'">'+field('label',node,node.label,line,'Edit label: '+node.label,inlineEdit&&!node.implicit&&i===0)+'</text>');ty+=19;});if(node.p!=null){const hot=inlineEdit&&ctx.hot?.has('prob:'+node.srcLine);out.push('<text font-family="' + MONO_FONT + '" x="'+(x+14)+'" y="'+ty+'" font-size="12" fill="'+C.muted+'">'+field('prob',node,node.pRaw||(node.p==='rest'?'rest':''),v.prob(node.p),'Edit probability: '+node.label,inlineEdit,hot)+'</text>');ty+=16;}if(node.value)out.push('<text font-family="' + MONO_FONT + '" x="'+(x+14)+'" y="'+ty+'" font-size="12" fill="'+C.muted+'">'+field('value',node,node.valueRaw||'',v.value(node),'Edit payoff: '+node.label,inlineEdit,inlineEdit&&!node.noValue&&ctx.hot?.has('value:'+node.srcLine))+'</text>');const st=evOf(results,node);if(st&&at&&stripW>=60)out.push(strip(st,at,stripX,y+row.h-19,stripW,C,row.onPolicy));if(st)out.push('<text font-family="' + MONO_FONT + '" x="'+(x+row.w-14)+'" y="'+(y+row.h-14)+'" text-anchor="end" font-size="16" font-weight="650" fill="'+(row.onPolicy?C.ink:C.muted)+'"'+(ctx.edit?' data-mc=""':'')+'>'+e(v.money(st.mean))+'<tspan font-family="'+SANS+'" font-size="12" font-weight="400" fill="'+C.muted+'"> expected</tspan></text>');if(ctx.edit)out.push(menu(node,x+row.w-22,y+22,C,model.root));out.push('</g>');});keyed.forEach((line,i)=>out.push('<text x="'+x0+'" y="'+(start+layout.height+26+i*17)+'" font-size="12" fill="'+C.muted+'">'+e(line)+'</text>'));out.push(f.svg,'</svg>');return out.join('');
}

function presentation(model,results,ctx,C,layout,verdictParts){
  const W=1920,H=1080,v=values(model),rawVerdict=verdictParts(model,results),verdictLimit=180;
  const verdictAbbreviated=rawVerdict.line.length>verdictLimit;
  const boundedVerdict=verdictAbbreviated
    ? {line:rawVerdict.line.slice(0,verdictLimit-1).replace(/[\s,.;:]+$/,'')+'…',fig:''}
    : rawVerdict;
  const h=head(model,results,ctx,C,W,()=>boundedVerdict,true);
  const comparison=decisionComparisonProjection(model,results),all=comparison.options;
  const sectionY=h.h+18,flip=ctx.neutral?null:comparison.closestFlip,seam=comparison.modelDisagreement;
  const start=h.h+((flip||seam)?88:68),footerY=1014,gap=12;
  const desiredCols=all.length<=2?1:all.length<=10?2:3;   // one or two options: full-width cards, so the plate is used
  const comparisonWidth=(W-144-(desiredCols-1)*24)/desiredCols;
  const hasTwoLineTitle=all.some(option=>wrapText(option.label,'650 18px '+SANS,
    comparisonWidth-(option.recommended?170:62),ctx.measure).length>1);
  const minCardH=hasTwoLineTitle?136:120;
  const rowsFit=Math.max(1,Math.min(5,Math.floor((footerY-start+gap)/(minCardH+gap))));
  const capacity=desiredCols*rowsFit;
  let shown=all.slice(0,capacity);
  if(all.length>capacity&&comparison.recommendation&&!shown.some(option=>option.recommended)){
    shown=[...shown.slice(0,-1),all.find(option=>option.recommended)].sort((a,b)=>
      model.root.children.indexOf(a.node)-model.root.children.indexOf(b.node));
  }
  const cols=Math.min(desiredCols,Math.max(1,shown.length)),rows=Math.max(1,Math.ceil(shown.length/cols));
  const colGap=24,colW=(W-144-(cols-1)*colGap)/cols;
  /* the cards use the plate: a few options are drawn larger (type and spacing scale together by K) instead of leaving the lower half empty.
     K is bounded by the room for the widest metric label in a column and by the height each row can take. */
  const availRow=Math.floor((footerY-start-(rows-1)*gap)/rows);
  let K=Math.min(2,(colW*.31-16)/165);
  const contentH=k=>148*k;
  while(K>1.001&&contentH(K)>availRow) K=Math.max(1,K-.05);
  K=Math.max(1,Math.round(K*100)/100);
  const rowH=K>1?Math.min(availRow,Math.round(contentH(K))):Math.max(minCardH,Math.min(148,availRow));
  const blockH=rows*rowH+(rows-1)*gap,top=start+(K>1?Math.max(0,Math.floor((footerY-start-blockH)*.4)):0);
  const out=['<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080" font-family="'+SANS+'"'+FIG+'><rect width="1920" height="1080" fill="'+C.bg+'"/>',h.svg,
    '<text x="72" y="'+sectionY+'" font-size="14" font-weight="650" letter-spacing="2" fill="'+C.muted+'">DECISION COMPARISON</text>'];
  if(all.length<2){
    const kind=all.length===1?'only one root option':model.root?.kind==='chance'?'chance model':'single outcome';
    out.push('<rect x="72" y="'+(start+12)+'" width="1776" height="170" fill="'+C.card+'" stroke="'+C.border+'"/>',
      '<text x="96" y="'+(start+58)+'" font-size="15" font-weight="650" letter-spacing="1.6" fill="'+C.muted+'">NO ROOT DECISION TO COMPARE</text>',
      '<text x="96" y="'+(start+96)+'" font-size="26" font-weight="650" fill="'+C.ink+'">This tree has '+kind+'. There is no alternative to compare.</text>',
      '<text x="96" y="'+(start+132)+'" font-size="17" fill="'+C.muted+'">Use the SVG export for the full model.</text>',
      '<line x1="72" y1="'+footerY+'" x2="1848" y2="'+footerY+'" stroke="'+C.border+'"/>',
      '<text x="72" y="1045" font-size="15" font-weight="650" letter-spacing="1.1" fill="'+C.muted+'">NO COMPARISON · The SVG export has the full model</text></svg>');
    return out.join('');
  }
  let sensitivityAbbreviated=false;
  if(seam){
    const left=clippedLines('At average values, '+comparison.averageRecommendation.label+' is ahead',
      '650 16px '+SANS,820,ctx.measure,1);
    const right=clippedLines('Across the full ranges, the model recommends '+comparison.recommendation.label,
      '650 13px '+SANS,820,ctx.measure,1);
    sensitivityAbbreviated=left.clipped||right.clipped;
    out.push('<g data-sensitivity-column="left"><text x="72" y="'+(sectionY+28)+'" font-size="16" font-weight="650" fill="'+C.ink+'">SENSITIVITY AT AVERAGE VALUES · '+e(left.lines[0])+'</text></g>',
      '<g data-sensitivity-column="right"><text x="1848" y="'+(sectionY+28)+'" text-anchor="end" font-size="13" font-weight="650" fill="'+C.muted+'">'+e(right.lines[0])+'</text></g>');
  }else if(flip){
    const {lo,hi}=flip.authored;
    const compact=(value,peers)=>Number(flipProbability(value,peers));
    const threshold=flip.kind==='prob'?'p='+compact(flip.threshold):v.money(flip.threshold);
    const authored=flip.kind==='prob'
      ? 'p='+compact(lo,[hi])+(lo===hi?'':'–'+compact(hi,[lo]))
      : v.range(flip.authored);
    const rangeState=flip.insideAuthoredRange?'INSIDE THE 90% RANGE':'OUTSIDE THE 90% RANGE';
    const left=clippedLines('CLOSEST DECISION FLIP · '+flip.label+' '+(flip.kind==='prob'?'probability':'payoff')+' at '+threshold,
      '650 16px '+SANS,820,ctx.measure,1);
    const right=clippedLines(rangeState+' · YOUR RANGE '+authored,'650 13px '+SANS,820,ctx.measure,1);
    sensitivityAbbreviated=left.clipped||right.clipped;
    out.push('<g data-sensitivity-column="left"><text x="72" y="'+(sectionY+28)+'" font-size="16" font-weight="650" fill="'+C.ink+'">SENSITIVITY AT AVERAGE VALUES · '+e(left.lines[0])+'</text></g>',
      '<g data-sensitivity-column="right"><text x="1848" y="'+(sectionY+28)+'" text-anchor="end" font-size="13" font-weight="650" fill="'+(flip.insideAuthoredRange?C.accent:C.muted)+'">'+e(right.lines[0])+'</text></g>');
  }else if(!ctx.neutral){
    out.push('<text x="72" y="'+(sectionY+28)+'" font-size="16" fill="'+C.muted+'">CLOSEST DECISION FLIP · No threshold found in the explored ranges</text>');
  }
  let titlesAbbreviated=false;
  shown.forEach((option,i)=>{
    const col=i%cols,row=Math.floor(i/cols),x=72+col*(colW+colGap),y=top+row*(rowH+gap);
    const titleFit=clippedLines(option.label,'650 '+(18*K)+'px '+SANS,colW-(option.recommended?170*K:62*K),ctx.measure,2);
    const title=titleFit.lines; titlesAbbreviated ||= titleFit.clipped;
    const st=option.stats,mean=st?v.money(st.mean):'—',interval=st?v.pair(st.p10,st.p90):'—';
    const win=option.recommended?'REFERENCE':option.winRateVsRecommendation===null?'—':sharePct(option.winRateVsRecommendation,option.winRateCertain);
    const chance=option.chanceInputs.length
      ? option.chanceInputs[0].label+' · '+option.chanceInputs[0].authored+(option.chanceInputs.length>1?' · +'+(option.chanceInputs.length-1)+' more':'')
      : 'None';
    const chanceLines=wrapText(chance,(12*K)+'px '+SANS,colW-32*K,ctx.measure);
    const chanceLine=(chanceLines[0]||'')+(chanceLines.length>1?'…':'');
    const f=n=>n2(n*K);
    out.push('<g data-comparison-option="'+option.node.srcLine+'"><rect x="'+x+'" y="'+y+'" width="'+colW+'" height="'+rowH+'" fill="'+C.card+'" stroke="'+(option.recommended?C.accent:C.border)+'" stroke-width="'+(option.recommended?2:1)+'"/>',
      '<line x1="'+x+'" y1="'+y+'" x2="'+x+'" y2="'+(y+rowH)+'" stroke="'+(option.recommended?C.accent:C.muted)+'" stroke-width="4"/>',
      '<text x="'+(x+16*K)+'" y="'+(y+20*K)+'" font-size="'+f(10)+'" font-weight="650" letter-spacing="'+f(1.2)+'" fill="'+C.muted+'">OPTION '+String(model.root.children.indexOf(option.node)+1).padStart(2,'0')+'</text>');
    if(option.recommended) out.push('<text x="'+(x+colW-16*K)+'" y="'+(y+20*K)+'" text-anchor="end" font-size="'+f(10)+'" font-weight="700" letter-spacing="'+f(1.1)+'" fill="'+C.accent+'">RECOMMENDED</text>');
    title.forEach((line,j)=>out.push('<text x="'+(x+16*K)+'" y="'+n2(y+(43+j*20)*K)+'" font-size="'+f(18)+'" font-weight="650" fill="'+C.ink+'">'+e(line)+'</text>'));
    const metricsY=y+(title.length>1?78:61)*K,m1=x+16*K,m2=x+colW*.34,m3=x+colW*.69;
    if(!ctx.neutral) out.push('<text x="'+m1+'" y="'+metricsY+'" font-size="'+f(9)+'" font-weight="650" letter-spacing="'+f(1)+'" fill="'+C.muted+'">MEAN EV</text>',
      '<text x="'+m2+'" y="'+metricsY+'" font-size="'+f(9)+'" font-weight="650" letter-spacing="'+f(1)+'" fill="'+C.muted+'">P10–P90</text>',
      '<text x="'+m3+'" y="'+metricsY+'" font-size="'+f(9)+'" font-weight="650" letter-spacing="'+f(.7)+'" fill="'+C.muted+'">WIN RATE VS RECOMMENDATION</text>',
      '<text font-family="' + MONO_FONT + '" x="'+m1+'" y="'+(metricsY+17*K)+'" font-size="'+f(14)+'" font-weight="650" fill="'+C.ink+'">'+e(mean)+'</text>',
      '<text font-family="' + MONO_FONT + '" x="'+m2+'" y="'+(metricsY+17*K)+'" font-size="'+f(14)+'" font-weight="650" fill="'+C.ink+'">'+e(interval)+'</text>',
      '<text font-family="' + MONO_FONT + '" x="'+m3+'" y="'+(metricsY+17*K)+'" font-size="'+f(14)+'" font-weight="650" fill="'+C.ink+'">'+e(win)+'</text>');
    out.push('<text x="'+(x+16*K)+'" y="'+(y+rowH-29*K)+'" font-size="'+f(9)+'" font-weight="650" letter-spacing="'+f(1)+'" fill="'+C.muted+'">CHANCE INPUTS</text>',
      '<text x="'+(x+16*K)+'" y="'+(y+rowH-12*K)+'" font-size="'+f(12)+'" fill="'+C.muted+'">'+e(chanceLine)+'</text></g>');
  });
  const complete=shown.length===all.length,provenancePartial=shown.some(option=>option.chanceInputs.length>1);
  const foot=(complete?'COMPLETE':'PARTIAL')+' ROOT COMPARISON · '+shown.length+' OF '+all.length+' OPTIONS'+(complete?'':' (+'+(all.length-shown.length)+' more)')+
    (provenancePartial?' · CHANCE INPUTS SHORTENED':'')+(titlesAbbreviated?' · OPTION TITLES SHORTENED':'')+
    (sensitivityAbbreviated?' · SENSITIVITY LABELS SHORTENED':'')+
    (verdictAbbreviated?' · VERDICT SHORTENED · The SVG export keeps the full verdict':'')+
    (!verdictAbbreviated?' · The SVG export has '+(complete?'the full branch model':'all options and branches'):'');
  out.push('<line x1="72" y1="'+footerY+'" x2="1848" y2="'+footerY+'" stroke="'+C.border+'"/><text x="72" y="1045" font-size="15" font-weight="650" letter-spacing="1.1" fill="'+C.muted+'">'+e(foot)+'</text></svg>');
  return out.join('');
}

export function renderDensity(model,results,ctx,verdictParts){
  const i=intent(ctx);
  ctx = useFace(ctx, model);
  if(i==='native'||i==='presentation') ctx={...ctx,edit:false,hot:new Set()};
  /* No outcome has a value yet: nothing is chosen, priced or compared, so the drawing is given no policy and no figures */
  const neutral=unvalued(model);
  if(neutral){ results={...results,policy:new Map(),stats:new Map(),headToHead:[],flips:[]}; ctx={...ctx,neutral:true}; }
  const C=chartColors(model,ctx),layout=layoutTree(model,results,{measure:ctx.measure,intent:i,width:ctx.width||(i==='live-narrow'?480:undefined),evRows:evRowsFor(results),neutral});
  if(i==='presentation')return presentation(model,results,ctx,C,layout,verdictParts);
  if(i==='live-narrow')return narrow(model,results,ctx,C,layout,verdictParts);
  return wide(model,results,ctx,C,layout,verdictParts);
}
