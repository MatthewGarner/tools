/* The Needs… checklist: every other item, title with lane and horizon beneath, a tick for
   what this item needs. Loaded only when the row is opened. Pure data in (the model and the
   item), DOM out, one commit: the whole list of titles as JSON ("needsset"). */
import {needTitleOk} from './edit-links.js';
import {keyOk} from './parse.js';

const SEARCH_ABOVE = 8;
const key = t => t.trim().toLowerCase();

/* items that need `goal`, directly or through others: adding them as a need would close a loop */
function waitsOn(items, start, goal){
  const seen = new Set(), stack = [start];
  while(stack.length){
    const u = stack.pop();
    if(u === goal) return true;
    if(seen.has(u)) continue;
    seen.add(u);
    for(const n of items[u].needs || []) stack.push(n.index);
  }
  return false;
}

/* The rows, as plain data so a test can read them without a DOM. */
export function needsChoices(model, item){
  const items = model.items, me = items.indexOf(item);
  const refs = item.needRefs || [];
  const written = new Set((item.needs || []).flatMap(n => n.refs || []));
  const titles = new Map();
  for(const it of items) titles.set(key(it.title), (titles.get(key(it.title)) || 0) + 1);
  const keys = new Map();
  for(const it of items) if(it.key) keys.set(key(it.key), (keys.get(key(it.key)) || 0) + 1);
  const unresolved = refs.filter(r => !written.has(r)).map(ref => ({ref, label: ref, sub: 'matches no item', next: refs.filter(r => r !== ref)}));
  const rows = items.map((it, j) => {
    if(j === me) return null;
    const on = (item.needs || []).some(n => n.index === j);
    const sub = [it.lane, model.horizons[it.h]].filter(Boolean).join(' · ');
    /* a tracker key survives a rename, so it is what gets written when the item has one that names it alone */
    const byKey = !!it.key && keyOk(it.key) && keys.get(key(it.key)) === 1 && needTitleOk(it.key);
    const write = byKey ? it.key : it.title;
    let reason = '';
    if(!on){
      if(byKey) reason = waitsOn(items, j, me) ? 'would make a loop: it already waits on this item' : '';
      else if(titles.get(key(it.title)) > 1) reason = 'another item has this title: rename one first';
      else if(!needTitleOk(it.title)) reason = 'this title cannot be written inside a tag';
      else if(waitsOn(items, j, me)) reason = 'would make a loop: it already waits on this item';
    }
    const dropRefs = (item.needs || []).find(n => n.index === j)?.refs || [];
    return {index: j, label: it.title, title: it.title, key: it.key || null, write, drop: dropRefs, sub, on, reason, search: key([it.title, it.lane, model.horizons[it.h]].join(' ')),
      next: on ? refs.filter(r => !dropRefs.includes(r)) : [...refs, write]};
  }).filter(Boolean);
  return {unresolved, rows};
}

/* The list of written titles after ticking or unticking a row, given the list as it stands now. The panel stays
   open across ticks, so each one is worked out from what the last one wrote, never from what the menu opened with. */
export const nextNeeds = (refs, row, on) => on
  ? refs.filter(r => !row.drop.includes(r) && key(r) !== key(row.title) && !(row.key && key(r) === key(row.key)))
  : [...refs, row.write || row.title];

export function needsPanel(model, item){
  return (rect, api) => {
    const {unresolved, rows} = needsChoices(model, item);
    const pop = document.createElement('div');
    pop.className = 'eip-pop eip-needs';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', 'Needs for ' + item.title);
    pop.style.left = rect.left + 'px';
    pop.style.top = (rect.bottom + 4) + 'px';
    pop.style.maxWidth = 'min(360px, calc(100vw - 16px))';
    /* a tick is one undoable edit and the checklist stays open, so several links are set in one visit */
    let refs = [...(item.needRefs || [])];
    const choose = next => { refs = next; api.commitKeep('needsset', JSON.stringify(next)); };
    const row = (label, sub, {on = false, disabled = false, danger = false, next, search = '', pick = null} = {}) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'need-row' + (on ? ' on' : '') + (danger ? ' danger' : '');
      b.setAttribute('role', 'menuitemcheckbox');
      b.setAttribute('aria-checked', String(on));
      b.dataset.search = search;
      b.style.cssText = 'display:block;width:100%;min-height:44px;text-align:left';
      const t = document.createElement('span'); t.textContent = (on ? '✓ ' : '') + label;
      const paint = v => { b.classList.toggle('on', v); b.setAttribute('aria-checked', String(v)); t.textContent = (v ? '✓ ' : '') + label; };
      b.append(t);
      if(sub){ const s = document.createElement('small'); s.textContent = sub; s.style.cssText = 'display:block;font-weight:400;opacity:.7;font-size:11px'; b.append(s); }
      if(disabled){ b.setAttribute('aria-disabled', 'true'); b.style.opacity = '.55'; b.style.cursor = 'not-allowed'; }
      else if(pick) b.addEventListener('click', () => { const v = !b.classList.contains('on'); paint(v); choose(nextNeeds(refs, pick, !v)); });
      else b.addEventListener('click', () => { choose(next); b.remove(); });   // removing a reference that matches nothing
      pop.append(b);
      return b;
    };
    if(unresolved.length){
      const h = document.createElement('div'); h.className = 'eip-sep'; h.textContent = ''; 
      for(const u of unresolved) row('Remove “' + u.ref + '”', u.sub, {danger: true, next: u.next});
      pop.append(h);
    }
    let input = null;
    if(rows.length > SEARCH_ABOVE){
      input = document.createElement('input');
      input.type = 'search'; input.placeholder = 'Find an item'; input.setAttribute('aria-label', 'Find an item');
      input.style.cssText = 'margin:2px;padding:10px;font:inherit;font-size:16px;border:1px solid var(--border);background:var(--card);color:var(--ink)';
      pop.insertBefore(input, pop.firstChild);
    }
    const buttons = rows.map(r => {
      const b = row(r.label, r.reason ? r.sub + ' · ' + r.reason : r.sub, {on: r.on, disabled: !!r.reason, next: r.next, search: r.search, pick: r});
      if(r.reason) b.title = r.reason;
      return b;
    });
    if(!rows.length){ const e = document.createElement('div'); e.textContent = 'No other items yet'; e.style.padding = '10px'; pop.append(e); }
    if(input) input.addEventListener('input', () => {
      const q = key(input.value);
      for(const b of buttons) b.hidden = !!q && !b.dataset.search.includes(q);
    });
    const done = document.createElement('button');
    done.type = 'button'; done.className = 'need-done'; done.textContent = 'Done';
    done.style.cssText = 'display:block;width:100%;min-height:44px;text-align:left;font-weight:600';
    done.addEventListener('click', () => api.close());
    pop.append(done);
    api.mount(pop, {items: 'button.need-row, button.need-done'});
    if(input) input.focus();
  };
}
