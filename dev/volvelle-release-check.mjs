// Exercise the public URLs without a GitHub account. Keep this out of PR CI.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync,readdirSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const pkg=new URL('./volvelle-package/',import.meta.url);
const {version}=JSON.parse(readFileSync(new URL('manifest.json',pkg)));
const tag='volvelle-v'+version;
const repo='MatthewGarner/tools';
const releases='https://github.com/'+repo+'/releases/';
const guide='https://tools.matthewgarner.me/volvelle/notes.html';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');

function build(){
 const tmp=mkdtempSync(join(tmpdir(),'volvelle-release-check-'));
 try{
  // Use the real builder's complete output, including examples and licences.
  // Isolate npm's offline pack cache from the user's normal cache as well.
  const out=join(tmp,'release');
  execFileSync(process.execPath,[fileURLToPath(new URL('release.mjs',pkg)),out],{
   env:{...process.env,npm_config_cache:join(tmp,'npm')},stdio:'inherit'
  });
  return new Map(readdirSync(out).map(name=>[name,readFileSync(join(out,name))]));
 }finally{
  rmSync(tmp,{recursive:true,force:true});
 }
}

export async function checkPublication(files,request=fetch){
 async function get(url){
  const response=await request(url,{signal:AbortSignal.timeout(30000)});
  if(response.status!==200)throw Error(url+' returned HTTP '+response.status);
  return response;
 }
 const release=await (await get('https://api.github.com/repos/'+repo+'/releases/tags/'+tag)).json();
 if(release.tag_name!==tag||release.draft!==false||release.prerelease!==true)
  throw Error('Expected a published GitHub preview for '+tag);
 const assets=new Map(release.assets.map(a=>[a.name,a]));
 for(const name of files.keys())if(!assets.has(name))throw Error('Missing release asset '+name);
 if(release.assets.length!==files.size)throw Error('Unexpected or duplicate release assets for '+tag);

 // A stale upload can be internally consistent. Compare every file with the
 // candidate, then recompute what readers should see in the checksum file.
 const hashes=new Map();
 const links=new Set([releases+'tag/'+tag]);
 for(const [name,bytes] of files){
  const url=releases+'download/'+tag+'/'+name;
  const asset=assets.get(name);
  if(asset.state!=='uploaded'||asset.browser_download_url!==url)
   throw Error('Expected an uploaded asset at '+url);
  const download=await get(url);
  const hash=createHash('sha256');
  for await(const chunk of download.body)hash.update(chunk);
  const actual=hash.digest('hex');
  if(actual!==digest(bytes)||asset.digest!=='sha256:'+actual)
   throw Error('Release checksum mismatch for '+name);
  if(name!=='SHA256SUMS')hashes.set(name,actual);
  links.add(url);
 }
 const sums=[...hashes.keys()].sort().map(name=>hashes.get(name)+'  '+name+'\n').join('');
 if(files.get('SHA256SUMS')?.toString()!==sums)throw Error('SHA256SUMS must cover every downloaded file exactly once');

 const page=await (await get(guide)).text();
 const source=readFileSync(new URL('../volvelle/notes.html',import.meta.url),'utf8');
 const hrefs=html=>[...html.matchAll(/href="([^"]+)"/g)].map(m=>m[1]).filter(h=>h.startsWith(releases));
 const current=new Set(hrefs(page));
 for(const href of hrefs(source)){
  if(!current.has(href)||!links.has(href))throw Error('Missing or stale setup link '+href);
 }
 for(const href of current)if(!links.has(href))throw Error('Unexpected setup link '+href);
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const files=build();
 await checkPublication(files);
 console.log('PASS',tag,'·',files.size,'public downloads, checksums and production setup links');
}
