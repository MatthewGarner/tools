/* The live article interface: one route and one catalogue entry per tool, and a corpus of states that must stay readable.
   Everything here is generated from the definitions; the website consumes only embed/portable. */
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {frozenGraph,sha256} from './embed-graph.mjs';
import {loadDefinitions,STANDARD_REGISTRY} from './embed-registry.mjs';
import {selectView,validateControls,upgradeState,validateCatalogue} from '../embed/core/definition.js';
import {validateState} from '../embed/core/schema.js';
import {outputMarkup} from '../embed/runtime/output.js';
export const stableJSON=value=>JSON.stringify(value)+'\n';
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const CORPUS_NAME=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function portableFiles(root,catalogue){
 const files=new Map([['embed/portable/catalogue.json',Buffer.from(stableJSON(catalogue))]]);
 for(const name of ['schema','codec','definition','legacy']){
  const file='embed/core/'+name+'.js';if(!fs.existsSync(path.join(root,file)))throw Error('Missing portable helper '+file);
  files.set('embed/portable/'+name+'.js',fs.readFileSync(path.join(root,file)));
 }
 // No wildcard copies: adding a helper dependency must be an explicit contract change.
 return files;
}

/* Entries load every module through /embed/src/ (see dev/origins.mjs), so an installed offline cache cannot serve them an older copy.
   Fonts the tool's own module graph asks for are live files under assets/fonts. */
async function fontFaces(root,file){
 const initial=new Set();
 frozenGraph(root,[file],{initial});
 if(!initial.has('assets/chapter-fonts.js')&&!initial.has('embed/definitions/classic-shared.js'))return [];   // the classic tools' plain HTML is set in the house faces too
 // The registry depends on the shared typography resolver. Preserve the
 // module base URL after the complete dependency graph has been validated.
 const module=await import(pathToFileURL(path.join(root,'assets/chapter-fonts.js')));
 return module.FONT_FACES;
}
export function routeFiles(tool,faces=[]){
 const directory='embed/'+tool.id,definition='../src/embed/definitions/'+tool.id+'.js';
 const fonts=faces.length?',fonts:['+faces.map(face=>`{family:${JSON.stringify(face.family)},weight:${JSON.stringify(face.weight)},unicodeRange:${JSON.stringify(face.unicodeRange)},url:new URL(${JSON.stringify('../src/assets/fonts/'+face.file)},import.meta.url).href}`).join(',')+']':'';
 const entry=`import {definition} from '${definition}';\nimport {mount} from '../src/embed/runtime/mount.js';\nmount(definition,undefined,{moduleURL:new URL('${definition}',import.meta.url).href${fonts}});\n`;
 const html=`<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${escape(tool.title)} · article example</title><link rel="stylesheet" href="../src/embed/runtime/style.css"><script type="module" src="./entry.js"></script></head><body><main id="embed"><p>Loading example…</p><noscript>This example needs JavaScript. <a href="${escape(tool.fullTool.url)}">Open the full tool</a>.</noscript></main></body></html>\n`;
 return new Map([[directory+'/index.html',Buffer.from(html)],[directory+'/entry.js',Buffer.from(entry)]]);
}

/* One fixed, deterministic Node render: the colours and text measure the embed tests use. */
const COLORS={card:'#fff',border:'#ddd',ink:'#222',muted:'#667',accent:'#08c',bg:'#f7f8f6',err:'#b33',track:'#eee',grid:'#ddd',status:{done:'#1D7A3E',doing:'#1F4FD8',risk:'#9A6A00',blocked:'#B3403A'},statusInk:{done:'#1C753C',doing:'#1A44C2',risk:'#8E6200',blocked:'#B3403A'},accentInk:'#0A6C94',brand:'#E2231A',brandText:'#D62015'};
export const fixedContext=({dark=false,width=900}={})=>({width,dark,theme:dark?'dark':'light',today:'2026-10-03',colors:{...COLORS,...dark?{card:'#1a1a19',bg:'#121212',ink:'#f1f1ee',muted:'#aaa',border:'#333'}:{}},measure:t=>String(t).length*7});
export async function renderView(definition,state,view,{dark=false,width=900,projected}={}){
 const selected=selectView(definition,view).view;
 const projection=projected??(definition.project?await definition.project(state,{view}):undefined);
 const result=await selected.render(state,fixedContext({dark,width}),projection);
 outputMarkup(result);
 return result;
}
export const digestOf=result=>sha256((result.svg??result.html)+'\n'+result.summary);

const CORPUS_KEYS=['view','state','controls','published'],PUBLISHED_KEYS=[...CORPUS_KEYS,'summary','digest','article'];
export function validateCorpusEntry(entry,label='corpus entry'){
 if(!entry||typeof entry!=='object'||Array.isArray(entry))throw Error(label+' must be an object.');
 const keys=Object.keys(entry).sort().join();
 if(entry.published===true){
  if(keys!==[...PUBLISHED_KEYS].sort().join())throw Error(label+' is published, so it needs exactly '+PUBLISHED_KEYS.join(', ')+'.');
  if(typeof entry.summary!=='string'||!entry.summary.trim()||!/^[a-f0-9]{64}$/.test(entry.digest)||typeof entry.article!=='string'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.article))throw Error(label+' has an invalid summary, digest or article slug.');
 }else if(entry.published!==false||keys!==[...CORPUS_KEYS].sort().join())throw Error(label+' needs exactly '+CORPUS_KEYS.join(', ')+', with published true or false.');
 if(typeof entry.view!=='string'||!Array.isArray(entry.controls)||!Object.hasOwn(entry,'state'))throw Error(label+' needs a view, controls and a state.');
 return entry;
}
export function readCorpus(root){
 const directory=path.join(root,'embed/corpus'),entries=[];
 if(!fs.existsSync(directory))return entries;
 for(const tool of fs.readdirSync(directory).sort()){
  for(const file of fs.readdirSync(path.join(directory,tool)).sort()){
   const name=file.replace(/\.json$/,'');
   if(!file.endsWith('.json')||!CORPUS_NAME.test(name))throw Error('Unexpected corpus file: embed/corpus/'+tool+'/'+file);
   const relative='embed/corpus/'+tool+'/'+file,entry=validateCorpusEntry(JSON.parse(fs.readFileSync(path.join(root,relative),'utf8')),relative);
   entries.push({tool,name,file:relative,entry});
  }
 }
 return entries;
}
/* What a corpus entry means for a definition: the state in its current shape, its view and its controls. */
export function corpusSelection(definition,entry){
 const state=validateState(definition,upgradeState(definition,structuredClone(entry.state))),selection=selectView(definition,entry.view,entry.controls);
 validateControls(definition,state,selection.controls);
 return {state,view:selection.id,controls:selection.controls};
}

export async function planInterface(root,{registry=STANDARD_REGISTRY}={}){
 const loaded=await loadDefinitions(root,registry),files=new Map(),tools=[];
 for(const item of loaded.slice().sort((a,b)=>a.id.localeCompare(b.id))){
  const tool={...item.metadata,route:'/embed/'+item.id+'/'};tools.push(tool);
  for(const [file,bytes]of routeFiles(tool,await fontFaces(root,item.file)))files.set(file,bytes);
  const selection=selectView(item.definition),initial={view:selection.id,state:item.metadata.initialState,controls:selection.controls,published:false};
  const file='embed/corpus/'+item.id+'/initial.json',target=path.join(root,file);
  // A published initial entry is a recorded figure; it changes only by an explicit accept.
  const kept=fs.existsSync(target)&&JSON.parse(fs.readFileSync(target,'utf8')).published===true;
  if(!kept)files.set(file,Buffer.from(stableJSON(initial)));
 }
 const catalogue={interface:1,tools};validateCatalogue(catalogue);
 files.set('embed/catalogue.json',Buffer.from(stableJSON(catalogue)));
 for(const [file,bytes]of portableFiles(root,catalogue))files.set(file,bytes);
 return {files,catalogue,loaded};
}
export function writePlan(root,plan,{check=false}={}){
 const stale=[];
 for(const [file,bytes]of plan.files){
  const target=path.join(root,file),same=fs.existsSync(target)&&fs.readFileSync(target).equals(bytes);
  if(same)continue;
  if(check){stale.push(file);continue;}
  fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,bytes);
 }
 if(stale.length)throw Error('Generated embed files are stale or missing: '+stale.slice(0,6).join(', ')+(stale.length>6?' and '+(stale.length-6)+' more':'')+'. Run: npm run sync');
}

/* Record the current rendering of a corpus entry as a published figure. */
export async function acceptEntry(root,address,article,{registry=STANDARD_REGISTRY}={}){
 const [tool,name,...rest]=String(address).split('/');
 if(rest.length||!tool||!CORPUS_NAME.test(name??''))throw Error('Usage: node dev/embed-catalogue.mjs accept <tool>/<name> --article <slug>');
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(article??''))throw Error('Name the article with --article <slug>.');
 const file=path.join(root,'embed/corpus',tool,name+'.json');
 if(!fs.existsSync(file))throw Error('No corpus entry '+address+'.');
 const item=(await loadDefinitions(root,registry)).find(e=>e.id===tool);if(!item)throw Error('Unknown tool: '+tool);
 const entry=validateCorpusEntry(JSON.parse(fs.readFileSync(file,'utf8')),address),selection=corpusSelection(item.definition,entry);
 const result=await renderView(item.definition,selection.state,selection.view);
 const next={view:entry.view,state:entry.state,controls:entry.controls,published:true,summary:result.summary,digest:digestOf(result),article};
 fs.writeFileSync(file,stableJSON(next));return next;
}

/* A published figure must still render to what was recorded. Returns the author's instruction when it does not. */
export async function publishedProblem(definition,entry,address){
 const selection=corpusSelection(definition,entry),result=await renderView(definition,selection.state,selection.view);
 if(result.summary===entry.summary&&digestOf(result)===entry.digest)return null;
 const [tool]=address.split('/');
 return `Published figure ${address} (article "${entry.article}") no longer renders as recorded (${tool}: ${result.summary===entry.summary?'drawing':'summary'} changed). If the change is intended, run: node dev/embed-catalogue.mjs accept ${address} --article ${entry.article}`;
}
