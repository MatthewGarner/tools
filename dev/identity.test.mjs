import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {TOOL_DIRS,ENERGY_TOOL_DIRS} from './tool-dirs.mjs';
import {SUITE_PAGES,DECISION_PAGES,VOLVELLE_PAGES} from './suite-pages.mjs';

test('every shipped page has the maintained static identity without a runtime dependency',()=>{
  execFileSync(process.execPath,['dev/sync-identity.mjs','--check'],{cwd:new URL('..',import.meta.url)});
  for(const {page:dir,file} of SUITE_PAGES){
    const html=readFileSync(new URL('../'+dir+(file?'':'/index.html'),import.meta.url),'utf8');
    assert.equal((html.match(/class="mg-masthead"/g)||[]).length,1,dir);
    assert.match(html,/<script src="\/assets\/identity\/theme-init.js"><\/script>/,dir);
    const nav=html.match(/<nav class="mg-nav"[\s\S]*?<\/nav>/)?.[0];
    assert.deepEqual([...nav.matchAll(/>(Writing|Tools|All tools|Now)<\/a>/g)].map(m=>m[1]),['Writing','Tools','Now'],dir+': one name for the suite link on every page');
    if(dir==='home')assert.match(nav,/<a data-suite-link="explore" href="\/" aria-current="page">Tools<\/a>/,'the front door is the one current item');
    else assert.doesNotMatch(nav,/aria-current/);
    if(TOOL_DIRS.includes(dir)||dir.startsWith('energy/')) assert.match(html,/<header data-tool-header/,dir);
  }
});

test('catalogue rows preserve the complete tool inventory',()=>{
  // The front door's inventory is held by dev/front-door.test.mjs (every current entry within one click).
  for(const [file,dirs] of [['energy/index.html',ENERGY_TOOL_DIRS]]){
    const html=readFileSync(new URL('../'+file,import.meta.url),'utf8');
    const links=[...html.matchAll(/<a class="tool catalogue-row" href="\/?([a-z-]+)\/"/g)].map(m=>m[1]);
    assert.deepEqual(links.sort(),[...dirs].sort(),file);
  }
});

test('Decisions and Volvelle keep a short route home on every page, including new ones',()=>{
  const root=new URL('..',import.meta.url);
  const read=path=>readFileSync(new URL(path,root),'utf8');
  const header=(html,file)=>{
    const mast=html.match(/<header\b[\s\S]*?<\/header>/)?.[0]||'';
    assert.match(mast,/<a\b[^>]*href="\/"[^>]*>Tools<\/a>/,file+' has a direct Tools link in the header');
    return mast;
  };
  for(const file of readdirSync(new URL('decisions/',root),{recursive:true}).filter(path=>path.endsWith('index.html'))){
    const html=read('decisions/'+file), mast=header(html,file);
    if(file==='index.html'){
      assert.match(mast,/aria-current="page"[^>]*>Decisions</);
      assert.match(mast,/href="\/explore\/"[^>]*>All tools</);
      assert.match(html,/href="\/explore\/#recent-work"[^>]*>Your work</);
    }else assert.match(mast,/href="\/decisions\/"[^>]*>Decisions</,file);
  }
  for(const file of readdirSync(new URL('volvelle/',root)).filter(path=>path.endsWith('.html'))){
    const html=read('volvelle/'+file);
    // A sample article and redirects have no navigation. The gallery header
    // is rendered in gallery.js and checked in the browser in every mode.
    if(file==='article.html'||file==='index.html'||html.includes('/volvelle/decision-link.js'))continue;
    assert.match(header(html,file),/href="\.\/"[^>]*aria-label="Volvelle gallery"/,file);
  }
});

test('the public name is Tools, never the retired two-word name',()=>{
  // CONSOLIDATION.md records an old branch name. Nothing that ships or installs may use it.
  const tracked=execFileSync('git',['ls-files','-z'],{cwd:new URL('..',import.meta.url),encoding:'utf8'}).split('\0');
  const text=tracked.filter(f=>/\.(html|js|mjs|ts|json|webmanifest|md|svg|css)$/.test(f));
  const using=(files,name)=>files.filter(f=>name.test(readFileSync(new URL('../'+f,import.meta.url),'utf8')));
  assert.deepEqual(using(text,/\btools(?:\s|&nbsp;)+lab\b/i),[]);
  assert.deepEqual(using(text.filter(f=>f!=='CONSOLIDATION.md'),new RegExp('tools'+'-lab')),[]);
});

test('every page names Matthew at the top and closes with the same row of sites',()=>{
  const names=['Matthew Garner','Tools','Energy','Volvelle','The Shifting Field'];
  for(const file of [...SUITE_PAGES.map(({page,file})=>page+(file?'':'/index.html')),...DECISION_PAGES,...VOLVELLE_PAGES]){
    const html=readFileSync(new URL('../'+file,import.meta.url),'utf8');
    const row=html.match(/<nav class="mg-sites"[\s\S]*?<\/nav>/g)||[];
    assert.equal(row.length,1,file);
    assert.deepEqual([...row[0].matchAll(/<a [^>]*>([^<]+)<\/a>/g)].map(m=>m[1]),names,file);
    // The gallery's header is rendered in gallery.js.
    const top=file==='volvelle/index.html'?readFileSync(new URL('../volvelle/gallery.js',import.meta.url),'utf8'):html.slice(0,html.indexOf('<main'));
    assert.match(top,/href="https:\/\/www\.matthewgarner\.me\/">(by )?Matthew Garner<\/a>/,file);
  }
});
