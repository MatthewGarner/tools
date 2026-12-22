// The native API knows Volvelle and the DSLs. Keep the Markdown envelopes here
// because regenerating a brief would discard unrelated host content.
import {change,check,format,links} from '../../volvelle/api.js';
import {scanFences,parseFence} from '../../volvelle/notation.js';

import {applyNoteStyle,rejectNewWarnings} from '../../volvelle/markdown-style.js';
import {forTool} from '../../volvelle/library.js';

function scan(text,unread){
 const {blocks,lines}=scanFences(text,(info,body,line)=>{
  try{return parseFence(info,body)}
  catch({message}){
   if(!unread)throw Error('Line '+line+': '+message);
   unread.push({line,message});
   return null;
  }
 });
 const connections=links(blocks.map(b=>b.figure)); // Enforces unique IDs document-wide.
 return {blocks,lines,connections};
}

export function checkMarkdown(text,{today}={}){
 const unread=[],{blocks,connections}=scan(text,unread);
 const figures=blocks.map(({figure,start})=>({figure,line:start+1,report:check(figure,{today})}));
 return {format,figures,connections,...unread.length&&{unread}};
}

// Preserve spacing, order and spellings of every untouched attribute, including
// a forecast's numeric values. A native view switch can remove all three.
function updateInfo(info,before,after){
 for(const key of ['view','target','level']){
  if(before[key]===after[key])continue;
  if(before[key]===undefined)info=info.trimEnd()+' '+key+'='+after[key]+info.slice(info.trimEnd().length);
  else info=info.replace(new RegExp('(\\s+)'+key+'=\\S+'),(_,space)=>after[key]===undefined?'':space+key+'='+after[key]);
 }
 return info;
}

// Apply one native change at a time. Keep unchanged lines and their original
// indentation and terminators, even when another line is added or removed.
function updateBody(block,source,eol){
 const {body,indent,close}=block,code=source.split('\n');
 let first=0,tail=0;
 const count=Math.min(code.length,body.length);
 while(first<count&&body[first].code===code[first])first++;
 while(first+tail<count&&body.at(-tail-1).code===code.at(-tail-1))tail++;
 const replacement=code.slice(first,code.length-tail).map((value,index)=>{
  const old=body.length===code.length?body[first+index]:null;
  const prefix=old&&!value.startsWith(' ')?old.prefix:indent;
  if(close.test(prefix+value))throw Error('An edit would close the Markdown fence.');
  return {prefix,code:value,eol:old?.eol||eol};
 });
 block.body=body.slice(0,first).concat(replacement,body.slice(body.length-tail));
}

export function editMarkdown(text,id,changes,{expectedSource,today}={}){
 if(typeof id!=='string'||!id)throw Error('Provide a figure ID.');
 if(!Array.isArray(changes)||!changes.length)throw Error('Supply at least one [key, value] pair.');
 const {blocks,lines}=scan(text);
 const block=blocks.find(b=>b.figure.id===id);
 if(!block)throw Error('Unknown figure “'+id+'”.');
 const {figure:original,start,end,marker,indent,info}=block;
 if(expectedSource!==undefined&&expectedSource!==original.source)throw Error('Source changed. Read the figure again.');
 // A newly inserted setting can shift every item by one line. Apply all
 // positional edits to the original layout before inserting or deleting headers.
 const linesFirst=[],other=[];
 for(const pair of changes){
  if(!Array.isArray(pair)||pair.length!==2||typeof pair[0]!=='string'||typeof pair[1]!=='string')throw Error('Use [key, value] string pairs.');
  (pair[0].startsWith('line.')?linesFirst:other).push(pair);
 }
 let figure=original;
 for(const pair of [...linesFirst,...other]){
  const next=change(figure,...pair);
  if(next.source!==figure.source)updateBody(block,next.source,lines[start].eol);
  figure=next;
 }
 const report=check(figure,{today});
 rejectNewWarnings(check(original,{today}),report);
 const join=({text,eol})=>text+eol;
 const opening=indent+marker+updateInfo(info,original,figure)+lines[start].eol;
 const body=block.body.map(({prefix,code,eol})=>prefix+code+eol).join('');
 const markdown=(text.startsWith('\uFEFF')?'\uFEFF':'')+lines.slice(0,start).map(join).join('')+
  opening+body+lines.slice(end).map(join).join('');
 const connections=links(blocks.map(b=>b===block?figure:b.figure));
 return {markdown,figure,report,connections};
}

export function styleMarkdown(text,profile,{expectedMarkdown}={}){
 return applyNoteStyle(text,profile,forTool,{expectedMarkdown});
}
