import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {validateProposal, reconcile} from '../planning/proposals.js';

const model = parse('horizons: monthly from Jan 2027 x3\nwip: 2\n' +
  'Jan 2027\nSync rewrite [doing] [key: S] x2\nReading reminders [key: R]\n' +
  'Feb 2027\nGift subscriptions [key: G]\nMar 2027\nLibrary sign-in [key: L]');
const proposal = (author, targets) => ({author, note:'', targets});
const empty = {agreed:{}, compatible:[], conflicts:[], bundles:[], limited:false};

test('an absent vote is neither agreement nor disagreement, and a requested hold counts', () => {
  const proposals = [
    proposal('Marketing',{S:0, L:0}),
    proposal('Engineering',{S:0, L:2, G:1}),
    proposal('Sales',{S:0, R:2}),
  ];
  const before = structuredClone(proposals);
  assert.deepEqual(reconcile(model,proposals), {
    agreed:{S:0},
    conflicts:[{key:'L',choices:[{h:0,authors:['Marketing']},{h:2,authors:['Engineering']}]}],
    compatible:[{key:'R',h:2,authors:['Sales']},{key:'G',h:1,authors:['Engineering']}],
    // Both feasible groups have two votes, so the one requiring fewer moves leads.
    bundles:[
      {targets:{S:0,L:2,G:1,R:2},authors:['Engineering','Sales']},
      {targets:{S:0,L:0,R:2},authors:['Marketing','Sales']},
    ],
    limited:false,
  });
  assert.deepEqual(proposals,before);
});

test('a capacity conflict can arise between uncontested requests for different items', () => {
  const r = reconcile(model, [proposal('A',{L:0}),proposal('B',{R:0}),proposal('C',{G:1})]);
  assert.deepEqual(r.conflicts,[]);
  assert.equal(r.compatible.length,3);
  assert.deepEqual(r.bundles,[
    {authors:['B','C'],targets:{R:0,G:1}},
    {authors:['A','C'],targets:{L:0,G:1}},
  ]);
});

test('pins exclude a whole proposal even when one of its requests is still possible', () => {
  const a = proposal('A',{L:0,G:2}), b = proposal('B',{G:2});
  assert.deepEqual(reconcile(model,[a,b]).bundles,[{targets:a.targets, authors:['A','B']}]);
  assert.deepEqual(reconcile(model,[a,b],['R']).bundles,[{targets:b.targets,authors:['B']}]);
  assert.deepEqual(reconcile(model,[a],['R']).bundles,[]);
});

test('only the most recent submission per author counts, including an unchanged schedule', () => {
  assert.deepEqual(reconcile(model, []),empty);
  assert.deepEqual(reconcile(model,[proposal('Sam',{R:2}),proposal(' sam ',{G:1})]),{
    ...empty,agreed:{G:1},bundles:[{authors:['sam'],targets:{G:1}}],
  });
});

test('cancelled and over-limit reviews do not claim complete results', () => {
  const votes = Array.from({length:7},(_,i) => proposal('Group '+i,{S:0}));
  assert.equal(reconcile(model,votes.slice(0,6)).bundles[0].authors.length,6);
  assert.deepEqual(reconcile(model,votes),{...empty,limited:true});
  assert.deepEqual(reconcile(model,[votes[0]],[],AbortSignal.abort()),{...empty,agreed:{S:0},limited:true});
});

test('untrusted proposals require explicit known keys, valid months and bounded text', () => {
  const p = proposal('Sales',{L:0});
  assert.equal(validateProposal(model,{...p,author:'a'.repeat(50),note:'x'.repeat(500)}),null);
  for(const bad of [null, [], {...p, author:' '}, {...p, author:'a'.repeat(51)}, {...p, author:'constructor'},
    {...p, note:42}, {...p, note:'x'.repeat(501)}, {...p, extra:0},
    ...[null,{},[],{L:'1'},{L:1.5},{L:3},{L:-1},{M:1},Object.create({L:1}),
      JSON.parse('{"__proto__":1}')].map(targets => ({...p,targets}))]){
    assert.ok(validateProposal(model,bad));
    assert.deepEqual(reconcile(model,[p,bad]),{...empty, limited:true});
  }
});
