import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../map/parse.js';
import {resolve,zoneFor,PRESET_NAMES} from '../map/zones.js';
import {gaugeHandoff} from '../map/handoff.js';
import {comparison} from './map-compare.js';
import {projection} from './map-reader.js';
import {axisValue,saveAxes,zoneSource,saveZones,inheritedZones,changePosition,removeItem,saveItem,saveVerdict} from './map-edits.js';

const source='preset: assumptions\r\nFirst @ 12.5,81 :: Test: invite volunteers :: note: one :: note: two  // @ 11,90\r\nSecond';
test('move and unplace exactly one valid item including fractional positions',()=>{
 const moved=changePosition(source,1,2.25,98);
 assert.equal(moved,source.replace('12.5,81','2.25,98'));
 assert.equal(changePosition(moved,1,null,null),source.replace(' @ 12.5,81',''));
 assert.equal(changePosition(source,2,0,0),source+' @ 0,0');
 for(const pair of [[-1,1],[101,1],[NaN,2],[1,null]])assert.throws(()=>changePosition(source,1,...pair));
 assert.throws(()=>changePosition(source,0,2,2));
 assert.throws(()=>removeItem(source,0));
});
test('inline field edits address repeated keys and preserve nearby syntax',()=>{
 const t=parse(source).items[0];
 const fields=t.fields.map((f,index)=>({...f,index}));
 fields[2].val='changed';
 const edit=saveItem(source,1,{...t,label:'One',fields});
 assert.equal(edit,source.replace('First','One').replace('two','changed'));
 const added=saveItem(edit,undefined,{label:'Three',x:null,y:null,fields:[{key:'owner',val:'A'}]});
 assert.equal(added,edit+'\r\nThree :: owner: A');
 assert.equal(removeItem(added,3),edit);
 assert.throws(()=>saveItem(source,1,{...t,fields,label:'preset: risk'}));
 assert.throws(()=>saveItem(source,1,{...t,fields:[{key:'note',val:'x :: test: y'}]}));
});
test('source line identity keeps trials independent, even with duplicate labels',()=>{
 const raw='preset: assumptions\nSame @ 10,90\nSame';
 const before=projection(raw);
 const tried=projection(raw,new Map([[1,{x:99,y:40}],[2,{x:10,y:90}]]));
 assert.deepEqual(tried.changes.map(t=>[t.from.x,t.item.x]),[[10,99],[null,10]]);
 assert.deepEqual(tried.ro.flagged.map(t=>t.item.srcLine),[2]);
 assert.deepEqual(before.ro.flagged.map(t=>t.item.srcLine),[1]);
 assert.deepEqual(projection(raw).model,before.model);
 assert.equal(comparison(tried.model,{src:raw}).warning.includes('same name'),true);
});
test('flagged assumptions alone produce Gauge questions',()=>{
 for(const preset of PRESET_NAMES){
  const {model,ro}=projection('preset: '+preset+'\nUntested @ 10,90\nCovered @ 10,80 :: test: interview');
  const doc=gaugeHandoff(model,ro);
  if(preset==='assumptions'){assert.match(doc,/Untested :: prob/);assert.doesNotMatch(doc,/Covered/)}
  else assert.equal(doc,null);
 }
});
test('explicit axes, rules, grid and cells survive a preset change',()=>{
 const axes={x:'Cost (free → expensive)',y:'Benefit',preset:'risk'};
 const edited=saveAxes(source,axes);
 const lines='zone Act: x+y > 140\nzone Watch: x > 60 & y > 20\nzones: grid 2x2\nzone 1,1: Defer';
 const zoned=saveZones(edited,lines);
 assert.equal(zoneSource(zoned),lines);
 const model=parse(saveAxes(zoned,{...axes,preset:'stakeholders'}));
 assert.equal(axisValue(model.axes.x),axes.x);
 assert.equal(axisValue(model.axes.y),axes.y);
 const resolved=resolve(model);
 assert.deepEqual([[90,90],[70,40],[10,10]].map(p=>zoneFor(resolved,...p).name),['Act','Watch','Defer']);
 assert.equal(saveZones(zoned,''),edited);
 for(const bad of ['A @ 99,10','zones: grid 7x3','zone Wrong: t < 80','zone 8,8: no'])assert.throws(()=>saveZones(zoned,bad));
});
test('copying preset rules for editing preserves all winning zone names',()=>{
 for(const preset of PRESET_NAMES){
  const s='preset: '+preset;
  const inherited=resolve(parse(s)),explicit=resolve(parse(saveZones(s,inheritedZones(preset))));
  for(let x=0;x<=100;x+=5)for(let y=0;y<=100;y+=5)assert.equal(zoneFor(explicit,x,y).name,zoneFor(inherited,x,y).name);
 }
});
test('comparison includes returns to the tray and draws only actual moves',()=>{
 const baseline={src:'Moved @ 2,3\nNewly placed\nBack @ 0,90\nRemoved',label:'Before'};
 const diff=comparison(parse('Moved @ 6,8\nNewly placed @ 13,14\nBack\nAdded'),baseline);
 assert.deepEqual(diff.ghosts,[{label:'Moved',from:[2,3],to:[6,8]}]);
 assert.deepEqual(diff.facts,['Moved · 2,3 → 6,8','Newly placed · Unplaced → 13,14','Back · 0,90 → Unplaced','Added · Added','Removed · Removed']);
});
test('the Map verdict can be automatic, authored or hidden',()=>{
 const auto=projection(source).ro.verdict;
 const custom=saveVerdict(source,'custom','Ask the group.');
 const hidden=saveVerdict(custom,'hidden');
 assert.equal(projection(custom).ro.verdict,'Ask the group.');
 assert.equal(hidden,source,'a map with no verdict line publishes none');
 const automatic=saveVerdict(hidden,'automatic');
 assert.equal(automatic,source.replace('\r\n','\r\nverdict: auto\r\n'));
 assert.equal(projection(automatic).ro.verdict,auto);
 assert.equal(saveVerdict(automatic,'hidden'),source);
 for(const word of ['off','auto'])assert.throws(()=>saveVerdict(source,'custom',word));
});
