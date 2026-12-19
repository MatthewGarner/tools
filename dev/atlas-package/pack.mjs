import {execFileSync} from 'node:child_process';
import {chmodSync,copyFileSync,mkdirSync,mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync} from 'node:zlib';
import {bundle,licences} from '../atlas-markdown/bundle.mjs';

const dir=fileURLToPath(new URL('.',import.meta.url));
const dest=resolve(process.argv[2]||dir+'dist');
mkdirSync(dest,{recursive:true});

// Stage only distributable files. The tarball must work away from this checkout.
const stage=mkdtempSync(join(tmpdir(),'atlas-pack-'));
try{
 const {metafile}=await bundle({
  absWorkingDir:dir,outdir:stage,metafile:true,splitting:true,
  entryPoints:{atlas:'../../atlas/api.js',v1:'../../atlas/v1.js',markdown:'reader.js',agent:'edit.js',cli:'cli.mjs'},
  external:['node:fs']
 });
 chmodSync(join(stage,'cli.js'),0o755);
 copyFileSync(dir+'manifest.json',join(stage,'package.json'));
 copyFileSync(dir+'../../atlas/atlas-1.schema.json',join(stage,'atlas-1.schema.json'));
 mkdirSync(join(stage,'example'));
 for(const file of ['index.html','prepare.mjs','strategy.md'])copyFileSync(dir+'example/'+file,join(stage,'example',file));
 for(const file of ['README.md','AGENTS-API.md','v1.d.ts','agent.d.ts','atlas.d.ts','markdown.d.ts'])copyFileSync(dir+file,join(stage,file));
 licences(stage+'/');
 const [pkg]=JSON.parse(execFileSync('npm',['pack','--offline','--ignore-scripts','--json','--pack-destination',dest],{cwd:stage}));
 console.log(pkg.id,join(dest,pkg.filename),pkg.size,'bytes packed');
 // Count the transitive static imports of each entry per response. Dynamic
 // imports only belong to a request after a host explicitly loads that tool.
 const entries=new Map(Object.entries(metafile.outputs).map(([path,file])=>[file.entryPoint,path]));
 const bytes=new Map(Object.keys(metafile.outputs).map(path=>[path,gzipSync(readFileSync(resolve(dir,path))).length]));
 function measure(...paths){
  const seen=new Set();
  function visit(path){
   if(seen.has(path))return;
   seen.add(path);
   for(const dep of metafile.outputs[path].imports)if(!dep.external&&dep.kind!=='dynamic-import')visit(dep.path);
  }
  paths.forEach(visit);
  return [...seen].reduce((sum,path)=>sum+bytes.get(path),0);
 }
 const api=entries.get('../../atlas/v1.js');
 console.log('gzip bytes for all figures',measure(entries.get('../../atlas/api.js')));
 console.log('gzip bytes for v1 before loading a figure',measure(api));
 for(const [name,path] of entries)if(name?.startsWith('../../atlas/figures/')){
  console.log(name.split('/').pop(),measure(api,path));
 }
}finally{
 rmSync(stage,{recursive:true,force:true});
}
