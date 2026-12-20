import {Plugin,MarkdownRenderChild} from 'obsidian';
import {tools} from '../../atlas/library.js';
import {mount} from './figure.js';

// The code block callback gives us the body only. Use this section's opener,
// never a vault read or a search for the same body elsewhere in the note.
function infoString(language,el,ctx){
 const section=ctx.getSectionInfo(el);
 // Reading view supplies the whole note, not the text of this block.
 // Never fall back to a different block's attributes when an offset is stale.
 const first=section?.text.split(/\r?\n/)[section.lineStart??0]?.trimStart();
 const info=first?.match(/^(?:>\s*)*(?:`{3,}|~{3,})\s*(.+)$/)?.[1];
 return info?.split(/\s+/,1)[0]===language?info:language;
}

export default class AtlasPlugin extends Plugin{
 onload(){
  const register=(language,info)=>this.registerMarkdownCodeBlockProcessor(language,(source,el,ctx)=>{
   const dispose=mount(el,info||infoString(language,el,ctx),source);
   const child=new MarkdownRenderChild(el);
   child.register(dispose);
   ctx.addChild(child);
  });
  register('dsl');
  for(const name of ['atlas','volvelle']){
   register(name);
   // The language alone is sufficient when an embed hides its opener.
   for(const tool of tools)register(name+'-'+tool);
  }
 }
}
