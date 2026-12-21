import test from 'node:test';
import assert from 'node:assert/strict';
import {tools,specimen,fence,connect} from './api.js';
import {examples} from './diagrams/examples.js';
import {markdown} from './diagrams/model.js';
import {styleSets} from './brand.js';
import {faces,typography,portableMeasure} from './typography.js';
import {styleMarkdown} from '../dev/volvelle-package/edit.js';
import {calculateNotes} from '../dev/volvelle-package/calculate.js';
import {applyNoteStyle} from './markdown-style.js';
import {forTool} from './library.js';
import {blockStyle,withBlockStyle} from './block-style.js';
import {calculationColours} from './calculation-style.js';
import {contrast} from '../assets/schemes.js';
import {calculationsIn} from './metric-decision.js';
import {example,launch,change} from './launch-model.js';
import {decisionBoundary} from './decision-boundary.js';
import {standalonePlan} from './decision-options.js';

const native=connect(tools.map(tool=>({...specimen(tool),id:tool})),0,1).map(f=>fence(f)).join('\n\n');
const diagrams=Object.entries(examples).map(([key,s])=>markdown(key,s)).join('\n\n');
const preamble='\uFEFF---\ntitle: Before\n---\n\n~~~~text\n```volvelle-loop\n```\n~~~~';
const text=[preamble,native,diagrams,example,'After.'].join('\n\n').replaceAll('\n','\r\n');

test('number fonts survive every Markdown fence and reset independently of the body',()=>{
 const profile={'body-font':'Reading Face','number-font':'Value Face'};
 const next=styleMarkdown(text,profile);
 const count=s=>s.match(/^\/\/ volvelle\.number-font: Value Face\r?$/gm)?.length??0;
 assert.equal(count(next.markdown),next.figures.length);
 assert.equal(styleMarkdown(next.markdown,profile).markdown,next.markdown);
 const reset=styleMarkdown(next.markdown,{'body-font':'Reading Face'}).markdown;
 assert.equal(count(reset),0);
 assert.equal(faces(typography(reset)).number,faces(profile).sans);
 assert.throws(()=>styleMarkdown(text,{'number-font':'bad; font'}),/local font/);
 assert.deepEqual(calculateNotes({Club:next.markdown}),calculateNotes({Club:text}));
});

test('a missing number face reserves the width of its body fallback too',()=>{
 const type=typography('// volvelle.number-font: Value Face');
 assert.match(faces(type).number,/Value Face/);
 const metric=portableMeasure((text,font)=>font.includes('Value Face')?2:20,type);
 assert.equal(metric('10','500 15px '+faces(type).number),20);
});

test('a style travels across all figure families without changing calculations or approving stale links',()=>{
 const next=styleMarkdown(text,styleSets.Studio,{expectedMarkdown:text});
 // The fixture includes every registered example, including repeated metrics.
 const calculations=calculationsIn(example);
 const singles=tools.length+Object.keys(examples).length;
 assert.equal(new Set(next.figures.map(f=>f.tool)).size,singles+new Set(calculations.map(f=>f.tool)).size);
 assert.equal(next.figures.length,singles+calculations.length);
 assert.ok(next.figures.every(f=>f.changed));
 assert.equal(next.connections[0].status,'reviewed');
 assert.ok(next.markdown.startsWith(preamble.replaceAll('\n','\r\n')));
 assert.ok(next.markdown.endsWith('\r\n\r\nAfter.'));
 assert.doesNotMatch(next.markdown.replaceAll('\r\n',''),/\r|\n/);
 assert.equal(styleMarkdown(next.markdown,styleSets.Studio).markdown,next.markdown);
 assert.deepEqual(calculateNotes({Club:next.markdown}),calculateNotes({Club:text}));
 const stale=native.replace(/@[a-f0-9]{8}/,'@00000000');
 assert.equal(styleMarkdown(stale,styleSets.Studio).connections[0].status,'review');
 assert.throws(()=>styleMarkdown(text,{}, {expectedMarkdown:native}),/changed/);
 assert.throws(()=>styleMarkdown(text,{accent:'pink'}),/hex/);
 assert.throws(()=>styleMarkdown('```volvelle-unknown\n```',{}),/Unsupported/);
});

test('styling only a reviewed upstream figure refreshes the downstream marker on disk',()=>{
 const next=applyNoteStyle(native,styleSets.Studio,forTool,{only:0});
 assert.equal(next.markdown.split('palette: ocean').length,2);
 assert.equal(next.figures[1].changed,true);
 assert.equal(styleMarkdown(next.markdown,{}).connections[0].status,'reviewed');
});

test('style edits distinguish payoffs from header fields and preserve comments',()=>{
 const text='ink: #222222 // a note\nDecision?\n  Ink: 250\n  Paper: 100';
 const styled=withBlockStyle(text,styleSets.Journal,'decision');
 assert.deepEqual(blockStyle(styled,'decision'),styleSets.Journal);
 assert.ok(styled.endsWith('// a note\nDecision?\n  Ink: 250\n  Paper: 100'));
});

test('a styled worked note can still be changed and projected onto a chart or plan',()=>{
 const source=styleMarkdown(example,styleSets.Press).markdown;
 const model=launch(source);
 assert.equal(change(model,{chance:15}),source.replace('Chance = 0.6','Chance = 0.15'));
 assert.throws(()=>launch(source.replace('Readers * Conversion','Readers / Conversion')),/equations/);
 for(const projection of [decisionBoundary(model.decision),standalonePlan(model.decision)]){
  assert.match(projection,/palette: ember/);
  assert.match(projection,/body-font: Arial/);
 }
});

test('low contrast user colours remain legible on calculation cards',()=>{
 for(const dark of [true,false])for(const value of ['#ffffff','#777777','#000000']){
  const {paper,ink,accent,tint}=calculationColours({paper:value,ink:value,accent:value},dark);
  for(const [fg,bg] of [[ink,paper],[ink,tint],[accent,paper]])assert.ok(contrast(fg,bg)>=4.5);
 }
});
