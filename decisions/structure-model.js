// Every control edits the same portable Markdown. Source coordinates come
// from the authored tree, never the projection with linked values filled in.
import {scanFences} from '../assets/figure-fence.js';
import {metricBlock,nextID} from './build-metric.js';
import {calculationInfo} from '../volvelle/metric-info.js';
import {decimal} from '../volvelle/metrics.js';
import {calculationsIn,resolveCalculations} from '../volvelle/metric-decision.js';
import {trialMarkdown} from '../volvelle/input-review.js';
import {describeLinks,linkTargets,previewReference} from '../volvelle/reference-review.js';

function check(ok,message){if(!ok)throw Error(message)}
function name(s){
 check(typeof s==='string'&&s.trim()&&!/[\p{Cc}\[\]]|\(p=|^\s*\/\//iu.test(s),'Use a plain name on one line without links or probability settings.');
 return s.trim();
}
function read(raw,prob=false){
 const value=Number(raw);
 check(typeof raw==='string'&&/^-?(?:\d+(\.\d+)?|\.\d+)$/.test(raw.trim())&&Math.abs(value)<=Number.MAX_SAFE_INTEGER/100&&Number(value.toFixed(2))===value,
  'Enter amounts and chances as numbers with up to two decimal places.');
 if(prob)check(value>=0&&value<=100,'Use a chance from 0 to 100%.');
 return value;
}
const ratio=p=>Number((p/100).toFixed(4));

// The underlying tree grammar accepts a probability anywhere on a line.
const trailingProbability=/\s*\(p=[^)]+\)\s*$/i;

function shape(entry,option,block,entries){
 const {path}=entry;
 function field(node,prob=false){
  const i=node.srcLine,line=block.body[i].code;
  const ref=entry.refs.find(r=>r.i===i&&r.prob===prob);
  const value=ref?ref.current:(prob?node.p:node.value).lo;
  const initial=prob?Number((value*100).toPrecision(14)):value;
  if(ref){
   const target=entries.find(e=>e.path===(ref.note||path)&&e.model?.id===ref.id);
   const label=(ref.mode==='live'?'Live':'Pinned')+' · '+(target?.model.title||ref.id);
   // Shared, pinned, cross-note and computed inputs already have their own
   // review flow. Changing an option must not also rewrite other branches.
   if(ref.mode==='live'&&target?.path===path&&target.usedBy.length===1&&target.model.rows.size===1&&!target.model.rows.get(target.model.root).mode)
    return {initial,label,prob,target};
   return {initial,label,readOnly:true};
  }
  const raw=prob?node.pRaw:node.valueRaw;
  const prefix=line.match(/\(p=\s*/i);
  const start=prob?prefix.index+prefix[0].length:line.replace(trailingProbability,'').trimEnd().length-raw.length;
  if(line.slice(start,start+raw.length)!==raw)return {initial,readOnly:true};
  return {initial,prob,i,start,end:start+raw.length};
 }
 // Retain the original simple-option field names. Other controls identify
 // the authored node by its line, even when several outcomes share a name.
 let main=option;
 while(main.kind==='decision'&&main.children.length===1)main=main.children[0];
 const i=option.srcLine;
 const out={line:block.start+1+i,i,option:option.label,fields:{},steps:[]};
 function visit(node,parent,depth){
  const i=node.srcLine,code=block.body[i].code;
  const step={i,line:block.start+1+i,label:node.label,kind:node.kind,depth,
   title:node===option?'option':'name_'+i,children:[],role:parent?.kind};
  out.steps.push(step);
  if(node.value){
   step.amount=node===main&&node.kind==='leaf'?'fixed':'amount_'+i;
   if(parent===main&&parent.kind==='chance'&&parent.children.length===2)
    step.amount=node===primary(parent)?'win':'loss';
   out.fields[step.amount]=field(node);
  }
  const start=code.match(/^\s*(?:\(p=[^)]+\)\s*)?/i)[0].length;
  if(code.startsWith(step.label,start))step.nameAt=start;
  if(parent?.kind==='chance'){
   const other=parent.children.length===2&&primary(parent)!==node;
   if(node.p==='rest'||other)step.remainder=true;
   else{
    step.chance=parent===main&&parent.children.length===2?'chance':'chance_'+i;
    out.fields[step.chance]=field(node,true);
    if(parent.children.length===2){
     const sibling=parent.children.find(c=>c!==node);
     if(sibling.p!=='rest')step.complement=field(sibling,true);
    }
   }
  }
  for(const child of node.children)step.children.push(visit(child,node,depth+1));
  return step;
 }
 function primary(parent){
  return parent.children[parent.children[0].p==='rest'?1:0];
 }
 out.root=visit(option,null,0);
 return out;
}

export function structureModel({entry,entries,notes,path}){
 const original=notes.get(path),record=entries.indexOf(entry);
 const index=entries.filter(e=>e.path===path).indexOf(entry);
 const {blocks,lines}=scanFences(original,calculationInfo),block=blocks[index];
 check(block?.figure.source===entry.source&&entry.now&&!entry.unverified,'Check the decision and its linked values first.');
 const options=entry.before.model.root.children.map(o=>shape(entry,o,block,entries));
 const objects=Object.fromEntries(notes);
 const eol=lines[block.start].eol;
 const restricted=/^(?:test|plan):/m.test(entry.source);
 const line=index=>block.start+1+index;
 const test=/^test:/m.test(entry.source);
 let figures;
 const owner=()=> (figures??=describeLinks(objects)).find(f=>f.note===path&&f.block===index);
 const literals=()=>owner().literals;
 function chances(){
  const current=owner();
  return linkTargets(figures,current,{unit:'1',probability:true}).map(t=>({
   title:t.title,value:t.value,reference:(t.note===path?'':t.note)+'#'+t.id
  }));
 }

 function preview(data){
  const {action}=data;
  const edits=[];
  let markdown=original,metric,id,option,checkLabel,split,children,expanded,validate;
  function patch(i,start,end,value){
   const at=lines[line(i)].index+block.body[i].prefix.length;
   edits.push({start:at+start,end:at+end,value});
  }
  function create(title,value,prob){
   check(blocks.length<32,'Use up to 32 calculations in one note.');
   title=name(title);
   id=nextID(entries,path,title);
   const fields={id,title};
   if(data.rule==='product'||data.rule==='ratio'){
    const first=read(data.value),other=read(data.other);
    check(action==='assume'&&data.rule===(prob?'ratio':'product'),'Select an estimate that fits the value.');
    check(first>=0,'Use a non-negative count.');
    if(prob){
     check(Number.isInteger(first)&&Number.isInteger(other)&&other>0&&first<=other,'Use whole counts with at least one trial and no more successes than trials.');
     metric=metricBlock({...fields,first:'Successes',value:first,unit:'trials',op:'/',second:'Trials',other,measure:'trials'});
    }else metric=metricBlock({...fields,first:'Quantity',value:first,unit:'units',op:'*',second:'Per unit',other,measure:entry.currency+'/units'});
   }else metric=metricBlock({...fields,first:prob?'Chance':'Amount',value:decimal(value),unit:prob?'':entry.currency});
   return ' live [[#'+id+']]';
  }
  function probability(raw){
   if(data.source){
    const found=chances().find(t=>t.reference===data.source);
    check(found,'Choose a valid chance from the open notes.');
    return ' (p='+decimal(found.value)+' live [['+found.reference+']])';
   }
   const p=read(raw,true);
   return ' (p='+p+'%'+create(data.assumption,ratio(p),true)+')';
  }
  if(action==='add'){
   check(!restricted,'This decision specifies a test or a plan. Update the options and instructions together in Markdown.');
   option=options.length;
   checkLabel=name(data.option);
   const level=block.body[options.at(-1).i].code.match(/^\s*/)[0];
   const prefix=block.indent+level;
   const rows=[prefix+checkLabel];
   if(data.kind==='fixed')rows[0]+=': '+read(data.fixed);
   else{
    check(data.kind==='chance','Choose a fixed amount or two outcomes.');
    const first=name(data.first),second=name(data.second);
    check(first!==second,'Use two different outcome names.');
    rows.push(prefix+'  '+first+probability(data.chance)+': '+read(data.win),prefix+'  '+second+' (p=rest): '+read(data.loss));
   }
   const position=lines[block.end].index;
   edits.push({start:position,end:position,value:rows.join(eol)+eol});
  }else if(action==='remove'){
   check(!restricted&&options.length>2,'Keep at least two options and preserve any test or plan.');
   option=data.index;
   const node=entry.before.model.root.children[option];
   check(node,'Choose an option.');
   // Use the parser's coordinates. Preserve comments, other branches,
   // supporting estimates and any decisions that refer to them.
   const selected=new Set();
   function remove(child){
    if(!child.implicit)selected.add(child.srcLine);
    for(const c of child.children)remove(c);
   }
   remove(node);
   check(entry.before.model.objective||entry.refs.some(r=>!selected.has(r.i)),'Link another option to an estimate before removing the last linked input.');
   for(const i of selected){
    const {index:start,text,eol}=lines[line(i)];
    edits.push({start,end:start+text.length+eol.length,value:''});
   }
  }else if(action==='assume'){
   const field=literals()[data.literal];
   check(field,'Choose an unlinked amount or chance.');
   create(data.assumption,field.saved,field.probability);
  }else{
   check(action==='edit','Choose an action.');
   option=data.index;
   const current=options[option];
   check(current,'Choose an option.');
   checkLabel=name(data.option);
   const edited=new Map();
   for(const step of current.steps){
    const proposed=data[step.title];
    if(proposed===undefined||step.label===proposed)continue;
    const label=name(proposed),start=step.nameAt;
    check(!test&&(!restricted||step.depth>0)&&start!==undefined,'Rename this option in Markdown so its links and instructions stay together.');
    patch(step.i,start,start+step.label.length,label);
    edited.set(step,label);
   }
   const changed=(field,raw)=>raw!==undefined&&String(field.initial)!==raw&&(!String(raw).trim()||Number(raw)!==field.initial);
   function update(field,raw){
    if(!changed(field,raw))return;
    check(!field.readOnly,'Change a shared, calculated or pinned value at its source.');
    const value=read(raw,field.prob);
    if(field.target){
     const {model,source}=field.target;
     markdown=trialMarkdown({...objects,[path]:markdown},{note:path,id:model.id,row:model.root,value:field.prob?ratio(value):value,expectedSource:source}).markdown;
    }else patch(field.i,field.start,field.end,decimal(value)+(field.prob?'%':''));
   }
   for(const [key,field] of Object.entries(current.fields))update(field,data[key]);
   for(const {chance,complement} of current.steps)if(complement&&changed(current.fields[chance],data[chance]))
    update(complement,String(Number((100-read(data[chance],true)).toFixed(2))));
   if(data.grow){
    check(!test,'This test requires a simple pair of outcomes.');
    split=current.steps.find(s=>String(s.i)===String(data.parent));
    check(split?.kind==='leaf','Choose a final amount to expand.');
    const decision=data.grow==='decision';
    check(decision?split.role==='chance':data.grow==='chance','Add a follow-up choice after observing an outcome.');
    const a=name(data.a),b=name(data.b);
    check(a!==b,'Use two different names.');
    const code=block.body[split.i].code;
    const indent=block.indent+code.match(/^\s*/)[0]+'  ';
    children=[indent+a+(decision?'':probability(data.splitChance)),
     indent+b+(decision?'':' (p=rest)')+': '+read(data.otherValue)];
   }
   validate=branch=>{
    function walk(step,node){
     const label=edited.get(step)??step.label;
     check(node?.label===label,'Use plain names without amounts or settings.');
     if(step===split){
      check(node.kind===data.grow&&!node.value&&node.children.length===2&&
       node.children[0].label===data.a.trim()&&node.children[1].label===data.b.trim(),
       'Use plain names so each outcome is counted once.');
      expanded=node;
      return;
     }
     check(node.kind===step.kind&&node.children.length===step.children.length&&!!node.value===!!step.amount,
      'This change would alter another branch.');
     if(step.children.some(c=>edited.has(c)))
      check(new Set(node.children.map(c=>c.label)).size===node.children.length,'Use two different names for these branches.');
     step.children.forEach((c,i)=>walk(c,node.children[i]));
    }
    walk(current.root,branch);
   };
  }
  // A directly edited metric may precede the tree. Rebase its original
  // offsets once before applying the non-overlapping literal replacements.
  const updated=scanFences(markdown,calculationInfo).blocks[index];
  const shift=updated.index-block.index;
  if(metric)markdown=markdown.slice(0,updated.after)+eol+eol+metric.replaceAll('\n',eol)+markdown.slice(updated.after);
  for(const {start,end,value} of edits.sort((a,b)=>b.start-a.start))
   markdown=markdown.slice(0,start+shift)+value+markdown.slice(end+shift);
  if(children){
   // Re-read the edited line. A changed name, amount or probability may
   // already have shifted the colon. Move the full amount (link, fallback
   // and all) to the first child, keeping even a trailing p on the parent.
   const scan=scanFences(markdown,calculationInfo);
   const {code,prefix}=scan.blocks[index].body[split.i];
   const at=scan.lines[line(split.i)].index+prefix.length;
   const parent=code.slice(0,code.lastIndexOf(':')).trimEnd();
   const tail=code.slice(parent.length),p=tail.match(trailingProbability)?.[0]||'';
   const next=[parent+p,children[0]+tail.slice(0,tail.length-p.length),children[1]].join(eol);
   markdown=markdown.slice(0,at)+next+markdown.slice(at+code.length);
  }
  if(action==='assume'){
   markdown=previewReference({...objects,[path]:markdown},{note:path,block:index,expectedSource:entry.source,literal:data.literal,mode:'live',replacement:'#'+id}).markdown;
  }
  check(markdown!==original,'Change an option before previewing it.');
  const docs=new Map([...notes].map(([key,text])=>[key,calculationsIn(key===path?markdown:text)]));
  const next=resolveCalculations(docs)[record];
  check(next?.now&&!next.unverified,next?.error||'The edited decision could not be verified. Check its inputs.');
  if(action==='remove'){
   const keep=entry.now.options.filter((_,i)=>i!==option);
   check(next.now.options.length===keep.length&&keep.every((row,i)=>row.label===next.now.options[i].label&&row.value===next.now.options[i].value),
    'Check the remaining options in Markdown.');
  }else if(action!=='assume'){
   check(next.now.options.length===options.length+Number(action==='add')&&next.now.options[option]?.label===checkLabel,
    'Use a plain option name without an amount or a setting.');
   validate?.(next.now.model.root.children[option]);
   if(action==='add'&&data.kind==='chance'){
    const [first,second]=next.now.model.root.children[option].children;
    check(first?.label===data.first.trim()&&second?.label===data.second.trim(),'Check the outcome names.');
   }
  }
  // Only the affected calculation blocks belong in the preview. A direct
  // edit of a live number changes the metric, not the decision's fallback.
  const changed=scanFences(markdown,calculationInfo).blocks.filter((b,i)=>{
   const prior=blocks[metric&&i>index?i-1:i];
   return prior?.figure.source!==b.figure.source||prior?.figure.tool!==b.figure.tool;
  });
  const update=changed.map(b=>markdown.slice(b.index,b.after)).join('\n\n');
  const linked=id&&next.refs.find(r=>!r.note&&r.id===id);
  let follow;
  if(expanded?.kind==='decision'){
   const {stats,policy}=next.now.result;
   const value=stats.get(policy.get(expanded)).mean;
   follow=expanded.children.filter(n=>stats.get(n).mean===value).map(n=>n.label);
  }
  return {markdown,now:next.now,id,linked,update,follow,after:expanded?.label};
 }
 return {options,literals,chances,restricted,test,preview};
}
