import {test} from 'node:test';
import assert from 'node:assert/strict';
import {branches,reviseBranch} from './why-model.js';
import {components,positionComponent} from './wardley-model.js';

const tree=['outcome: Finish the first chapter','\tNo company','\t\tSolution: Read in pairs [pilot]','\t\t\t? A friend helps','\t\t\t// Keep me','\tNo time','\t\tRead in pairs [planned]'].join('\n');

test('a claim changes readiness on its own branch, keeping aliases, indentation and other branches',()=>{
 const claim=branches(tree)[3];
 assert.deepEqual(claim.path,['Finish the first chapter','No company','Read in pairs']);
 assert.match(claim.readiness,/testing · untested bet/);
 const next=reviseBranch(tree,3,{label:claim.label,status:'broken'}).source;
 assert.equal(next,tree.replace('friend helps','friend helps [broken]'));
 assert.match(branches(next)[3].readiness,/broken assumption/);
 const changed=reviseBranch(next,6,{label:'Meet in pairs',status:'delivering'}).source;
 assert.equal(changed,next.replace('Read in pairs [planned]','Meet in pairs [delivering]'));
 assert.equal(reviseBranch(tree,2,{label:'New pairs',status:'testing'}).source,tree.replace('Solution: Read in pairs','Solution: New pairs'));
});

test('inserting a child skips descendants and preserves dollar signs and following comments',()=>{
 const added=reviseBranch(tree,2,{add:true,label:'Covers $&'});
 assert.equal(added.key,4);
 assert.equal(added.source.split('\n')[4],'      ? Covers $&');
 assert.equal(reviseBranch(tree,1,{add:true,label:'Short clubs'}).source,tree.replace('\t\t\t//','    Short clubs [candidate]\n\t\t\t//'));
 assert.throws(()=>reviseBranch(tree,3,{add:true,label:'Another'}));
 for(const label of ['? claim','outcome: nested','// hidden','abc\n  Another','Work [testing]'])
  assert.throws(()=>reviseBranch(tree,1,{label,status:null}));
 assert.throws(()=>reviseBranch(tree,3,{label:'It works',status:'delivering'}));
});

const landscape=['title: Delivery','anchor: Reader','Reader -> Message -> Email -> Queue // keep the chain','Email@custom \t// trial -> ready','https://example.com @ .6100','Search // unknown'].join('\n');
test('both directions of a Wardley chain and its original spelling survive precise moves',()=>{
 const rows=components(landscape);
 assert.deepEqual(rows[0].needs,['Queue']);
 assert.deepEqual(rows[0].requiredBy,['Message']);
 assert.deepEqual(rows.find(c=>c.key==='message').requiredBy,['Reader']);
 for(const v of ['0','.25','0.500127','0.75','1','commodity','genesis','custom','product'])
  assert.equal(positionComponent(landscape,'email',v).source,landscape.replace('@custom','@'+v));
 assert.equal(positionComponent(landscape,'https://example.com','custom').source,landscape.replace('.6100','custom'));
 for(const v of ['-1','1.04','2','0x1','','Infinity','0.5 // false','0\nX','product -> Mail'])
  assert.throws(()=>positionComponent(landscape,'email',v));
});

test('ghosts on the same edge get independent declarations without swallowing the edge or a comment',()=>{
 const a=positionComponent(landscape,'queue','custom').source;
 const b=positionComponent(a,'message','0.45').source;
 assert.equal(b,landscape.replace('Reader ->','Queue @ custom\nMessage @ 0.45\nReader ->'));
 assert.equal(positionComponent(b,'search','0').source,b.replace('Search //','Search @ 0 //'));
 assert.throws(()=>positionComponent('anchor: A\nA -> X@Y','x@y','custom'));
});
