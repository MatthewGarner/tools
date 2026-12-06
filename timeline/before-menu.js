/* The Due before… panel: one fixed milestone (or none) and an optional gap. Loaded only when the row is opened. */
import {afterTitleOk} from './edit-targets.js';
import {fmtDay} from './parse.js';

const key = t => String(t).trim().toLowerCase().replace(/\s+/g, ' ');

/* ---------- Due before… : one fixed milestone (or none) and an optional gap ---------- */
/* the rows as plain data: every [fixed] milestone but this one, and what is chosen now */
export function beforeChoices(model, item){
  const cur = item.deadline ? {line: item.deadline.targetLine, gap: item.beforeRef?.gapRaw || (item.deadline.gapDays ? (item.deadline.gapDays % 7 ? item.deadline.gapDays + 'd' : item.deadline.gapDays / 7 + 'w') : '')}
    : item.beforeRef ? {line: null, gap: item.beforeRef.gapRaw || ''} : null;
  const names = new Map();
  for(const it of model.items) names.set(key(it.label), (names.get(key(it.label)) || 0) + 1);
  const rows = model.items.filter(it => it !== item && it.status === 'fixed').map(it => ({
    srcLine: it.srcLine, label: it.label, sub: fmtDay(it.p50), on: !!cur && cur.line === it.srcLine,
    reason: names.get(key(it.label)) > 1 ? 'another milestone has this name: rename one first'
      : !afterTitleOk(it.label) ? 'this name cannot be written inside a tag' : ''}));
  return {rows, gap: cur?.gap || '', chosen: cur?.line ?? null, stale: item.beforeRef && !item.deadline ? item.beforeRef.ref : ''};
}
export function beforePanel(model, item, apply){
  return (rect, api) => {
    const {rows, gap: gap0, chosen, stale} = beforeChoices(model, item);
    let title = rows.find(r => r.srcLine === chosen)?.label || '', gap = gap0;
    const pop = document.createElement('div');
    pop.className = 'eip-pop eip-needs';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', 'Due before, for ' + item.label);
    pop.style.left = rect.left + 'px';
    pop.style.top = (rect.bottom + 4) + 'px';
    pop.style.maxWidth = 'min(360px, calc(100vw - 16px))';
    pop.style.minWidth = 'min(220px, calc(100vw - 16px))';
    const btns = [];
    const mark = () => btns.forEach(b => { const on = b.dataset.title === title; b.setAttribute('aria-checked', String(on)); b.classList.toggle('on', on); b.firstChild.textContent = (on ? '✓ ' : '') + b.dataset.label; });
    const row = (label, sub, {value, disabled = false}) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'need-row' + (value === title && value ? ' on' : '');
      b.setAttribute('role', 'menuitemradio'); b.setAttribute('aria-checked', String(!!value && value === title));
      b.dataset.title = value; b.dataset.label = label;
      b.style.cssText = 'display:block;width:100%;min-height:44px;text-align:left';
      const t = document.createElement('span'); t.textContent = (value && value === title ? '✓ ' : '') + label; b.append(t);
      if(sub){ const s = document.createElement('small'); s.textContent = sub; s.style.cssText = 'display:block;font-weight:400;opacity:.7;font-size:11px'; b.append(s); }
      if(disabled){ b.setAttribute('aria-disabled', 'true'); b.style.opacity = '.55'; b.style.cursor = 'not-allowed'; }
      else b.addEventListener('click', () => { title = value; mark(); commit(); });
      pop.append(b); btns.push(b);
    };
    const field = document.createElement('input');
    field.type = 'text'; field.value = gap; field.placeholder = 'Gap before it, like 2w (optional)';
    field.setAttribute('aria-label', 'Gap before the fixed date, like 2w or 10d');
    field.style.cssText = 'margin:2px;padding:10px;font:inherit;font-size:16px;min-height:44px;box-sizing:border-box;border:1px solid var(--border);background:var(--card);color:var(--ink)';
    const commit = () => {
      const ok = !gap.trim() || apply(title, gap.trim()) !== false;
      field.setAttribute('aria-invalid', String(!ok));
    };
    field.addEventListener('input', () => { gap = field.value; if(title) commit(); });
    if(stale) row('Remove “' + stale + '”', 'matches no fixed milestone', {value: ''});
    row('No deadline', '', {value: ''});
    for(const r of rows) row(r.label, r.reason ? r.sub + ' · ' + r.reason : r.sub, {value: r.label, disabled: !!r.reason});
    if(!rows.length){ const e = document.createElement('div'); e.textContent = 'Mark a milestone [fixed] to give another one a deadline against it'; e.style.padding = '10px'; pop.append(e); }
    pop.append(field);
    api.mount(pop, {items: 'button.need-row'});
  };
}
