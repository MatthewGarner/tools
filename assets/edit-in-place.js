/* Edit-in-place: interactions on the rendered diagram become text edits.
   attach(preview, {kinds, onCommit}) — kinds: {kindName: {validate(v), placeholder?}};
   editable elements carry data-edit (kind), data-line (source line), data-raw
   (exact source component, pre-filled). Commit calls onCommit(kind, line, raw, value, el)
   — el is the clicked element, for apps whose targets carry extra data- payload;
   the app owns the line rewrite + editor dispatch (undoable).

   The returned openAt() is for an add action that has just re-rendered the
   artefact. It finds ONE fresh target by its exact, caller-owned identity
   ({kind, line, data}), never parses or normalises a source line, and opens
   the same interaction a direct click on that target would — a plain input
   for most kinds, but a popover/menu/cycle picker for any kind whose spec
   carries one (spec.menu/spec.cycle/spec.options), same as open() always has.
   It deliberately waits for the normal CodeMirror → debounced render pipeline
   rather than poking the editor. */
import {trapPopoverFocus} from './popover-focus.js';
export {trapPopoverFocus};

/* Clamp after append; SVG keyboard focus can leave its trigger offscreen. */
function clampToViewport(el, rect){
  const {width: w, height: h} = el.getBoundingClientRect();   /* fractional: offsetWidth rounds down and let a menu overshoot by under a pixel */
  let x = parseFloat(el.style.left), y = parseFloat(el.style.top);
  x = Math.min(Math.max(8, x), Math.max(8, innerWidth - w - 8));
  if(y + h > innerHeight - 8) y = Math.max(8, rect.top - h - 6);
  y = Math.max(8, Math.min(y, innerHeight - h - 8));
  el.style.left = x + 'px';
  el.style.top = y + 'px';
}

let errUid = 0;

/* The house card-menu shape — currently called only by tree; why imports
   `cardMenu` but builds its own menu rows by hand instead (why/app-menu.js),
   so that import is dead (left alone; not this fix's job). Rename first, one
   type-specific field row (`field` — a {label, opens} spec), an
   ＋ Add action, and a danger Remove last. Building all six per-node-kind menus
   from this keeps the row order and the ＋ (U+FF0B) glyph from drifting between
   tools. `add` is the noun after "＋ Add "; `remove` defaults to "Remove branch"
   (leaf/terminal nodes pass "Remove"). The onCommit guards match the resulting
   '✖'-prefixed sentinels: startsWith('✖＋ Add') and the exact Remove strings. */
export function cardMenu({field, add, remove = 'Remove branch', extra}){
  /* `extra` (optional): (el) => extra rows spliced in after the field row —
     e.g. tree's priced-insistence walk (B3) adds "Explore success odds…"/
     "Explore payoff…" commit rows, and fills the leaf-p hole ("Edit
     probability…") for kinds whose `field` slot is already taken by value.
     Wrapping the menu in a function only when `extra` is supplied keeps every
     existing call site (no `extra`) byte-identical — same static array as before.
     `field` may also be a function (el) => row | falsy, for a row that's only
     sometimes honest to offer (tree's cardmenu-chance: "Edit probability…"
     means nothing on a node whose own parent isn't chance-kind) — a falsy
     result omits the row entirely rather than opening a dead popover. */
  const dynamic = !!extra || typeof field === 'function';
  const build = el => {
    const rows = [{label: 'Rename…', opens: 'label'}];
    const f = typeof field === 'function' ? field(el) : field;
    if(f) rows.push(f);
    if(extra) rows.push(...extra(el));
    rows.push({label: '＋ Add ' + add, action: true});
    rows.push({label: remove, action: true, danger: true});
    return rows;
  };
  return {menu: dynamic ? build : build()};
}

export function attachEditInPlace(preview, {kinds, onCommit, hitSlop = 0}){
  let active = null;   // {input, el, away, errEl, onCancel}
  let missStatus = null;
  /* shared sr-only live region — openAt/focusAt's "couldn't find a fresh
     target" message and open()'s "nothing here can act on that" safety net
     (Part 3, below) are the same kind of announcement, just different text */
  function announce(msg){
    if(!missStatus){
      missStatus = document.createElement('div');
      missStatus.className = 'sr-only';
      missStatus.setAttribute('role', 'status');
      missStatus.setAttribute('aria-live', 'polite');
      document.body.appendChild(missStatus);
    }
    missStatus.textContent = '';
    requestAnimationFrame(() => { missStatus.textContent = msg; });
  }
  function announceMiss(){ announce('The new item cannot be opened here. Focus stays on the original control.'); }

  /* A commit repaints the artefact and the repaint drops focus. Hand it back by identity: the same item (data-key, else
     source line); after a removal the next item, else the previous, else the add control. Never from a reader who moved on. */
  const visible = e => e.isConnected && e.getClientRects().length > 0;
  const editsOf = kind => [...preview.querySelectorAll('[data-edit]')].filter(e => e.dataset.edit === kind && visible(e));
  const keyOf = e => e.closest('[data-key]')?.dataset.key ?? e.dataset.key;
  function snapshot(el){
    if(!el || !el.dataset || el.dataset.edit == null || el.dataset.line == null || !preview.contains(el)) return null;
    const list = editsOf(el.dataset.edit);
    return {el, kind: el.dataset.edit, line: el.dataset.line, key: keyOf(el), index: list.indexOf(el)};
  }
  function findAfter(snap, removed){
    if(removed){
      const list = editsOf(snap.kind);
      return list[snap.index] || list[snap.index - 1] || editsOf('additem')[0] || null;
    }
    const same = editsOf(snap.kind);
    let found = null;
    if(snap.key){
      const byKey = same.filter(e => keyOf(e) === snap.key);
      if(byKey.length === 1) found = byKey[0];
    }
    if(!found){
      const atLine = same.filter(e => e.dataset.line === snap.line);
      if(atLine.length === 1) found = atLine[0];
    }
    /* a figure that is not a Tab stop cannot take focus: the row's own menu button identifies the same item */
    if(found && found.hasAttribute('tabindex')) return found;
    const card = editsOf('cardmenu').filter(e => e.dataset.line === snap.line);
    return card.length === 1 ? card[0] : found;
  }
  function restoreFocus(snap, removed){
    if(!snap) return;
    const t0 = performance.now();
    const attempt = () => {
      if(snap.el.isConnected){          // not repainted yet; if it never is (a view-state edit) focus never left
        if(performance.now() - t0 < 600) requestAnimationFrame(attempt);
        return;
      }
      const ae = document.activeElement;
      if(ae && ae !== document.body && ae.isConnected) return;   // the reader has moved on
      findAfter(snap, removed)?.focus({preventScroll: true});
    };
    requestAnimationFrame(attempt);
  }
  function commitAndRestore(kind, line, raw, value, el){
    const removed = kind === 'removeitem' || /^(✖Remove|×$)/.test(String(value));
    const snap = kind === 'additem' ? null : snapshot(el);   // an add's caller focuses the NEW item itself
    onCommit(kind, line, raw, value, el);
    restoreFocus(snap, removed);
  }

  function close(restore = true){
    if(!active) return;
    const {input, away, el, errEl} = active;
    if(away) document.removeEventListener('pointerdown', away, true);
    active = null;          // null first: input.remove() fires blur synchronously
    input.remove();
    if(errEl) errEl.remove();
    /* restore focus to the trigger — it's tabindex="0" now (keyboard-fix),
       so a keyboard/AT user lands back where they started instead of at
       document.body. Deferred + guarded: close() can run from the capturing
       "away" pointerdown listener (clicking a DIFFERENT control to dismiss),
       from an input's blur (focus already moving elsewhere), or right before
       a commit that itself grabs focus on purpose (e.g. tree/wardley focus
       the editor to pre-select a new item's placeholder) — calling .focus()
       synchronously, or unconditionally even deferred, steals that gesture
       (confirmed empirically both ways: a chip's click handler never ran,
       and separately the editor lost its placeholder selection). A macrotask
       runs after the browser finishes the current gesture, and by then
       activeElement is <body> ONLY if nothing else claimed focus in the
       meantime — that's the one case a genuine dismiss (Escape, or a blur
       with nowhere to go) actually needs restoring. */
    if(restore && el && typeof el.focus === 'function') setTimeout(() => {
      if(!active && document.activeElement === document.body) el.focus();
    }, 0);
  }
  /* Build a popover of menu rows at `rect`. `activeEl` is the SVG trigger the
     popover belongs to — used by opens/action rows for their data-line/edit
     payload and as the focus-restore target. Rows: opens | action | commit
     (self-contained {kind,line,oldRaw,value}) | submenu (nested rows). Shared
     by the top-level menu open and every submenu row so there's one build path. */
  function renderPopoverRows(rows, rect, activeEl){
    const pop = document.createElement('div');
    pop.className = 'eip-pop';
    pop.setAttribute('role', 'menu');
    pop.style.left = rect.left + 'px';
    pop.style.top = (rect.bottom + 4) + 'px';
    /* a menu of tick rows is left with Done, Escape or a tap outside */
    if(rows.some(r => r.keepOpen)) rows = [...rows, {label: 'Done', done: true}];
    for(const row of rows){
      const b = document.createElement('button');
      b.setAttribute('role', 'menuitem');
      b.textContent = row.label;
      if(row.danger) b.classList.add('danger');
      if(row.on) b.classList.add('on');
      if(row.keepOpen){ b.setAttribute('role', 'menuitemcheckbox'); b.setAttribute('aria-checked', String(!!row.on)); }
      b.addEventListener('click', () => {
        if(row.commit && row.keepOpen){
          /* a tick row: the menu stays open, the mark flips here, and focus stays on this row.
             The commit may repaint the trigger away; its data-* are still read from the detached node. */
          const on = !b.classList.contains('on');
          b.classList.toggle('on', on);
          b.setAttribute('aria-checked', String(on));
          commitAndRestore(row.commit.kind, row.commit.line, row.commit.oldRaw || '', row.commit.value, activeEl);
        } else if(row.done){
          close();
        } else if(row.commit){
          close();
          commitAndRestore(row.commit.kind, row.commit.line, row.commit.oldRaw || '', row.commit.value, activeEl);
        } else if(row.opens){
          /* HTML-hosted targets (risk verdict blocks) have no svg ancestor —
             fall back to the attach container so opens works on both renditions */
          const root = activeEl.closest('svg') || preview;
          const t = root.querySelector('[data-line="' + activeEl.dataset.line + '"][data-edit="' + row.opens + '"]' + (row.sel || ''));
          /* The selected Field target owns Escape focus. */
          close(false);
          /* forceInput: true — the menu's own "opens" row is the precise-entry
             path (C5), so it must always land in the real text popover even
             when the target also carries a spec.custom (e.g. tree's hot-number
             slider intercept) that would otherwise redirect a plain open(). */
          if(t) open(t, {forceInput: true});
          /* A menu-only renderer has no inline sibling even when the field IS
             authored. Card triggers may therefore carry field-specific raw
             values (`data-label-raw`, `data-value-raw`, etc.); use the one
             named by the row before falling back to empty for a genuinely
             unset field. This keeps Rename/Edit prefilled without bringing
             tiny inline targets back on coarse pointers. */
          else open(activeEl, {kind: row.opens,
            raw: activeEl.dataset[row.opens + 'Raw'] || '', forceInput: false});
        } else if(row.panel){
          /* a lazily loaded panel (a checklist, say): builds its own popover and mounts it through the same seam */
          const r = b.getBoundingClientRect();
          close();
          Promise.resolve(row.panel()).then(build => build(r, {mount: (pop, o) => mountPopover(pop, r, activeEl, o), close,
            commit: (kind, value) => { close(); commitAndRestore(kind, +activeEl.dataset.line, '', value, activeEl); },
            commitKeep: (kind, value) => commitAndRestore(kind, +activeEl.dataset.line, '', value, activeEl)}));
        } else if(row.submenu){
          const r = b.getBoundingClientRect();        // capture BEFORE close() disposes the button
          close();
          renderPopoverRows(row.submenu, r, activeEl); // sub-popover; same focus-restore target
        } else {                                       // action row
          /* action rows (＋ Add…/Remove…) deliberately read activeEl.dataset.edit/
             .raw directly rather than going through open()'s opts.kind/opts.raw
             override system above — they never call open() at all, and they act
             on the CARD-MENU's own node (its kind, its line, its raw), not on
             any particular field. There is no "missing target" concept for an
             action row to fall back from. */
          close();
          commitAndRestore(activeEl.dataset.edit, +activeEl.dataset.line, activeEl.dataset.raw || '', '✖' + row.label, activeEl);
        }
      });
      pop.appendChild(b);
    }
    mountPopover(pop, rect, activeEl);
  }
  /* Show a built popover with the shared dismiss, clamp and focus behaviour. */
  function mountPopover(pop, rect, activeEl, focusOptions){
    document.body.appendChild(pop);
    clampToViewport(pop, rect);
    const away = e => { if(!pop.contains(e.target)) close(); };
    active = {input: pop, el: activeEl, away, ignoreScrollUntil: performance.now() + 100};
    document.addEventListener('pointerdown', away, true);
    trapPopoverFocus(pop, close, focusOptions);
  }
  /* coarse-pointer cycle popover (Rule 1): a multi-value cycle → marked option
     buttons that commit the picked value (empty value reads as "none"); a ['×']
     remove cycle → a single danger button that commits '×'. Positioned + dismissed
     like the choice popover; the app's onCommit maps the value exactly as a fine
     click would, so no per-tool changes are needed. */
  function openCyclePopover(el, rect, kind, raw, cyc, isRemove){
    const line = +el.dataset.line;
    const pop = document.createElement('div');
    pop.className = 'eip-pop';
    pop.style.left = rect.left + 'px';
    pop.style.top = (rect.bottom + 4) + 'px';
    if(isRemove){
      const b = document.createElement('button');
      b.textContent = 'Remove'; b.classList.add('danger');
      b.addEventListener('click', () => { close(); commitAndRestore(kind, line, raw, '×', el); });
      pop.appendChild(b);
    } else {
      for(const v of cyc){
        const b = document.createElement('button');
        b.textContent = v || 'none';
        if(v === raw) b.classList.add('on');
        b.addEventListener('click', () => { close(); if(v !== raw) commitAndRestore(kind, line, raw, v, el); });
        pop.appendChild(b);
      }
    }
    document.body.appendChild(pop);
    clampToViewport(pop, rect);
    const away = e => { if(!pop.contains(e.target)) close(); };
    active = {input: pop, el, away, ignoreScrollUntil: performance.now() + 100};
    document.addEventListener('pointerdown', away, true);
    trapPopoverFocus(pop, close);
  }
  function open(el, opts = {}){
    close();
    /* opts.kind/opts.raw (set only by the opens-row fallback above, when the
       precise inline target doesn't exist) override el's own dataset — every
       other read below goes through these two locals rather than back to
       el.dataset.edit/el.dataset.raw, so the override reaches the input
       prefill, the no-change comparison, the commit's oldRaw, options/cycle
       "on" marking, the aria-label and the validate/spec lookup alike. */
    const kind = opts.kind !== undefined ? opts.kind : el.dataset.edit;
    const spec = kinds[kind];
    if(!spec){
      /* never a silent no-op (Part 3, the safety net): announce and stop —
         should be unreachable now that every opens-row either finds its
         target or falls back to a kind that IS in this tool's kinds map,
         but a future menu row naming a kind that never got wired here must
         say so rather than vanish. */
      announce('That option can’t be edited here.');
      return;
    }
    /* A custom hook, checked before cycle/menu/input, lets a tool fully own the
       open gesture for specific instances of a kind — e.g. tree's hot numbers,
       which supersede the popover with a persistent slider (mobile-input C5).
       Returning truthy means "handled, don't open anything else here". Both
       click and Enter/Space call this same open(), so there is never a second,
       bespoke overlay for the intercepted case. opts.forceInput (set only by
       the menu's own "opens" row above) skips the hook, so precise numeric
       entry always has a path even once a tap supersedes it. A no-op for every
       kind that never sets spec.custom — every tool but tree, today.
       NOTE: only kind/raw are overridable — spec.custom(el)/spec.menu(el)/
       spec.placeholder(el) below all still receive the literal `el` passed
       in, unswapped. Under the opens-row fallback that `el` is the CARDMENU
       GROUP, not a field tspan. Harmless today only because tree's one
       spec.custom checks `el.hasAttribute('data-hot')`, which a cardmenu
       group never carries (that attribute lives on hot field tspans only) —
       so the hook always declines and falls through. A future spec.custom/
       menu/placeholder that reads some OTHER el.dataset field would need to
       cope with `el` meaning "the card's own trigger", not "this field". */
    if(spec.custom && !opts.forceInput && spec.custom(el)) return;
    const rect = el.getBoundingClientRect();
    const raw = opts.raw !== undefined ? opts.raw : (el.dataset.raw || '');
    /* cycle kinds step to the next value on click. On a COARSE pointer a bare tap
       must NOT commit silently (the mis-tap trap): a multi-value cycle opens a
       marked options popover to PICK; a ['×'] remove cycle opens a one-row danger
       confirm. Fine pointers, and a single non-× step sentinel (timeline's wide
       status), keep the instant step. (mobile-input Rule 1) */
    if(spec.cycle){
      const cyc = spec.cycle;
      const isRemove = cyc.length === 1 && cyc[0] === '×';
      if(coarse() && (cyc.length > 1 || isRemove)){ openCyclePopover(el, rect, kind, raw, cyc, isRemove); return; }
      const i = cyc.indexOf(raw);
      commitAndRestore(kind, +el.dataset.line, raw, cyc[(i + 1 + cyc.length) % cyc.length], el);
      return;
    }
    /* menu kinds open a card popover: rows either open another target on the
       same card (data-line routes to the right sibling) or commit a '✖'-prefixed
       action sentinel, same as the actions rows below. spec.menu may be a
       function (el)=>rows, resolved here so it can read the trigger's own
       data- payload (why's assumption submenus need the clicked line). */
    if(spec.menu){
      const rows = typeof spec.menu === 'function' ? spec.menu(el) : spec.menu;
      renderPopoverRows(rows, rect, el);
      return;
    }
    /* choice kinds open a popover menu (options, actions, or both) */
    if(spec.options || spec.actions){
      const pop = document.createElement('div');
      pop.className = 'eip-pop';
      pop.style.left = rect.left + 'px';
      pop.style.top = (rect.bottom + 4) + 'px';
      for(const opt of spec.options || []){
        const b = document.createElement('button');
        b.textContent = opt;
        if(opt === raw) b.classList.add('on');
        b.addEventListener('click', () => {
          const line = +el.dataset.line;
          close();
          if(opt !== raw) commitAndRestore(kind, line, raw, opt, el);
        });
        pop.appendChild(b);
      }
      /* action rows (e.g. Remove) commit a '✖'-prefixed sentinel the app maps
         to a rewrite; a bare string is a danger row, {label, danger} spells it out */
      if(spec.actions && spec.actions.length){
        if(spec.options && spec.options.length){
          const sep = document.createElement('div');
          sep.className = 'eip-sep';
          pop.appendChild(sep);
        }
        for(const a of spec.actions){
          const act = typeof a === 'string' ? {label: a, danger: true} : a;
          const b = document.createElement('button');
          b.textContent = act.label;
          if(act.danger) b.classList.add('danger');
          b.addEventListener('click', () => {
            const line = +el.dataset.line;
            close();
            commitAndRestore(kind, line, raw, '✖' + act.label, el);
          });
          pop.appendChild(b);
        }
      }
      document.body.appendChild(pop);
      clampToViewport(pop, rect);
      const away = e => { if(!pop.contains(e.target)) close(); };
      active = {input: pop, el, away, ignoreScrollUntil: performance.now() + 100};
      document.addEventListener('pointerdown', away, true);
      trapPopoverFocus(pop, close);
      return;
    }
    const input = document.createElement('input');
    input.className = 'eip-input';
    input.value = raw;
    input.setAttribute('aria-label', 'Edit ' + kind);
    if(spec.inputmode) input.inputMode = spec.inputmode;   // numeric keypad on phones (Rule 3); dates stay text for `..`
    /* placeholder (documented in the header, now real): static string or (el)=>string —
       the verdict input shows the TOOL's line when nothing is authored yet */
    if(spec.placeholder){
      const p = typeof spec.placeholder === 'function' ? spec.placeholder(el) : spec.placeholder;
      if(p) input.placeholder = p;
    }
    input.style.left = rect.left + 'px';
    input.style.top = (rect.top - 6) + 'px';
    input.style.minWidth = Math.max(rect.width + 34, 96) + 'px';
    document.body.appendChild(input);
    /* always-present error text: empty it is screen-reader-only (so aria-live announces it the moment validate()
       fails); filled, the same sentence is shown beside the field, so a sighted reader is told what is wrong too. */
    const errEl = document.createElement('div');
    errEl.className = 'eip-err';
    errEl.id = 'eip-err-' + (++errUid);
    errEl.setAttribute('aria-live', 'polite');
    document.body.appendChild(errEl);
    input.setAttribute('aria-describedby', errEl.id);
    clampToViewport(input, rect);
    input.focus();
    input.select();
    active = {input, el, errEl, onCancel: opts.onCancel, ignoreScrollUntil: performance.now() + 100};

    const commit = () => {
      if(!active) return;
      const v = input.value;
      if(v.trim() === raw.trim()){ close(); return; }
      if(spec.validate && !spec.validate(v)){
        input.classList.remove('invalid');
        void input.offsetWidth;          // restart the shake
        input.classList.add('invalid');
        input.setAttribute('aria-invalid', 'true');
        const hint = spec.hint || 'try again.';
        errEl.textContent = 'That value is not valid for ' + kind + '. ' + hint.charAt(0).toUpperCase() + hint.slice(1);
        const ir = input.getBoundingClientRect();
        errEl.style.left = Math.max(8, Math.min(ir.left, innerWidth - errEl.offsetWidth - 8)) + 'px';
        errEl.style.top = (ir.bottom + 4) + 'px';
        input.focus();
        return;
      }
      const line = +el.dataset.line;
      close();
      commitAndRestore(kind, line, raw, v.trim(), el);
    };
    input.addEventListener('keydown', e => {
      if(e.key === 'Enter'){ e.preventDefault(); commit(); }
      else if(e.key === 'Escape'){
        e.preventDefault();
        const cancel = active?.onCancel;
        close();
        if(cancel) cancel();
      }
      e.stopPropagation();
    });
    /* a revision in progress silences the stale error rather than leaving a
       screen reader stuck on an announcement that may no longer apply */
    input.addEventListener('input', () => {
      if(!input.classList.contains('invalid')) return;
      input.classList.remove('invalid');
      input.removeAttribute('aria-invalid');
      errEl.textContent = '';
    });
    input.addEventListener('blur', commit);
  }

  const coarse = () => matchMedia('(pointer: coarse)').matches;
  /* hitSlop (px, fine pointers only): drawn numbers and labels are 9-11px tall, hard to hit. A press within the slop of a text
     target opens it, the nearest first, without changing how anything is drawn. A target the pointer is actually on wins. */
  const slopTarget = (x, y) => {
    if(!hitSlop || coarse()) return null;
    let best = null, bestD = Infinity;
    for(const t of preview.querySelectorAll('tspan[data-edit],text[data-edit]')){
      for(const r of t.getClientRects()){
        if(x < r.left - 4 || x > r.right + 4 || y < r.top - hitSlop || y > r.bottom + hitSlop) continue;
        const d = Math.abs(y - (r.top + r.bottom) / 2) + Math.max(0, r.left - x, x - r.right);
        if(d < bestD){ bestD = d; best = t; }
      }
    }
    return best;
  };
  if(hitSlop){
    let frame = 0;
    preview.addEventListener('pointermove', e => {
      if(e.pointerType === 'touch' || frame) return;
      const x = e.clientX, y = e.clientY, over = e.target;
      frame = requestAnimationFrame(() => { frame = 0; preview.classList.toggle('edit-near', !!slopTarget(x, y) && !(over.closest && over.closest('[data-edit]'))); });
    }, {passive: true});
  }
  preview.addEventListener('click', e => {
    let el = e.target.closest && e.target.closest('[data-edit]');
    if(hitSlop && !(el && el.matches('tspan,text'))){ const near = slopTarget(e.clientX, e.clientY); if(near) el = near; }
    if(!el || !preview.contains(el)) return;
    /* coarse pointers are menu-first: a tap on an in-card field opens that
       card's menu (which routes to the same field at a 44px row) instead of
       the field, and can't silently cycle a status pill. Gate on the tap
       landing inside the menu's own hit-rect, so a field that shares the line
       but lives elsewhere (map's readout panel) keeps its direct edit; `data-in-menu`
       marks a field that belongs to the card but sits beside its hit-rect. Fine
       pointers are unchanged. */
    if(coarse() && !el.hasAttribute('data-menu') && el.dataset.line != null){
      const svg = el.closest('svg');
      if(svg) for(const m of svg.querySelectorAll('[data-menu][data-line="' + el.dataset.line + '"]')){
        const r = (m.querySelector('[data-hit]') || m).getBoundingClientRect();
        if(el.hasAttribute('data-in-menu') || e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom){ el = m; break; }
      }
    }
    e.preventDefault();
    open(el);
  });
  /* keyboard equivalent: every [data-edit] target carries tabindex="0" at
     render time — Enter/Space fires the same open() the click path calls. */
  preview.addEventListener('keydown', e => {
    if(e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
    const el = e.target.closest && e.target.closest('[data-edit]');
    if(el && preview.contains(el)){ e.preventDefault(); open(el); }
  });
  /* page scrolls close the editor; scrolls INSIDE it (select() on an
     overflowing prefill scrolls the input's own content) must not */
  window.addEventListener('scroll', e => {
    /* Focusing a fresh popover button can cause the browser to scroll it into
       view. That is not a user dismissal; ignore that short settling scroll,
       then retain the normal close-on-real-page-scroll rule. */
    if(active && e.target !== active.input && performance.now() >= active.ignoreScrollUntil) close();
  }, true);

  const isVisible = el => el.isConnected && preview.contains(el) && el.getClientRects().length > 0;
  const matchesTarget = (el, target) => {
    if(el.dataset.edit !== target.kind || el.dataset.line !== String(target.line)) return false;
    return Object.entries(target.data || {}).every(([key, value]) => el.dataset[key] === String(value));
  };
  /* Wait through the app's ordinary render cadence (normally 120ms debounce +
     rAF). A target is accepted only once, connected, visible, and exact; an
     ambiguous or missing target is a safe failure, never a fallback to the DSL. */
  function openAt(target, {origin = document.activeElement, onCancel, onMiss, openAs, timeout = 500} = {}){
    if(!target || !target.kind || target.line === undefined || target.line === null) return Promise.resolve(false);
    const started = performance.now();
    return new Promise(resolve => {
      const attempt = () => {
        const hits = [...preview.querySelectorAll('[data-edit]')]
          .filter(el => isVisible(el) && matchesTarget(el, target));
        if(hits.length === 1){ open(hits[0], {...(openAs || {}), forceInput: true, onCancel}); resolve(true); return; }
        if(performance.now() - started < timeout){ requestAnimationFrame(attempt); return; }
        if(origin?.isConnected && typeof origin.focus === 'function') origin.focus({preventScroll: true});
        announceMiss();
        if(onMiss) onMiss();
        resolve(false);
      };
      requestAnimationFrame(attempt);
    });
  }
  /* Pre-entry adds have already committed their name in an artefact input. They
     need the same exact fresh-target guarantee, but must not open a second text
     field after the source insertion. */
  function focusAt(target, {origin = document.activeElement, onMiss, timeout = 500} = {}){
    if(!target || !target.kind || target.line === undefined || target.line === null) return Promise.resolve(false);
    const started = performance.now();
    return new Promise(resolve => {
      const attempt = () => {
        const hits = [...preview.querySelectorAll('[data-edit]')]
          .filter(el => isVisible(el) && matchesTarget(el, target));
        if(hits.length === 1){ hits[0].focus({preventScroll: true}); resolve(true); return; }
        if(performance.now() - started < timeout){ requestAnimationFrame(attempt); return; }
        if(origin?.isConnected && typeof origin.focus === 'function') origin.focus({preventScroll: true});
        announceMiss();
        if(onMiss) onMiss();
        resolve(false);
      };
      requestAnimationFrame(attempt);
    });
  }
  return {close, openAt, focusAt};
}
