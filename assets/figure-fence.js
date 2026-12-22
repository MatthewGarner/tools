// Figure metadata and source ranges shared by note readers, agents and native paste.
import {views,figureViews} from './figure-views.js';
export {views,figureViews} from './figure-views.js';
export const tools=Object.freeze(Object.keys(views));

// Only presentation metadata lives in the info string. Body text stays untouched.
const identifier=/^[a-zA-Z][\w-]{0,63}$/;
export function metadata(f){
 const extra={};
 const {id,from,view,tool}=f;
 if(id!==undefined){
  if(typeof id!=='string'||!identifier.test(id))throw Error('Use a short figure ID starting with a letter.');
  extra.id=id;
 }
 if(from!==undefined){
  if(typeof from!=='string'||!from.split(',').every(s=>/^[a-zA-Z][\w-]{0,63}(?:@[a-f0-9]{8})?$/.test(s)))throw Error('Use comma-separated figure IDs for from.');
  extra.from=from;
 }
 if(view!==undefined){
  if(typeof view!=='string'||!(Object.hasOwn(figureViews(tool),view)))throw Error('Unknown '+tool+' view “'+view+'”.');
  extra.view=view;
 }
 for(const key of ['target','level'])if(f[key]!==undefined){
  if(tool!=='timeline'||view!=='forecast'||!Number.isSafeInteger(f[key])||key==='level'&&![50,60,70,75,80,85,90,95].includes(f[key]))throw Error('Invalid forecast '+key+'.');
  extra[key]=f[key];
 }
 return extra;
}
// A tree with a goal, link, plan or test is calculated with its note.
export const calculated=body=>/^(?:(?:min|max):(?!\s*[£$€]?\s*-?[\d.])|(?:plan|test):)|^(?!\s*\/\/).*(?:\[\[[^\]\n]*#|\b(?:live|pinned)\s+\[\[)/m.test(body);
export function parseFence(info,body=''){
 const [lang,...words]=info.trim().split(/\s+/);
 // A class-only Markdown host keeps the first word, so accept volvelle-tree.
 const short=lang.match(/^volvelle-([a-z]+)$/)?.[1];
 if(tools.includes(short))words.unshift(short);
 else if(lang!=='volvelle'&&!(lang==='dsl'&&words[0]?.startsWith('tool=')))return null;
 const tool=words.shift()?.replace(/^tool=/,'');
 if(!tools.includes(tool))throw Error('Unknown diagram type “'+(tool||'')+'”.');
 if(tool==='tree'&&calculated(body))return null;
 const f={tool};
 for(const word of words){
  const [key,value,...rest]=word.split('=');
  if(!value||rest.length||!['view','id','from','level','target'].includes(key)||Object.hasOwn(f,key))throw Error('Invalid figure attribute “'+word+'”.');
  f[key]=key==='target'||key==='level'?Number(value):value;
 }
 return {tool,...metadata(f)};
}

// The agent and the renderer must agree which blocks are live. Keep the
// original line endings and indentation so a single edit can preserve other bytes.
export function scanFences(text,readInfo=parseFence){
 if(typeof text!=='string')throw Error('Supply Markdown text.');
 const lines=[],blocks=[];
 for(const m of text.matchAll(/([^\r\n]*)(\r\n?|\n|$)/g)){
  if(!m[0])break;
  lines.push({index:m.index,text:m[1],eol:m[2]});
 }
 if(lines.length)lines[0].text=lines[0].text.replace(/^\uFEFF/,'');
 let i=0;
 // Skip YAML/TOML front matter and comments.
 const front=lines[0]?.text;
 if(front==='---'||front==='+++'){
  const end=lines.findIndex((l,n)=>n>0&&(l.text===front||front==='---'&&l.text==='...'));
  if(end>0)i=end+1;
 }
 for(;i<lines.length;i++){
  if(/^ {0,3}<!--/.test(lines[i].text)){
   while(i<lines.length&&!lines[i].text.includes('-->'))i++;
   continue;
  }
  // Skip *all* other code fences, including examples containing Volvelle code.
  const open=/^( {0,3})(`{3,}|~{3,})(.*)$/.exec(lines[i].text);
  if(!open)continue;
  const [,indent,marker,info]=open;
  if(marker[0]==='`'&&info.includes('`'))continue;
  const start=i;
  const close=new RegExp('^ {0,3}'+marker[0]+'{'+marker.length+',}[ \\t]*$');
  while(++i<lines.length&&!close.test(lines[i].text)){}
  const body=lines.slice(start+1,i).map(({text,eol})=>{
   const prefix=text.match(/^ */)[0].slice(0,indent.length);
   return {prefix,code:text.slice(prefix.length),eol};
  });
  const source=body.map(l=>l.code).join('\n'),meta=readInfo(info,source);
  if(!meta)continue;
  if(i===lines.length)throw Error('Unclosed Volvelle fence at line '+(start+1)+'. Close the DSL fence before importing.');
  const figure={...meta,source};
  blocks.push({figure,start,end:i,index:lines[start].index,after:lines[i].index+lines[i].text.length,body,indent,marker,info,close});
 }
 return {blocks,lines};
}
export const blocks=text=>scanFences(text).blocks.map(m=>m.figure);
