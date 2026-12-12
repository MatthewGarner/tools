/* The header of every wide /paths artefact: kicker, title, date, verdict, rule. `extra` is a second line under the date. */

import {esc, txt} from '../assets/svg.js';
import {line} from '../assets/svg-shapes.js';
import {wrappedArtefactText as wrapped} from '../assets/artefact-parts.js';
import {SANS, SERIF} from './face.js';

const bounded = (value, max, measure, font) => String(value ?? '').split(/(\s+)/).map(token => {
  if(/^\s/.test(token) || measure(token, font) <= max) return token;
  while(token && measure(token + '…', font) > max) token = token.slice(0, -1);
  return token + '…';
}).join('');

export function artefactHead({kicker, title, date, extra, verdict, width, pad, C, measure, rule = true}){
  const ink = C.accentInk || C.brandText, tFont = `700 25px ${SERIF}`, tWidth = width - pad * 2 - (date ? 190 : 0);
  let y = pad + 10;
  let svg = '<g data-kind="artifact-header">' + txt(pad, y, kicker.toUpperCase(), 10, ink, {weight:700, tracking:1.8});
  y += 28;
  const first = y;
  for(const value of wrapped(bounded(title, tWidth, measure, tFont), tWidth, measure, tFont).slice(0, 4)){
    svg += '<text x="' + pad + '" y="' + y + '" font-family="' + SERIF + '" font-size="25" font-weight="700" fill="' + C.ink +
      '">' + esc(value) + '</text>';
    y += 30;
  }
  if(date) svg += txt(width - pad, first, date, 11, C.muted, {anchor:'end'});
  if(extra) svg += txt(width - pad, first + 16, extra, 10, C.muted, {anchor:'end', weight:700, tracking:0.6});
  const text = verdict?.line ?? verdict, fig = verdict?.fig || '';
  y -= 30;
  if(text){
    const vFont = '700 17px ' + SANS, vWidth = Math.min(width - pad * 2, 820);
    const lines = wrapped(bounded(text, vWidth, measure, vFont), vWidth, measure, vFont);
    const joined = lines.join(' '), from = fig ? joined.indexOf(fig) : -1;
    let cursor = 0, row = 0;
    svg += '<g data-kind="artifact-verdict">';
    for(const value of lines){
      const a = Math.max(from, cursor), b = Math.min(from + fig.length, cursor + value.length);
      const body = from < 0 || a >= b ? esc(value) : esc(value.slice(0, a - cursor)) + '<tspan fill="' + ink + '">' +
        esc(value.slice(a - cursor, b - cursor)) + '</tspan>' + esc(value.slice(b - cursor));
      svg += '<text xml:space="preserve" x="' + pad + '" y="' + (y += row++ ? 23 : 30) + '" font-family="' + SANS +
        '" font-size="17" font-weight="700" letter-spacing="-0.25" fill="' + C.ink + '">' + body + '</text>';
      cursor += value.length + 1;
    }
    svg += '</g>';
  }
  y += 16;
  if(rule) svg += line(pad, y, width - pad, y, C.border, 1);
  return {svg:svg + '</g>', ruleY:y, height:y + 18};
}
