import {execFileSync} from 'node:child_process';
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,rmSync} from 'node:fs';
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
  entryPoints:{atlas:'../../atlas/api.js',markdown:'../atlas-markdown/figure.js'}
 });
 copyFileSync(dir+'manifest.json',join(stage,'package.json'));
 copyFileSync(dir+'../../atlas/atlas-1.schema.json',join(stage,'atlas-1.schema.json'));
 mkdirSync(join(stage,'example'));
 for(const file of ['index.html','prepare.mjs','strategy.md'])copyFileSync(dir+'example/'+file,join(stage,'example',file));
 copyFileSync(dir+'README.md',join(stage,'README.md'));
 licences(stage+'/');
 const [pkg]=JSON.parse(execFileSync('npm',['pack','--offline','--ignore-scripts','--json','--pack-destination',dest],{cwd:stage}));
 console.log(pkg.id,join(dest,pkg.filename),pkg.size,'bytes packed');
 for(const path of Object.keys(metafile.outputs)){
  const data=readFileSync(resolve(dir,path));
  console.log(path.split('/').pop(),data.length,'bytes,',gzipSync(data).length,'gzip');
 }
}finally{
 rmSync(stage,{recursive:true,force:true});
}
