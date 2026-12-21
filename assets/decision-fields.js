// A linked decision represents a single case. Force an explicit selection
// inside every range. Never infer a probability from a map position.
export function treeFields(model,source){
 if(/^(?:plan|test):/m.test(source))throw Error('Rename branches beginning with “plan:” or “test:” before linking. These introduce instructions in Decisions.');
 const {root,currency,warnings}=model;
 if(warnings.length)throw Error('Check the tree before copying. '+warnings[0]);
 if(root?.kind!=='decision'||root.children.length<2)throw Error('Start with a decision between at least two options.');
 const fields=[];
 function visit(node,parent){
  const line=node.srcLine;
  for(const prob of [true,false]){
   const r=prob?node.p:node.value;
   if(!r||r==='rest'||node.implicit)continue;
   const linkable=!prob||parent?.kind==='chance'&&parent.children.length===2&&parent.children.some(c=>c.p==='rest');
   const scale=n=>prob?Number((n*100).toPrecision(15)):n;
   const lo=scale(r.lo),hi=scale(r.hi);
   const name=(prob?'Chance':'Amount')+' · '+node.label;
   fields.push({line,prob,lo,hi,fixed:r.lo===r.hi?r.lo:null,name,linkable,unit:prob?'%':currency,raw:prob?node.pRaw:node.valueRaw});
  }
  node.children.forEach(child=>visit(child,node));
 }
 visit(root);
 if(!fields.some(f=>f.linkable))throw Error('Give an option an amount or a chance with one remaining outcome.');
 return fields;
}

const line=s=>typeof s==='string'&&!!s.trim()&&!/[\p{Cc}\u2028\u2029]/u.test(s);
export function checkCopy(data){
 if(!data||new TextEncoder().encode(JSON.stringify(data)).length>256*1024)throw Error('Use a smaller figure to start a decision.');
 if(data.kind==='tree'&&typeof data.source==='string'&&!data.source.includes('\0'))return;
 const {kind,title,items}=data;
 if(kind!=='map'||!line(title)||!Array.isArray(items)||!items.length||!items.every(line))
  throw Error('Select assumptions with one line of text each.');
}
