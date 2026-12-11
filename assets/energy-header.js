import {txt} from './svg.js';
/* Header for an Energy export that has no title of its own: the same anatomy as Intraday's (kicker, title, one sub-line, the file's date at the right). */
export const exportDate = () => new Date().toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'});
/* trim: how much of the scene's own empty top to tuck under the header, so the gap below the sub-line matches the other headers */
export function withHeader(svg, {kicker, title, sub, date, colors, trim = 0}){
  if(!svg) return svg;
  const match = svg.match(/<svg[^>]*width=["']([\d.]+)["'][^>]*height=["']([\d.]+)["']/);
  const w = Number(match[1]), h = Number(match[2]), top = 112, C = colors, H = h + top - trim;
  const open = svg.indexOf('>') + 1, close = svg.lastIndexOf('</svg>');
  const head = `<rect width="${w}" height="${top}" fill="${C.bg}"/>` + txt(40, 34, kicker, 11.5, C.accent, {weight: 700, tracking: '.08em'}) +
    txt(40, 72, title, 28, C.ink, {weight: 700}) + txt(40, 98, sub, 12, C.muted) + txt(w - 40, 34, 'Exported ' + date, 11, C.muted, {anchor: 'end'});
  const clip = trim ? `<clipPath id="header-trim"><rect y="${trim}" width="${w}" height="${h - trim}"/></clipPath>` : '';
  return svg.slice(0, open).replace(/height=["'][\d.]+["']/, `height="${H}"`).replace(/viewBox=["'][^"']+["']/, `viewBox="0 0 ${w} ${H}"`) +
    head + clip + `<g transform="translate(0 ${top - trim})"${trim ? ' clip-path="url(#header-trim)"' : ''}>` + svg.slice(open, close) + '</g></svg>';
}
