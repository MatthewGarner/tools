import {txt, wrapText} from './svg.js';
/* Header for an Energy export with no title of its own: Intraday's kicker, title, sub-line and date.
   trim: the scene's empty top, tucked under the header. */
export const exportDate = () => new Date().toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'});
export function withHeader(svg, {kicker, title, sub, date, colors: C, displayFont, bodyFont, measure, trim = 0}){
  if(!svg) return svg;
  const [, w, h] = svg.match(/<svg[^>]*width=["']([\d.]+)["'][^>]*height=["']([\d.]+)["']/).map(Number);
  const lines = measure ? wrapText(sub, '12px ' + bodyFont, w - 80, measure) : [sub];
  const top = 112 + 17 * Math.max(0, lines.length - 1), H = h + top - trim;
  const open = svg.indexOf('>') + 1, close = svg.lastIndexOf('</svg>');
  const head = `<rect width="${w}" height="${top}" fill="${C.bg}"/>` + txt(40, 34, kicker, 11.5, C.accent, {weight: 700, tracking: '.08em'}) +
    txt(40, 72, title, 32, C.ink, {weight: 400, mono: displayFont}) + lines.map((line, i) => txt(40, 98 + i * 17, line, 12, C.muted)).join('') + txt(w - 40, 34, 'Exported ' + date, 11, C.muted, {anchor: 'end'});
  return svg.slice(0, open).replace(/height=["'][\d.]+["']/, `height="${H}"`).replace(/viewBox=["'][^"']+["']/, `viewBox="0 0 ${w} ${H}"`) + head +
    `<clipPath id="header-trim"><rect y="${trim}" width="${w}" height="${h - trim}"/></clipPath><g transform="translate(0 ${top - trim})" clip-path="url(#header-trim)">` +
    svg.slice(open, close) + '</g></svg>';
}
