// Run from a clean consumer of the tarball. Pass another Markdown path
// to exercise a host's own document in addition to the built-in examples.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {check,render,specimen} from '@tools-lab/volvelle';
import {apiVersion,blocks,fence,format,load,tools} from '@tools-lab/volvelle/v1';
import {checkMarkdown,editMarkdown} from '@tools-lab/volvelle/agent';

assert.equal(apiVersion,1);
assert.equal(format,'volvelle/1');
const options={today:'2027-03-01'};
const note=readFileSync(process.argv[2]||new URL('saturday.md',import.meta.url),'utf8');
const record=checkMarkdown(note,options);
const figures=blocks(note);
assert.ok(figures.length,'Supply a Markdown file containing a Volvelle figure.');
assert.deepEqual(record.figures.map(row=>row.figure),figures);
for(const figure of [...tools.map(specimen),...figures]){
 const engine=await load(figure.tool);
 const {tool,source,view,id,from,target,level}=figure;
 const standalone=Object.fromEntries(Object.entries({tool,source,view,id,from,target,level}).filter(([,v])=>v!==undefined));
 assert.deepEqual(blocks(fence(figure)),[standalone]);
 assert.deepEqual(engine.check(figure,options),check(figure,options));
 for(const width of [320,760])for(const dark of [false,true]){
  const opts={...options,width,dark,article:true};
  assert.equal(engine.render(figure,opts).svg,render(figure,opts).svg);
 }
}
// A narrow edit must preserve other bytes, including a different header
// spelling, CRLFs and an identical-looking figure with a different ID.
const tree={...specimen('tree'),id:'left'};
const other=fence({...tree,id:'right'}).replace('volvelle tree','volvelle-tree');
const crlf=text=>text.replace(/\r?\n/g,'\r\n');
const original=crlf(['# Trial',fence(tree),other,'Keep this line.'].join('\n\n'));
const edited=editMarkdown(original,'left',[['title','Revised title']],{expectedSource:tree.source});
assert.equal(edited.markdown,original.replace(crlf(tree.source),()=>crlf(edited.figure.source)));
assert.throws(()=>editMarkdown(edited.markdown,'left',[['title','Stale']],{expectedSource:tree.source}),/changed/);
console.log('Checked',tools.length,'families and',figures.length,'document figures with API v'+apiVersion);
