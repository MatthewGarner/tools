import test from 'node:test';
import assert from 'node:assert/strict';
import {readDocument,treeText,withTree,fixedTree,combineNotes,hasTree,wrapTree} from '../tree-document.js';
import {parse} from '../../tree/parse.js';
import {evaluate} from '../../tree/engine.js';
import {examples} from '../linked/examples.js';
import {eveningNote} from '../switch-example.js';

const tree=`\`\`\`volvelle tree
title: Weekend cover
Hire?
  Book cover: -500
    Demand
      Busy (p=30% live [[#busy]]): 2000
      Quiet (p=rest): 100
  Rotate: 250
\`\`\``;
const busy='```volvelle-metrics\nid: busy\nBusy share = Busy / Seen\nBusy = 6 days\nSeen = 10 days\n```';
const note='# Rota\n\nSome words.\n\n'+tree+'\n\n'+busy+'\n';
const best=model=>{const r=evaluate(model);return [r.policy.get(model.root).label,r.stats.get(model.root).mean]};

test('the picture reads the linked value on the line the author wrote',()=>{
 const doc=readDocument(note);
 assert.deepEqual(doc.model.warnings,[]);
 assert.deepEqual(best(doc.model),['Book cover',740]);
 const rows=note.split('\n');
 (function walk(n){if(!n.implicit)assert.ok(rows[n.srcLine].includes(n.label));n.children.forEach(walk)})(doc.model.root);
 const at=rows.findIndex(r=>r.includes('Busy (p='));
 assert.equal(doc.links.get('prob:'+at).id,'busy');
 assert.equal(doc.links.has('value:'+at),false);
 assert.equal(doc.entry.now.value,740);
});

test('settings go inside the tree block and the words stay',()=>{
 const doc=readDocument(note);
 assert.equal(withTree(doc,treeText(doc)),note);
 const next=withTree(doc,'palette: sage\n'+treeText(doc));
 assert.equal(next,note.replace('volvelle tree\n','volvelle tree\npalette: sage\n'));
 assert.equal(readDocument(next).model.palette,'sage');
});

test('a problem keeps the tree on screen and names the document line',()=>{
 const missing=readDocument(note.replace(busy,''));
 assert.deepEqual(best(missing.model),['Rotate',250]);
 assert.match(missing.model.warnings[0],/^line 10: Missing or ambiguous source.*uses the saved value\.$/);
 assert.throws(()=>fixedTree(missing),/unverified/);
 const duplicate=readDocument(note+'\n'+busy+'\n');
 assert.equal(duplicate.model.root.children.length,2);
 assert.ok(duplicate.model.warnings.some(w=>/Duplicate/.test(w)));
 const plan=readDocument(note.replace('Hire?\n','plan: Nobody | a | b | c\nHire?\n'));
 assert.equal(plan.model.root.children.length,2,'an unread plan still draws the options');
 assert.match(plan.model.warnings[0],/exact name/);
 const open=readDocument('```volvelle tree\nChoose\n  A: 1\n  B: 2');
 assert.match(open.model.warnings[0],/Unclosed/);
 const none=readDocument(busy);
 assert.match(none.model.warnings[0],/no decision tree/);
});

test('ordinary trees, records and several decisions share one document',()=>{
 const plain='```volvelle tree\ntitle: Lunch\nChoose\n  Soup: 5\n  Pie: 9\n```\n';
 assert.deepEqual(best(readDocument(plain).model),['Pie',9]);
 assert.equal(readDocument(plain).entry,null);
 const both=readDocument(note+'\n'+plain,1);
 assert.deepEqual(both.trees,['Weekend cover','Lunch']);
 assert.equal(both.model.title,'Lunch');
 const recorded=note+'\n**Decision** · 2026-01-02 · Review on 2026-02-02\n\n```volvelle tree\ntitle: Then\nmax: £\nChoose\n  A: 1\n  B: 2\n```\n';
 assert.deepEqual(readDocument(recorded).trees,['Weekend cover']);
});

test('a fixed copy reads the same in a page that draws one tree',()=>{
 for(const text of [note,eveningNote,...Object.values(examples).map(e=>e.note)]){
  const doc=readDocument(text),fixed=parse(fixedTree(doc));
  assert.deepEqual(fixed.warnings,[]);
  assert.deepEqual(best(fixed),best(doc.model));
  assert.equal(best(doc.model)[1],doc.entry.now.value);
 }
 assert.deepEqual(readDocument(wrapTree('Choose\n  A: 1\n  B: 2')).model.warnings,[]);
});

test('notes combine into the one that holds the decision, with the same answer',()=>{
 const notes=new Map([
  ['Plan',note.replace(busy,'').replace('[[#busy]]','[[Team/Demand#busy]]')+'\n```volvelle-metrics\nid: share\nShare = 5 people\n```\n'],
  ['Team/Demand',busy.replace('Seen = 10 days','Seen = 10 days live [[#share]]')+'\n\n```volvelle-metrics\nid: share\nSeen = Days + More\nDays = 8 days live [[Sources#days]]\nMore = 2 days\n```\n'],
  ['Sources','Private words.\r\n```volvelle-metrics\r\nid: days\r\nDays = 8 days\r\n```'],
  ['Other','Nothing linked'],
 ]);
 const {markdown,used,left}=combineNotes(notes,'Plan'),doc=readDocument(markdown);
 assert.deepEqual(used,['Plan','Team/Demand','Sources']);
 assert.deepEqual(left,['Other']);
 assert.deepEqual(doc.model.warnings,[]);
 assert.deepEqual(best(doc.model),['Book cover',740]);
 assert.ok(markdown.startsWith('# Rota\n\nSome words.'));
 assert.doesNotMatch(markdown,/Private words|Team\/|Sources#/);
 assert.match(markdown,/id: share-2/,'two notes may use one id');
 const missing=combineNotes(new Map([['Plan',notes.get('Plan')]]),'Plan').markdown;
 assert.match(missing,/\[\[Team\/Demand#busy\]\]/);
 assert.equal(best(readDocument(missing).model)[0],'Rotate');
 assert.equal(hasTree(notes.get('Sources')),false);
 assert.equal(hasTree(note),true);
});
