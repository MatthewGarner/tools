/* The energy instruments' scenes, painted. A scene is a list of plain marks (line, path, rect,
   rounded bar, ringed dot, text) built by a tool's pure instrument module. The page paints it on a
   canvas every frame (paintCanvas); exports and embeds serialise the same scene (toSVG), so the
   live and exported pictures cannot drift apart. */
import {isNumberLabel} from './typography.js';

// Numeric callouts retain their engineering units. Measure in the same
// family that both painters will use, before checking collisions.
export function sceneFace(body, number){
  if(body === number) return () => body;
  return text => isNumberLabel(text) ? number : body;
}

/* Paint a scene on a 2D canvas context (already scaled for the device's pixel ratio). */
export function paintCanvas(ctx, sc){
  ctx.clearRect(0, 0, sc.width, sc.height);
  for(const it of sc.items){
    ctx.globalAlpha = it.alpha ?? 1;
    if(it.k === 'line'){ ctx.strokeStyle = it.stroke; ctx.lineWidth = it.w; ctx.setLineDash(it.dash ?? []); ctx.beginPath(); ctx.moveTo(it.x1, it.y1); ctx.lineTo(it.x2, it.y2); ctx.stroke(); }
    else if(it.k === 'path'){ const p = new Path2D(it.d); if(it.fill){ ctx.fillStyle = it.fill; ctx.fill(p); } if(it.stroke){ ctx.strokeStyle = it.stroke; ctx.lineWidth = it.w; ctx.setLineDash(it.dash ?? []); ctx.stroke(p); } }
    else if(it.k === 'rect'){
      if(it.fill){ ctx.fillStyle = it.fill; ctx.fillRect(it.x, it.y, it.w, it.h); }
      if(it.stroke){ ctx.setLineDash([]); ctx.strokeStyle = it.stroke; ctx.lineWidth = it.sw; ctx.strokeRect(it.x, it.y, it.w, it.h); }
    }
    else if(it.k === 'bar'){ ctx.fillStyle = it.fill; ctx.fill(new Path2D(barPath(it))); }
    else if(it.k === 'dot'){ ctx.setLineDash([]); ctx.beginPath(); ctx.arc(it.cx, it.cy, it.r, 0, 7); ctx.fillStyle = it.fill; ctx.fill(); ctx.lineWidth = it.rw ?? 2; ctx.strokeStyle = it.ring; ctx.stroke(); }
    else if(it.k === 'text'){
      ctx.font = `${it.weight} ${it.size}px ${it.family ?? sc.font}`; ctx.textAlign = it.align; ctx.textBaseline = 'alphabetic';
      if(it.halo){ ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = it.halo; ctx.setLineDash([]); ctx.strokeText(it.s, it.x, it.y); }
      ctx.fillStyle = it.fill; ctx.fillText(it.s, it.x, it.y);
    }
  }
  ctx.globalAlpha = 1; ctx.setLineDash([]);
}
function barPath({x, y, w, h, r, up = true}){
  const f = n => n.toFixed(2);
  if(!up && r) return `M${f(x)} ${f(y)}V${f(y + h - r)}Q${f(x)} ${f(y + h)} ${f(x + r)} ${f(y + h)}H${f(x + w - r)}Q${f(x + w)} ${f(y + h)} ${f(x + w)} ${f(y + h - r)}V${f(y)}Z`;
  return r ? `M${f(x)} ${f(y + h)}V${f(y + r)}Q${f(x)} ${f(y)} ${f(x + r)} ${f(y)}H${f(x + w - r)}Q${f(x + w)} ${f(y)} ${f(x + w)} ${f(y + r)}V${f(y + h)}Z`
    : `M${f(x)} ${f(y)}H${f(x + w)}V${f(y + h)}H${f(x)}Z`;
}

const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const n2 = v => (Math.round(v * 100) / 100).toString();
/* The same scene as an SVG document. */
export function toSVG(sc, {title = '', bg = null} = {}){
  const a = it => it.alpha != null && it.alpha !== 1 ? ` opacity="${n2(it.alpha)}"` : '';
  const dash = it => it.dash ? ` stroke-dasharray="${it.dash.join(' ')}"` : '';
  let out = `<svg xmlns="http://www.w3.org/2000/svg" width="${sc.width}" height="${sc.height}" viewBox="0 0 ${sc.width} ${sc.height}" font-family="${esc(sc.font)}" role="img"><title>${esc(title)}</title>`;
  if(bg) out += `<rect width="100%" height="100%" fill="${bg}"/>`;
  for(const it of sc.items){
    if(it.k === 'line') out += `<line x1="${n2(it.x1)}" y1="${n2(it.y1)}" x2="${n2(it.x2)}" y2="${n2(it.y2)}" stroke="${it.stroke}" stroke-width="${it.w}"${dash(it)}${a(it)}/>`;
    else if(it.k === 'path') out += `<path d="${it.d}" fill="${it.fill ?? 'none'}"${it.stroke ? ` stroke="${it.stroke}" stroke-width="${it.w}"` : ''}${dash(it)}${a(it)}/>`;
    else if(it.k === 'rect') out += `<rect x="${n2(it.x)}" y="${n2(it.y)}" width="${n2(it.w)}" height="${n2(it.h)}" fill="${it.fill ?? 'none'}"${it.stroke ? ` stroke="${it.stroke}" stroke-width="${it.sw}"` : ''}${a(it)}/>`;
    else if(it.k === 'bar') out += `<path d="${barPath(it)}" fill="${it.fill}"/>`;
    else if(it.k === 'dot') out += `<circle cx="${n2(it.cx)}" cy="${n2(it.cy)}" r="${it.r}" fill="${it.fill}" stroke="${it.ring}" stroke-width="${it.rw ?? 2}"/>`;
    else if(it.k === 'text') out += `<text${it.family && it.family !== sc.font ? ` font-family="${esc(it.family)}"` : ''} x="${n2(it.x)}" y="${n2(it.y)}" font-size="${it.size}"${it.weight !== 400 ? ` font-weight="${it.weight}"` : ''}${it.align !== 'left' ? ` text-anchor="${it.align === 'right' ? 'end' : 'middle'}"` : ''}${it.halo ? ` stroke="${it.halo}" stroke-width="4" stroke-linejoin="round" paint-order="stroke"` : ''} fill="${it.fill}">${esc(it.s)}</text>`;
  }
  return out + '</svg>';
}

