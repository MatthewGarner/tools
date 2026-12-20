/* Shared CodeMirror core for the DSL tools: one theme, one extension set,
   one line-edit API. Tools own only their language definition and highlight
   accents (token colours differ per DSL — only keyword/comment are universal). */
import {EditorState, Compartment, EditorView, keymap, drawSelection,
  highlightActiveLine, defaultKeymap, history, historyKeymap,
  StreamLanguage, syntaxHighlighting, HighlightStyle, tags}
  from './vendor/codemirror.js';

export {StreamLanguage, Compartment, tags};

/* Most DSL editors are just a language + highlight accents on the shared core —
   makeEditor collapses that wrapper (roadmap keeps its own: dynamic horizons). */
export function makeEditor({lang, highlights = [], indentBar = false}){
  return ({parent, doc, onChange}) =>
    createEditorCore({parent, doc, onChange, langExtension: lang,
      extraHighlights: highlights, indentBar});
}

/* ---- indentation: the DSLs speak 2-space indents; Tab/Shift-Tab move whole
   lines by one unit (Matt's 2026-07-06 usability note). Pure core, view shims. */
export const INDENT_UNIT = '  ';
export function indentChanges(state, dir){
  const changes = [];
  const seen = new Set();
  for(const r of state.selection.ranges){
    const fromL = state.doc.lineAt(r.from).number, toL = state.doc.lineAt(r.to).number;
    for(let n = fromL; n <= toL; n++){
      if(seen.has(n)) continue;
      seen.add(n);
      const line = state.doc.line(n);
      if(dir > 0) changes.push({from: line.from, insert: INDENT_UNIT});
      else {
        const m = line.text.match(/^(\t| {1,2})/);
        if(m) changes.push({from: line.from, to: line.from + m[0].length});
      }
    }
  }
  return changes.length ? changes : null;
}
const indentCmd = dir => view => {
  const changes = indentChanges(view.state, dir);
  if(!changes) return dir < 0;          // swallow Shift-Tab; let a no-op Tab still indent
  view.dispatch({changes, scrollIntoView: true});
  return true;
};
export const indentMore = indentCmd(1);
export const indentLess = indentCmd(-1);

/* Rule 2 (mobile input): phones have no ⌘Z, so "every edit is an undoable text
   rewrite" needs a visible control. The pinned vendor bundle doesn't export
   undo/redo — but historyKeymap (already imported) carries the Mod-z binding
   whose `run` IS @codemirror/commands' undo; calling it through the keymap
   reuses the shipped bytes instead of rebuilding + re-pinning the vendor.
   Resolved once at module load so a repinned bundle that dropped the binding
   fails loudly at import time, not silently at tap time. */
const undoBinding = historyKeymap.find(k => k.key === 'Mod-z');
if(!undoBinding) throw new Error('editor-common: vendored historyKeymap lost its Mod-z binding');
const undoCmd = undoBinding.run;

export const BASE_HIGHLIGHTS = [
  {tag: tags.keyword, color: 'var(--accent-ink)', fontWeight: '600'},
  {tag: tags.comment, color: 'var(--muted)', opacity: '0.55'},
];

const cmTheme = EditorView.theme({
  '&': {backgroundColor: 'var(--bg)', color: 'var(--ink)', fontSize: '13px',
    border: '1px solid var(--border)', borderRadius: '0', minHeight: '440px'},
  '.cm-content': {fontFamily: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
    padding: '12px 0', lineHeight: '1.6', caretColor: 'var(--ink)'},
  '.cm-line': {padding: '0 12px'},
  '&.cm-focused': {outline: '2px solid var(--accent)', outlineOffset: '2px'},
  '.cm-activeLine': {backgroundColor: 'color-mix(in srgb, var(--ink) 4.5%, transparent)'},
  '.cm-cursor': {borderLeftColor: 'var(--ink)'},
  // Match CodeMirror's focused layer specificity. Its default lavender
  // background otherwise makes light text disappear in the dark theme.
  '.cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground':
    {backgroundColor: 'color-mix(in srgb, var(--accent-ink) 22%, var(--bg))'},
});

/* a change undo must not reach (the vendored bundle exports no Transaction) */
const LOADED = EditorState.create().update({}).constructor.addToHistory.of(false);

export function createEditorCore({parent, doc, langExtension, onChange, extraHighlights = [],
  indentBar = false}){
  /* The #cmhost wrapper's aria-label never reaches CM6's own textbox: lift it onto the
     content element so a screen reader hears "<Tool> source editor". */
  const ariaLabel = parent.getAttribute('aria-label') || undefined;
  /* Tab indents, so the editor is a keyboard trap unless there is a way out: Escape, then Tab, moves focus on (the
     standard CodeMirror convention). It is stated in the editor's accessible description, and works whatever the
     vendored bundle's own tab-focus mode does: the flag is ours. */
  let selectionListener, scrollMargins;
  let escaped = false;
  let fresh = true;
  const tabOut = EditorView.domEventHandlers({
    keydown(e){ if(e.key === 'Escape') escaped = true; else if(e.key !== 'Tab' && !['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) escaped = false; return false; },
    blur(){ escaped = false; return false; },
  });
  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc,
      extensions: [
        ...(ariaLabel ? [EditorView.contentAttributes.of({'aria-label': ariaLabel})] : []),
        EditorView.contentAttributes.of({'aria-description': 'Tab indents. To leave the editor, press Escape, then Tab.'}),
        tabOut,
        langExtension,
        syntaxHighlighting(HighlightStyle.define([...BASE_HIGHLIGHTS, ...extraHighlights])),
        history(),
        drawSelection(),
        highlightActiveLine(),
        /* Tab/Shift-Tab indent (before defaultKeymap so nothing shadows them); Esc, then Tab, leaves. */
        keymap.of([{key: 'Tab', run: view => escaped ? false : indentMore(view), shift: view => escaped ? false : indentLess(view)},
          ...defaultKeymap, ...historyKeymap]),
        cmTheme,
        EditorView.lineWrapping,
        EditorView.scrollMargins.of(() => scrollMargins),
        EditorView.updateListener.of(u => {
          if(u.docChanged){ fresh = false; onChange(); }
          if(u.docChanged || u.selectionSet || u.focusChanged) selectionListener?.();
        }),
      ],
    }),
  });
  if(indentBar){
    /* fingers have no Tab key: two fat buttons, shown only on coarse pointers
       (CSS in workspace.css) */
    const bar = document.createElement('div');
    bar.className = 'cm-indentbar';
    for(const [label, cmd, aria] of [['⇤ outdent', indentLess, 'Outdent line'],
        ['indent ⇥', indentMore, 'Indent line']]){
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.setAttribute('aria-label', aria);
      b.addEventListener('click', () => { cmd(view); view.focus(); });
      bar.appendChild(b);
    }
    parent.insertBefore(bar, parent.firstChild);
  }
  return {
    view,
    onSelection(fn, margins){ selectionListener = fn; scrollMargins = margins; },
    getText: () => view.state.doc.toString(),
    /* the first text into an untouched, empty editor is the page loading: undo must not empty it */
    setText: (text, userEvent) => view.dispatch({changes: {from: 0, to: view.state.doc.length, insert: text}, userEvent,
      annotations: fresh && !view.state.doc.length ? LOADED : undefined}),
    replaceLine(n, text){
      const line = view.state.doc.line(n + 1);
      view.dispatch({changes: {from: line.from, to: line.to, insert: text}});
    },
    getLine(n){ return view.state.doc.line(n + 1).text; },
    /* Diagram recovery retains its focus instead of raising the source editor
       (or the phone keyboard). Source-focused undo retains CodeMirror selection. */
    undo(){
      const origin = document.activeElement;
      const r = undoCmd(view);
      if(origin !== view.contentDOM && document.activeElement === view.contentDOM){
        view.contentDOM.blur();
        if(origin?.isConnected) origin.focus({preventScroll:true});
      }
      return r;
    },
    insertLinesAfter(n, texts){
      const line = view.state.doc.line(n + 1);
      // CM6's history joins a change to the previous undo step only when its userEvent is
      // empty or input.type*/delete*. Any other userEvent makes each add-gesture insert its
      // own undo step, so editor.undo() on Escape-cancel pops exactly this insert.
      view.dispatch({changes: {from: line.to, to: line.to, insert: '\n' + texts.join('\n')},
        userEvent: 'input.complete'});
    },
    removeLine(n){
      const line = view.state.doc.line(n + 1);
      const from = line.from > 0 ? line.from - 1 : line.from;
      const to = line.from > 0 ? line.to : Math.min(line.to + 1, view.state.doc.length);
      view.dispatch({changes: {from, to, insert: ''}});
    },
    removeLines(a, b){   /* inclusive 0-based range, e.g. a whole subtree */
      const first = view.state.doc.line(a + 1), last = view.state.doc.line(b + 1);
      const from = first.from > 0 ? first.from - 1 : first.from;
      const to = first.from > 0 ? last.to : Math.min(last.to + 1, view.state.doc.length);
      view.dispatch({changes: {from, to, insert: ''}});
    },
    dispatchEffects: effects => view.dispatch({effects}),
  };
}

/* Non-contiguous line ops as ONE change set: every range is computed against
   the original doc (no shifting), one dispatch = one history event. Runs of
   ADJACENT deletions coalesce into a single range — per-line delete ranges
   share their boundary newline and CM6 rejects overlapping changes. */
export function lineOpsChanges(state, ops){
  const sorted = [...ops].sort((a, b) => a.line - b.line);
  for(let i = 1; i < sorted.length; i++)
    if(sorted[i].line === sorted[i - 1].line) throw new Error('duplicate line op: ' + sorted[i].line);
  const changes = [];
  for(let i = 0; i < sorted.length; i++){
    const op = sorted[i];
    if(op.text !== null){
      const l = state.doc.line(op.line + 1);       // CM lines are 1-based
      changes.push({from: l.from, to: l.to, insert: op.text});
      continue;
    }
    let end = i;                                    // extend over the run of consecutive deletes
    while(end + 1 < sorted.length && sorted[end + 1].text === null &&
          sorted[end + 1].line === sorted[end].line + 1) end++;
    const first = state.doc.line(op.line + 1), last = state.doc.line(sorted[end].line + 1);
    const from = first.number > 1 ? state.doc.line(first.number - 1).to : first.from;
    const to = first.number > 1 ? last.to : Math.min(last.to + 1, state.doc.length);
    changes.push({from, to, insert: ''});
    i = end;
  }
  return changes;
}
export function applyLineOps(editor, ops){
  editor.view.dispatch({changes: lineOpsChanges(editor.view.state, ops)});
}

/* Insert a line after afterLine and select `select` (or the whole new line).
   This remains the one undoable source dispatch for add flows, but artefacts now
   own the next interaction: callers use the returned zero-based source line to
   open the freshly-rendered in-place field. Focus is opt-in only for legacy
   callers; an artefact add must never move focus into CodeMirror. */
export function insertAndSelect(editor, afterLine, newLine, select, {focus = false} = {}){
  editor.insertLinesAfter(afterLine, [newLine]);
  const ln = editor.view.state.doc.line(afterLine + 2);
  const text = select || newLine;
  const idx = select ? Math.max(0, newLine.indexOf(select)) : 0;
  editor.view.dispatch({selection: {anchor: ln.from + idx, head: ln.from + idx + text.length}});
  // A caller that explicitly asks for the legacy editor flow retains it on a fine pointer.
  if(focus && !matchMedia('(pointer: coarse)').matches) editor.view.focus();
  return {srcLine: afterLine + 1, select: select || newLine};
}
