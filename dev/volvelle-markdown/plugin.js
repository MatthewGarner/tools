import {Plugin,MarkdownRenderChild,Notice} from 'obsidian';
import {tools} from '../../volvelle/library.js';
import {metricReader} from './metrics.js';
import {mount} from './figure.js';
import {figureTarget,updateFigure} from './note.js';

// The code block callback gives us the body only. Use this section's opener,
// never a vault read or a search for the same body elsewhere in the note.
function infoString(language,section){
 // Reading view supplies the whole note, not the text of this block.
 // Never fall back to a different block's attributes when an offset is stale.
 const first=section?.text.split(/\r?\n/)[section.lineStart??0]?.trimStart();
 const info=first?.match(/^(?:>\s*)*(?:`{3,}|~{3,})\s*(.+)$/)?.[1];
 return info?.split(/\s+/,1)[0]===language?info:language;
}

function offerUpdate(app,el,path,section,source,tool){
 const view=app?.workspace.activeLeaf?.view,file=view?.file;
 if(!file||file.path!==path||!view.containerEl.contains(el))return;
 const target=figureTarget(section,source,tool);
 if(!target)return;
 const name=({wardley:'Wardley map',map:'Map',paths:'Plan',roadmap:'Roadmap',timeline:'Timeline',bets:'Portfolio',case:'Decision brief'})[tool]??'Tree';
 return {body:target.body,save:async draft=>{
  const undo=await updateFigure(app,el,file,path,target,draft);
  if(!undo){new Notice(name+' updated. Use Undo in the editor to restore it.');return}
  const doc=el.ownerDocument,fragment=doc.createDocumentFragment();
  fragment.append(name+' updated. ');
  const button=doc.createElement('button');
  button.type='button';button.textContent='Undo update';
  fragment.append(button);
  const notice=new Notice(fragment,15000);
  button.onclick=async()=>{
   button.disabled=true;notice.hide();
   try{await undo();new Notice(name+' restored.')}
   catch{new Notice('Could not undo safely. Check the current note.')}
  };
 }};
}

export default class VolvellePlugin extends Plugin{
 onload(){
  const register=language=>this.registerMarkdownCodeBlockProcessor(language,(source,el,ctx)=>{
   const section=ctx.getSectionInfo(el),path=ctx.sourcePath;
   const info=infoString(language,section);
   const review=tool=>offerUpdate(this.app,el,path,section,source,tool);
   const dispose=mount(el,info,source,review);
   const child=new MarkdownRenderChild(el);
   child.register(dispose);
   ctx.addChild(child);
  });
  const readMetric=metricReader(this.app);
  this.registerMarkdownCodeBlockProcessor('volvelle-metrics',(source,el,ctx)=>{
   const child=new MarkdownRenderChild(el);
   child.register(readMetric(source,el,ctx));
   ctx.addChild(child);
  });
  register('dsl');
  register('volvelle');
  // The language alone is sufficient when an embed hides its opener.
  for(const tool of tools)register('volvelle-'+tool);
 }
}
