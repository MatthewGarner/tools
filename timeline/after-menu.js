/* The Comes after… checklist: every other milestone, its lane beneath, a tick for what this one comes after.
   Loaded only when the row is opened. Unlike a one-shot menu it stays open while you tick: every tick is one
   edit, applied at once through `apply(titles)`, and the list shows the result. Pure choices, DOM panel. */
import {afterTitleOk} from './edit-targets.js';

const SEARCH_ABOVE = 8;
const key = t => String(t).trim().toLowerCase().replace(/\s+/g, ' ');

/* milestones that come after `start`, directly or through others: ticking one of them would close a loop */
function downstream(items, start){
  const bySrc = new Map(items.map(it => [it.srcLine, it])), seen = new Set(), stack = [start.srcLine];
  while(stack.length){
    const u = bySrc.get(stack.pop());
    for(const l of u?.waiting || []) if(!seen.has(l.srcLine)){ seen.add(l.srcLine); stack.push(l.srcLine); }
  }
  return seen;
}

/* the rows as plain data, so a test can read them without a DOM */
export function afterChoices(model, item){
  const refs = item.afterRefs || [];
  const resolved = new Set((item.after || []).flatMap(a => a.refs || []));
  const unresolved = refs.filter(r => !resolved.has(r));
  const names = new Map();
  for(const it of model.items) names.set(key(it.label), (names.get(key(it.label)) || 0) + 1);
  const loops = downstream(model.items, item);
  const rows = model.items.filter(it => it !== item).map(it => {
    const link = (item.after || []).find(a => a.srcLine === it.srcLine);
    let reason = '';
    if(!link){
      if(names.get(key(it.label)) > 1) reason = 'another milestone has this name: rename one first';
      else if(!afterTitleOk(it.label)) reason = 'this name cannot be written inside a tag';
      else if(loops.has(it.srcLine)) reason = 'would make a loop: it already comes after this milestone';
    }
    return {srcLine: it.srcLine, label: it.label, sub: it.lane, on: !!link, reason, drops: link ? link.refs : [],
      search: key(it.label + ' ' + it.lane)};
  });
  return {refs, unresolved, rows};
}

export function afterPanel(model, item, apply){
  return (rect, api) => {
    const {refs: initial, unresolved, rows} = afterChoices(model, item);
    let refs = [...initial];
    const pop = document.createElement('div');
    pop.className = 'eip-pop eip-needs';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', 'Comes after, for ' + item.label);
    pop.style.left = rect.left + 'px';
    pop.style.top = (rect.bottom + 4) + 'px';
    pop.style.maxWidth = 'min(360px, calc(100vw - 16px))';
    pop.style.minWidth = 'min(220px, calc(100vw - 16px))';
    const mark = (b, on) => { b.setAttribute('aria-checked', String(on)); b.classList.toggle('on', on); b.firstChild.textContent = (on ? '✓ ' : '') + b.dataset.label; };
    const row = (label, sub, {on = false, disabled = false, danger = false, search = '', toggle} = {}) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'need-row' + (on ? ' on' : '') + (danger ? ' danger' : '');
      b.setAttribute('role', 'menuitemcheckbox');
      b.setAttribute('aria-checked', String(on));
      b.dataset.search = search; b.dataset.label = label;
      b.style.cssText = 'display:block;width:100%;min-height:44px;text-align:left';
      const t = document.createElement('span'); t.textContent = (on ? '✓ ' : '') + label;
      b.append(t);
      if(sub){ const s = document.createElement('small'); s.textContent = sub; s.style.cssText = 'display:block;font-weight:400;opacity:.7;font-size:11px'; b.append(s); }
      if(disabled){ b.setAttribute('aria-disabled', 'true'); b.style.opacity = '.55'; b.style.cursor = 'not-allowed'; }
      else b.addEventListener('click', () => toggle(b));
      pop.append(b);
      return b;
    };
    for(const ref of unresolved) row('Remove “' + ref + '”', 'matches no milestone', {danger: true, toggle: b => {
      refs = refs.filter(r => r !== ref); apply(refs); b.remove();
    }});
    let input = null;
    if(rows.length > SEARCH_ABOVE){
      input = document.createElement('input');
      input.type = 'search'; input.placeholder = 'Find a milestone'; input.setAttribute('aria-label', 'Find a milestone');
      input.style.cssText = 'margin:2px;padding:10px;font:inherit;font-size:16px;border:1px solid var(--border);background:var(--card);color:var(--ink)';
      pop.insertBefore(input, pop.firstChild);
    }
    const buttons = rows.map(r => row(r.label, r.reason ? r.sub + ' · ' + r.reason : r.sub, {on: r.on, disabled: !!r.reason, search: r.search, toggle: b => {
      const on = b.getAttribute('aria-checked') !== 'true';
      refs = on ? [...refs, r.label] : refs.filter(x => !r.drops.includes(x) && key(x) !== key(r.label));
      mark(b, on); apply(refs);
    }}));
    if(!rows.length){ const e = document.createElement('div'); e.textContent = 'No other milestones yet'; e.style.padding = '10px'; pop.append(e); }
    if(input) input.addEventListener('input', () => {
      const q = key(input.value);
      for(const b of buttons) b.hidden = !!q && !b.dataset.search.includes(q);
    });
    api.mount(pop, {items: 'button.need-row'});
    if(input) input.focus();
  };
}
