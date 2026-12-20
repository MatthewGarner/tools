import {parse,splitKeyLine,canonField,normBasis} from '../../case/parse.js';
import {appendBlock,setBlockField,setConfig} from '../../case/edit-targets.js';

const scope=['headline','status','decision','unresolved','verdict'];
const followUp=['question','date','owner','review-by','reconsider','constraints'];
const sections={
 option:['label','value','requires','downside','reconsider'],
 claim:['label','basis','detail','qualification','assumptions'],
 review:['label','date','change','implication','decision']
};
const read=(record,key)=>record[key==='review-by'?'reviewBy':key]??'';
const lastReview=m=>m.reviews.at(-1);

export function briefSections(m){
 if(![m.title,m.question,m.headline,m.verdict,m.decision,m.unresolved,m.constraints,
  m.options.length,m.claims.length,m.exhibits.length,m.reviews.length].some(Boolean))return [];
 const part=(key,title,keys,record=m)=>({key,title,keys,record,model:m});
 return [part('scope','Decision and scope',scope),part('follow','Question and review conditions',followUp),
  part('review','Record a review',sections.review,{}),
  ...m.reviews.map(r=>part('review:'+r.id,'Review · '+(r.date?r.date+' · ':'')+r.label,[],r)),
  ...[...m.options,...m.claims].map(node=>part(node.kind+':'+node.id,
   (node.kind==='claim'?'Claim':'Option')+' · '+node.id+' · '+node.label,sections[node.kind],node))];
}

const complex='Change repeated or continued fields in Edit source to preserve every line.';
// Existing fields can use mixed case, synonyms and inline comments. Keep
// them byte for byte around the value. A joined field has no single span.
function writeField(source,record,field,value){
 const block=record.kind;
 const line=field==='label'?record.srcLine:block?record.fields[field]:record.srcLines[field];
 if(line==null)return block?setBlockField(source,block,record.id,field,value):setConfig(source,field,value);
 const lines=source.split('\n'),raw=lines[line];
 const kv=splitKeyLine(raw);
 if(field!=='label'&&(!kv||canonField(block,kv.key)!==field))throw Error(complex);
 const head=raw.slice(0,raw.indexOf(':')+1),body=raw.slice(head.length);
 const end=body.search(/(?:^|\s+)\/\/|\s*$/);
 const text=body.slice(0,end).trim();
 const prior=field==='basis'?normBasis(text):field==='status'?text.toLowerCase():text;
 if(prior!==read(record,field))throw Error(complex);
 const pad=body.slice(0,end).match(/^\s*/)[0];
 lines[line]=head+(pad||' ')+value+body.slice(end);
 return lines.join('\n');
}

export function changeBrief(source,key,values){
 const find=text=>briefSections(parse(text)).find(row=>row.key===key);
 let section=find(source);
 if(!section)throw Error('Select a section first.');
 const edits={};
 for(const field of section.keys){
  if(values[field]===undefined)continue;
  const value=values[field].trim();
  if(value===read(section.record,field))continue;
  if(/[\r\n]|(^|\s)\/\//.test(values[field]))throw Error('Use one line. Put comments in Edit source.');
  if(field==='label'&&!value)throw Error('Give this section a name.');
  edits[field]=value;
  if(key==='review')continue;
  source=writeField(source,section.record,field,value);
  section=find(source);
  if(!section||read(section.record,field)!==value)throw Error('Check the '+field+' field in Edit source.');
 }
 if(key==='review'){
  if(!edits.label||!edits.date||!edits.change||!edits.implication)
   throw Error('Give the review a title and date. Include what changed and what it means.');
  // Let the authoring tool choose a free review ID. Preserve trailing
  // comments, spaces and blank lines in the original when appending.
  const appended=appendBlock(source,'review',{...edits,id:'follow-up'});
  const next=source+(source.endsWith('\n\n')?'':source.endsWith('\n')?'\n':'\n\n')+
   appended.slice(source.trimEnd().length+2);
  const result=parse(next),added=lastReview(result);
  if(result.reviews.length!==section.model.reviews.length+1||
    Object.keys(edits).some(k=>added[k]!==edits[k]))throw Error('Check the review date and fields.');
  return {source:next,key:'review:'+added.id};
 }
 return {source,key};
}

export function reviewBrief(before,after){
 const a=parse(before),b=parse(after);
 const notes=[];
 if(a.status!==b.status)notes.push('Status · '+a.status+' → '+b.status+'.');
 if(a.decision!==b.decision)notes.push('The authorised scope changes.');
 if(a.unresolved!==b.unresolved)notes.push('What remains open changes.');
 const older=a.reviews.every((r,i)=>b.reviews[i]?.id===r.id&&
  [...sections.review,'url','previous'].every(k=>b.reviews[i][k]===r[k]));
 if(!older)notes.push('An earlier review changes. Check the original record.');
 else if(b.reviews.length>a.reviews.length)
  notes.push('New review · '+lastReview(b).label+'.'+(a.status===b.status&&a.decision===b.decision?' The original decision stays in place.':''));
 const bases=new Map(a.claims.map(c=>[c.id,c.basis]));
 for(const c of b.claims)if(bases.has(c.id)&&bases.get(c.id)!==c.basis)
  notes.push(c.label+' · '+(bases.get(c.id)||'unstated')+' → '+(c.basis||'unstated')+'. Check the evidence.');
 return notes.join(' ');
}
