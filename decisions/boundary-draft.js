// Keep exact numeric spellings and every byte of the surrounding Markdown.
// A draft refers to the option lines in the original figure, never labels
// or positions in another figure in the same note.
import {parse} from '../volvelle/diagrams/model.js';

const parseBoundary=source=>parse('volvelle-boundary',source);
const cases=/^(\s*chance:\s*)(.+?)(\s+)(\S+)(\s*\|\s*)(.+?)(\s*)$/;
const option=/^(\s*)(.+?)(\s*=\s*)([^|\s]+)(?:(\s*\|\s*)(\S+))?(\s*)$/;

export function boundaryDraft({figure,body}){
 const model=parseBoundary(figure.source);
 const line=body.findIndex(row=>cases.test(row.code));
 const chance=body[line].code.match(cases)[4];
 const rows=model.rows.map(({name,n})=>{
  const fields=body[n-1].code.match(option);
  return {n,name,first:fields[4],second:fields[6]??fields[4]};
 });
 return {model,line,first:model.first,second:model.second,chance,rows};
}

function field(raw){
 if(typeof raw!=='string'||!raw.trim()||/[\r\n]/.test(raw))throw Error('Fill in each name and amount on one line.');
 return raw.trim();
}
function amount(raw){
 const value=field(raw).replace(/^−/,'-');
 if(/[|\s]/.test(value))throw Error('Enter one number for each outcome.');
 return value;
}
function rewrite(code,{name,first,second}){
 const [,indent,,equals,,bar,,tail]=code.match(option);
 const left=amount(first),right=amount(second);
 const pair=(bar||left!==right)?(bar||' | ')+right:'';
 return indent+field(name)+equals+left+pair+tail;
}

export function previewBoundary(markdown,block,draft){
 const {model,rows,line}=draft;
 const chance=field(draft.chance);
 const token=/^\d+(?:\.\d+)?$/.test(chance)?chance+'%':chance;
 if(!/^[\d./%]+$/.test(token))throw Error('Use a percentage or fraction, such as 60% or 3/5.');
 const changes=new Map(model.rows.map(row=>[row.n,null]));
 const extras=[];
 for(const row of rows){
  if(!row.n)extras.push(rewrite('x = 0',row));
  else changes.set(row.n,rewrite(block.body[row.n-1].code,row));
 }
 const first=field(draft.first),second=field(draft.second);
 changes.set(line+1,block.body[line].code.replace(cases,(_,prefix,a,gap,p,divider,b,tail)=>
  prefix+first+gap+token+divider+second+tail));
 const next=[],codes=[];
 const append=(prefix,code,eol)=>{
  if(block.close.test(prefix+code))throw Error('Keep the closing fence on its own line.');
  next.push(prefix+code+eol);codes.push(code);
 };
 for(const [i,{prefix,code,eol}] of block.body.entries()){
  const update=changes.has(i+1)?changes.get(i+1):code;
  if(update!==null)append(prefix,update,eol);
  // Fence indentation and the option's own indentation are separate.
  if(i+1===model.rows.at(-1).n)for(const text of extras)append(prefix,code.match(/^\s*/)[0]+text,eol);
 }
 const source=codes.join('\n');
 const result=parseBoundary(source);
 // A name starting with a directive or comment could otherwise silently
 // consume a row, while leaving a smaller but still valid comparison.
 if(result.first!==first||result.second!==second||result.rows.length!==rows.length||
    result.rows.some((row,i)=>row.name!==field(rows[i].name)))throw Error('Use plain names without comments or directives.');
 const start=block.index+markdown.slice(block.index,block.after).match(/^[^\r\n]*(?:\r\n?|\n)/)[0].length;
 const original=block.body.map(r=>r.prefix+r.code+r.eol).join('');
 if(!markdown.startsWith(original,start))throw Error('The note changed. Reopen the decision to edit it.');
 return {model:result,source,markdown:markdown.slice(0,start)+next.join('')+markdown.slice(start+original.length)};
}
