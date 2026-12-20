import {brandKeys,validateBrand} from './brand.js';
import {typeKeys,typography} from './typography.js';

// Calculation and single-word diagram fences reserve these fields.
// Native tool DSLs have their own header rules and must use withBrand.
const field=/^[ \t]*(?:(palette|ink|paper|accent)[ \t]*:|\/\/[ \t]*volvelle\.(display-font|body-font)[ \t]*:)[ \t]*(.*)$/i;
// Once a decision tree starts, a child called “Ink: 100” is a payoff.
function fields(tool){
 let header=true;
 return line=>{
  if(tool==='decision'&&!/^\s*(?:$|\/\/|(?:title|currency|palette|accent|paper|ink|verdict|plan|test)\s*:)/i.test(line))header=false;
  const match=field.exec(line);
  return header||match?.[2]?match:null;
 };
}
export function blockStyle(source,tool){
 const read=fields(tool);
 const {warnings,...brand}=typography(source);
 if(warnings.length)throw Error(warnings[0]);
 for(const line of source.split(/\r\n?|\n/)){
  const match=read(line);
  if(match?.[1])brand[match[1].toLowerCase()]=match[3].split('//')[0].trim();
 }
 if(brand.palette&&tool==='decision')brand.palette=brand.palette.toLowerCase();
 return validateBrand(brand);
}

// Keep the position of existing fields. Preserve unrelated lines, including
// the note's equations, comments, and explicit live or pinned references.
export function withBlockStyle(source,brand,tool){
 const read=fields(tool);
 const next=validateBrand(brand),written=new Set();
 const eol=source.includes('\r\n')?'\r\n':'\n';
 const label=key=>(typeKeys.includes(key)?'// volvelle.':'')+key+': '+next[key];
 const lines=[];
 for(const line of source.split(/\r\n?|\n/)){
  const match=read(line);
  if(!match){lines.push(line);continue}
  const key=(match[1]||match[2]).toLowerCase();
  const comment=match[1]&&match[3].match(/[ \t]*\/\/.*$/)?.[0];
  if(next[key]&&!written.has(key)){
   lines.push(label(key)+(comment||''));
   written.add(key);
  }else if(comment)lines.push(comment.trimStart());
 }
 const prefix=brandKeys.filter(k=>next[k]&&!written.has(k)).map(label);
 return [...prefix,...lines].join(eol);
}

// Keep the example controls available after styling a worked calculation.
export function withoutStyle(text){
 return text.split('\n').filter(line=>!field.test(line)).join('\n');
}

// A derived chart should carry the decision's style. An unrecognised
// decoration must never prevent an otherwise valid decision being copied.
export function styledProjection(source,body){
 if(!source)return body;
 try{return withBlockStyle(body,blockStyle(source,'decision'))}
 catch{return body}
}
