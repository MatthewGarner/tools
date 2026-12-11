import {txt} from './svg.js';
/* Header for an Energy export that has no title of its own: the same anatomy as Intraday's (kicker, title, one sub-line, the file's date at the right). */
export const exportDate = () => new Date().toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'});
export function withHeader(svg, {kicker, title, sub, date, colors}){
  if(!svg) return svg;
  const match = svg.match(/<svg[^>]*width=["']([\d.]+)["'][^>]*height=["']([\d.]+)["']/);
  const w = Number(match[1]), h = Number(match[2]), top = 112, C = colors;
  const open = svg.indexOf('>') + 1, close = svg.lastIndexOf('</svg>');
  const head = `<rect width="${w}" height="${top}" fill="${C.bg}"/>` + txt(40, 34, kicker, 11.5, C.accent, {weight: 700, tracking: '.08em'}) +
    txt(40, 72, title, 28, C.ink, {weight: 700}) + txt(40, 98, sub, 12, C.muted) + txt(w - 40, 34, 'Exported ' + date, 11, C.muted, {anchor: 'end'});
  return svg.slice(0, open).replace(/height=["'][\d.]+["']/, `height="${h + top}"`).replace(/viewBox=["'][^"']+["']/, `viewBox="0 0 ${w} ${h + top}"`) +
    head + `<g transform="translate(0 ${top})">` + svg.slice(open, close) + '</g></svg>';
}
