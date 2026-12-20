import {EditorView} from './vendor/codemirror.js';

// Lines belong to a particular CodeMirror document. Don't pair a new caret
// with an old picture while typing is debounced or a simulation finishes.
export function linkSource({editor, preview, noun, itemAt, open, reveal, refresh}){
  const {view} = editor;
  const bar = document.createElement('div'), number = document.createElement('span');
  const button = document.createElement('button');
  bar.className = 'source-location';
  button.type = 'button';
  button.textContent = 'Show in ' + noun;
  button.title = 'Go to the item on this line (Alt+Enter)';
  button.setAttribute('aria-keyshortcuts', 'Alt+Enter');
  button.disabled = true;
  bar.append(number, button);
  view.dom.parentNode.prepend(bar);
  let painted, mark;

  function currentLine(){
    const {doc, selection:{main}} = view.state;
    const line = doc.lineAt(main.from);
    return main.to <= line.to ? line.number - 1 : -1;
  }
  function target(line){
    return preview.querySelector('[data-menu][data-line="' + line + '"]');
  }
  function frame(menu){
    return menu?.closest('[data-tree-node],[data-memo-row],[data-register-row]') || menu;
  }
  function highlight(next){
    if(next === mark) return;
    if(mark){
      mark.classList.remove('source-mark');
      mark.style.removeProperty('outline-color');
    }
    mark = next;
    if(mark){
      // A custom palette or Spotlight's side column can invert the paper.
      mark.style.outlineColor = mark.querySelector('text[fill]')?.getAttribute('fill') || '';
      mark.classList.add('source-mark');
    }
  }
  function update(){
    const line = currentLine(), text = line < 0 ? 'Selection' : 'Line ' + (line+1);
    if(number.textContent !== text) number.textContent = text;
    if(painted !== view.state.doc){ highlight(null); return; }
    const linked = line >= 0 && itemAt(line);
    button.disabled = !linked;
    const menu = linked ? target(line) : null;
    highlight(menu && (view.hasFocus || menu === document.activeElement) ? frame(menu) : null);
  }
  function go(){
    // Even a shortcut immediately after typing must use the new drawing.
    if(painted !== view.state.doc) refresh();
    if(painted !== view.state.doc) return;
    const line = currentLine(), item = line >= 0 && itemAt(line);
    if(!item) return;
    reveal?.(item);
    const menu = target(line);
    if(!menu) return;
    menu.focus({preventScroll:true});
    const card = frame(menu);
    highlight(card);
    card.scrollIntoView({block:'center',inline:'nearest'});
    if(card !== menu) menu.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  button.addEventListener('click', go);
  view.dom.addEventListener('keydown', e => {
    if(e.key === 'Enter' && e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.isComposing){
      e.preventDefault();
      go();
    }
  }, true);
  preview.addEventListener('focusout', () => highlight(null));
  editor.onSelection(update, {top:48});

  return {
    painted(){ painted = view.state.doc; update(); },
    show(line){
      if(painted !== view.state.doc) return;
      const item = itemAt(line);
      if(!item) return;
      open();
      const {text,from} = view.state.doc.line(line + 1);
      // Select only a contiguous authored label. If annotations split it,
      // leave a caret instead of replacing a tag, lane or probability.
      const start = item.start(text);
      const anchor = from + start;
      const head = anchor + (text.startsWith(item.label,start) ? item.label.length : 0);
      view.focus();
      view.dispatch({selection:{anchor,head}});
      // Let CodeMirror measure a newly visible or virtualised editor before
      // centring. Never scroll back if the reader has already moved on.
      const {selection} = view.state;
      requestAnimationFrame(() => {
        if(view.hasFocus && view.state.selection === selection)
          view.dispatch({effects:EditorView.scrollIntoView(anchor,{y:'center'})});
      });
    },
  };
}
