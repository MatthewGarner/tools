import test from 'node:test';
import assert from 'node:assert/strict';
import {headlineLines} from './headlines.js';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {plan,ripple,rippleSvg,ink,backwards} from './ripple.js';
import {moveWork,closeOutSource} from './path-author.js';
import {portable} from './portable.js';
import {specimen} from './catalog.js';
import {SCHEMES,contrast} from '../assets/schemes.js';
import {readSource,fence} from './library.js';
const {source}=specimen('paths');
const day='2027-01-05';

test('a downstream trial closes when its prerequisite changes, leaving authored work intact',()=>{
 const model=plan(source,day);
 const choices=new Map([['lift','yes'],['trust','no']]);
 const before=ripple(model,choices,'trust');
 assert.equal(before.rows[3].after,'In plan');
 assert.deepEqual(before.arms.map(a=>a.enters),[['Expand circles'],['Redesign invitations']]);
 choices.set('lift','no');
 const next=ripple(model,choices,'lift');
 assert.equal(next.active.has('trust'),false);
 assert.equal(next.rows[4].after,'In plan');
 assert.equal(ripple(model).rows[4].after,'Waiting');
 assert.equal(choices.size,2);
});

test('work backwards counts plans, merges moot assignments, repairs contradictory requests and respects enumeration refusal',()=>{
 const model=plan(source,day);
 const s=backwards(model,new Map());
 assert.equal(s.fits.length,3);
 assert.equal(s.matches.length,3);
 assert.deepEqual(backwards(model,new Map([[2,'keep'],[3,'keep']])).repairs,[[3],[2]]);
 const many=Array.from({length:7},(_,i)=>'decision q'+i+':\n  question: Why?').join('\n');
 assert.match(backwards(plan(many,day),new Map()).error,/7 open questions/);
 assert.match(backwards(plan(source.replace('[unless lift]','[if missing]'),day),new Map()).error,/Repair/);
});

test('moving work keeps the condition, notes, comment and other source lines byte for byte',()=>{
 const text=source+' -- fallback // keep this';
 const last=text.split('\n').at(-1);
 const moved=moveWork(text,4,0,0);
 const m=plan(moved,day).m;
 assert.equal(m.items[0].period,'NOW');
 assert.equal(moved.split('\n')[m.items[0].srcLine],last);
 assert.equal(moveWork(moved,0,1),text);
 assert.throws(()=>moveWork(text,0,0,3),/destination/);
});

test('learning receipts do not rewrite a recorded answer or the body of the plan',()=>{
 const text=source.replace('  owner: Discovery','  owner: Discovery\n  answer: yes 2027-01-04 -- test');
 const {m}=plan(text,day);
 const next=closeOutSource(text,m.decisions[0],{'basis-kind':'experiment','decision-use':'Try a second group',claim:'Lift reached','carry-forward':'no-carry-forward'});
 const d=plan(next,day).m.decisions[0];
 assert.deepEqual(d.answer,m.decisions[0].answer);
 assert.equal(d.closeOut.claim,'Lift reached');
 assert.equal(next.split('\nNOW')[1],text.split('\nNOW')[1]);
});

test('authored posters preserve completed work and never report assumptions as recorded',()=>{
 const text=source.replace('2027-01-05','2027-03-02').replace('  answer-by: 2027-02-19','  answer-by: 2027-02-19\n  assume: no 2027-02-24').replace('[if lift and trust]','[done] [if lift and trust]');
 const r=ripple(plan(text,day));
 assert.equal(r.rows[2].after,'Completed');
 const svg=rippleSvg(r);
 assert.match(svg,/Assumed no/);
 assert.doesNotMatch(svg,/Recorded no/);
 for(const palette of Object.keys(SCHEMES))for(const dark of [true,false]){
  const colors=ink({palette},dark);
  for(const key of ['accent','text','muted'])assert.ok(contrast(colors[key],colors.paper)>=4.5);
 }
});

test('balanced display headings keep the line budget and intact grapheme clusters',()=>{
 const measure=t=>[...t].length;
 const original='Try the private circle before widening invitations';
 const parts=headlineLines(original,'font',22,measure);
 assert.equal(parts.join(' '),original);
 assert.equal(parts.length,3);
 assert.ok(parts.every(s=>s.length<=22&&s.length>7));
 const accents='e\u0301'.repeat(10);
 const wrapped=headlineLines(accents,'font',5,measure);
 assert.equal(wrapped.join(''),accents);
 assert.ok(wrapped.every(s=>!s.startsWith('\u0301')));
});

test('narrow paths separate distinct consequences without splitting a single label into two outcomes',()=>{
 const s=source+'\n  Core: Send a longer follow-up invitation [unless lift]';
 const r=ripple(plan(s,day));
 const svg=rippleSvg(r,{width:260,article:true});
 assert.match(svg,/viewBox="0 0 260 /);
 assert.equal((svg.match(/data-consequence="/g)||[]).length,r.arms.flatMap(a=>a.lines).length);
 assert.match(svg,/data-consequence="1"/);
});

test('offline HTML packages its own graph with inert author data and an SVG fallback',async()=>{
 const unsafe=source.replace('The pilot decision','</script><img onerror="alert(1)">');
 const html=await portable(unsafe,day,readFileSync);
 assert.doesNotMatch(html,/<img|<script src|<link rel/);
 assert.match(html,/<main><svg/);
 const data=html.match(/id="model">(.+)<\/script>/)[1];
 assert.equal(JSON.parse(data).source,unsafe);
 const imports=JSON.parse(html.match(/type="importmap">(.+)<\/script>/)[1]).imports;
 for(const value of Object.values(imports)){
  const js=Buffer.from(value.split(',')[1],'base64').toString();
  assert.doesNotMatch(js,/\bfrom\s+['"]\./);
  assert.doesNotMatch(js,/sessionStorage|localStorage|\.setItem\(/);
 }
});

test('agents can patch one decision, check warnings, export and reimport the same figure',async()=>{
 const run=(...args)=>spawnSync(process.execPath,[fileURLToPath(new URL('volvelle.mjs',import.meta.url)),'paths',...args],{input:source,encoding:'utf8'});
 const updated=run('--set','decision.lift.owner=Research','--source');
 assert.equal(updated.stdout,source.replace('owner: Discovery','owner: Research'));
 assert.equal(run('--set','decision.missing.owner=Research').status,2);
 assert.match(run('--svg').stdout,/^<svg/);
 assert.match(run('--html').stdout,/^<!doctype html>/);
 const f={tool:'paths',view:'ripple',source};
 assert.deepEqual(await readSource(fence(f),'paths'),f);
});
