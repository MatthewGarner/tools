import {scanFences} from '../../volvelle/notation.js';
import {changeSpan,lf} from './draft.js';

const stale='The note changed. Copy your draft and review the latest version.';
const inactive='Return to the original note to apply this draft.';

// Obsidian can also render a transclusion or a virtual section. Only offer
// writes for an exact, unindented block in the active note itself.
export function figureTarget(section,source,tool,readInfo){
 if(!section)return null;
 const {lineStart:start,lineEnd:end,text}=section;
 if(!Number.isInteger(start)||start<0||!Number.isInteger(end)||end<=start)return null;
 const lines=lf(text).split('\n').slice(start,end+1);
 if(!/^(?:`{3,}|~{3,})/.test(lines[0]))return null;
 let block;
 try{[block]=scanFences(lines.join('\n'),readInfo).blocks}catch{return null}
 if(!block||block.start!==0||block.end!==end-start||block.figure.tool!==tool)return null;
 const body=block.figure.source;
 if(lf(source)!==body&&lf(source)!==body+'\n')return null;
 return {start,body,text,close:block.close};
}

// The editor has its own undo stack. Reading view instead uses an atomic
// compare and replace, including a new comparison when undo is requested.
export async function updateFigure(app,host,file,path,target,draft){
 const view=app.workspace.activeLeaf?.view;
 const mode=view?.getMode?.();
 function check(){
  if(app.workspace.activeLeaf?.view!==view||view?.file!==file||file.path!==path||
    view.getMode()!==mode||!view.containerEl.contains(host))throw Error(inactive);
 }
 check();
 const next=lf(draft);
 if(next.split('\n').some(line=>target.close.test(line)))throw Error('The draft would close its Markdown block.');
 const {start,removed,added}=changeSpan(target.body,next);
 if(!removed.length&&!added.length)throw Error('No changes to apply.');
 const line=target.start+1+start;
 if(mode==='source'){
  const editor=view.editor;
  if(lf(editor.getValue())!==lf(target.text))throw Error(stale);
  editor.replaceRange(added.map(s=>s+'\n').join(''),{line,ch:0},{line:line+removed.length,ch:0});
  return;
 }
 if(mode!=='preview')throw Error(inactive);
 let before,after;
 await app.vault.process(file,current=>{
  check();
  if(lf(current)!==lf(target.text)||lf(view.getViewData())!==lf(current))throw Error(stale);
  const lines=current.match(/[^\r\n]*(?:\r\n?|\n|$)/g);
  const eol=lines[target.start].match(/[\r\n]+$/)[0];
  const replacements=added.map((s,i)=>s+(i<removed.length?lines[line+i].match(/[\r\n]+$/)[0]:eol));
  lines.splice(line,removed.length,...replacements);
  before=current;after=lines.join('');
  return after;
 });
 return ()=>app.vault.process(file,current=>{
  // The old host is normally gone by now. Require the same reading pane
  // and exactly the bytes just written before undoing the one edit.
  if(app.workspace.activeLeaf?.view!==view||view.file!==file||file.path!==path||view.getMode()!==mode)throw Error(inactive);
  if(current!==after||lf(view.getViewData())!==lf(after))throw Error(stale);
  return before;
 });
}
