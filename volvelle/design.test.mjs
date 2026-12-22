import test from 'node:test';
import assert from 'node:assert/strict';
import {specimen} from './catalog.js';
import {settings,setting,inspect,tools} from './library.js';
import {advancedSettings} from './design.js';

const html=f=>advancedSettings(f,inspect(f));
const controls=f=>Array.from(html(f).matchAll(/data-setting="([^"]+)"/g),m=>m[1]);
const values={
 focus:'Next',story:'The pilot moved to January.',links:'https://example.com/{key}',
 verdict:'Continue with the pilot.',date:'2027-03-19',status:'parked',unresolved:'Wider rollout',
 constraints:'Two weeks',reconsider:'Retention falls','review-by':'End of March',theme:'dark'
};
const property=(tool,key)=>key==='date'&&tool==='paths'?'dateStr':({'review-by':'reviewBy',links:'linksBase'})[key]||key;
const keys={
 why:['verdict'],map:[],bets:['verdict'],
 timeline:['verdict'],tree:['verdict'],wardley:['verdict'],
 paths:['date','verdict'],roadmap:['focus','story','links','verdict'],
 case:['status','unresolved','constraints','date','review-by','reconsider','verdict','theme']
};

for(const tool of tools)test(tool+' secondary controls use writable settings and round-trip through its parser',()=>{
 const f=specimen(tool);
 const fields=controls(f);
 assert.deepEqual(fields,keys[tool]);
 if(!fields.length)assert.equal(html(f),'');
 for(const key of fields){
  assert.ok(settings[tool].includes(key));
  const cleared=setting(f.source,key,'',tool);
  const source=setting(cleared,key,values[key],tool);
  assert.equal(inspect({...f,source}).m[property(tool,key)],values[key],key);
  assert.equal(setting(source,key,'',tool),cleared,key+' must leave the body intact');
 }
});

test('changing the tracker address leaves every Links lane intact, including on clear',()=>{
 const body='NOW\r\nLinks: Keep the current page [doing]\r\nNEXT\r\nLinks: Measure return visits // sample';
 const original='links: https://example.org/ // tickets\r\n'+body;
 const changed=setting(original,'links',values.links,'roadmap');
 assert.equal(changed,'links: '+values.links+' // tickets\r\n'+body);
 assert.equal(setting(changed,'links','','roadmap'),body);
 const added=setting(body,'links',values.links,'roadmap');
 assert.equal(added,'links: '+values.links+'\r\n'+body);
 assert.equal(inspect({tool:'roadmap',source:added}).m.items.length,2);
});

test('verdict changes preserve adjacent notes and identically named content',()=>{
 for(const [tool,body] of [
  ['tree','Choice\n  Verdict: 1\n  Other: 0'],
  // Timeline reserves Verdict for prose, including dates. Style can be a dated lane.
  ['timeline','Style: Report 2027-02-05 .. 2027-02-10'],
  ['wardley','anchor: Reader\nverdict: Ignored after the map']
 ]){
  const source='verdict: Keep // inline note\n// next line\n'+body;
  const changed=setting(source,'verdict','off',tool);
  assert.equal(changed,source.replace('Keep','off'));
  assert.equal(setting(changed,'verdict','',tool),'// next line\n'+body);
 }
});

test('Case dates remain distinct from review history and option conditions',()=>{
 const history='option hold: Hold\n  reconsider: Keep this\nreview t: Check\n  date: 2026-10-12';
 const edited=setting(setting(history,'date','Today','case'),'reconsider','If sales fall','case');
 assert.ok(edited.endsWith(history));
 assert.equal(setting(setting(edited,'date','','case'),'reconsider','','case'),history);
});

test('authored prose and horizon names remain inert in attributes and options',()=>{
 const text='"><img src=x onerror=alert(1)>';
 const result=html({tool:'roadmap',source:'horizons: '+text+', Later\nfocus: '+text+'\nverdict: '+text});
 assert.doesNotMatch(result,/<img/);
 assert.match(result,/&quot;&gt;&lt;img .*?&gt;" selected>/);
 assert.match(result,/data-setting="verdict" value="&quot;&gt;&lt;img/);
});
