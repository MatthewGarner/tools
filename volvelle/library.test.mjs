import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {fixedContext} from '../dev/embed-interface.mjs';
import {SCHEMES} from '../assets/schemes.js';
import {PRESET_NAMES} from '../map/zones.js';
import {decodeHash} from '../assets/series.js';
import {specimen,lanternIds,example} from './catalog.js';
import {inspect,setting,views,renderFigure,compare,trial,readBrief,markdown,readSource,fence} from './library.js';
import {reviseItem} from './controls.js';

for(const tool of lanternIds)test(tool+' native views render in both themes',()=>{
 const f=specimen(tool);
 for(const view of tool==='map'?PRESET_NAMES:Object.keys(views[tool])){
  if(tool==='why')f.view=view;
  else f.source=setting(f.source,tool==='map'?'preset':'style',view,tool);
  // The futures preset needs two explicitly named uncertainties.
  if(view==='futures')f.source+='\nx: Reader demand\ny: Invitation safety';
  for(const name of Object.keys(SCHEMES)){
   f.source=setting(f.source,'palette',name,tool);
   assert.equal(inspect(f).m.palette,name);
   for(const dark of [false,true])for(const width of [390,850]){
    const r=renderFigure(f,fixedContext({width,dark}));
    assert.equal(r.view,view);
    assert.deepEqual(r.warnings,[]);
    assert.match(r.svg,/<svg[^>]+viewBox=/);
    assert.doesNotMatch(r.svg,/="(?:NaN|Infinity)"/);
   }
  }
 }
});

test('a change to a decision never persists a rehearsal or revives a moot answer',()=>{
 const f=specimen('paths');
 const draft=structuredClone(f);
 const a=new Map([['lift','yes']]);
 assert.deepEqual(compare(f,a).branches.map(b=>b.enters),[['Expand circles'],['Redesign invitations']]);
 a.set('trust','no');
 assert.equal(trial(f,a).items.find(t=>t.name==='Redesign invitations').after,'In plan');
 a.set('lift','no');
 assert.equal(trial(f,a).active.has('trust'),false);
 assert.deepEqual(f,draft);
 const recorded={...f,source:f.source.replace('decision lift:','decision lift:\n  answer: yes')};
 assert.equal(trial(recorded,a).active.has('lift'),false);
 const r=specimen('roadmap');
 assert.deepEqual(compare(r).branches.map(b=>b.enters),[['Expand circles','Club discovery'],['Chapter recaps']]);
});

test('structured edits respect native syntax and retain unrelated config and comments',()=>{
 const f=specimen('paths');
 const s=f.source.replace('tree','tree // keep this');
 assert.equal(setting(s,'style','agenda',f.tool),s.replace('tree','agenda'));
 assert.equal(reviseItem(f,1,'question','Safe?'),f.source.replace('Are invitations welcome?','Safe?'));
 const w=specimen('why');
 const tree=w.source.replace('No shared ritual','Title: hard to find');
 assert.equal(setting(tree,'title','Pilot','why'),tree.replace('The return visit','Pilot'));
 assert.equal(reviseItem(w,2,'status','shipped'),w.source.replace('[testing]','[shipped]'));
 const r=specimen('roadmap');
 assert.equal(reviseItem(r,0,'status','blocked'),r.source.replace('[doing]','[blocked]'));
 const m={tool:'map',source:'preset: risk\nX @ 19,88.5 :: test: note // keep'};
 assert.equal(reviseItem(m,0,'x','34.2'),m.source.replace('19','34.2'));
});

test('a Markdown brief retains all four sources, their order, the Why lens and surrounding prose',async()=>{
 const figures=lanternIds.map(specimen);
 figures[0].view='map';
 figures[1].source+='\n// trailing comment\n';
 const meta={...example,brief:true};
 const raw=markdown({...meta,figures});
 assert.deepEqual(readBrief(raw),{figures,meta});
 const source=figures[1].source+String.fromCharCode(96).repeat(3)+'\n';
 assert.deepEqual(await readSource(fence({tool:'map',source}),'why'),{tool:'map',source});
 await assert.rejects(()=>readSource(raw,'why'),/one fenced/);
});

test('the command emits editable links, exact source, warnings and errors separately',async()=>{
 const run=(input,...args)=>spawnSync(process.execPath,[fileURLToPath(new URL('volvelle.mjs',import.meta.url)),'paths',...args],{input,encoding:'utf8'});
 const f=specimen('paths');
 const link=run(f.source,'--set','style=agenda','--link');
 assert.equal(link.status,0,link.stderr);
 const reopened=await decodeHash(link.stdout.trim().split('#open/')[1]);
 assert.equal(reopened.figures[0].source,f.source.replace('style: tree','style: agenda'));
 assert.equal(run(fence(f),'--source').stdout,f.source);
 assert.equal(run('style: invalid').status,1);
 assert.equal(run(f.source,'--set','preset=skills').status,2);
});
