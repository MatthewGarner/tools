import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {example,lanternIds,specimen} from './catalog.js';
import {connect,markdown,readDocument,withBriefBrand} from './api.js';
import {briefAppearance} from './brief-style.js';
import {readingPlan,contentsList,sectionNav} from './brief.js';
import {noteFor,packNotes,previewNotes,locate} from './feedback.js';
import {publish} from './portable.js';

function lantern(){
 const figures=[1,2,3].reduce((all,i)=>connect(all,i-1,i),lanternIds.map(specimen));
 return {brief:true,...example,figures};
}

test('only a long index with no outstanding dependencies can start folded',()=>{
 const doc=lantern();
 assert.doesNotMatch(contentsList(readingPlan(doc)),/<details>/);
 doc.figures.push(specimen('case'));
 assert.match(contentsList(readingPlan(doc)),/<details><summary><span>Contents <span>5 sections/);
 doc.figures[0].source+='\n// Changed';
 assert.doesNotMatch(contentsList(readingPlan(doc)),/<details>/);
 doc.figures[1].from='unavailable';
 assert.doesNotMatch(contentsList(readingPlan(doc)),/<details>/);
});

test('only a matching explicit profile colours the surrounding brief',async()=>{
 const doc=lantern();
 assert.equal(briefAppearance(doc.figures),'');
 const figures=withBriefBrand(doc.figures,{'display-font':'Georgia','body-font':'Verdana',palette:'tide'});
 const style=briefAppearance(figures);
 assert.match(style,/--title-face:'Georgia'/);
 assert.match(style,/--body-face:'Verdana'/);
 assert.match(style,/--day-bg:#F1F6F4/);
 assert.match(style,/--night-bg:#0F1917/);
 const html=await publish({...doc,figures},{review:true},readFileSync);
 assert.ok(html.includes('<body'+style+'>'));
 const f={...figures[0]};
 assert.equal(briefAppearance([{...f,source:f.source+'\nink: #111111'},...figures]),'');
 for(const line of ['  Ink: 30','paper: red;position:fixed','// volvelle.body-font: url(image)']){
  assert.equal(briefAppearance([{source:line}]),'');
 }
});

test('the document index survives Markdown and reports real links after a reorder or missing source',async()=>{
 const doc=lantern(),{meta,figures}=await readDocument(markdown(doc));
 assert.deepEqual(readingPlan({...meta,figures}),readingPlan(doc));
 const [a,b,c,d]=figures;
 a.source+='\n// New discovery';
 const plan=readingPlan({...meta,figures:[b,d,a,c]});
 assert.match(contentsList(plan),/Source changed/);
 assert.match(sectionNav(plan,0),/href="#section2"[^>]*>Builds on 03 · review pending/);
 assert.match(sectionNav(plan,0),/href="#section3"[^>]*>Informs 04/);
 assert.match(sectionNav(readingPlan({figures:[b]}),0),/Missing source · why/);
});

test('review copies escape user content, include both directions and keep commentary optional',async()=>{
 const doc=lantern();
 doc.figures[1].heading='</script><img src=x>';
 const article=await publish(doc,{},readFileSync);
 const review=await publish(doc,{review:true},readFileSync);
 for(const html of [article,review]){
  assert.doesNotMatch(html,/<img src=x>/);
  assert.match(html,/&lt;\/script&gt;&lt;img src=x&gt;/);
  assert.match(html,/Builds on 01/);
  assert.match(html,/Informs 04/);
 }
 assert.doesNotMatch(article,/<button [^>]*data-notes/);
 assert.match(review,/<button [^>]*data-notes="2"/);
});

test('a portable article carries each required renderer once and no unrelated tools',async()=>{
 const files=[];
 const collect=url=>{files.push(url.pathname);return readFileSync(url)};
 const make=f=>publish({brief:true,...example,figures:f},{},collect);
 const requested=()=>files.filter(p=>p.includes('/volvelle/figures/')&&!p.endsWith('/common.js')).map(p=>p.split('/').pop()).sort();
 const doc=await make([specimen('case'),specimen('case')]);
 assert.deepEqual(requested(),['case.js']);
 assert.ok(!files.some(p=>p.includes('/roadmap/')||p.endsWith('/library.js')));
 assert.ok(doc.includes('createReader'));
 files.length=0;
 await make([specimen('map'),specimen('paths'),specimen('roadmap')]);
 assert.deepEqual(requested(),['paths.js','roadmap.js']);
 files.length=0;
 await make([{...specimen('paths'),view:'tree'},specimen('tree')]);
 assert.deepEqual(requested(),['paths.js','tree.js']);
 files.length=0;
 await assert.rejects(make([{tool:'../other',source:'example'}]),/Unknown diagram/);
 assert.deepEqual(files,[]);
});

test('feedback carries only the note, reviewer, title and revision references',()=>{
 const doc=lantern(),plan=readingPlan(doc);
 const a=noteFor(plan,1,'Question',' Why now? '),b=noteFor(plan,-1,'Support','Ready to try');
 const raw=packNotes(plan.title,'Alex',[a,b,a]);
 assert.doesNotMatch(raw,/Readers want company|pilot decision|quarter building|Trust|heading|source/);
 const {notes}=previewNotes(raw,plan);
 assert.equal(notes.length,2);
 assert.deepEqual(locate(plan,notes[0]),{at:1,status:'Current'});
 assert.deepEqual(locate(plan,notes[1]),{status:'Whole document'});
 assert.throws(()=>previewNotes(raw,plan,notes.map(n=>({...n,done:true}))),/already/);
 assert.equal(previewNotes(packNotes(plan.title,'Lee',[a]),plan,notes).notes.length,1);
 assert.throws(()=>previewNotes(packNotes(plan.title,'Alex',[a,{}]),plan),/invalid/);
 assert.throws(()=>previewNotes(raw,readingPlan({title:'Elsewhere',figures:[specimen('case')]})),/another document/);
});

test('notes follow a named section after revision without attaching to a reused position',()=>{
 const doc=lantern(),plan=readingPlan(doc);
 const n=noteFor(plan,0,'Suggestion','Check with the solo group');
 doc.figures.reverse();
 const revised=()=>locate(readingPlan(doc),n);
 assert.deepEqual(revised(),{at:3,status:'Document revised'});
 doc.figures[3].view='map';
 assert.deepEqual(revised(),{at:3,status:'Section changed'});
 doc.figures[3].view='ost';
 doc.figures[3].body+=' Additional prose.';
 assert.equal(revised().status,'Section changed');
 doc.figures[3].source+='\n// New finding';
 assert.equal(revised().status,'Section changed');
 doc.figures.pop();
 assert.equal(revised().at,undefined);
});

test('anonymous sections with identical content require an unambiguous match after editing',()=>{
 const doc=lantern(),last=doc.figures.at(-1);
 doc.figures.push({...last});
 const plan=readingPlan(doc),n=noteFor(plan,4,'Concern','Consider invites');
 assert.equal(locate(plan,n).at,4);
 doc.closing+=' Review on Friday.';
 assert.equal(locate(readingPlan(doc),n).status,'No unique match');
 doc.figures.shift();
 doc.figures.pop();
 assert.equal(locate(readingPlan(doc),n).at,2);
 last.caption+=' Revised';
 assert.equal(locate(readingPlan(doc),n).at,undefined);
});
