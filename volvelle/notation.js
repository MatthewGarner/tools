// Volvelle document grammar. Reading and writing Markdown needs no figure renderer.
import {decodeHash} from '../assets/series.js';
import {markdownBlock} from '../assets/markdown-block.js';

import {blocks,metadata,scanFences,tools} from '../assets/figure-fence.js';
export * from '../assets/figure-fence.js';

export const format='volvelle/1';
export const today=()=>new Date().toLocaleDateString('sv-SE');

export function fence(f,{language='volvelle'}={}){
 if(language!=='volvelle')throw Error('Unsupported Markdown language.');
 if(!tools.includes(f.tool))throw Error('Unsupported diagram.');
 const attrs=Object.entries(metadata(f)).map(([k,v])=>' '+k+'='+v).join('');
 return markdownBlock(language+' '+f.tool+attrs,f.source);
}
export function toolState(f){
 const state={t:f.source,e:0};
 if(f.tool==='why'||f.tool==='bets')state.v=f.view||(f.tool==='why'?'ost':'board');
 if(f.tool==='paths'&&f.view==='ripple')state.view='ripple';
 if(f.tool==='timeline'&&f.view==='forecast')Object.assign(state,{view:'forecast',target:f.target,level:f.level});
 return state;
}
export function fromState(id,state){
 if(!tools.includes(id))throw Error('Use a link from a supported Volvelle tool.');
 if(typeof state?.t!=='string')throw Error('This link has no readable diagram.');
 const f={tool:id,source:state.t};
 if(id==='paths'&&state.view==='ripple')f.view='ripple';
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
  d.closing&&'<!-- volvelle:closing -->\n'+d.closing].filter(Boolean).join('\n\n');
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
  const end=next?startOfSection(after):after.indexOf('<!-- volvelle:closing -->');
  if(next&&end<0)throw Error('Add a ## section heading before each figure.');
  const [title,...body]=section.split('\n');
  section=after.slice(end);
  if(!next&&end>=0)meta.closing=section.slice('<!-- volvelle:closing -->'.length).trim();
  return {...f,heading:title.slice(3),body:body.join('\n').trim(),caption:(end<0?after:after.slice(0,end)).trim()};
 });
 return {figures,meta};
}
