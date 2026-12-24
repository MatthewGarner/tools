/* Pure text export/import so the clipboard surface can be regression-tested.
   Markdown stays readable while carrying the roadmap facts that would otherwise
   disappear outside the SVG: bets, conditions, authored spans and safe links. */
import {typeKeys,setTypeface} from '../assets/typography.js';
import {STATUS_LABEL, DEFAULT_HORIZONS, genHorizons} from './parse.js';

/* Text inside a title or note never changes how it is read back: the separator between title and note is
   " — ", so a literal one in the text is written as the entity (&mdash;), which every Markdown viewer draws
   as the same dash, and read back as one (import.js). A literal "&mdash;" is written as "&amp;mdash;". */
const encodeText = text => String(text ?? '').replace(/&mdash;/g, '&amp;mdash;').replace(/ — /g, ' &mdash; ');

const same = (a, b) => a.length === b.length && a.every((value, i) => value === b[i]);

/* Keep Markdown readable by omitting the ordinary Now/Next/Later axis, but
   preserve every non-default axis before its headings. Generated axes need
   their generating declaration back: emitting only "Aug 2026" headers would
   make the target a manual axis and turn xN spans into broken title text. */
function horizonsLine(model){
  const horizons = Array.isArray(model.horizons) ? model.horizons : [];
  if(same(horizons, DEFAULT_HORIZONS)) return '';
  if(model.timeAxis && horizons.length >= 2){
    const dated = Number.isInteger(model.datedCount) ? model.datedCount : horizons.length;
    const undated = horizons.slice(dated).map(h => ', ' + h).join('');
    const first = String(horizons[0] || '');
    const monthly = /^([A-Za-z]+)\s+(\d{4})$/.test(first)
      ? 'monthly from ' + first + ' x' + dated : '';
    const quarterly = /^Q[1-4]\s+\d{4}$/i.test(first)
      ? 'quarterly from ' + first + ' x' + dated : '';
    for(const candidate of [monthly, quarterly]){
      if(candidate && same(genHorizons(candidate + undated) || [], horizons)) return candidate + undated;
    }
  }
  return horizons.join(', ');
}

function basisLine(basis){
  if(!basis) return '';
  const clauses = ['paths "' + basis.source + '"'];
  for(const kind of ['answered', 'assumed']){
    const entries = Array.isArray(basis[kind]) ? basis[kind] : [];
    if(entries.length) clauses.push(kind + ' ' + entries.map(entry =>
      entry.key + '=' + entry.direction + '@' + entry.date).join(', '));
  }
  return clauses.join('; ');
}

function itemMetadata(it){
  const parts = [];
  if(it.status && STATUS_LABEL[it.status]) parts.push('_(' + STATUS_LABEL[it.status].toLowerCase() + ')_');
  if(it.bet) parts.push('[bet: ' + it.bet.name + (it.bet.outcome ? ' ' + it.bet.outcome : '') + ']');
  if(it.cond) parts.push('[' + it.cond.when + ' ' + it.cond.name + ']');
  if(it.key) parts.push('[key: ' + it.key + ']');
  if(it.owner) parts.push('[owner: ' + it.owner + ']');
  for(const ref of it.needRefs || []) parts.push('[needs: ' + ref + ']');
  if(it.fixed) parts.push('[fixed: ' + it.fixed.iso + ']');
  if(Number.isInteger(it.declaredSpan) && it.declaredSpan > 1) parts.push('x' + it.declaredSpan);
  return parts.length ? ' ' + parts.join(' ') : '';
}

export function roadmapToMarkdown(model, {href = '', includeStory = false} = {}){
  const lines = [];
  if(model.title) lines.push('## ' + model.title, '');
  for(const key of typeKeys) if(model.type?.[key]) lines.push('`'+setTypeface('',key,model.type[key])+'`','');
  for(const key of ['font', 'palette', 'paper', 'ink', 'accent', 'column', 'style', 'focus', 'group']){
    if(model[key] && model[key] !== ({font:'Chapter',palette:'house',group:'lane'})[key]) lines.push('`' + key + ': ' + model[key] + '`', '');
  }
  if(model.linksBase) lines.push('`links: ' + model.linksBase + '`', '');
  if(model.dateStr) lines.push('`date: ' + model.dateStr + '`', '');
  if(model.autoVerdict) lines.push('`verdict: auto`', '');
  if(model.verdict != null && String(model.verdict).trim()) lines.push('`verdict: ' + String(model.verdict).replace(/`/g, "'") + '`', '');
  const axis = horizonsLine(model);
  if(axis) lines.push('`horizons: ' + axis + '`', '');
  const basis = basisLine(model.basis);
  if(basis) lines.push('`basis: ' + basis + '`', '');
  if(model.headline) lines.push('_' + model.headline + '_', '');
  if(model.story) lines.push('> ' + model.story, '');
  model.horizons.forEach((hName, h) => {
    const inH = model.items.filter(it => it.h === h);
    if(!inH.length) return;
    lines.push('### ' + hName, '');
    for(const lane of model.lanes){
      for(const it of inH.filter(item => item.lane === lane)){
        let line = '- ' + (lane ? '**' + lane + ':** ' : '') + encodeText(it.title) + itemMetadata(it);
        if(it.note) line += ' — ' + encodeText(it.note);
        const href = it.link || it.url;
        if(href && /^https?:\/\/\S+$/i.test(href)) line += ' -> ' + href;
        lines.push(line);
      }
    }
    lines.push('');
  });
  if(href) lines.push('_[Live roadmap](' + href + ')_');
  return lines.join('\n');
}

/* Reading Markdown back lives in import.js (fetched when the import box opens): it reads this export and the
   documents people already have. */
