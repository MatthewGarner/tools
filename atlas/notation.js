// Atlas document grammar. Reading and writing Markdown needs no figure renderer.
import {decodeHash} from '../assets/series.js';

export const format='atlas/1';
export const views={
 why:{ost:'Causal tree',map:'Delivery lens'},
 map:{},
 paths:{brief:'Brief',conditions:'Conditions',question:'Question lens',agenda:'Learning agenda',tree:'Tree',plans:'Possible plans'},
 roadmap:{grid:'Time grid',board:'Horizons',focus:'Spotlight',register:'Register'},
 timeline:{field:'Field',forecast:'Forecast',decisions:'Decisions',register:'Register',review:'Review'},
 tree:{tree:'Tree'},
 wardley:{map:'Map'},
 bets:{board:'Board',quadrant:'Quadrant'},
 case:{brief:'Brief',compare:'Compare',review:'Review'}
};
export const tools=Object.freeze(Object.keys(views));
export const today=()=>new Date().toLocaleDateString('sv-SE');

// The same info string travels in Markdown, the plugin and the CLI.
// Body text stays untouched. Only presentation metadata lives outside the DSL.
const tick=String.fromCharCode(96);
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
  if(typeof view!=='string'||!(tool==='paths'&&view==='ripple'||Object.hasOwn(views[tool]||{},view)))throw Error('Unknown '+tool+' view “'+view+'”.');
  extra.view=view;
 }
 for(const key of ['target','level'])if(f[key]!==undefined){
  if(tool!=='timeline'||view!=='forecast'||!Number.isSafeInteger(f[key])||key==='level'&&![50,60,70,75,80,85,90,95].includes(f[key]))throw Error('Invalid forecast '+key+'.');
  extra[key]=f[key];
 }
 return extra;
}
export function parseFence(info){
 const [lang,...words]=info.trim().split(/\s+/);
 // A class-only Markdown host keeps the first word. Accept the same short
 // spelling for known figures in documents, including the pilot tree.
 const short=lang.match(/^(?:volvelle|atlas)-([a-z]+)$/)?.[1];
 if(tools.includes(short))words.unshift(short);
 else if(lang!=='atlas'&&lang!=='volvelle'&&!(lang==='dsl'&&words[0]?.startsWith('tool=')))return null;
 const tool=words.shift()?.replace(/^tool=/,'');
 if(!tools.includes(tool))throw Error('Unknown diagram type “'+(tool||'')+'”.');
 const f={tool};
 for(const word of words){
  const [key,value,...rest]=word.split('=');
  if(!value||rest.length||!['view','id','from','level','target'].includes(key)||Object.hasOwn(f,key))throw Error('Invalid figure attribute “'+word+'”.');
  f[key]=key==='target'||key==='level'?Number(value):value;
 }
 return {tool,...metadata(f)};
}
export function fence(f,{language='atlas'}={}){
 if(language!=='atlas'&&language!=='volvelle')throw Error('Unsupported Markdown language.');
 if(!tools.includes(f.tool))throw Error('Unsupported diagram.');
 let length=3;
 for(const match of f.source.matchAll(/^ {0,3}`+/gm))length=Math.max(length,match[0].trimStart().length+1);
 const delimiter=tick.repeat(length);
 const attrs=Object.entries(metadata(f)).map(([k,v])=>' '+k+'='+v).join('');
 return delimiter+language+' '+f.tool+attrs+'\n'+f.source+'\n'+delimiter;
}
// The agent and the renderer must agree which blocks are live. Keep the
// original line endings and indentation so a single edit can preserve other bytes.
export function scanFences(text){
 if(typeof text!=='string')throw Error('Supply Markdown text.');
 const lines=[],blocks=[];
 for(const m of text.matchAll(/([^\r\n]*)(\r\n?|\n|$)/g)){
  if(!m[0])break;
  lines.push({index:m.index,text:m[1],eol:m[2]});
 }
 if(lines.length)lines[0].text=lines[0].text.replace(/^\uFEFF/,'');
 let i=0;
 // Leave common YAML/TOML front matter and block comments opaque.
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
  // Skip *all* other code fences, including examples containing Atlas code.
  const open=/^( {0,3})(`{3,}|~{3,})(.*)$/.exec(lines[i].text);
  if(!open)continue;
  const [,indent,marker,info]=open;
  if(marker[0]==='`'&&info.includes('`'))continue;
  const meta=parseFence(info),start=i;
  const close=new RegExp('^ {0,3}'+marker[0]+'{'+marker.length+',}[ \\t]*$');
  while(++i<lines.length&&!close.test(lines[i].text)){}
  if(!meta)continue;
  if(i===lines.length)throw Error('Unclosed Atlas fence at line '+(start+1)+'. Close the DSL fence before importing.');
  const body=lines.slice(start+1,i).map(({text,eol})=>{
   const prefix=text.match(/^ */)[0].slice(0,indent.length);
   return {prefix,code:text.slice(prefix.length),eol};
  });
  const figure={...meta,source:body.map(l=>l.code).join('\n')};
  blocks.push({figure,start,end:i,index:lines[start].index,after:lines[i].index+lines[i].text.length,body,indent,marker,info,close});
 }
 return {blocks,lines};
}
export const blocks=text=>scanFences(text).blocks.map(m=>m.figure);
export function toolState(f){
 const state={t:f.source,e:0};
 if(f.tool==='why'||f.tool==='bets')state.v=f.view||(f.tool==='why'?'ost':'board');
 if(f.tool==='timeline'&&f.view==='forecast')Object.assign(state,{view:'forecast',target:f.target,level:f.level});
 return state;
}
export function fromState(id,state){
 if(!tools.includes(id))throw Error('Use a link from a supported Atlas tool.');
 if(typeof state?.t!=='string')throw Error('This link has no readable diagram.');
 const f={tool:id,source:state.t};
 if(id==='why')f.view=state.v==='map'?'map':'ost';
 if(id==='bets')f.view=state.v==='quadrant'?'quadrant':'board';
 if(id==='timeline'&&state.view==='forecast')Object.assign(f,metadata({tool:id,view:'forecast',target:state.target,level:state.level}));
 return f;
}
export async function readSource(text,tool){
 if(!text.trim())throw Error('Paste source, a fenced block or a tool link first.');
 if(/^https?:\/\/\S+$/i.test(text.trim())){
   const u=new URL(text.trim()),id=u.pathname.split('/').filter(Boolean).at(-1);
   return fromState(id,await decodeHash(u.hash.slice(1)));
 }
 const found=blocks(text);
 if(found.length>1)throw Error('Choose one fenced figure at a time.');
 if(found.length)return found[0];
 if(/^`{3,}dsl\s+tool=/m.test(text))throw Error('Close the DSL fence before importing.');
 const simple=text.trim().match(/^```(dsl|why|map|paths|roadmap|timeline|tree|bets|wardley|case)?\s*\n([\s\S]*)\n```$/i);
 if(simple)return {tool:!simple[1]||simple[1].toLowerCase()==='dsl'?tool:simple[1].toLowerCase(),source:simple[2]};
 return {tool,source:text};
}

export function markdown(d,options){
 if(!d.brief)return fence(d.figures[0],options);
 return [d.subtitle,'# '+d.title,d.lead,
  ...d.figures.flatMap(f=>['## '+f.heading,f.body,fence(f,options),f.caption]),
  d.closing&&'<!-- atlas:closing -->\n'+d.closing].filter(Boolean).join('\n\n');
}
// Read only the prose around fenced ranges so heading-like lines in a model
// cannot split its source. JSON is the lossless format for arbitrary prose.
export function readBrief(raw){
 const text=raw.replace(/\r\n/g,'\n');
 const {blocks:ranges}=scanFences(text);
 if(!ranges.length)return null;
 const front=text.slice(0,ranges[0].index);
 const heading=/^# (.*)$/m.exec(front);
 if(!heading)return null;
 const startOfSection=s=>s.search(/^## .*$/m);
 const first=startOfSection(front);
 if(first<heading.index)return null;
 const meta={brief:true,subtitle:front.slice(0,heading.index).trim(),title:heading[1],
  lead:front.slice(heading.index+heading[0].length,first).trim(),closing:''};
 let section=front.slice(first);
 const figures=ranges.map(({figure:f},i)=>{
  const m=ranges[i],next=ranges[i+1];
  const after=text.slice(m.after,next?.index);
  const end=next?startOfSection(after):after.indexOf('<!-- atlas:closing -->');
  if(next&&end<0)throw Error('Add a ## section heading before each figure.');
  const [title,...body]=section.split('\n');
  section=after.slice(end);
  if(!next&&end>=0)meta.closing=section.slice('<!-- atlas:closing -->'.length).trim();
  return {...f,heading:title.slice(3),body:body.join('\n').trim(),caption:(end<0?after:after.slice(0,end)).trim()};
 });
 return {figures,meta};
}
