/* The one test behind the live article interface: every tool has one definition, renders safely and
   deterministically, hands its state to the full tool, and every corpus state stays readable. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {TOOL_DIRS,ENERGY_TOOL_DIRS} from './tool-dirs.mjs';
import {experiments} from '../lab/dist/shared/catalog.js';
import {moduleReferences} from './module-graph.mjs';
import {STANDARD_REGISTRY,validateRegistry,loadDefinitions} from './embed-registry.mjs';
import {frozenGraph,graphDigest,references} from './embed-graph.mjs';
import {planInterface,writePlan,readCorpus,corpusSelection,renderView,publishedProblem,acceptEntry,validateCorpusEntry,stableJSON} from './embed-interface.mjs';
import {DEFINITION_KEYS,selectView,upgradeState,validateCatalogue} from '../embed/core/definition.js';
import {decodeArticleFragment,fullToolURL} from '../embed/core/codec.js';
import {outputMarkup} from '../embed/runtime/output.js';
const root=path.resolve(import.meta.dirname,'..');
// The commit that deletes embed/releases/ and the versioned routes removes this constant.
const REMOVAL_PENDING=true;
function write(dir,file,body){fs.mkdirSync(path.dirname(path.join(dir,file)),{recursive:true});fs.writeFileSync(path.join(dir,file),body);}
function source(id){return `import {value} from '../../model/engine.js';\nexport const definition={id:'${id}',title:'${id}',description:'A synthetic bounded fixture.',status:'active',defaultView:'result',initialState:{x:2},stateSchema:{type:'object',properties:{x:{type:'number',minimum:0,maximum:4}},required:['x'],additionalProperties:false},controls:{x:{type:'range',label:'Input',path:['x'],min:0,max:4,step:1}},views:{result:{title:'Result',description:'A synthetic result.',controls:['x'],render:s=>({svg:'<svg><text>'+value(s.x)+'</text></svg>',summary:'Illustrative fixture result.'})}},fullTool:{url:'https://tools.matthewgarner.me/${id}/',encoding:'json-base64'}};\n`;}
function fixture(t,ids=['alpha','beta']){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'embed-interface-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 write(dir,'package.json','{"type":"module"}');write(dir,'model/engine.js','export const value=x=>x*2;\n');
 for(const name of ['schema','codec','definition','legacy'])write(dir,'embed/core/'+name+'.js',fs.readFileSync(path.join(root,'embed/core/'+name+'.js')));
 for(const id of ids)write(dir,'embed/definitions/'+id+'.js',source(id));
 return {dir,registry:ids.map(id=>({id,status:'active',file:'embed/definitions/'+id+'.js'}))};
}

const expected=TOOL_DIRS.length+ENERGY_TOOL_DIRS.length+experiments.length;
const loaded=await loadDefinitions(root);
const corpus=readCorpus(root);
test('every registered classic, Energy and preserved Lab route has one definition and a pure graph',()=>{
 assert.equal(STANDARD_REGISTRY.length,expected);assert.equal(new Set(STANDARD_REGISTRY.map(x=>x.id)).size,expected);assert.equal(loaded.length,expected);
 for(const e of loaded){const graph=frozenGraph(root,[e.file]);assert.ok(graph.size);assert.match(graphDigest(graph),/^[a-f0-9]{64}$/);}
});
const schemaAt=(schema,keys)=>{
 if(!keys.length)return [schema];
 const options=schema.anyOf??[schema],found=[];
 for(const option of options){const [key,...rest]=keys,child=typeof key==='number'?(option.prefixItems?.[key]??option.items):(option.properties?.[key]??option.additionalProperties);if(child&&child!==false)found.push(...schemaAt(child,rest));}
 return found;
};
const unsafe=/<(?:script|iframe|object|embed|link|meta|base|form)\b|\son[a-z]+\s*=|srcdoc\s*=/i;
for(const {id,definition,metadata}of loaded)test(id+' is one safe, deterministic, bounded definition',async()=>{
 assert.equal(Object.hasOwn(definition,'version'),false);
 assert.deepEqual(Object.keys(definition).filter(key=>!DEFINITION_KEYS.includes(key)),[]);
 assert.equal(Object.hasOwn(metadata,'version'),false);
 const before=JSON.stringify(definition.initialState);
 for(const view of Object.keys(definition.views)){
  const projected=definition.project?await definition.project(definition.initialState,{view}):undefined;
  for(const dark of [false,true])for(const width of [320,900]){
   const result=await renderView(definition,definition.initialState,view,{dark,width,projected}),again=await renderView(definition,definition.initialState,view,{dark,width,projected});
   assert.deepEqual(result,again,id+' '+view+' renders identically twice');
   const markup=outputMarkup(result);
   assert.ok(markup.length>50,id+' '+view+' produces an illustration');
   assert.doesNotMatch(markup,unsafe,id+' '+view+' output');
  }
 }
 assert.equal(JSON.stringify(definition.initialState),before,'rendering cannot mutate the example');
 for(const [name,control]of Object.entries(definition.controls)){
  if(control.type==='action'){assert.equal(typeof definition.actions?.[control.action],'function',name);continue;}
  const nodes=schemaAt(definition.stateSchema,control.path);assert.ok(nodes.length,id+' control '+name+' has no path in the schema');
  if(['range','number'].includes(control.type)){
   const limited=nodes.filter(n=>n.minimum!==undefined||n.maximum!==undefined);
   assert.ok(!limited.length||limited.some(n=>(n.minimum===undefined||control.min>=n.minimum)&&(n.maximum===undefined||control.max<=n.maximum)),id+' control '+name+' exceeds the schema limits');
  }
 }
 const url=new URL(fullToolURL(definition,definition.initialState)),fragment=url.hash.slice(1);
 if(definition.fullTool.encoding==='article-json-base64url')assert.deepEqual(decodeArticleFragment(fragment,{tool:id}),definition.initialState);
 else assert.deepEqual(JSON.parse(Buffer.from(decodeURIComponent(fragment),'base64').toString('utf8')),definition.initialState);
});
test('every tool has its initial corpus entry and no corpus belongs to an unknown tool',()=>{
 const ids=new Set(loaded.map(e=>e.id));
 for(const id of ids)assert.ok(corpus.some(c=>c.tool===id&&c.name==='initial'),id+' needs embed/corpus/'+id+'/initial.json');
 for(const c of corpus)assert.ok(ids.has(c.tool),c.file+' belongs to an unknown tool');
});
for(const {tool,name,file,entry}of corpus)test('corpus '+tool+'/'+name+' stays readable'+(entry.published?' and unchanged':''),async()=>{
 const {definition}=loaded.find(e=>e.id===tool),before=JSON.stringify(entry.state);
 const selection=corpusSelection(definition,entry),upgraded=upgradeState(definition,structuredClone(entry.state));
 assert.deepEqual(upgradeState(definition,structuredClone(upgraded)),upgraded,file+' upgrade is idempotent');
 assert.equal(JSON.stringify(entry.state),before);
 const result=await renderView(definition,selection.state,selection.view);assert.ok(result.summary.trim(),file+' summary');
 if(entry.published)assert.equal(await publishedProblem(definition,entry,tool+'/'+name),null);
});
test('a published corpus entry records a digest, and a changed figure names its article and the accept command',async t=>{
 const {dir,registry}=fixture(t,['alpha']);
 const plan=await planInterface(dir,{registry});writePlan(dir,plan);
 assert.ok(fs.existsSync(path.join(dir,'embed/corpus/alpha/initial.json')));
 const accepted=await acceptEntry(dir,'alpha/initial','first-article',{registry});
 assert.equal(accepted.published,true);validateCorpusEntry(accepted);assert.match(accepted.digest,/^[a-f0-9]{64}$/);
 const [{definition}]=await loadDefinitions(dir,registry);
 assert.equal(await publishedProblem(definition,accepted,'alpha/initial'),null);
 // A published initial entry is never rewritten by sync.
 writePlan(dir,await planInterface(dir,{registry}),{check:true});
 write(dir,'embed/definitions/alpha.js',source('alpha').replace('<text>','<text fill="red">'));
 const {definition:changed}=(await loadDefinitions(dir,registry))[0];
 const message=await publishedProblem(changed,accepted,'alpha/initial');
 assert.match(message,/first-article/);assert.match(message,/accept alpha\/initial --article first-article/);
 assert.throws(()=>validateCorpusEntry({...accepted,digest:'nope'}));
 assert.throws(()=>validateCorpusEntry({view:'result',state:{},controls:[],published:false,digest:'a'}));
});
test('live routes and catalogue are generated, deterministic, and one per tool',async t=>{
 const {dir,registry}=fixture(t),a=await planInterface(dir,{registry}),b=await planInterface(dir,{registry});
 assert.deepEqual([...a.files],[...b.files]);validateCatalogue(a.catalogue);assert.equal(a.catalogue.tools.length,2);
 assert.deepEqual(a.catalogue.tools.map(t=>t.route),['/embed/alpha/','/embed/beta/']);
 const entry=a.files.get('embed/alpha/entry.js').toString();
 assert.match(entry,/from '\.\.\/src\/embed\/definitions\/alpha\.js'/);assert.match(entry,/\.\.\/src\/embed\/runtime\/mount\.js/);assert.match(entry,/moduleURL:new URL/);
 writePlan(dir,a);writePlan(dir,b,{check:true});
 write(dir,'embed/alpha/entry.js','import "https://example.com/wrong.js";');assert.throws(()=>writePlan(dir,b,{check:true}),/stale/);
 assert.throws(()=>validateCatalogue({schemaVersion:1,tools:a.catalogue.tools}));
});
test('missing, extra and duplicate registrations fail; unregistered draft scaffolds remain usable',async t=>{
 const {dir,registry}=fixture(t,['alpha']);
 await assert.rejects(validateRegistry(dir,[...registry,...registry]),/Duplicate/);
 await assert.rejects(validateRegistry(dir,[{id:'missing',file:'embed/definitions/missing.js',status:'active'}]),/Missing/);
 write(dir,'embed/definitions/extra.js',source('extra'));await assert.rejects(validateRegistry(dir,registry),/Unregistered/);
 write(dir,'embed/definitions/extra.js',source('extra')+'definition.draft=true;');await validateRegistry(dir,registry);
 write(dir,'embed/definitions/alpha.js',source('alpha')+'definition.draft=true;');await assert.rejects(planInterface(dir,{registry}),/draft/);
});
test('a definition with a version or an unknown key cannot enter the catalogue; invalid defaults fail',async t=>{
 const {dir,registry}=fixture(t,['alpha']);
 write(dir,'embed/definitions/alpha.js',source('alpha')+'definition.version=2;');await assert.rejects(planInterface(dir,{registry}),/no version/);
 write(dir,'embed/definitions/alpha.js',source('alpha')+'definition.release=2;');await assert.rejects(planInterface(dir,{registry}),/Unknown tool definition property/);
 write(dir,'embed/definitions/alpha.js',source('alpha').replace('initialState:{x:2}','initialState:{x:20}'));await assert.rejects(planInterface(dir,{registry}),/maximum/);
});
test('graph resolves cache tags and static assets, refusing missing, escaping, dynamic and effectful dependencies',t=>{
 const {dir}=fixture(t,['alpha']);write(dir,'model/asset.svg','<svg xmlns="http://www.w3.org/2000/svg"/>');
 write(dir,'model/dependency.js','export const n=1;');write(dir,'model/engine.js',"import {n} from './dependency.js?v=1.0';export const art=new URL('./asset.svg',import.meta.url);export const value=x=>x*n;");
 const graph=frozenGraph(dir,['model/engine.js']);assert.equal(graph.size,3);
 const bad=[['./missing.js','missing dependency'],['../../escape.js','escapes'],['https://example.com/a.js','relative and local'],['node:fs','relative and local']];
 for(const [spec,reason]of bad){write(dir,'bad.js',`import '${spec}';`);assert.throws(()=>frozenGraph(dir,['bad.js']),new RegExp(reason));}
 for(const code of ["export const model=()=>import(name);","export const model=()=>fetch('/data');","export const model=()=>globalThis.fetch('/data');","export const model=()=>localStorage.getItem('work');","export const model=()=>window.location.href;"]){write(dir,'bad.js',code);assert.throws(()=>frozenGraph(dir,['bad.js']));}
 write(dir,'app.js','export const value=1;');write(dir,'bad.js',"import './app.js';");assert.throws(()=>frozenGraph(dir,['bad.js']),/Disallowed/);
 const outside=fs.mkdtempSync(path.join(os.tmpdir(),'embed-outside-'));t.after(()=>fs.rmSync(outside,{recursive:true,force:true}));write(outside,'remote.js','export const n=1;');fs.symlinkSync(path.join(outside,'remote.js'),path.join(dir,'link.js'));write(dir,'bad.js',"import './link.js';");assert.throws(()=>frozenGraph(dir,['bad.js']),/symlink/);
});
test('dependency scanner ignores prose and comments but sees code inside template interpolations',()=>{
 assert.deepEqual(references('example.js',"// import './missing.js'\nconst label='fetch( and window.location';const regex=/document[.]/;export const windowLabel=`A window into work`;"),[]);
 assert.throws(()=>references('example.js','const label=`Result ${import(dynamicName)}`;'),/dynamic/);
});
test('page payload graph sees compact and cache-tagged Lab imports',()=>{
 assert.deepEqual(moduleReferences('lab/dist/reframe/state.js',"import{read}from'./inquiry.js?v=0.21.0';"),['lab/dist/reframe/inquiry.js']);
});
test('checked-in routes, catalogues and portable helpers are current',async()=>{
 const plan=await planInterface(root);validateCatalogue(plan.catalogue);writePlan(root,plan,{check:true});
 assert.equal(JSON.parse(fs.readFileSync(path.join(root,'embed/portable/catalogue.json'),'utf8')).interface,1);
 assert.deepEqual(fs.readdirSync(path.join(root,'embed/portable')).sort(),['catalogue.json','codec.js','definition.js','legacy.js','schema.js']);
});
test('generated entries load only through /embed/src/ and nothing exists on disk under it',()=>{
 assert.equal(fs.existsSync(path.join(root,'embed/src')),false,'embed/src must not exist: Vercel serves a real file before the alias rewrite');
 for(const e of loaded){
  const entry=fs.readFileSync(path.join(root,'embed',e.id,'entry.js'),'utf8'),page=fs.readFileSync(path.join(root,'embed',e.id,'index.html'),'utf8');
  const specifiers=[...entry.matchAll(/(?:from |URL\()'([^']+)'|URL\("([^"]+)"/g)].map(m=>m[1]??m[2]);
  assert.ok(specifiers.length>=3,e.id);
  for(const spec of specifiers)assert.match(spec,/^\.\.\/src\//,e.id+' entry imports '+spec+' outside the alias');
  assert.match(page,/href="\.\.\/src\/embed\/runtime\/style\.css"/);assert.doesNotMatch(page,/(?:href|src)="\.\.\/(?!src\/)/);
 }
});
test('no frozen releases or versioned routes remain',{skip:REMOVAL_PENDING},()=>{
 assert.equal(fs.existsSync(path.join(root,'embed/releases')),false,'embed/releases must not exist');
 const found=fs.readdirSync(path.join(root,'embed'),{withFileTypes:true}).filter(d=>d.isDirectory()&&d.name!=='v1').flatMap(d=>fs.readdirSync(path.join(root,'embed',d.name),{withFileTypes:true}).filter(x=>x.isDirectory()&&/^v\d+$/.test(x.name)).map(x=>'embed/'+d.name+'/'+x.name));
 assert.deepEqual(found,[]);
});
