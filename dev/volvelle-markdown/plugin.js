import {figureNames} from '../../assets/figure-views.js';
import {fences} from '../../volvelle/diagrams/fences.js';
import {Plugin,MarkdownRenderChild,Notice} from 'obsidian';
import {tools} from '../../assets/figure-fence.js';
import {calculationInfo} from '../../volvelle/metric-info.js';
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

function offerUpdate(app,el,path,section,source,tool,readInfo){
 const view=app?.workspace.activeLeaf?.view,file=view?.file;
 if(!file||file.path!==path||!view.containerEl.contains(el))return;
 const target=figureTarget(section,source,tool,readInfo);
 if(!target)return;
 const name=figureNames[tool]??({metrics:'Metric tree',decision:'Linked decision'})[tool]??'Diagram';
 return {body:target.body,save:async(draft,restored)=>{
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
   try{await undo()}
   catch{new Notice('Could not undo safely. Check the current note.');return}
   restored?.();
   new Notice(name+' restored.');
  };
 }};
}

// esbuild keeps both readers inside the single plugin download, but does
// not initialise the drawing engines on vault startup. Register cleanup
// synchronously so a disposed block cannot mount in a reused note pane.
function attach(el,ctx,prepare){
 const child=new MarkdownRenderChild(el);
 let gone=false,dispose;
 child.register(()=>{gone=true;dispose?.()});
 ctx.addChild(child);
 return prepare().then(paint=>{if(!gone)dispose=paint()});
}

export default class VolvellePlugin extends Plugin{
 onload(){
  let readMetric;
  const calculation=(tool,source,el,ctx)=>{
   const review=()=>offerUpdate(this.app,el,ctx.sourcePath,ctx.getSectionInfo(el),source,tool,calculationInfo);
   return attach(el,ctx,async()=>{
    const {metricReader}=await import('./metrics.js');
    readMetric??=metricReader(this.app);
    return ()=>readMetric(source,el,ctx,tool,review);
   });
  };
  const register=language=>this.registerMarkdownCodeBlockProcessor(language,(source,el,ctx)=>{
   const section=ctx.getSectionInfo(el),path=ctx.sourcePath;
   const info=infoString(language,section);
   let linked;
   try{linked=calculationInfo(info,source)}catch{/* mount explains the retired name */}
   if(linked)return calculation(linked.tool,source,el,ctx);
   const readInfo=fences.includes(language)?head=>head.trim()===language?{tool:language}:null:undefined;
   const review=tool=>offerUpdate(this.app,el,path,section,source,tool,readInfo);
   return attach(el,ctx,async()=>{
    const {mount}=await import('./figure.js');
    return ()=>mount(el,info,source,review);
   });
  });
  this.registerMarkdownCodeBlockProcessor('volvelle-metrics',(source,el,ctx)=>calculation('metrics',source,el,ctx));
  for(const fence of fences)register(fence);
  register('volvelle-decision');
  register('dsl');
  register('volvelle');
  // The language alone is sufficient when an embed hides its opener.
  for(const tool of tools)register('volvelle-'+tool);
 }
}
