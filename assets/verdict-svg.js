/* Swiss 6b — the SVG rendition of the shared verdict anatomy, for the tools
   whose verdict is part of the exported artefact. Byte-for-byte the same
   anatomy as the HTML block in ./verdict.js, which owns the pure primitives
   both renditions share.

   Letterspacing is relative in CSS and ABSOLUTE here: 10px × .18em = 1.8px,
   24px × -.015em = -0.36px. Uppercase is literal — there is no text-transform
   in an exported file. */

import {esc, wrapText, btnAttrs} from './svg.js';
import {markFigure, countsLine} from './verdict-core.js';

/* A plain space, held by xml:space. NOT a non-breaking space: the export path
   reads the live SVG's outerHTML — HTML serialisation — and an NBSP comes back
   out as &nbsp;, an entity XML does not define, so the PNG decoder rejects the
   whole file. (Shipped broken once here; smoke's "svg decodes as an image"
   caught it.) Ordinary spaces adjacent to a tspan are collapsible under the
   default whitespace rules, hence xml:space="preserve" on the text elements
   this module emits. */
const NB = ' ';
const r2 = n => (Math.round(n * 100) / 100).toString();

/* SVG strings are XML, and a font stack quotes its family names — so whichever
   quote character the ATTRIBUTE uses, some caller's stack will collide with it
   and emit malformed XML that the browser forgives inline and the PNG export
   decoder rejects. Callers here pass whatever their own file already uses, so
   this normalises rather than trusting: family names are re-quoted to single
   quotes (CSS treats ' and " identically) and the attribute is double-quoted.
   Both conventions in the repo therefore emit the same bytes. */
const normFont = f => String(f).replace(/"/g, "'");
function textOpen(x, y, font, size, weight, tracking, fill){
  return '<text xml:space="preserve" x="' + r2(x) + '" y="' + r2(y) + '" font-family="' + normFont(font) +
    '" font-size="' + r2(size) + '" font-weight="' + weight + '"' +
    (tracking ? ' letter-spacing="' + r2(tracking) + '"' : '') +
    ' fill="' + fill + '">';
}

/* MODEL TITLE   COUNTS — one line, 700 ink then 500 muted after a 3-NBSP gap.
   Returns '' when there is nothing to say.

   Pass model:'' where the artefact ALREADY prints its title (timeline and map both
   set a 22px title line above this row) — repeating it one line down in caps reads
   as a stutter, not as anatomy. Counts-only then renders as the muted 500 strap,
   matching the strap bets has always drawn under its title. */
export function svgMetrics({x, y, model, counts, ink, muted, font, scale = 1}){
  const title = String(model ?? '').trim().toUpperCase();
  const line = countsLine(counts).toUpperCase();
  if(!title && !line) return '';
  const size = 10 * scale;
  let s = textOpen(x, y, font, size, title ? 700 : 500, 0.18 * size, title ? ink : muted) +
    esc(title || line);
  if(title && line){
    s += '<tspan fill="' + muted + '" font-weight="500">' + NB + NB + NB + esc(line) + '</tspan>';
  }
  return s + '</text>';
}

/* A sentence that needs more than one line fills them evenly, so no word is left alone on the last: the narrowest
   room that takes no extra line, and, where it can, one that keeps the figure whole and every number beside its word. */
function balanced(wrap, room, figure){
  const full = wrap(room);
  if(full.length < 2) return full;
  const even = [];
  for(let share = .5; share < 1; share += .02){ const lines = wrap(room * share); if(lines.length === full.length) even.push(lines); }
  const whole = [...even, full].filter(lines => !figure || lines.some(line => line.includes(figure)));
  return whole.find(lines => !lines.slice(0, -1).some(line => /\d$/.test(line))) || whole[0] || even[0] || full;
}

/* Wrapped display line with ONE brand tspan.
   Returns {svg, height}: height is the block's full advance from `y` so callers can lay out beneath it. */
export function svgVerdict({x, y, width, line, fig, ink, muted, brandText, font, numberFont,
                            measure, size = 24, scale = 1, edit, copyTap}){
  const s = String(line ?? '').trim();
  if(!s) return {svg: '', height: 0};
  const kickSize = 10 * scale;
  const vSize = size * scale;
  const advance = Math.round(vSize * 4 / 3);          // 32px at 24px, 23px at 17px
  const maxW = Math.min(width, Math.max(820 * scale, 25 * vSize));

  const weight = String(font).startsWith("'Instrument Serif'") ? 400 : 700;
  const body = weight + ' ' + vSize + 'px ' + font;
  // The highlighted phrase is sometimes a name, sometimes an amount.
  // Only quantities change family. Reserve their actual width during wrap.
  const numeric = numberFont && String(numberFont) !== String(font) && /\d/.test(fig);
  const amount = weight + ' ' + vSize + 'px ' + numberFont;
  // A value can straddle a break, even inside a long amount. Keep its
  // original range while measuring candidate lines and drawing the result.
  const sN = s.replace(/\s+/g, ' ');
  const figText = markFigure(sN, fig).find(r => r.fig)?.t ?? '';
  const fs = figText ? sN.indexOf(figText) : -1;       // mark the FIRST occurrence only
  const fe = fs + figText.length;
  const widthOf = numeric && fs >= 0 ? text => {
    const at = sN.lastIndexOf(text, fe - 1);
    if(at < 0 || at + text.length <= fs) return measure(text, body);
    const a = Math.max(0, fs - at), b = Math.min(text.length, fe - at);
    const mixed = (a ? measure(text.slice(0, a), body) : 0) + measure(text.slice(a, b), amount) +
      (b < text.length ? measure(text.slice(b), body) : 0);
    // The same word can also occur outside the highlighted phrase.
    return Math.max(mixed, measure(text, body));
  } : measure;
  const lines = balanced(room => wrapText(sN, body, room, widthOf), maxW, figText);
  const out = [];
  /* the page shows no label above the verdict, so the export draws none: the first line's capitals start where the
     label's capitals used to (0.7 of the label size above `y`, the label's baseline) */
  let by = y + Math.round(0.72 * vSize - 0.7 * kickSize);
  let cursor = 0;
  for(const ln of lines){
    const a = Math.max(fs, cursor), b = Math.min(fe, cursor + ln.length);
    let body;
    if(fs < 0 || a >= b) body = esc(ln);
    else {
      const pre = ln.slice(0, a - cursor), mid = ln.slice(a - cursor, b - cursor), post = ln.slice(b - cursor);
      body = esc(pre) +
        '<tspan class="vfig" fill="' + brandText + '"' + (numeric ? ' font-family="' + normFont(numberFont) + '"' : '') + '>' + esc(mid) + '</tspan>' +
        esc(post);
    }
    out.push(textOpen(x, by, font, vSize, weight, -0.015 * vSize, ink) + body + '</text>');
    by += advance;
    cursor += ln.length;
    if(sN[cursor] === ' ') cursor++;                    // hard breaks consume no space
  }
  /* live-preview affordances only — exports and goldens never pass these.
     `edit` ({raw}) lays an invisible hit rect over the block (menu-first target,
     Matt 2026-08-02); `copyTap` is the no-DSL tools' tap-to-copy mark. Painted
     LAST so it captures pointers over the text. */
  if(edit || copyTap){
    const box = ' x="' + r2(x - 4) + '" y="' + r2(y - 12) + '" width="' + r2(maxW + 8) +
      '" height="' + r2(by - y - advance + vSize * 0.5 + 16) + '" fill="transparent"';
    if(edit){
      /* two stacked rects: the UNDER one anchors the menu's "Edit the line…"
         opens-row (data-edit="verdictedit" is what it queries for); the TOP one
         is the click/keyboard target that opens the menu. */
      out.push('<rect' + box + ' data-edit="verdictedit" data-line="-1" data-raw="' +
        esc(edit.raw || '') + '"/>');
      out.push('<rect' + box + ' style="cursor:pointer" data-edit="verdict" data-line="-1" data-raw=""' +
        btnAttrs('Edit, copy or turn off the verdict') + '/>');
    } else {
      out.push('<rect' + box + ' style="cursor:pointer" data-copy="verdict"' +
        btnAttrs('Copy the verdict') + '/>');
    }
  }
  return {svg: out.join(''), height: by - y};
}
