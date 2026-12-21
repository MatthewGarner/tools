import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {checkPublication} from './volvelle-release-check.mjs';

const {version}=JSON.parse(readFileSync(new URL('./volvelle-package/manifest.json',import.meta.url)));
const tag='volvelle-v'+version;
const guide=readFileSync(new URL('../volvelle/notes.html',import.meta.url),'utf8');
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');

// No GitHub calls, zip binaries or credentials in the regression suite.
function fixture(){
 const names=Array.from(guide.matchAll(/releases\/download\/[^/]+\/([^"]+)"/g),m=>m[1]);
 names.push('main.js');
 const files=new Map(names.sort().map(name=>[name,Buffer.from('candidate '+name)]));
 files.set('SHA256SUMS',Buffer.from([...files].map(([name,bytes])=>digest(bytes)+'  '+name+'\n').join('')));
 const assets=[...files].map(([name,bytes])=>({
  name,state:'uploaded',digest:'sha256:'+digest(bytes),
  browser_download_url:'https://github.com/MatthewGarner/tools/releases/download/'+tag+'/'+name
 }));
 const release={tag_name:tag,draft:false,prerelease:true,assets};
 const served=new Map(assets.map(a=>[a.browser_download_url,files.get(a.name)]));
 const setup='https://tools.matthewgarner.me/volvelle/notes.html';
 served.set(setup,guide);
 const request=async url=>{
  if(url==='https://api.github.com/repos/MatthewGarner/tools/releases/tags/'+tag)return Response.json(release);
  return served.has(url)?new Response(served.get(url)):new Response(null,{status:404});
 };
 return {files,release,served,setup,check:()=>checkPublication(files,request)};
}

test('the published preview must have every candidate asset under its own tag',async()=>{
 const {release,check}=fixture();
 await check();
 release.draft=true;
 await assert.rejects(check,/published GitHub preview/);
 release.draft=false;
 release.tag_name='old-version';
 await assert.rejects(check,/published GitHub preview/);
 release.tag_name=tag;
 release.assets=release.assets.filter(asset=>asset.name!=='main.js');
 await assert.rejects(check,/Missing release asset main.js/);
});

test('a listed download can be missing, or match GitHub but differ from the local candidate',async()=>{
 const {release,served,check}=fixture();
 const plugin=release.assets.find(asset=>asset.name==='main.js');
 served.delete(plugin.browser_download_url);
 await assert.rejects(check,/main.js returned HTTP 404/);
 served.set(plugin.browser_download_url,'older build');
 plugin.digest='sha256:'+digest('older build');
 await assert.rejects(check,/checksum mismatch for main.js/);
});

test('candidate and remote can agree on a checksum file which omitted an asset',async()=>{
 const {files,release,served,check}=fixture();
 const sums=release.assets.find(asset=>asset.name==='SHA256SUMS');
 const partial=files.get(sums.name).toString().replace(/^.*  main\.js\n/m,'');
 served.set(sums.browser_download_url,partial);
 files.set(sums.name,Buffer.from(partial));
 sums.digest='sha256:'+digest(partial);
 await assert.rejects(check,/SHA256SUMS must cover/);
});

test('a valid release cannot rescue an outdated installation link',async()=>{
 const {served,setup,check}=fixture();
 served.set(setup,guide.replace(tag,'previous-release'));
 await assert.rejects(check,/stale setup link/);
});
