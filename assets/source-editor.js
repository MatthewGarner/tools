// Keep the landing page free of CodeMirror. As in Timeline, an edit starts
// loading it. Replay edits in order so opening source preserves undo history.
export function sourceEditor(parent, importer, onChange){
  let live, loading, initial='', apply;
  const pending=[];
  function load(){
    if(!loading)loading=importer().then(module=>{
      live=module.createEditor({parent,doc:initial,onChange});
      apply=module.applyLineOps;
      for(const {text,event} of pending.splice(0))live.setText(text,event);
      return live;
    }).catch(error=>{
      loading=null;
      document.querySelector('.tool-status').textContent='Could not load the editor. Choose Edit source to retry.';
      throw error;
    });
    return loading;
  }
  const prepare=()=>load().catch(()=>{});
  const editor={
    load,prepare,
    async focus(){
      // A slow editor import must not steal focus back from the File menu.
      const origin=document.activeElement;
      const ready=await prepare();
      if(ready&&document.activeElement===origin&&parent.getClientRects().length)ready.view.focus();
    },
    get view(){return live?.view},
    getText:()=>live?live.getText():pending.at(-1)?.text??initial,
    seed(text){
      if(live)return live.setText(text);
      initial=text;
      onChange();
    },
    setText(text,event='input.complete'){
      if(live)return live.setText(text,event);
      if(editor.getText()===text)return;
      pending.push({text,event});
      onChange();
      prepare();
    },
    apply(ops,compose){
      if(live)return apply(editor,ops);
      editor.setText(compose(editor.getText(),ops));
    },
    undo(){
      if(live)return live.undo();
      if(!pending.length)return false;
      pending.pop();
      onChange();
      return true;
    },
    replaceLine:(...args)=>live.replaceLine(...args),
    insertLinesAfter:(...args)=>live.insertLinesAfter(...args),
  };
  return editor;
}
