import {test} from 'node:test';
import assert from 'node:assert/strict';
import {draftSource} from './draft.js';
import {figureTarget,updateFigure} from './note.js';

const source='Choose?\n  Stand: 3\n  Sit: 1',draft=source.replace('3','0');
const block='```volvelle tree id=first\n'+source+'\n```';
const text='# Example\n\n'+block+'\n\n'+block.replace('first','second')+'\n';
const section={text,lineStart:2,lineEnd:6};
const treeTarget=(section,source)=>figureTarget(section,source,'tree');
const target=treeTarget(section,source);

test('accept one return block only, without changing the original identity',()=>{
 const figure={tool:'tree',id:'first'};
 assert.equal(draftSource(block,figure),source);
 assert.equal(draftSource(draft,figure),draft);
 assert.equal(draftSource(block.replace('volvelle tree id=first','volvelle-tree'),figure),source);
 for(const input of [text,block+' extra',block+'\n'+block,'Note\n'+block,
  block.replace('first','other'),block.replace('id=first','from=elsewhere'),
  block.replace('tree','map'),block.slice(0,-3)])assert.throws(()=>draftSource(input,figure));
});

test('only the matching figure family can offer a write, even when the same text parses in both',()=>{
 const other={...section,text:text.replace('volvelle tree','dsl tool=map')};
 assert.equal(figureTarget(other,source,'map').body,source);
 assert.equal(figureTarget(other,source,'tree'),null);
 assert.equal(figureTarget(section,source,'map'),null);
});

test('a hidden, moved, quoted, indented, incomplete or mismatched section is copy-only',()=>{
 assert.equal(treeTarget(section,source+'\n').body,source);
 assert.equal(treeTarget(null,source),null);
 assert.equal(treeTarget(section,draft),null);
 for(const change of [{lineEnd:5},{lineStart:3},{text:text.replace('```','> ```')},
  {text:text.replace('```',' ```')},{text:text.replace(' tree',' map')}])
  assert.equal(treeTarget({...section,...change},source),null);
});

function note(mode='preview',original=text){
 const file={path:'example.md'},host={};
 const state={text:original,writes:0,edits:[]};
 const view={file,containerEl:{contains:x=>x===host},getMode:()=>mode,getViewData:()=>state.text,
  editor:{getValue:()=>state.text,replaceRange:(...args)=>state.edits.push(args)}};
 const app={workspace:{activeLeaf:{view}},vault:{process:async(f,change)=>{
  assert.equal(f,file);
  await Promise.resolve();
  state.text=change(state.text);
  state.writes++;
 }}};
 return Object.assign(state,{file,view,apply:(value=draft)=>updateFigure(app,host,file,'example.md',target,value)});
}

test('live preview edits one range with native undo, leaving the file API alone',async()=>{
 const n=note('source');
 await n.apply();
 assert.deepEqual(n.edits,[['  Stand: 0\n',{line:4,ch:0},{line:5,ch:0}]]);
 assert.equal(n.writes,0);
 n.text+='!';
 await assert.rejects(n.apply(),/changed/);
 assert.equal(n.edits.length,1);
});

test('reading view preserves CRLF, prose, closing marker, ID and an identical second tree on update and undo',async()=>{
 const crlf=s=>s.replaceAll('\n','\r\n');
 for(const replacement of [draft,draft+'\n  Run: 6',source.replace('  Stand: 3\n','')]){
  const n=note('preview',crlf(text));
  const undo=await n.apply(replacement);
  assert.equal(n.text,crlf(text.replace(source,replacement)));
  await undo();
  assert.equal(n.text,crlf(text));
 }
});

test('reject a conflicting write inside the transaction and a conflict on undo',async()=>{
 for(const alter of [n=>n.text+='!',n=>n.file.path='different.md',n=>n.view.containerEl.contains=()=>false]){
  const n=note(),pending=n.apply();
  alter(n);
  await assert.rejects(pending);
  assert.equal(n.writes,0);
 }
 const n=note();
 await assert.rejects(n.apply(draft+'\n```'),/close/);
 const undo=await n.apply();
 n.text+='!';
 await assert.rejects(undo,/changed/);
 assert.equal(n.writes,1);
 assert.ok(n.text.endsWith('!'));
});
