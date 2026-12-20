import {scanFences} from '../assets/figure-fence.js';
import {calculationInfo} from './metric-info.js';

// Line terminators and Markdown indentation belong to the host. Match
// untouched lines in order, even when adding/removing a header before them.
function bodyText(block,source,eol){
 const byText=new Map();
 for(const row of block.body){
  if(!byText.has(row.code))byText.set(row.code,[]);
  byText.get(row.code).push(row);
 }
 for(const matches of byText.values())matches.reverse();
 return source.split('\n').map(code=>{
  const old=byText.get(code)?.pop();
  const line=(old?.prefix??block.indent)+code;
  if(block.close.test(line))throw Error('A style change would close the figure block.');
  return line+(old?.eol||eol);
 }).join('');
}

export function rewriteFigures(markdown,{blocks,lines},next){
 let offset=0;
 const pieces=[];
 for(const [index,block] of blocks.entries()){
  const {start,end,figure,info}=block;
  const updated=next[index];
  if(figure.source===updated.source&&figure.from===updated.from)continue;
  const opening=lines[start];
  const head=figure.from===updated.from?info:info.replace(/(\sfrom=)\S+/,(_,before)=>before+updated.from);
  pieces.push(markdown.slice(offset,opening.index),block.indent,block.marker,head,opening.eol,
   bodyText(block,updated.source,opening.eol));
  offset=lines[end].index;
 }
 pieces.push(markdown.slice(offset));
 const result=pieces.join('');
 return offset&&blocks[0].start===0&&markdown.startsWith('\uFEFF')&&!result.startsWith('\uFEFF')?'\uFEFF'+result:result;
}

export function rewriteCalculations(text,update){
 const scanned=scanFences(text,calculationInfo);
 const next=scanned.blocks.map(({figure},i)=>({...figure,source:update(figure,i)}));
 return rewriteFigures(text,scanned,next);
}
