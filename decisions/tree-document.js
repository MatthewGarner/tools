// A decision with its estimates is one Markdown document. Decision tree draws
// the tree block with each linked number at its current value. The drawing keeps
// the document's own line numbers, so an edit in the picture lands on the line
// the author wrote. Pure: no page, no storage.
import {scanFences,parseFence} from '../assets/figure-fence.js';
import {markdownBlock} from '../assets/markdown-block.js';
import {calculationInfo} from '../volvelle/metric-info.js';
import {claimedID} from '../volvelle/metrics.js';
import {notePath} from '../volvelle/local-notes.js';
import {calculationBlocks,resolveCalculations,standaloneDecision} from '../volvelle/metric-decision.js';
import {parse} from '../tree/parse.js';

const link=/\s+(?:live|pinned)\s+\[\[[^\[\]]*\]\]/g;
const instruction=/^(?:plan|test):/;
// Calculations keep their own reader. Any other tree block is an ordinary tree.
function info(text,body,line){
 const found=calculationInfo(text,body);
 if(found)return found;
 try{return parseFence(text,body,line)?.tool==='tree'?{tool:'tree'}:null}catch{return null}
}
const plain=block=>block.body.map(({code})=>instruction.test(code)?'':code.replace(link,''));

export function readDocument(text,choice=0){
 const rows=text.split(/\r\n?|\n/),drawn=rows.map(()=>''),warnings=[],links=new Map();
 let scan={blocks:[],lines:[]},records=[],entries=[];
 try{
  scan=scanFences(text,info);
  records=calculationBlocks({lines:scan.lines,blocks:scan.blocks.filter(b=>b.figure.tool!=='tree')});
  entries=resolveCalculations(new Map([['',records]]));
 }catch(error){warnings.push(error.message)}
 let next=0;
 const items=scan.blocks.map(block=>({block,entry:block.figure.tool==='tree'?null:entries[next++]}));
 const trees=items.filter(({block,entry})=>block.figure.tool!=='metrics'&&!entry?.recorded);
 const active=trees[choice]??trees[0];
 for(const {block,entry} of items)if(entry?.tool==='metrics'&&(entry.error||entry.result?.issue))
  warnings.push('line '+(block.start+2)+': '+(entry.error||entry.result.issue));
 if(active){
  const {block,entry}=active,first=block.start+1;
  const body=entry?.resolved?entry.resolved.split('\n'):plain(block);
  body.forEach((line,i)=>{drawn[first+i]=line});
  if(entry?.error&&!/^line \d+:/.test(entry.error)){
   const at=/^Line (\d+) · ([^]*)$/.exec(entry.error);
   warnings.push('line '+(at?first+Number(at[1]):first+1)+': '+(at?at[2]:entry.error));
  }
  for(const ref of entry?.refs??[]){
   links.set((ref.prob?'prob':'value')+':'+(first+ref.i),ref);
   if(ref.issue)warnings.push('line '+(first+ref.i+1)+': '+ref.issue+(ref.mode==='pinned'?' The pinned value stays.':' The tree uses the saved value.'));
  }
 }else if(!warnings.length)warnings.push('There is no decision tree in this note yet. Add a “volvelle tree” block.');
 const model=parse(drawn.join('\n'));
 model.warnings=[...warnings,...model.warnings];
 return {text,model,links,entries,documents:new Map([['',records]]),
  index:active?.entry?entries.indexOf(active.entry):-1,entry:active?.entry??null,
  // The settings of the picture belong inside its own block.
  first:active?active.block.start+1:0,last:active?active.block.end:0,
  trees:trees.map(({block})=>/^\s*title:\s*(.+)$/m.exec(block.figure.source)?.[1]||'Decision on line '+(block.start+2))};
}

export const treeText=doc=>doc.text.split('\n').slice(doc.first,doc.last).join('\n');
export const withTree=(doc,next)=>{
 const rows=doc.text.split('\n');
 rows.splice(doc.first,doc.last-doc.first,...next.split('\n'));
 return rows.join('\n');
};

// What leaves for a reader that draws one tree: fixed numbers, no links.
export function fixedTree(doc){
 if(doc.entry?.now)return standaloneDecision(doc.entry).split('\n').slice(1,-1).join('\n');
 if(doc.entry)throw Error('Fix the warnings before you copy this tree.');
 return treeText(doc);
}
export const wrapTree=source=>markdownBlock('volvelle tree',source.trimEnd())+'\n';
export const hasTree=text=>{
 try{return scanFences(text,info).blocks.some(b=>b.figure.tool!=='metrics')}catch{return false}
};

// Several notes become the one that holds the decision. Its words stay. Each
// estimate it uses, directly or through another, follows as its own block, and
// links between notes become links inside the document. A missing source keeps
// its link, so the document says which number it could not check.
export function combineNotes(notes,path,{all=false}={}){
 const read=new Map();
 for(const [name,text] of notes){
  const lf=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  try{read.set(name,{text:lf,...scanFences(lf,info)})}
  catch(error){throw Error((name?name+' · ':'')+error.message)}
 }
 const home=read.get(path);
 if(!home)throw Error('Choose the note that holds the decision.');
 const metrics=new Map(),key=(note,id)=>JSON.stringify([note,id]);
 for(const [name,{blocks}] of read)for(const block of blocks)if(block.figure.tool==='metrics'){
  const id=claimedID({source:block.figure.source,model:null});
  if(!id)continue;
  const k=key(name,id);
  metrics.set(k,metrics.has(k)?null:{name,id,block});
 }
 const ids=new Map(),taken=new Set(),queue=[],used=new Set([path]);
 for(const item of metrics.values())if(item?.name===path)taken.add(item.id);
 const rewrite=(line,from)=>line.replace(/\[\[([^\[\]#|]*)#([\w-]+)\]\]/g,(whole,note,id)=>{
  const owner=note||from;
  if(owner===path)return '[[#'+id+']]';
  const k=key(owner,id),item=metrics.get(k);
  if(!item)return note?whole:'[['+from+'#'+id+']]';
  if(!ids.has(k)){
   let name=id;
   for(let n=2;taken.has(name);n++)name=id.slice(0,63-String(n).length)+'-'+n;
   taken.add(name);ids.set(k,name);queue.push(item);used.add(owner);
  }
  return '[[#'+ids.get(k)+']]';
 });
 const rows=home.text.split('\n');
 for(const block of home.blocks)for(let i=block.start+1;i<block.end;i++)rows[i]=rewrite(rows[i],path);
 // Notes someone adds by hand come whole: their estimates may be linked next.
 if(all)for(const item of metrics.values())if(item&&item.name!==path)rewrite('[[#'+item.id+']]',item.name);
 let markdown=rows.join('\n').trimEnd()+'\n';
 for(let i=0;i<queue.length;i++){
  const {name,id,block}=queue[i];
  const body=block.figure.source.split('\n').map(line=>
   /^\s*id:/.test(line)?'id: '+ids.get(key(name,id)):rewrite(line,name));
  markdown+='\n'+markdownBlock('volvelle-metrics',body.join('\n'))+'\n';
 }
 return {markdown,used:[...used],left:[...read.keys()].filter(name=>!used.has(name))};
}
export {notePath};
