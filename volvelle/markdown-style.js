import {parseFence,tools,scanFences} from '../assets/figure-fence.js';
import {links} from './document.js';
import {styleFigures} from './brief-style.js';
import {calculationInfo} from './metric-info.js';
import {validateBrand} from './brand.js';
import {withBlockStyle} from './block-style.js';
import {rewriteFigures} from './style-source.js';
import {parse as diagram} from './diagrams/model.js';
import {fences} from './diagrams/fences.js';

export function rejectNewWarnings(before,after){
 // Heading insertions can move an existing warning without changing its cause.
 const key=w=>w.replace(/^line \d+:\s*/i,'');
 const existing=before.warnings.map(key);
 for(const warning of after.warnings){
  const index=existing.indexOf(key(warning));
  if(index<0)throw Error(warning);
  existing.splice(index,1);
 }
}

const read=(info,body)=>{
  const head=info.trim();
  if(fences.includes(head))return {tool:head};
  const calculation=calculationInfo(head,body);
  if(calculation)return calculation;
  if(/^volvelle-[\w-]+/.test(head)&&!tools.includes(head.split(/\s/)[0].slice(9)))
   throw Error('Unsupported figure “'+head+'”.');
  return parseFence(info,body);
 };

export function styleBlocks(text){
 const scanned=scanFences(text,read);
 if(!scanned.blocks.length)throw Error('No Volvelle figures found.');
 return scanned;
}

// Style an entire Markdown note without requiring an ID on every figure.
// Native references are review markers. Numerical links stay in the bodies.
export function applyNoteStyle(text,profile,forTool,{expectedMarkdown,only}={}){
 if(expectedMarkdown!==undefined&&expectedMarkdown!==text)throw Error('The note changed. Review its latest source before styling.');
 const brand=validateBrand(profile);
 const scanned=styleBlocks(text);
 const native=scanned.blocks.map(b=>b.figure).filter(f=>tools.includes(f.tool));
 const selected=only===undefined?null:scanned.blocks[only]?.figure;
 if(only!==undefined&&!selected)throw Error('Choose a figure in this note.');
 const styled=styleFigures(native,brand,tool=>({
  withBrand:(f,style)=>!selected||f===selected?forTool(tool).withBrand(f,style):{...f}
 }));
 const connections=links(styled);
 const before=links(native);
 if(connections.some((c,i)=>c.status!==before[i].status))
  throw Error('The new style would change a reference review. Check the original links first.');
 let index=0;
 const figures=[];
 const next=scanned.blocks.map(({figure,start})=>{
  const {tool,source}=figure;
  let result;
  if(tools.includes(tool)){
   result=styled[index++];
   if(result.source!==source)rejectNewWarnings(forTool(tool).check(figure),forTool(tool).check(result));
  }else{
   result=selected&&selected!==figure?figure:{...figure,source:withBlockStyle(source,brand,tool)};
   if(fences.includes(tool))diagram(tool,result.source);
  }
  figures.push({line:start+1,tool,changed:result.source!==source||result.from!==figure.from});
  return result;
 });
 const markdown=rewriteFigures(text,scanned,next);
 const after=scanFences(markdown,read).blocks;
 if(after.length!==next.length||after.some(({figure:f},i)=>f.source!==next[i].source||f.from!==next[i].from))
  throw Error('Could not keep every Markdown block intact.');
 return {markdown,brand,figures,connections};
}
