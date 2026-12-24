/* Readiness ledger rendered directly from Why's derived projection. */
import {esc, btnAttrs} from '../assets/svg.js';
import {SANS, FIG, useFace} from './face.js';
import {causalNodes, causalColours, wrapCausal} from './causal-shared.js';
import {heading, stateMark} from './causal-tree.js';

const COLUMNS = {
  delivering:{label:'Delivering', status:'delivering'},
  testing:{label:'Testing', status:'testing'},
  unaddressed:{label:'No active solution', status:'none'},
};
const AUDITS = {'BROKEN ASSUMPTION':'Rests on a broken assumption', 'UNTESTED BET':'No assumption tested yet', 'NO WHY':'No opportunity behind it'};
const LENS = 'Read from discovery status. It is not a delivery timeline.';
const measureFallback = text => String(text || '').length * 7;

function C(model, ctx){ return causalColours(model, ctx); }
function semanticName(entry){
  const status = entry.node.status ? ' · ' + String(entry.node.status).toUpperCase() : '';
  return entry.stage + ' · ' + entry.trail.map(node => node.label).join(' › ') + status;
}
function menu(entry, edit){
  return edit ? ' data-edit="cardmenu-' + entry.stage + '" data-line="' + entry.node.srcLine +
    '" data-raw="" data-menu=""' + btnAttrs('More options: ' + semanticName(entry)) : '';
}
function name(entry, edit){
  return edit ? ' data-edit="label" data-line="' + entry.node.srcLine + '" data-raw="' +
    esc(entry.node.label) + '"' + btnAttrs('Rename: ' + semanticName(entry)) : '';
}

function row(svg, item, x, w, y, ctx, colours, diff){
  const {entry, column, audit = []} = item, n = entry.node;
  const context = entry.trail.map(node => node.label).join(' → ');
  const path = entry.trail.slice(0, -1).map(node => node.label).join(' → ');
  const pathLines = path ? wrapCausal(path, '400 12px ' + SANS, w - 24, ctx.measure || measureFallback) : [];
  const lines = wrapCausal(n.label, '600 15px ' + SANS, w - 12, ctx.measure || measureFallback);
  const broken = audit.includes('BROKEN ASSUMPTION');
  const change = diff && diff.badge(n);
  const changeLabel = change ? change.label[0].toUpperCase() + change.label.slice(1).toLowerCase() : '';
  const crumb = pathLines.length ? pathLines.length * 15 + 7 : 0, h = Math.max(44, 11 + crumb + lines.length * 18 + (audit.length ? 17 : 0) + (change ? 15 : 0) + 10);
  svg.push('<g data-readiness-node="' + n.srcLine + '" data-line="' + n.srcLine + '" data-readiness-column="' + column + '" data-readiness-context="' + esc(context) + '">');
  if(ctx.edit) svg.push('<rect' + menu(entry, true) + ' data-hit="" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="transparent" pointer-events="all"/>');
  let ty = y + 14;
  for(const line of pathLines){ svg.push('<text pointer-events="none" x="' + x + '" y="' + ty + '" font-size="12" fill="' + colours.muted + '">' + esc(line) + '</text>'); ty += 15; }
  if(crumb) ty += 7;   // the title clears the breadcrumb by its size + 4
  lines.forEach((line, index) => { svg.push('<text' + (ctx.edit && index === 0 ? name(entry, true) : ' pointer-events="none"') + ' x="' + x + '" y="' + ty + '" font-size="15" font-weight="600" fill="' + colours.ink + '">' + esc(line) + '</text>'); ty += 18; });
  if(audit.length) svg.push('<text data-readiness-audit="' + esc(audit[0].toLowerCase()) + '" pointer-events="none" x="' + x + '" y="' + ty + '" font-size="13" fill="' + (broken ? colours.err : colours.muted) + '">' + esc(AUDITS[audit[0]] || audit[0]) + '</text>');
  if(audit.length) ty += 17;
  if(change) svg.push('<text data-readiness-diff="' + esc(change.kind) + '" pointer-events="none" x="' + x + '" y="' + ty + '" font-size="12" font-weight="700" fill="' + colours.muted + '">' + esc(changeLabel) + '</text>');
  svg.push('<line x1="' + x + '" y1="' + (y + h - 1) + '" x2="' + (x + w) + '" y2="' + (y + h - 1) + '" stroke="' + colours.border + '"/></g>');
  return y + h + 10;
}

export function renderReadinessLedger(model, projection, ctx, diff = null){
  ctx = useFace(ctx, model);
  const colours = C(model, ctx), all = causalNodes(model), byNode = new Map(all.map(entry => [entry.node, entry]));
  const noWhy = new Set(projection.noWhy.map(item => item.node));
  const records = [
    ...projection.now.map(item => ({entry:byNode.get(item.node), column:'delivering', audit:projection.audits.get(item.node) || []})),
    ...projection.next.map(item => ({entry:byNode.get(item.node), column:'testing', audit:projection.audits.get(item.node) || []})),
    ...projection.later.map(item => ({entry:byNode.get(item.node), column:'unaddressed', audit:[]})),
  ].filter(item => item.entry && !noWhy.has(item.entry.node));
  const integrity = projection.noWhy.map(item => ({entry:byNode.get(item.node), column:'no-why', audit:projection.audits.get(item.node) || []})).filter(item => item.entry);
  const narrow = !!(ctx.compact || ctx.width && ctx.width < 520), W = narrow ? ctx.width : 1216, pad = narrow ? 16 : 32;
  const starts = narrow ? [pad] : [32, 432, 832], colW = narrow ? W - pad * 2 : 352;
  const out = ['<svg xmlns="http://www.w3.org/2000/svg" data-readiness-ledger="why" data-readiness-layout="' +
    (narrow ? 'stack' : 'ledger') + '" role="' + (ctx.edit ? 'group' : 'img') + '" aria-label="Delivery lens, derived discovery readiness" width="' + W +
    '" height="HEIGHT" viewBox="0 0 ' + W + ' HEIGHT" font-family="' + SANS + '"' + FIG + '><rect width="' + W + '" height="HEIGHT" fill="' + colours.bg + '"/>'];
  const lead = heading(model, projection, ctx, colours, {W, pad, top:narrow ? 30 : 36, size:narrow ? 28 : 36});
  out.push(lead.svg);
  let y = lead.y + (ctx.bare ? 12 : 6);
  if(!ctx.bare){
    for(const line of wrapCausal(LENS, '400 13px ' + SANS, W - pad * 2, ctx.measure || measureFallback)){
      out.push('<text data-readiness-lens="" x="' + pad + '" y="' + y + '" font-size="13" fill="' + colours.muted + '">' + esc(line) + '</text>');
      y += 17;
    }
    y += 21;
  }
  if(diff && !ctx.bare){
    const comparisonLines = wrapCausal(diff.narrative, '600 12px ' + SANS, W - pad * 2, ctx.measure || measureFallback);
    out.push('<g data-readiness-comparison="active">');
    comparisonLines.forEach((line, index) => {
      out.push('<text pointer-events="none" x="' + pad + '" y="' + y + '" font-size="12" font-weight="600" fill="' + colours.muted + '">' + esc(line) + '</text>');
      y += 16;
    });
    out.push('</g>'); y += 12;
  }
  const columnHead = (column, x) => {
    const {label, status} = COLUMNS[column], count = records.filter(record => record.column === column).length;
    out.push(stateMark(status, x + 5, y - 5, {...colours, accent:colours.ink}) + '<text data-readiness-column="' + column + '" x="' + (x + 18) + '" y="' + y + '" font-size="14" font-weight="650" fill="' + colours.ink + '">' + label + '</text><text x="' + (x + colW) + '" y="' + y + '" text-anchor="end" font-size="13" fill="' + colours.muted + '">' + count + '</text><line x1="' + x + '" y1="' + (y + 12) + '" x2="' + (x + colW) + '" y2="' + (y + 12) + '" stroke="' + colours.ink + '" stroke-opacity=".8"/>');
  };
  if(narrow){
    for(const column of Object.keys(COLUMNS)){
      columnHead(column, pad);
      y += 25; for(const record of records.filter(record => record.column === column)) y = row(out, record, pad, colW, y, ctx, colours, diff); y += 22;
    }
  } else {
    Object.keys(COLUMNS).forEach((column, index) => columnHead(column, starts[index]));
    y += 25; const ends = Object.keys(COLUMNS).map((column, index) => { let yy = y; for(const record of records.filter(record => record.column === column)) yy = row(out, record, starts[index], colW, yy, ctx, colours, diff); return yy; }); y = Math.max(...ends) + 20;
  }
  if(integrity.length){
    out.push('<text data-readiness-column="no-why" x="' + pad + '" y="' + y + '" font-size="14" font-weight="650" fill="' + colours.ink + '">No opportunity behind it</text><line data-readiness-integrity="exception" x1="' + pad + '" y1="' + (y + 12) + '" x2="' + (W - pad) + '" y2="' + (y + 12) + '" stroke="' + colours.ink + '" stroke-opacity=".8"/>');
    y += 28; for(const record of integrity) y = row(out, record, pad, W - pad * 2, y, ctx, colours, diff); y += 8;
  }
  if(diff && diff.dropped.length){
    const dropped = wrapCausal(diff.dropped.join(' · '), '600 12px ' + SANS, W - pad * 2 - 72, ctx.measure || measureFallback);
    dropped.forEach((line, index) => { out.push('<text data-readiness-dropped="' + index + '" pointer-events="none" x="' + pad + '" y="' + y + '" font-size="12" font-weight="600" fill="' + colours.muted + '">' + esc(index === 0 ? 'Dropped: ' + line : line) + '</text>'); y += 15; });
    y += 8;
  }
  out.push('<g data-readiness-excluded="candidate"/><g data-readiness-excluded="shipped"/><g data-readiness-excluded="parked"/>');
  for(const line of wrapCausal('Candidate, shipped and parked solutions are left out.', '400 12px ' + SANS, W - pad * 2, ctx.measure || measureFallback)){
    out.push('<text x="' + pad + '" y="' + y + '" font-size="12" fill="' + colours.muted + '">' + esc(line) + '</text>');
    y += 16;
  }
  return out.join('').replaceAll('HEIGHT', String(Math.ceil(y + 28))) + '</svg>';
}
