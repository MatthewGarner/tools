import {calculationExamples} from './slide-examples.mjs';
import {examples as diagramExamples} from '../../volvelle/diagrams/examples.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium,webkit} from '../pw/node_modules/playwright/index.mjs';
import {blocks,fence,tools,specimen,render,describe} from '../../volvelle/api.js';

const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');
const plugin=read('dist/volvelle-figures/main.js');
const adapter=read('dist/browser/volvelle-markdown.mjs');
const figures=blocks(read('example.md'));
const setup=()=>{
 window.handlers={};
 window.children=[];
 window.module={exports:{}};
 window.require=id=>{
  if(id!=='obsidian')throw Error('Unexpected dependency '+id);
  return {
   Notice:class{constructor(text){if(typeof text!=='string')document.body.append(text)}hide(){}},
   Plugin:class{registerMarkdownCodeBlockProcessor(language,handler){handlers[language]=handler}},
   MarkdownRenderChild:class{register(fn){this.dispose=fn}}
  };
 };
 window.add=(id,info,source,noSection=false)=>{
  const el=document.createElement('section');
  el.id=id;
  document.body.append(el);
  handlers[info.split(' ')[0]](source,el,{
   addChild:child=>children.push(child),
   // Obsidian supplies the entire note and zero-based opening/closing
   // lines, even when several blocks share a language or the same body.
   getSectionInfo:()=>noSection?null:{
    text:['# Review','```volvelle why','title: Other','```','','```'+info,source,'```'].join('\n'),
    lineStart:5,lineEnd:6+source.split('\n').length
   }
  });
 };
};
async function editable(page,id,info,source){
 await page.evaluate(([id,info,source])=>{
  const host=document.createElement('section');host.id=id;document.body.append(host);
  const file={path:'example.md'};
  window.note=window.originalNote=['# Review','```'+info,source,'```','After'].join('\n');
  const view={file,containerEl:host,getMode:()=>'preview',getViewData:()=>note};
  plugin.app={workspace:{activeLeaf:{view}},vault:{process:async(f,fn)=>{
   if(file!==f)throw Error('Wrong target');
   note=fn(note);
  }}};
  handlers[info.split(' ')[0]](source,host,{sourcePath:file.path,addChild:c=>children.push(c),
   getSectionInfo:()=>({text:originalNote,lineStart:1,lineEnd:2+source.split('\n').length})});
 },[id,info,source]);
 return page.locator('#'+id);
}

async function reviewSizes(page,section,engine,label){
 for(const width of [320,390,900])for(const mode of ['light','dark']){
  await page.setViewportSize({width,height:900});
  await page.evaluate(mode=>document.body.className='theme-'+mode,mode);
  await section.locator(label==='question'?'.question input:first-of-type':'.changes .new').first().waitFor();
  await page.waitForFunction(([id,width,mode])=>{
   const root=document.getElementById(id).firstElementChild.shadowRoot;
   const sheet=root.querySelector('.trial');
   const ui=root.querySelector('.map-ui,.paths-ui')??root.querySelector('.controls');
   return root.host.style.colorScheme===mode&&sheet.clientWidth===Math.min(width,840)&&
    getComputedStyle(sheet).backgroundColor===getComputedStyle(ui).backgroundColor;
  },[await section.getAttribute('id'),width,mode]);
  if(label==='map')assert.ok(await section.locator('.mp-field').evaluate(field=>{
   const point=field.querySelector('.mp-trail circle').getBoundingClientRect();
   return [...field.querySelectorAll('.mp-zone')].every(el=>{
    const z=el.getBoundingClientRect();
    return point.right<z.left||point.left>z.right||point.bottom<z.top||point.top>z.bottom;
   });
  }),'the starting position must not cover a zone name');
  assert.ok(await section.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  if(label==='question'){
   assert.ok(await section.locator('.question legend').evaluate(el=>el.clientHeight>=24));
   assert.ok(await section.locator('.p-ledger').isHidden());
  }else assert.ok(await section.locator('.changes pre').evaluateAll(els=>els.every(el=>el.scrollWidth<=el.clientWidth+1)));
  if(process.env.VOLVELLE_SHOTS&&engine===chromium)
   await section.screenshot({path:process.env.VOLVELLE_SHOTS+'-'+label+'-'+width+'-'+mode+'.png'});
 }
}

async function selectionReview(page,engine,tool){
 const why=tool==='why';
 const base=specimen(tool).source;
 const source=why?base.replace('circles [testing]','circles [pilot]'):base.replace('Invitations @ product','Invitations @ product  // review next month');
 const part=await editable(page,'draft-'+tool,'volvelle '+tool+' id=original from=pilot view='+(why?'ost':'map'),source);
 const button=name=>part.getByRole('button',{name,exact:true});
 const text=part.locator('details textarea');
 await part.locator('.toggle').click();
 // A wrapping label's raw text includes every option. Match the accessible name.
 const selected=part.getByRole('combobox',{name:why?'Branch':'Component',exact:true});
 if(why){
  await selected.selectOption('3');
  await button('Add assumption').click();
  await part.getByLabel('New assumption').fill('Someone starts a conversation');
  await button('Add to draft').click();
  assert.match(await text.inputValue(),/      \? Someone starts a conversation\n  Hard to pick/);
  await button('Undo').click();
  await selected.selectOption('4');
  assert.match(await part.locator('.context').innerText(),/No shared ritual/);
  await part.getByLabel('Status').selectOption('broken');
 }else{
  await selected.selectOption('invitations');
  assert.match(await part.locator('.context').innerText(),/Needs · Email delivery\s*Needed by · Private circle/);
  await part.getByLabel('Evolution').selectOption('number');
  const value=part.getByLabel('Position · 0 to 1');
  await value.fill('1.2');
  await button('Update figure').click();
  assert.match(await part.locator('.selection [role=alert]').innerText(),/0 to 1/);
  await value.fill('.38125');
 }
 assert.ok(await selected.isDisabled());
 assert.ok(await button('Copy Markdown').isDisabled());
 await page.setViewportSize({width:320,height:800});
 await button('Update figure').click();
 if(why)assert.match(await part.locator('.context').innerText(),/broken assumption/);
 const proposed=why?source.replace('want company','want company [broken]'):source.replace('@ product','@ .38125');
 assert.equal(await text.inputValue(),proposed);
 await button('Review changes').click();
 assert.equal(await page.evaluate(()=>note===originalNote),true);
 await reviewSizes(page,part,engine,tool);
 await button('Cancel').click();
 await button('Copy Markdown').click();
 assert.deepEqual(blocks(await page.evaluate(()=>copied)),[{tool,source:proposed,view:why?'ost':'map'}]);
 await part.getByText('Edit source',{exact:true}).click();
 await text.fill('```volvelle '+tool+' id=other\n'+source+'\n```');
 await button('Update draft').click();
 assert.match(await part.locator('details [role=alert]').innerText(),/different ID/);
 await text.fill(why?proposed+'\n   Bad indent':proposed+'\nOne -> Missing');
 await button('Update draft').click();
 assert.match(await part.locator('details [role=alert]').innerText(),/indent|undeclared/);
 await button('Discard typing').click();
 await button('Review changes').click();
 await button('Apply to note').click();
 await page.getByRole('button',{name:'Undo update',disabled:false}).waitFor();
 assert.equal(await page.evaluate(([a,b])=>note===originalNote.replace(a,b),[source,proposed]),true);
 await page.getByRole('button',{name:'Undo update',disabled:false}).click();
 assert.equal(await page.evaluate(()=>note===originalNote),true);
}

async function planningReview(page,engine,tool){
 const dates=tool==='timeline',source=dates?"title: Evidence for the February review\ntoday: 2027-01-05\nstyle: field\nResearch: Retention analysis 2027-02-05 .. 2027-02-09 [started: 2027-01-04]\nTrust: Invitation audit [after: Retention analysis] [takes: 1w..2w]\nTeam: Review meeting 2027-02-19 [fixed] [lead: 3d]":"title: The next six weeks\nstyle: grid\nNOW\nProduct: Reading circles pilot [doing] [bet: circles]\nTrust: Private invites [doing]\nNEXT\nProduct: Expand circles [needs: Reading circles pilot] [if circles]\nTrust: Review reports [needs: Reading circles pilot]\nLATER\nProduct: Club discovery [if circles]";
 const meta=dates?{view:'forecast',target:20868,level:90}:{};
 const info='volvelle '+tool+' id=original from=pilot'+(dates?' view=forecast target=20868 level=90':'');
 const part=await editable(page,'draft-'+tool,info,source);
 const button=name=>part.getByRole('button',{name,exact:true});
 await part.locator('.toggle').click();
 const picker=part.getByRole('combobox',{name:dates?'Milestone':'Work item',exact:true});
 assert.match(await part.locator('.context').innerText(),dates?/Invitation audit/:/Expand circles, Review reports/);
 const input=part.locator(dates?'input[name=p90]':'input[name=title]');
 await input.fill(dates?'2027-02-01':'');
 await button('Update figure').click();
 assert.ok(await part.locator('.selection [role=alert]').innerText());
 assert.ok(await picker.isDisabled());
 assert.ok(await button('Copy Markdown').isDisabled());
 await input.fill(dates?'2027-02-12':'Weekend pilot');
 await button('Update figure').click();
 const proposed=dates?source.replace('02-09','02-12'):source.replaceAll('Reading circles pilot','Weekend pilot');
 const draft=part.locator('details textarea');
 assert.equal(await draft.inputValue(),proposed);
 await button('Undo').click();
 assert.equal(await draft.inputValue(),source);
 await input.fill(dates?'2027-02-12':'Weekend pilot');
 await button('Update figure').click();
 await button('Review changes').click();
 assert.match(await part.locator('.changes').innerText(),dates?/Invitation audit · revised estimate/:/dependencies for Expand circles, Review reports/);
 await reviewSizes(page,part,engine,tool);
 await button('Cancel').click();
 await button('Copy Markdown').click();
 assert.deepEqual(blocks(await page.evaluate(()=>copied)),[{tool,source:proposed,...meta}]);
 await button('Review changes').click();
 await button('Apply to note').click();
 const undo=page.getByRole('button',{name:'Undo update',disabled:false});
 await undo.waitFor();
 assert.ok(await page.evaluate(([a,b])=>note===originalNote.replace(a,b),[source,proposed]));
 await undo.click();
 assert.ok(await page.evaluate(()=>note===originalNote));
}

async function recordReview(page,engine,tool){
 const bets=tool==='bets';
 const view=bets?'board':'brief';
 const source=bets?
  'unit: £k\nReading together\n  Private circles: stake 12, odds 40-55%, payoff 28-48  // pilot\n    kill: No lift\n  Reminders: stake 5, odds 30-45%, payoff 10-16':
  'question: Invite readers?\nstatus: decided\ndecision: Test a private pilot. // signed\nunresolved: A wider launch.\nverdict: Review after six weeks.\nreview first: Limit invites\n  decision: Keep it private.';
 const part=await editable(page,'record-'+tool,'volvelle '+tool+' id=original from=pilot view='+view,source);
 const button=name=>part.getByRole('button',{name,exact:true});
 const text=part.locator('details textarea');
 const picker=part.getByRole('combobox',{name:bets?'Bet':'Section',exact:true});
 const alert=part.locator('.selection [role=alert]');
 await part.locator('.toggle').click();
 let proposed;
 if(bets){
  const odds=part.getByLabel('Success odds (%)');
  await odds.fill('30-101');
  await button('Update figure').click();
  assert.match(await alert.textContent(),/0 to 100%/);
  await odds.fill('35-45');
  await part.getByLabel('By date').fill('2027-02-29');
  await button('Update figure').click();
  assert.match(await alert.textContent(),/calendar date/);
  await part.getByLabel('By date').fill('2027-02-26');
  proposed=source.replace('40-55%','35-45%').replace('No lift','No lift by 2027-02-26');
 }else{
  await part.getByLabel('Still unresolved').fill('An invitation limit.');
  await button('Update figure').click();
  assert.equal(await text.inputValue(),source.replace('A wider launch.','An invitation limit.'));
  await button('Undo').click();
  assert.equal(await text.inputValue(),source);
  await picker.selectOption('review');
  await part.getByLabel('Review title').fill('Retention');
  await part.getByLabel('Review date').fill('2027-02-26');
  await part.getByLabel('What changed').fill('More readers returned.');
  await button('Add review to draft').click();
  assert.match(await alert.textContent(),/what it means/);
  await part.getByLabel('Implication').fill('Check a second cohort.');
  proposed=source+'\n\nreview follow-up: Retention\n  date: 2027-02-26\n  change: More readers returned.\n  implication: Check a second cohort.';
 }
 assert.ok(await picker.isDisabled());
 assert.ok(await button('Copy Markdown').isDisabled());
 await page.setViewportSize({width:320,height:800});
 await button(bets?'Update figure':'Add review to draft').click();
 assert.equal(await text.inputValue(),proposed);
 if(!bets){
  assert.equal(await picker.inputValue(),'review:follow-up');
  assert.match(await part.locator('.context').innerText(),/More readers returned.*\s+Implication · Check a second cohort/);
  await picker.selectOption('review:first');
  assert.match(await part.locator('.context').innerText(),/Keep it private/);
  await picker.selectOption('review:follow-up');
 }
 await button('Review changes').click();
 assert.match(await part.locator('.changes').innerText(),bets?/Independent bets.*Bets move together/:/original decision stays/);
 assert.ok(await page.evaluate(()=>note===originalNote));
 await reviewSizes(page,part,engine,tool);
 await button('Cancel').click();
 await button('Copy Markdown').click();
 assert.deepEqual(blocks(await page.evaluate(()=>copied)),[{tool,view,source:proposed}]);
 await part.getByText('Edit source',{exact:true}).click();
 await text.fill(proposed+(bets?'\n  Missing amounts':'\nclaim unfinished:'));
 await button('Update draft').click();
 assert.match(await part.locator('details [role=alert]').innerText(),/Bet has no|needs a label/);
 await button('Discard typing').click();
 await button('Review changes').click();
 await button('Apply to note').click();
 const undo=page.getByRole('button',{name:'Undo update',disabled:false});
 await undo.waitFor();
 assert.equal(await page.evaluate(([a,b])=>note===originalNote.replace(a,b),[source,proposed]),true);
 await undo.click();
 assert.equal(await page.evaluate(()=>note===originalNote),true);
}

async function mapReview(page,engine){
 const source=figures[0].source.replace('missed','missed  // email @ 12,30');
 const map=await editable(page,'map-review','volvelle-map id=risks from=prior',source);
 const button=name=>map.getByRole('button',{name,exact:true});
 await map.locator('.toggle').click();
 const x=map.locator('input[name=x]');
 await x.fill('72.5');
 await map.locator('input[name=y]').fill('91');
 await button('Try move').click();
 const proposed=source.replace('30,85','72.5,91');
 await button('Review changes').click();
 assert.match(await map.locator('.changes .new').innerText(),/72.5,91 :: test: .*missed  \/\/ email @ 12,30/);
 await reviewSizes(page,map,engine,'map');
 await map.locator('[data-pin="2"]').press('ArrowRight');
 assert.equal(await x.inputValue(),'73.5');
 assert.equal(await button('Apply to note').isVisible(),false);
 await button('Undo').click();
 assert.equal(await x.inputValue(),'72.5');
 await button('Copy Markdown').click();
 assert.deepEqual(blocks(await page.evaluate(()=>copied)),[{tool:'map',source:proposed}]);
 await map.getByText('Edit source',{exact:true}).click();
 const input=map.getByLabel('Map source');
 await input.fill('```volvelle tree\nChoose?\n  Go: 2\n```');
 assert.ok(await button('Copy Markdown').isDisabled());
 await button('Update draft').click();
 assert.match(await map.getByRole('alert').innerText(),/one map/);
 await button('Discard typing').click();
 assert.equal(await input.inputValue(),proposed);
 await button('Reset positions').click();
 assert.equal(await input.inputValue(),source);
 await input.fill(await page.evaluate(()=>copied));
 await button('Update draft').click();
 assert.equal(await x.inputValue(),'72.5');
 await button('Review changes').click();
 assert.ok(await page.evaluate(()=>note===originalNote));
 await button('Apply to note').click();
 assert.equal(await page.evaluate(()=>note),await page.evaluate(()=>originalNote.replace('30,85','72.5,91')));
 await page.getByRole('button',{name:'Undo update'}).last().click();
 assert.ok(await page.evaluate(()=>note===originalNote));
}

async function planReview(page,engine){
 const source=figures[1].source.replace('100 sign up','100 sign up  // review in February');
 const section=await editable(page,'plan-review','volvelle paths id=trial view=ripple',source);
 const button=name=>section.getByRole('button',{name,exact:true});
 const revised=source.replace('20 of 100','35 of 100');
 await section.locator('[data-path=open]').click();
 // Both the branch in the SVG and the form button can answer a trial.
 await section.locator('button[data-path="try:yes"]').click();
 await button('Reset answers').waitFor();
 await button('Copy Markdown').click();
 assert.deepEqual(blocks(await page.evaluate(()=>copied)),[{tool:'paths',view:'ripple',source}]);
 await button('Edit question').click();
 const threshold=section.getByLabel('Decision threshold');
 await threshold.fill('At least 35 of 100 sign up');
 const date=section.getByLabel(/Answer by/);
 await date.fill('2027-02-31');
 await button('Update question').click();
 assert.match(await section.locator('.question [role=alert]').innerText(),/answer-by/);
 assert.ok(await section.locator('.copy').isDisabled());
 await date.fill('2027-02-08');
 await reviewSizes(page,section,engine,'question');
 await button('Update question').click();
 await section.locator('.p-facts').getByText('At least 35 of 100 sign up').waitFor();
 assert.equal(await button('Reset answers').count(),0);
 await button('Undo').click();
 await section.locator('.p-facts').getByText('At least 20 of 100 sign up').waitFor();
 await button('Edit question').click();
 await threshold.fill('At least 35 of 100 sign up');
 await button('Update question').click();
 await button('Work backwards').click();
 const keep=section.locator('button[data-path$=":keep"]').first();
 await keep.click();
 assert.equal(await keep.getAttribute('aria-pressed'),'true');
 await button('Copy Markdown').click();
 assert.deepEqual(blocks(await page.evaluate(()=>copied)),[{tool:'paths',view:'ripple',source:revised}]);
 await button('Ripple').click();
 await button('Review changes').click();
 assert.match(await section.locator('.changes .new').innerText(),/35 of 100 sign up  \/\/ review/);
 assert.match(await section.locator('.changes').innerText(),/Recorded answers are unchanged/);
 await reviewSizes(page,section,engine,'plan');
 await page.evaluate(()=>window.note+='\nA later edit');
 await button('Apply to note').click();
 await section.getByText(/could not update safely/i).waitFor();
 assert.ok(await page.evaluate(()=>note===originalNote+'\nA later edit'));
 await page.evaluate(()=>window.note=originalNote);
 await button('Review changes').click();
 await button('Apply to note').click();
 assert.equal(await page.evaluate(()=>note),await page.evaluate(()=>originalNote.replace('20 of 100','35 of 100')));
 await page.getByRole('button',{name:'Undo update'}).last().click();
 assert.ok(await page.evaluate(()=>note===originalNote));
}

for(const engine of [chromium,webkit])test(engine.name()+' · a local metric trial previews live and pinned downstream effects, then guards one write',async t=>{
 const browser=await engine.launch();
 t.after(()=>browser.close());
 const page=await browser.newPage({offline:true,viewport:{width:320,height:840}});
 page.setDefaultTimeout(5000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.setContent('<main></main>');
 await page.evaluate(setup);
 await page.addScriptTag({content:plugin});
 await page.evaluate(()=>{
  const file={path:'Odds.md'},el=document.querySelector('main');
  const source='id: odds\n// Poll of 20\nRate   =  0.6';
  const choice='```volvelle tree\ntest: 80% | 80% | 2000\nLaunch?\n  Start\n    Strong (p=60% live [[#odds]]): 48000\n    Weak (p=rest): -24000\n  Wait: 0\n```';
  window.original=window.note=['# Keep this','```volvelle-metrics',source,'```',choice,
   '```volvelle-metrics\nid: saved\nRate = 0.6 pinned [[#odds]]\n```'].join('\n');
  const view={file,containerEl:el,getMode:()=>'preview',getViewData:()=>note};
  const plugin=new module.exports.default();
  window.events=new Map();
  plugin.app={workspace:{activeLeaf:{view}},vault:{
   getFileByPath:name=>name===file.path?file:null,cachedRead:()=>note,
   on:(name,cb)=>{events.set(name,cb);return name},offref:name=>events.delete(name),
   process:async(f,fn)=>{if(f!==file)throw Error('Wrong note');note=fn(note)}
  }};
  plugin.onload();
  handlers['volvelle-metrics'](source,el,{sourcePath:file.path,addChild:c=>children.push(c),
   getSectionInfo:()=>({text:original,lineStart:1,lineEnd:5})});
 });
 const button=name=>page.getByRole('button',{name});
 await button(/Try Rate/).click();
 const field=page.locator('.rehearse input');
 await field.fill('0.43');
 await field.press('Enter');
 await page.evaluate(()=>{
  window.note+='\nA paragraph changed';
  events.get('modify')({path:'Odds.md'});
 });
 await page.getByText('The open calculations changed. Review your input again.').waitFor();
 assert.equal(await field.inputValue(),'0.43');
 assert.equal(await button('Apply to note').count(),0);
 await page.evaluate(()=>{window.note=original});
 await field.fill('2');
 await field.press('Enter');
 await page.getByRole('alert').filter({hasText:'probability'}).waitFor();
 assert.equal(await button('Apply to note').count(),0);
 await field.fill('0.2');
 await field.press('Enter');
 const result=page.locator('.reviewed');
 assert.match(await result.textContent(),/Start · £19,200 → Wait · £0.*−£80 → £1,840.*Pinned.*unchanged/);
 assert.equal(await page.evaluate(()=>note===original),true);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.evaluate(()=>{window.note+='\nUnrelated change'});
 await button('Apply to note').click();
 await page.getByText(/note changed/).waitFor();
 assert.equal(await page.evaluate(()=>note===original+'\nUnrelated change'),true);
 await page.evaluate(()=>{window.note=original});
 await button('Review change').click();
 await field.fill('.3');
 assert.equal(await button('Apply to note').count(),0);
 await field.press('Enter');
 await button('Apply to note').click();
 assert.equal(await page.evaluate(()=>note===original.replace('Rate   =  0.6','Rate   =  0.3')),true);
 await button('Undo update').click();
 assert.equal(await page.evaluate(()=>note===original),true);
 assert.equal(await page.evaluate(()=>{children.pop().dispose();return events.size}),0);
 assert.deepEqual(errors,[]);
});

for(const engine of [chromium,webkit])test(engine.name()+' · a changed source invalidates a sensitivity chart even at the same baseline',async t=>{
 const browser=await engine.launch();
 t.after(()=>browser.close());
 const page=await browser.newPage({offline:true,viewport:{width:320,height:800}});
 page.setDefaultTimeout(5000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.setContent('<main></main>');
 await page.evaluate(setup);
 await page.addScriptTag({content:plugin});
 await page.evaluate(()=>{
  const files=['Decision.md','Local/Rota.md'].map(path=>({path}));
  const source='Cover?\n  Book: -500\n    Demand\n      Busy (p=30% live [[Local/Rota#busy]]): 2000\n      Quiet (p=rest): 100\n  Rotate: 250';
  const plan='```volvelle tree\n'+source+'\n```';
  const rota='```volvelle-metrics\nid: busy\nRate = Busy / Days\nBusy = 6 days\nDays = 10 days\n```';
  window.sample=rota;
  const events=new Map();
  const plugin=new module.exports.default();
  plugin.app={vault:{
   getFileByPath:path=>files.find(f=>f.path===path),
   cachedRead:file=>file===files[0]?plan:sample,
   on:(name,cb)=>{events.set(name,cb);return name},offref:name=>events.delete(name)
  }};
  plugin.onload();
  window.revise=()=>{
   sample=rota.replace('6 days','12 days').replace('10 days','20 days');
   events.get('modify')(files[1]);
  };
  handlers['volvelle-tree'](source,document.querySelector('main'),{
   sourcePath:files[0].path,addChild:c=>children.push(c),getSectionInfo:()=>null
  });
 });
 const open=page.locator('.compare-inputs');
 await open.click();
 await page.locator('.ranges input').first().fill('2');
 await page.locator('.ranges input').last().fill('8');
 await page.locator('.calculate').click();
 const svg=page.locator('.ranges svg');
 assert.match(await svg.getAttribute('aria-label'),/Base 490.*2 days gives -270, 8 days gives 870/);
 // Background panes can skip every resize callback. On return the inline
 // chart must remeasure just like the note's top-level figures.
 const widths=await svg.evaluate(el=>{
  const root=el.getRootNode(),width=()=>Number(root.querySelector('.ranges svg').getAttribute('width'));
  const narrow=width();
  document.body.style.width='840px';
  document.dispatchEvent(new Event('visibilitychange'));
  const wide=width();
  document.body.style.removeProperty('width');
  window.dispatchEvent(new Event('pageshow'));
  return [narrow,wide,width()];
 });
 assert.ok(widths[1]>widths[0],`Reactivated chart widths ${widths}`);
 assert.equal(widths[2],widths[0]);
 await page.locator('.ranges .explore').click();
 const inside=page.locator('.ranges .analysis');
 assert.match(await inside.locator('.switch summary').textContent(),/Rotate → Book near 3.42/);
 await inside.getByRole('button',{name:'Price an experiment'}).click();
 const costs=page.locator('.experiment input');
 await costs.nth(0).fill('100');await costs.nth(1).fill('100');
 await costs.nth(2).fill('10');await costs.nth(3).fill('5');await costs.nth(3).press('Enter');
 assert.match(await page.locator('.quote').textContent(),/Testing adds £245.*delay · £255/);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.evaluate(()=>window.revise());
 await page.getByText(/Reopen the comparison/).waitFor();
 assert.equal(await svg.count(),0);
 assert.equal(await page.locator('.experiment').count(),0);
 await open.click();
 assert.match(await page.locator('.ranges .reference').textContent(),/Local\/Rota.*12 days/);
 await page.evaluate(()=>children.pop().dispose());
 assert.deepEqual(errors,[]);
});

for(const engine of [chromium,webkit])test(engine.name()+' · repair a moved decision input only after reviewing its new address',async t=>{
 const browser=await engine.launch();
 t.after(()=>browser.close());
 const page=await browser.newPage({offline:true,viewport:{width:320,height:850}});
 page.setDefaultTimeout(5000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.setContent('<main></main>');
 await page.evaluate(setup);
 await page.addScriptTag({content:plugin});
 await page.evaluate(()=>{
  const el=document.querySelector('main'),file={path:'Decision.md'};
  const source='Hire?\n  Book: -500\n    Busy (p=30% live [[Ops/Demand#busy]]): 2000\n    Quiet (p=rest): 100\n  Rotate: 250';
  window.original=window.note=['# Title','```volvelle tree',source,'```','Leave this alone'].join('\n');
  const view={file,containerEl:el,getMode:()=>'preview',getViewData:()=>note};
  const plugin=new module.exports.default();
  window.reads=[];window.events=new Map();
  let path='Ops/Demand.md';
  plugin.app={workspace:{activeLeaf:{view}},vault:{
   getFileByPath:p=>p===file.path?file:p===path?{path}:null,
   cachedRead:f=>{reads.push(f.path);return f===file?note:'```volvelle-metrics\nid: busy\nShare = 0.6\n```'},
   on:(name,cb)=>{events.set(name,cb);return name},offref:name=>events.delete(name),
   process:async(f,fn)=>{if(f!==file)throw Error('Wrong note');note=fn(note)}
  }};
  plugin.onload();
  handlers['volvelle-tree'](source,el,{sourcePath:file.path,addChild:c=>children.push(c),
   getSectionInfo:()=>({text:original,lineStart:1,lineEnd:7})});
  window.move=()=>{const old=path;path='Plan/Demand.md';events.get('rename')({path},old)};
 });
 assert.equal(await page.locator('.choice').textContent(),'Book');
 await page.evaluate(()=>move());
 await page.getByText(/Last verified in this session/).waitFor();
 await page.getByRole('button',{name:'Repair link'}).click();
 assert.equal(await page.getByLabel('Note path and figure ID').inputValue(),'Plan/Demand#busy');
 assert.match(await page.locator('main pre').textContent(),/− .*Ops\/Demand.*\n\+ .*Plan\/Demand/);
 assert.equal(await page.evaluate(()=>reads.includes('Plan/Demand.md')),false);
 assert.equal(await page.evaluate(()=>note===original),true);
 await page.getByRole('button',{name:'Apply to note'}).click();
 assert.equal(await page.evaluate(()=>note===original.replace('Ops/Demand','Plan/Demand')),true);
 await page.getByRole('button',{name:'Undo update'}).click();
 assert.equal(await page.evaluate(()=>note===original),true);
 assert.equal(await page.evaluate(()=>{children.pop().dispose();return events.size}),0);
 assert.deepEqual(errors,[]);
});

for(const engine of [chromium,webkit])test(engine.name()+' · notes for the author appear only beside an open draft, for every figure',async t=>{
 const browser=await engine.launch();t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:760,height:900}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.setContent('<!doctype html><body>');
 await page.evaluate(setup);
 await page.addScriptTag({content:plugin});
 await page.evaluate(()=>{window.plugin=new module.exports.default();plugin.onload?.()});
 for(const tool of tools.filter(t=>t!=='case')){
  const figure=specimen(tool),id='notes-'+tool;
  const section=await editable(page,id,'volvelle '+tool,figure.source);
  const list=section.locator('.author'),toggle=section.locator('.toggle').first();
  await toggle.waitFor();
  assert.equal(await list.count(),0,tool+' stays clean for a reader');
  await toggle.click();
  await list.waitFor();
  await list.locator('summary').click();
  assert.ok((await list.locator('p').first().innerText()).length>10,tool);
  await section.locator('.toggle:visible,[data-path=close]:visible').first().click();
  await list.waitFor({state:'detached'});
  await page.evaluate(id=>document.getElementById(id).remove(),id);
 }
 assert.deepEqual(errors,[]);
});

for(const engine of [chromium,webkit])test(engine.name()+' · switch embedded views without editing the note',async t=>{
 const browser=await engine.launch();
 t.after(()=>browser.close());
 const page=await browser.newPage({offline:true,viewport:{width:320,height:820}});
 page.setDefaultTimeout(3000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.setContent('<body class="theme-light" style="margin:0">');
 await page.evaluate(setup);
 await page.addScriptTag({content:plugin});
 await page.evaluate(()=>{window.plugin=new module.exports.default();plugin.onload()});
 // Reader controls and Markdown must describe exactly the same public choices.
 // Start from a real override, then revisit every alternative without a save.
 const openers={roadmap:'focus',timeline:'forecast',why:'ost',paths:'ripple',bets:'board',case:'brief'};
 for(const tool of tools){
  const modes=Object.keys(describe(tool).views);
  const first=openers[tool]??modes[0],others=modes.filter(id=>id!==first);
  const info=first?' view='+first+(first==='forecast'?' level=90':''):'';
  const host=await editable(page,'switch-'+tool,'volvelle '+tool+info,specimen(tool).source);
  const img=host.locator('img');
  await img.waitFor();
  const initial=await img.getAttribute('src');
  const select=host.getByRole('combobox',{name:/ view$/i});
  if(modes.length<2){assert.equal(await select.count(),0);continue}
  assert.equal(await select.inputValue(),first);
  assert.equal(await select.locator('option').count(),others.length+1);
  for(const view of others){
   await select.selectOption(view);
   assert.equal(await select.inputValue(),view);
   await img.evaluate(el=>el.decode());
   assert.ok((await img.getAttribute('src'))!==initial,tool+' · '+view);
   assert.ok(await host.locator('.controls').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  }
  await host.getByRole('button',{name:/Reset to/}).click();
  assert.equal(await select.inputValue(),first);
  assert.ok((await img.getAttribute('src'))===initial);
  assert.ok(await page.evaluate(()=>window.note===window.originalNote));
  assert.equal(await select.evaluate(el=>el.getRootNode().activeElement===el),true);
 }
 assert.deepEqual(errors,[]);
});

for(const engine of [chromium,webkit])test(engine.name()+' · render a late attachment without a resize or visibility event',async t=>{
 const browser=await engine.launch();t.after(()=>browser.close());
 const page=await browser.newPage({offline:true,viewport:{width:390,height:844}});
 await page.setContent('<body class="theme-light" style="margin:0">');
 await page.evaluate(setup);
 await page.addScriptTag({content:plugin});
 await page.evaluate(async source=>{
  const plugin=new module.exports.default();plugin.onload();
  // Obsidian can process a detached buffer before inserting it into a
  // background pane, where delivery of ResizeObserver is suspended.
  window.ResizeObserver=class{observe(){} disconnect(){}};
  const hosts=['late','cancelled','ready'].map(id=>{
   const host=document.createElement('section');host.id=id;return host;
  });
  document.body.append(hosts[2]);
  await Promise.all(hosts.map(host=>handlers.volvelle(source,host,{
   addChild:c=>children.push(c),getSectionInfo:()=>({text:'```volvelle roadmap view=register',lineStart:0})
  })));
  window.insert=()=>{
   children[1].dispose();
   hosts[1].textContent='New pane';
   document.body.prepend(hosts[0],hosts[1]);
  };
 },specimen('roadmap').source);
 // The sibling completes the initial font and width pass before insertion.
 await page.evaluate(source=>add('chart','volvelle-loop',source),diagramExamples['volvelle-loop']);
 await page.locator('#chart svg').waitFor();
 const src=await page.locator('#ready img').getAttribute('src');
 await page.evaluate(()=>insert());
 await page.waitForFunction(()=>!!document.querySelector('#late>div').shadowRoot.querySelector('img'),null,{timeout:2500});
 assert.equal(await page.locator('#late img').getAttribute('src'),src);
 assert.equal(await page.locator('#late select').inputValue(),'register');
 assert.equal(await page.locator('#cancelled').innerText(),'New pane');
 // After reactivation neither an inline SVG nor an isolated poster can
 // rely on receiving the ResizeObserver notification for a hidden drag.
 const width=()=>page.evaluate(()=>['late','chart'].map(id=>+document.getElementById(id)
  .firstElementChild.shadowRoot.querySelector('img,svg').getAttribute('width')));
 assert.deepEqual(await width(),[390,390]);
 await page.evaluate(()=>{document.body.style.width='840px';document.dispatchEvent(new Event('visibilitychange'))});
 assert.deepEqual(await width(),[840,840]);
 await page.evaluate(()=>{document.body.style.width='320px';window.dispatchEvent(new Event('pageshow'))});
 assert.deepEqual(await width(),[320,320]);
 await page.evaluate(()=>children.forEach(c=>c.dispose()));
 assert.equal(await page.locator('img').count(),0);
});

for(const engine of [chromium,webkit])test(engine.name()+' · a mixed note draws the visible figure before distant diagrams',async t=>{
 const browser=await engine.launch();t.after(()=>browser.close());
 const page=await browser.newPage({offline:true,viewport:{width:390,height:844}});
 await page.setContent('<body class="theme-light" style="margin:0">');
 await page.evaluate(setup);
 await page.addScriptTag({content:plugin});
 const samples=[...Object.entries(diagramExamples),['volvelle-roadmap',specimen('roadmap').source]];
 const first=await page.evaluate(async rows=>{
  const plugin=new module.exports.default();plugin.onload();
  const hosts=rows.map(()=>{
   const host=document.createElement('section');
   host.style.cssText='min-height:900px;margin-bottom:48px';
   document.body.append(host);return host;
  });
  hosts.at(-1).scrollIntoView();
  // A note can move to the background between the first batch and
  // the requested frame. Suppress that single callback.
  const raf=window.requestAnimationFrame;
  window.requestAnimationFrame=()=>{window.requestAnimationFrame=raf;return 0};
  await Promise.all(rows.map(([info,source],i)=>handlers[info](source,hosts[i],{
   addChild:c=>children.push(c),getSectionInfo:()=>null
  })));
  const roots=hosts.map(el=>el.firstElementChild.shadowRoot);
  return new Promise(resolve=>{
   const check=()=>{
    const drawn=roots.flatMap((root,i)=>root.querySelector('img,svg')?[i]:[]);
    if(drawn.length){observer.disconnect();resolve(drawn)}
   };
   const observer=new MutationObserver(check);
   roots.forEach(root=>observer.observe(root,{childList:true,subtree:true}));
   check();
  });
 },samples);
 assert.ok(first.includes(samples.length-1)&&first.length<samples.length,'first batch was '+first.join(', '));
 await page.waitForFunction(()=>[...document.querySelectorAll('section>div')].every(el=>el.shadowRoot.querySelector('img,svg')),null,{polling:25,timeout:2500});
 // A continuous split-pane drag should scale the SVG between layouts,
 // then reflow once at the final (potentially fractional) width.
 const swaps=await page.evaluate(async()=>{
  const host=document.querySelector('section'),root=host.firstElementChild.shadowRoot;
  const seen=new Set();
  for(let i=0;i<15;i++){
   host.style.width=388.25-2*i+'px';
   await new Promise(r=>requestAnimationFrame(r));
   seen.add(root.querySelector('svg'));
  }
  return seen.size;
 });
 assert.ok(swaps<=4,'redrew a scrolling chart '+swaps+' times during a drag');
 await page.waitForFunction(()=>{
  const el=document.querySelector('section>div');
  return +el.shadowRoot.querySelector('svg').getAttribute('width')===el.clientWidth;
 });
 await page.evaluate(()=>children.forEach(c=>c.dispose()));
 assert.equal(await page.locator('img,svg').count(),0);
});

for(const engine of [chromium,webkit])test(engine.name()+' · a standalone diagram or calculation owns a local type lifetime without a native poster',async t=>{
 const browser=await engine.launch();
 t.after(()=>browser.close());
 const page=await browser.newPage({offline:true,viewport:{width:320,height:740}});
 const metrics='// volvelle.number-font: monospace\ntitle: Week 12\nTickets = 3';
 const decision='// volvelle.number-font: monospace\nmin: hours\nChoose?\n  A: 30\n  B: 15';
 const diagram='// volvelle.number-font: monospace\n'+diagramExamples['volvelle-fermi'];
 await page.evaluate(async code=>{
  window.reader=await import(URL.createObjectURL(new Blob([code],{type:'text/javascript'})));
 },adapter);
 for(const [tool,source,selector] of [['metrics',metrics,'.root output'],['decision',decision,'td'],['fermi',diagram,'text[font-family=monospace]']]){
  await page.evaluate(([name,body])=>{
   window.release=reader.mount(document.body,'volvelle-'+(name==='decision'?'tree':name),body);
  },[tool,source]);
  const value=page.locator(selector).first();
  await value.waitFor({timeout:5000});
  assert.match(await value.evaluate(el=>getComputedStyle(el).fontFamily),/monospace/,tool);
  assert.deepEqual(await page.evaluate(async()=>{
   await document.fonts.ready;
   const families=Array.from(document.fonts,f=>f.family.replace(/['"]/g,''));
   return [...new Set(families)].sort();
  }),['DM Sans','Instrument Serif'],tool);
  assert.equal(await page.locator('head style').count(),1,tool);
  await page.evaluate(()=>release());
  assert.equal(await page.locator('head style').count(),0,tool);
 }
});

for(const engine of [chromium,webkit])test(engine.name()+' · Obsidian and browser bundles work offline',async t=>{
 const browser=await engine.launch();
 t.after(()=>browser.close());
 const page=await browser.newPage({offline:true,viewport:{width:900,height:840}});
 page.setDefaultTimeout(5000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
 await page.setContent('<body class="theme-light" style="max-width:840px;margin:0 auto">');
 await page.evaluate(setup);
 await page.addScriptTag({content:plugin});
 await page.evaluate(()=>{window.plugin=new module.exports.default();plugin.onload()});
 // A pane may close in the same turn as registration. The deferred
 // import is never allowed to reclaim the section after disposal.
 assert.equal(await page.evaluate(async()=>{
  const el=document.createElement('section');
  document.body.append(el);
  let dispose;
  const ready=window.handlers['volvelle-tree']('A?\n  B: 1\n  C: 2',el,{
   addChild:child=>{dispose=child.dispose},getSectionInfo:()=>null
  });
  dispose();
  el.textContent='New pane';
  await ready;
  const text=el.textContent;
  el.remove();
  return text;
 }),'New pane');
 // Simulate a background reading pane. The host attaches the processed
 // block after the callback, with no intervening resize or theme event.
 assert.equal(await page.evaluate(async source=>{
  const host=document.createElement('div'),Observer=window.ResizeObserver;
  let dispose;
  await document.fonts.ready;
  try{
   window.ResizeObserver=class{observe(){} disconnect(){}};
   await window.handlers['volvelle-boundary'](source,host,{
    addChild:child=>{dispose=child.dispose},getSectionInfo:()=>null
   });
   // A long note can attach this section after the initial timers run.
   await new Promise(done=>setTimeout(done,36));
   document.body.append(host);
   await new Promise(done=>setTimeout(done,40));
   return !!host.firstElementChild?.shadowRoot?.querySelector('svg[data-tool=boundary]');
  }finally{window.ResizeObserver=Observer;dispose?.();host.remove()}
 },diagramExamples['volvelle-boundary']),true);
 const handlers=await page.evaluate(()=>Object.keys(window.handlers));
 for(const name of ['volvelle','dsl',...tools.map(tool=>'volvelle-'+tool)])assert.ok(handlers.includes(name),name);
 assert.equal(figures.length,2);
 for(const f of figures)assert.deepEqual(render(f).warnings,[]);
 await page.evaluate(rows=>rows.forEach(([tool,info,source])=>add(tool,info,source)),
  tools.map(tool=>{
   const f=figures.find(f=>f.tool===tool)??specimen(tool);
   const info=tool==='why'?'dsl tool=why view=map':tool==='roadmap'?'volvelle tool=roadmap':fence(f).split('\n')[0].slice(3);
   return [tool,info,f.source];
  }));
 async function posters(){
  await page.waitForFunction(n=>document.querySelectorAll('section>div').length>=n,tools.length);
  const results=await page.locator('img').evaluateAll(async imgs=>Promise.all(imgs.map(async img=>{
   await img.decode();
   return img.naturalHeight>0&&img.src.startsWith('data:image/svg+xml')&&decodeURIComponent(img.src).includes('data:font/woff2;base64,');
  })));
  assert.deepEqual(results,tools.map(()=>true));
 }
 await page.waitForFunction(n=>[...document.querySelectorAll('section')].filter(e=>e.querySelector('[role=alert],pre')||e.firstElementChild?.shadowRoot?.querySelector('img')).length===n,tools.length);
 assert.deepEqual(await page.locator('[role=alert]').allTextContents(),[]);
 await posters();
 for(const [language,source] of Object.entries(diagramExamples)){
  const card=await editable(page,'note-'+language,language,source);
  await card.locator('svg').waitFor();
  const button=label=>card.getByRole('button',{name:label,exact:true});
  await card.locator('summary').first().click();
  const input=card.locator('textarea');
  if(language==='volvelle-boundary'){
   const slider=card.getByRole('slider',{name:'Chance of Busy'});
   await slider.press('Home');
   assert.match(await card.locator('svg').getAttribute('aria-label'),/At 0% for Busy, East/);
   assert.ok(await input.isDisabled());
   assert.ok(await button('Copy Markdown').isDisabled());
   // Closing a note editor discards any unkept trial, even at 0%.
   await card.locator('summary').first().click();
   await card.locator('svg[aria-label*="At 65% for Busy"]').waitFor();
   await card.locator('summary').first().click();
   await button('Try tie at 4/7').click();
   await button('Keep chance').click();
   assert.equal(await input.inputValue(),source.replace('65%','4/7'));
   await button('Review changes').click();
   await card.locator('.changes').getByText(/Proposed choice · Tie/).waitFor();
   assert.equal(await page.evaluate(()=>note===originalNote),true);
   await button('Cancel').click();
   await button('Undo').click();
   assert.equal(await input.inputValue(),source);
  }
  if(language==='volvelle-forecast'){
   await button('Record result').click();
   assert.ok(await input.isDisabled());
   await page.setViewportSize({width:320,height:850});
   await page.evaluate(()=>document.body.className='theme-dark');
   await page.waitForFunction(()=>{
    const host=document.getElementById('note-volvelle-forecast').firstElementChild;
    return host.style.colorScheme==='dark'&&host.shadowRoot.querySelector('svg').width.baseVal.value===320;
   });
   assert.ok(await card.evaluate(el=>{
    const root=el.firstElementChild.shadowRoot;
    return getComputedStyle(root.querySelector('.trial')).backgroundColor===getComputedStyle(root.querySelector('svg rect')).fill&&
     el.scrollWidth<=el.clientWidth;
   }));
   await page.evaluate(()=>document.body.className='theme-light');
   await page.setViewportSize({width:900,height:840});
   // The chart caption also describes the outcome in the scoring formula.
   await card.getByRole('combobox',{name:'Outcome'}).selectOption('yes');
   await card.getByLabel('Evidence or reason').fill('518 rides');
   await button('Add result').press('Enter');
   assert.match(await card.locator('svg').getAttribute('aria-label'),/Brier score 0.19375/);
   await button('Review changes').click();
   await card.locator('.changes').getByText(/previous results retained/).waitFor();
   assert.equal(await page.evaluate(()=>note===originalNote),true);
   await button('Cancel').click();
   await button('Undo').click();
   assert.equal(await input.inputValue(),source);
   await input.fill(source.replace('80%','90%'));
   await input.press('Control+Enter');
   await button('Review changes').click();
   await card.locator('.changes').getByText(/Check the history/).waitFor();
   await button('Cancel').click();
   await button('Undo').click();
  }
  await input.fill('title: Incomplete');
  await input.press('Control+Enter');
  assert.equal(await input.getAttribute('aria-invalid'),'true');
  await input.fill(source+'\n// local change');
  await input.press('Control+Enter');
  await card.getByText('Style',{exact:true}).click();
  await button('Journal').click();await button('Apply style').click();
  await button('Review changes').click();
  await card.locator('.changes .new').waitFor();
  assert.equal(await page.evaluate(()=>note===originalNote),true);
  await button('Apply to note').click();
  await card.locator('.status').filter({hasText:'Note updated'}).waitFor();
  assert.ok(await page.evaluate(()=>note.includes('palette: sage')&&note.includes('// local change')&&note.endsWith('After')));
  await page.getByText('Undo update',{exact:true}).last().click();
  assert.equal(await page.evaluate(()=>note===originalNote),true);
  // A quick Undo can restore the file before Reading view has replaced
  // the host. Its visible draft must agree with the file as well.
  assert.equal(await input.inputValue(),source);
  await page.evaluate(()=>{children.pop().dispose();[...document.body.children].filter(n=>n.textContent==='Undo update').forEach(n=>n.remove())});
  await card.evaluate(node=>node.remove());
 }
 // Keep both faces for the required ranges. Bringing extended Latin back
 // must work even when the previous render used only the basic subset.
 // Styles stay in a draft until applied. A later source edit and an
 // uncommitted palette change must never overwrite each other.
 for(const tool of tools){
  const card=page.locator('#'+tool);
  await card.locator('.toggle').click();
  const style=card.getByText('Style',{exact:true});
  await style.click();
  const draft=card.locator('.trial textarea[aria-label$=" source"]').first();
  const prior=await draft.inputValue();
  await card.getByRole('button',{name:'Press',exact:true}).click();
  assert.ok(await draft.isDisabled(),tool);
  await card.getByRole('button',{name:'Apply style',exact:true}).click();
  assert.match(await draft.inputValue(),/volvelle.display-font: Georgia/,tool);
  await card.getByRole('button',{name:'Undo',exact:true}).click();
  assert.equal(await draft.inputValue(),prior,tool);
  await card.getByText('Edit source',{exact:true}).click();
  await draft.fill(prior+'\n// pending');
  await style.click();
  assert.ok(await card.getByRole('button',{name:'Press',exact:true}).isDisabled(),tool);
  await draft.press('Control+Enter');
  assert.match(await draft.inputValue(),/pending$/,tool);
  await card.getByRole('button',{name:'Undo',exact:true}).click();
  assert.equal(await draft.inputValue(),prior);
  await card.locator('.look-actions input').setInputFiles({name:'style.json',mimeType:'application/json',
   buffer:Buffer.from('{"format":"volvelle-style/1","brand":{"palette":"sage"}}')});
  await card.locator('.style-grid select:has(option[value=sage]:checked)').waitFor();
  await card.locator('.look-actions').getByRole('button',{name:'Cancel'}).click();
  assert.equal(await draft.inputValue(),prior);
  if(tool==='paths')await card.locator('[data-path=close]').click();
  else await card.locator('.toggle').click();
 }
 const countFonts=id=>page.locator('#'+id+' img').evaluate(img=>
  decodeURIComponent(img.src).split('data:font/woff2;base64,').length-1);
 await page.evaluate(source=>{
  add('basic','volvelle why',source);
  add('extended','volvelle why',source.replace('return','return Č'));
 },specimen('why').source);
 assert.equal(await countFonts('basic'),2);
 assert.equal(await countFonts('extended'),4);
 await page.evaluate(()=>{children.pop().dispose();children.pop().dispose()});
 const original=await page.locator('#paths img').getAttribute('src');
 // Obsidian may mount a hidden copy of the editor before its reading pane.
 // It must stay cheap while hidden and render with the correct view on reveal.
 await page.evaluate(source=>{
  add('buffer','volvelle paths view=ripple',source);
  document.querySelector('#buffer').hidden=true;
 },figures[1].source);
 assert.equal(await page.locator('#buffer img').count(),0);
 // Headless WebKit can stop drawing between tests, and then no ResizeObserver
 // runs at all. Ask for the frame that showing a pane on a real screen brings.
 await page.locator('#buffer').evaluate(el=>{el.hidden=false;requestAnimationFrame(()=>{})});
 await page.locator('#buffer img').evaluate(img=>img.decode());
 assert.equal(await page.locator('#buffer img').getAttribute('src'),original);
 // A host plugin can decorate a note as it receives the image dimensions.
 // Reflowing its height must not trigger a second resize of the Volvelle reader.
 await page.locator('#buffer img').evaluate(img=>new Promise(resolve=>{
  const observer=new ResizeObserver(()=>{
   observer.disconnect();
   img.getRootNode().querySelector('.controls').style.paddingBlock='32px';
   requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()));
  });
  observer.observe(img);
 }));
 assert.deepEqual(errors,[]);
 await page.evaluate(()=>children.pop().dispose());
 // The shared pane should scale during a drag, then draw a crisp poster
 // at the final width. Include fractional widths as in a split window.
 const swaps=await page.locator('#map').evaluate(async host=>{
  const root=host.firstElementChild.shadowRoot;
  const posters=new Set(),next=()=>new Promise(done=>requestAnimationFrame(done));
  for(let i=0;i<19;i++){
   host.style.width=(780.25-i*4)+'px';
   await next();
   posters.add(root.querySelector('img'));
  }
  return posters.size;
 });
 assert.ok(swaps<=4,'replaced the figure during the drag '+swaps+' times');
 await page.waitForFunction(()=>{
  const el=document.querySelector('#map>div');
  return el.shadowRoot.querySelector('img').naturalWidth===el.clientWidth;
 });
 await page.locator('#map').evaluate(el=>el.style.removeProperty('width'));
 await page.setViewportSize({width:660,height:840});
 await page.locator('#wardley').getByRole('button',{name:'Wide figure'}).waitFor();
 await posters();
 assert.ok(await page.locator('img').evaluateAll(nodes=>nodes.every(img=>img.clientWidth<=660)));
 await page.locator('#wardley').getByRole('button',{name:'Wide figure'}).click();
 await page.locator('#wardley .pan').waitFor();
 await page.locator('#wardley').getByRole('button',{name:'Reading view'}).click();
 await page.locator('#wardley img.article').waitFor();
 await page.setViewportSize({width:900,height:840});
 await page.waitForFunction(src=>document.querySelector('#paths>div').shadowRoot.querySelector('img').src===src,original);
 await page.locator('#paths [data-path=open]').click();
 await page.locator('#paths button[data-path="try:yes"]').click();
 await page.locator('#paths [data-path=reset]').waitFor();
 await page.locator('#paths [data-path=close]').click();
 assert.equal(await page.locator('#paths img').getAttribute('src'),original);
 await page.locator('#map .toggle').click();
 await page.locator('#map input[name=x]').fill('95');
 await page.locator('#map form button').click();
 await page.locator('#map [data-map=reset]').first().waitFor();
 await page.locator('#map .toggle').click();
 await page.locator('#map .toggle').click();
 assert.equal(await page.locator('#map [data-map=reset]').count(),0);
 await page.locator('#map .toggle').click();
 await page.setViewportSize({width:375,height:820});
 await page.evaluate(()=>document.body.className='theme-dark');
 await page.waitForFunction(src=>document.querySelector('#paths>div').shadowRoot.querySelector('img').src!==src,original);
 await posters();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),375);
 const sheet=page.locator('#wardley');
 await sheet.locator('img.article').waitFor();
 const inline=await sheet.locator('img').getAttribute('src');
 await sheet.getByRole('button',{name:'Wide figure'}).click();
 await sheet.locator('.pan img').evaluate(img=>img.decode());
 assert.ok(await sheet.locator('img').evaluate(img=>img.width>900));
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),375);
 await sheet.getByRole('button',{name:'Reading view'}).click();
 assert.equal(await sheet.locator('img').getAttribute('src'),inline);
 if(process.env.VOLVELLE_SHOTS&&engine===chromium){
  for(const width of [375,900])for(const mode of ['dark','light']){
   await page.setViewportSize({width,height:900});
   await page.evaluate(mode=>{
    document.body.className='theme-'+mode;
    document.body.style.background=mode==='dark'?'#191918':'#fafaf8';
    document.body.style.color=mode==='dark'?'#f0efee':'#121212';
    document.body.style.font='16px system-ui';
   },mode);
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   await posters();
   for(const id of ['paths','map']){
    await page.locator('#'+id).screenshot({path:process.env.VOLVELLE_SHOTS+'-'+id+'-'+width+'-'+mode+'.png'});
   }
  }
 }
 await page.evaluate(source=>{
  add('safe','volvelle unknown','<script>throw Error("executed")</script>');
  add('other','dsl','plain text');
  add('alias','volvelle-map',source,true);
  add('missing','volvelle',source,true);
 },figures[0].source);
 assert.match(await page.locator('#safe [role=alert]').innerText(),/Unknown diagram/);
 assert.equal(await page.locator('#safe script').count(),0);
 assert.equal(await page.locator('#other pre').innerText(),'plain text');
 assert.match(await page.locator('#missing [role=alert]').innerText(),/volvelle-paths/);
 await page.locator('#alias img').waitFor();
 await page.evaluate(source=>{
  add('newTree','volvelle tree id=capacity',source);
  add('shortTree','volvelle-tree',source,true);
  add('hidden','volvelle',source,true);
 },specimen('tree').source);
 for(const id of ['newTree','shortTree']){
  const img=page.locator('#'+id+' img');
  await img.evaluate(el=>el.decode());
  assert.equal(await img.getAttribute('alt'),await page.locator('#tree img').getAttribute('alt'));
 }
 assert.match(await page.locator('#hidden [role=alert]').innerText(),/volvelle-paths/);
 const staffing=['title: Weekend cover','currency: £','// Weekend rota','Hire?',
  '  Book cover: -500','    Demand','      Busy (p=60%): 2000','      Quiet (p=rest): 100',
  '  Wait: 100','  Rotate: 250'].join('\n');
 await page.evaluate(source=>{
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>window.copied=value}});
  add('staff','volvelle tree id=weekend',source);
 },staffing);
 const staff=page.locator('#staff');
 const button=name=>staff.getByRole('button',{name});
 const picture=staff.locator('img');
 await picture.evaluate(img=>img.decode());
 const initial=await picture.getAttribute('src');
 await button('Explore decision').click();
 assert.equal(await staff.locator('output').textContent(),'£740');
 const slider=staff.getByRole('slider');
 const comparison=staff.locator('.scenarios');
 const compare=staff.getByText('Compare outcomes',{exact:true});
 assert.equal(await comparison.locator('table').count(),0);
 await compare.click();
 await comparison.getByText(/34.21%.*overtakes/).waitFor();
 await button('Try 25%').click();
 assert.equal(await slider.inputValue(),'0.25');
 assert.equal(await staff.locator('output').textContent(),'£250');
 assert.deepEqual(await comparison.locator('tr[aria-current=true] td').allTextContents(),['£75','£250']);
 assert.deepEqual(await comparison.locator('tbody tr:first-child td').allTextContents(),['£740','£250']);
 assert.equal(await button('Try 25%').count(),0);
 for(const width of [320,390,900])for(const mode of ['light','dark']){
  await page.setViewportSize({width,height:900});
  await page.evaluate(m=>document.body.className='theme-'+m,mode);
  await page.waitForFunction(([w,m])=>{
   const host=document.querySelector('#staff>div');
   return host.style.colorScheme===m&&host.shadowRoot.querySelector('img').naturalWidth===Math.min(w,840);
  },[width,mode]);
  assert.ok(await comparison.locator('td').first().evaluate(cell=>
   getComputedStyle(cell).color===getComputedStyle(cell.closest('.trial')).color));
  assert.ok(await staff.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  if(process.env.VOLVELLE_SHOTS&&engine===chromium)
   await staff.screenshot({path:process.env.VOLVELLE_SHOTS+'-compare-'+width+'-'+mode+'.png'});
 }
 await button('Try 45%').click();
 assert.equal(await staff.locator('output').textContent(),'£455');
 await button('Undo').click();
 assert.equal(await slider.inputValue(),'0.25');
 await button('Undo').click();
 assert.equal(await slider.inputValue(),'0.6');
 await compare.click();
 await slider.fill('0.3');
 assert.equal(await staff.locator('output').textContent(),'£250');
 assert.equal(await staff.locator('strong').innerText(),'Rotate');
 assert.notEqual(await picture.getAttribute('src'),initial);
 assert.equal(await staff.locator('.find').isVisible(),false,'nothing here is a range to find out');
 await staff.getByText('Show working').click();
 // The working lives in the shadow tree and is populated on the toggle event.
 await staff.getByText(/30% × £2,000/).waitFor();
 await button('Copy Markdown').click();
 const copy=await page.evaluate(()=>window.copied);
 assert.deepEqual(blocks(copy),[{tool:'tree',source:staffing.replace('60%','0.3')}]);
 await button('Undo').click();
 assert.equal(await staff.locator('output').textContent(),'£740');
 await staff.getByText('Edit source').click();
 const field=staff.getByLabel('Decision tree source');
 await field.fill('title: Missing');
 await button('Update draft').click();
 assert.ok(await staff.getByRole('alert').innerText());
 assert.ok(await button('Copy Markdown').isDisabled());
 await field.fill(staffing.replace('60%','80%'));
 await button('Update draft').click();
 assert.equal(await staff.locator('output').textContent(),'£1,120');
 // A range brings the list of what to find out first; choosing an entry selects that input.
 await staff.getByText('Edit source').click();
 await field.fill(staffing.replace('60%','30-70%'));
 await button('Update draft').click();
 await staff.getByText('Worth finding out').click();
 const finding=staff.locator('.find li').first();await finding.waitFor();
 assert.match(await finding.innerText(),/Chance · Busy · Book cover[\s\S]*£[\s\S]*% chance it changes the choice/);
 await finding.getByRole('button').click();
 assert.match(await staff.locator('.inputs select').evaluate(s=>s.selectedOptions[0].text),/Chance · Busy/);
 await staff.getByText('Worth finding out').click();
 await staff.getByText('Edit source').click();
 await field.fill(staffing.replace('60%','80%'));
 await button('Update draft').click();
 await staff.getByText('Show working').click();
 for(const width of [320,390,900])for(const mode of ['dark','light']){
  await page.setViewportSize({width,height:844});
  await page.evaluate(mode=>document.body.className='theme-'+mode,mode);
  await page.waitForFunction(width=>document.querySelector('#staff>div').shadowRoot.querySelector('img').complete&&
    document.querySelector('#staff>div').shadowRoot.querySelector('img').naturalWidth===Math.min(width,840),width);
  assert.ok(await staff.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  if(process.env.VOLVELLE_SHOTS&&engine===chromium)await staff.screenshot({path:process.env.VOLVELLE_SHOTS+'-tree-'+width+'-'+mode+'.png'});
 }
 await button('Close draft').click();
 assert.match(await picture.getAttribute('alt'),/60%/);
 await button('Explore decision').click();
 assert.equal(await staff.locator('output').textContent(),'£740');
 await page.locator('#shortTree .toggle').click();
 assert.match(await page.locator('#shortTree .trial').innerText(),/recalculate/);
 await page.locator('#shortTree').getByText('Compare outcomes',{exact:true}).click();
 await page.locator('#shortTree .scenarios').getByText(/hold other inputs at their averages/).waitFor();
 assert.equal(await staff.getByRole('button',{name:'Review changes'}).count(),0);
 // Styling is optional. Hidden controls should not cost any work in an
 // ordinary reading session. A style edit is one undoable source change.
 assert.equal(await staff.locator('fieldset').count(),0);
 await staff.getByText('Style',{exact:true}).click();
 const style=staff.locator('fieldset');
 await style.getByLabel('Palette').selectOption('sage');
 await style.getByLabel('Display font').fill('Georgia');
 await style.getByLabel('Number font').fill('monospace');
 assert.match(await style.getByRole('img').getByText('2',{exact:true}).first().evaluate(el=>getComputedStyle(el).fontFamily),/monospace/);
 await style.getByLabel('Accent').fill('red');
 assert.ok(await slider.isDisabled());
 await button('Apply style').click();
 assert.match(await style.getByRole('alert').innerText(),/hex/);
 await style.getByLabel('Accent').fill('#275044');
 for(const [width,mode] of [[320,'light'],[390,'dark'],[900,'light'],[900,'dark']]){
  await page.setViewportSize({width,height:900});
  await page.evaluate(mode=>document.body.className='theme-'+mode,mode);
  await page.waitForFunction(width=>document.querySelector('#staff>div').shadowRoot.querySelector('img').naturalWidth===Math.min(width,840),width);
  assert.ok(await staff.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  if(process.env.VOLVELLE_SHOTS&&engine===chromium)await staff.screenshot({path:process.env.VOLVELLE_SHOTS+'-style-'+width+'-'+mode+'.png'});
 }
 await button('Apply style').click();
 assert.ok(await slider.isEnabled());
 assert.match(decodeURIComponent(await picture.getAttribute('src')),/Georgia/);
 assert.match(decodeURIComponent(await picture.getAttribute('src')),/font-family="monospace"/);
 assert.match(await staff.locator('output').evaluate(el=>getComputedStyle(el).fontFamily),/monospace/);
 assert.equal(await staff.locator('output').textContent(),'£740');
 await button('Copy Markdown').click();
 const [branded]=blocks(await page.evaluate(()=>window.copied));
 assert.match(branded.source,/palette: sage/);
 assert.match(branded.source,/accent: #275044/);
 assert.match(branded.source,/volvelle.display-font: Georgia/);
 assert.match(branded.source,/volvelle.number-font: monospace/);
 await button('Undo').click();
 assert.equal(await field.inputValue(),staffing);
 // Use a real host callback with a complete section. Exercise the entire
 // review path, including the case where a second edit arrives first.
 const note=await editable(page,'return','volvelle tree id=weekend',staffing);
 const update=name=>note.getByRole('button',{name});
 await update('Explore decision').click();
 await note.getByText('Style',{exact:true}).click();
 await note.getByLabel('Display font').fill('Georgia');
 await note.getByLabel('Paper').fill('#faf7ef');
 await update('Apply style').click();
 await update('Review changes').click();
 assert.match(await note.locator('.changes').innerText(),/Both versions show Book cover £740/);
 assert.doesNotMatch(await note.locator('.changes .old').innerText(),/− title/);
 await update('Cancel').click();
 await update('Undo').click();
 await note.getByText('Edit source').click();
 const paste=note.getByLabel('Decision tree source');
 await paste.fill('Other note\n'+copy);
 await update('Update draft').click();
 assert.match(await note.getByRole('alert').innerText(),/one decision tree/);
 await paste.fill(copy);
 await update('Update draft').click();
 await update('Review changes').click();
 await update('Cancel').click();
 assert.equal(await page.evaluate(()=>note===originalNote),true);
 await update('Review changes').click();
 assert.match(await note.locator('.changes .old').innerText(),/60%/);
 assert.match(await note.locator('.changes .new').innerText(),/p=0.3/);
 for(const width of [320,390,900])for(const mode of ['light','dark']){
  await page.setViewportSize({width,height:900});
  await page.evaluate(mode=>document.body.className='theme-'+mode,mode);
  await page.waitForFunction(width=>document.querySelector('#return>div').shadowRoot.querySelector('img').naturalWidth===Math.min(width,840),width);
  assert.ok(await note.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  if(process.env.VOLVELLE_SHOTS&&engine===chromium)await note.screenshot({path:process.env.VOLVELLE_SHOTS+'-review-'+width+'-'+mode+'.png'});
 }
 await page.evaluate(()=>window.note+='\nNew edit');
 await update('Apply to note').click();
 await note.getByText(/could not update safely/i).waitFor();
 assert.equal(await page.evaluate(()=>note===originalNote+'\nNew edit'),true);
 await page.evaluate(()=>window.note=originalNote);
 await update('Review changes').click();
 await update('Apply to note').click();
 await page.getByRole('button',{name:'Undo update'}).waitFor();
 assert.equal(await page.evaluate(()=>note===originalNote.replace('60%','0.3')),true);
 await page.getByRole('button',{name:'Undo update'}).click();
 assert.equal(await page.evaluate(()=>note===originalNote),true);
 await mapReview(page,engine);
 await planReview(page,engine);
 for(const tool of ['roadmap','timeline'])await planningReview(page,engine,tool);
 for(const tool of ['why','wardley'])await selectionReview(page,engine,tool);
 for(const tool of ['bets','case'])await recordReview(page,engine,tool);
 await page.evaluate(()=>children.forEach(c=>c.dispose()));
 assert.equal(await page.locator('img').count(),0);
 await page.evaluate(async([code,source])=>{
  const {mount}=await import(URL.createObjectURL(new Blob([code],{type:'text/javascript'})));
  window.dispose=mount(document.body,'volvelle map',source);
 },[adapter,figures[0].source]);
 await page.locator('img').waitFor();
 await page.evaluate(()=>dispose());
 assert.equal(await page.locator('img').count(),0);
 // A late visible figure must reach the DOM before a long note finishes.
 // Observe the first batch directly instead of relying on machine timings.
 const early=await page.evaluate(async([code,source])=>{
  const {mount}=await import(URL.createObjectURL(new Blob([code],{type:'text/javascript'})));
  const hosts=Array.from({length:30},()=>document.body.appendChild(document.createElement('article')));
  const stops=hosts.map((host,i)=>{
   host.style.minHeight='900px';
   return mount(host,'volvelle tree',source.replace('Weekend cover','Shift '+i));
  });
  hosts[24].scrollIntoView();
  const roots=hosts.map(el=>el.firstElementChild.shadowRoot);
  return new Promise(resolve=>{
   const watch=new MutationObserver(()=>{
    const drawn=roots.flatMap((root,i)=>root.querySelector('img')?[i]:[]);
    if(!drawn.length)return;
    watch.disconnect();
    // Disposal between batches must also cancel any delayed draw.
    const cancel=roots.findIndex((_,i)=>!drawn.includes(i));
    if(cancel>=0)stops[cancel]();
    window.releaseAll=()=>stops.forEach(stop=>stop());
    window.cancelled=roots[cancel];
    resolve(drawn);
   });
   roots.forEach(root=>watch.observe(root,{childList:true,subtree:true}));
  });
 },[adapter,staffing]);
 assert.ok(early.includes(24)&&early.length<30,'first batch was '+early.join(', '));
 await page.waitForFunction(()=>[...document.querySelectorAll('article>div')].filter(el=>el.shadowRoot.querySelector('img')).length===29);
 assert.equal(await page.evaluate(()=>cancelled.querySelector('img')===null),true);
 // Switching theme while narrowing the pane should never expose an old
 // desktop poster beside a new phone poster, even for a single batch.
 const widths=await page.evaluate(()=>{
  const roots=[...document.querySelectorAll('article>div')].map(el=>el.shadowRoot);
  return new Promise(resolve=>{
   const watch=new MutationObserver(()=>{
    watch.disconnect();
    resolve(roots.map(r=>r.querySelector('img').getAttribute('width')));
   });
   roots.forEach(root=>watch.observe(root,{childList:true,subtree:true}));
   document.body.style.maxWidth='375px';
   document.body.className='theme-light';
  });
 });
 assert.deepEqual(widths,Array(29).fill('375'));
 await page.evaluate(()=>releaseAll());
 assert.equal(await page.locator('article>div').count(),0);
 assert.deepEqual(errors,[]);
});

for(const engine of [chromium,webkit])test(engine.name()+' · local jumps follow saved calculation lines and refuse stale or ambiguous sources',async t=>{
 const browser=await engine.launch();
 t.after(()=>browser.close());
 const page=await browser.newPage({offline:true,viewport:{width:320,height:850}});
 page.setDefaultTimeout(5000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.setContent('<!doctype html><main id="profit"></main><main id="plan"></main><main id="pin"></main>');
 await page.evaluate(setup);
 await page.addScriptTag({content:plugin});
 await page.evaluate(()=>{
  const chance='id: busy\nShare = 0.6';
  const profit='id: profit\n// Survey\nRevenue = 2000 £';
  const plan='Launch?\n  Invite\n    Busy (p=30% live [[Ops/Demand#busy]]): 1500 live [[Ops/Demand#profit]]\n    Slow (p=rest): 0\n  Wait: 100';
  const pin='id: budget\nBudget = 1450 £ pinned [[Ops/Demand#profit]]';
  const source={path:'Ops/Demand.md'},choice={path:'Product/Plan.md'};
  const block=s=>'~~~volvelle-metrics\n'+s+'\n~~~';
  window.withoutProfit='# Forecast\r\n'+block(chance);
  window.base=withoutProfit+'\r\n\r\n'+block(profit);
  window.forecast=base;
  window.proposal=['# Plan',block(pin),'','~~~volvelle tree',plan,'~~~'].join('\n')
   .replace(/^/gm,'  ').replaceAll('\n','\r\n');
  const events=new Map();
  window.jumps=[];window.tabs=[];window.reads=[];
  const content=f=>f===source?forecast:proposal;
  const workspace={getLeaf(type){
   tabs.push(type);
   return {async openFile(file,params){
    const text=content(file).replace(/\r\n/g,'\n');
    workspace.activeLeaf=this;
    this.view={file,getMode:()=>params.state.mode,editor:{
     getValue:()=>window.dirty?'unsaved\n'+text:text,
     setCursor:({line,ch})=>jumps.push([file.path,line+1,text.split('\n')[line].slice(ch)]),
     scrollIntoView(){},focus(){}
    }};
   }};
  }};
  const plugin=new module.exports.default();
  plugin.app={workspace,vault:{
   getFileByPath:path=>[source,choice].find(f=>f.path===path),
   cachedRead:f=>{reads.push(f.path);return content(f)},
   on:(name,cb)=>{events.set(name,cb);return name},offref:name=>events.delete(name)
  }};
  plugin.onload();
  const mount=(id,file,tool,source)=>handlers['volvelle-'+(tool==='decision'?'tree':tool)](source,document.getElementById(id),{
   sourcePath:file.path,addChild:c=>children.push(c),getSectionInfo:()=>null
  });
  mount('profit',source,'metrics',profit);mount('pin',choice,'metrics',pin);mount('plan',choice,'decision',plan);
  window.change=next=>{forecast=next;events.get('modify')(source)};
  window.duplicate=block(profit);
 });
 const profit=page.locator('#profit'),plan=page.locator('#plan'),pin=page.locator('#pin');
 assert.equal(await plan.locator('.choice').textContent(),'Invite');
 assert.deepEqual(await page.evaluate(()=>[...new Set(reads)].sort()),['Ops/Demand.md','Product/Plan.md']);
 const button=plan.getByRole('button',{name:/Open source.*line 10/});
 assert.equal(await button.count(),1,'the payoff links to its output row in the second calculation');
 await button.press('Enter');
 assert.deepEqual(await page.evaluate(()=>jumps),[['Ops/Demand.md',10,'Revenue = 2000 £']]);
 await pin.getByRole('button',{name:/Open source/}).click();
 await profit.getByText('Used by 2 inputs').click();
 const users=profit.locator('details');
 await users.getByText('Live',{exact:true}).waitFor();
 await users.getByText('Pinned · source changed',{exact:true}).waitFor();
 await users.getByRole('button',{name:/Product\/Plan.md.*block 2.*line 10/}).click();
 await users.getByRole('button',{name:/Product\/Plan.md.*block 1.*line 4/}).click();
 assert.deepEqual(await page.evaluate(()=>jumps.slice(-2)),[
  ['Product/Plan.md',10,'[[Ops/Demand#profit]]'],['Product/Plan.md',4,'[[Ops/Demand#profit]]']
 ]);
 assert.deepEqual(await page.evaluate(()=>tabs),Array(4).fill('tab'));
 for(const width of [320,900])for(const dark of [false,true]){
  await page.setViewportSize({width,height:850});
  await page.evaluate(dark=>document.body.style.cssText='color-scheme:'+(dark?'dark':'light')+';color:CanvasText;background:Canvas',dark);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.ok(await page.getByRole('button',{name:/^Open/}).evaluateAll(nodes=>nodes.every(el=>el.clientHeight>=44)));
  if(process.env.VOLVELLE_SHOTS&&engine===chromium)
   await page.screenshot({path:process.env.VOLVELLE_SHOTS+'-trace-'+width+'-'+(dark?'dark':'light')+'.png',fullPage:true});
 }
 await button.focus();
 await page.evaluate(()=>change('More prose\r\n'+base));
 const latest=plan.getByRole('button',{name:/Open source.*line 11/});
 await latest.waitFor();
 assert.ok(await latest.evaluate(el=>el.matches(':focus')),'relocating a line keeps keyboard focus');
 await page.evaluate(()=>{forecast=base});
 await latest.click();
 assert.equal(await page.evaluate(()=>tabs.length),4,'a stale line must not open a tab');
 await page.evaluate(()=>{forecast='More prose\r\n'+base;window.dirty=true});
 await latest.click();
 assert.equal(await page.evaluate(()=>tabs.length),5);
 assert.equal(await page.evaluate(()=>jumps.length),4,'never move an editor with unsaved changes');
 await page.evaluate(()=>change(base+'\n'+duplicate));
 await plan.getByText(/Last verified in this session/).waitFor();
 assert.match(await pin.locator('.ref').innerText(),/More than one/);
 assert.equal(await pin.getByRole('button',{name:/Open source/}).count(),0);
 await page.evaluate(()=>change(withoutProfit));
 await pin.getByText(/No matching/).waitFor();
 assert.equal(await plan.getByRole('button',{name:/Open source/}).count(),1,'the other input still leads to its source');
 await page.evaluate(()=>children.splice(0).forEach(child=>child.dispose()));
 assert.deepEqual(errors,[]);
});

for(const engine of [chromium,webkit])test(engine.name()+' · copy a roadmap or a tree at a slide size',async t=>{
 const browser=await engine.launch();
 t.after(()=>browser.close());
 const page=await browser.newPage({offline:true,viewport:{width:840,height:900}});
 page.setDefaultTimeout(8000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.setContent('<body class="theme-light" style="margin:0">');
 await page.evaluate(setup);
 await page.addScriptTag({content:plugin});
 await page.evaluate(()=>{
  window.plugin=new module.exports.default();plugin.onload();
  // This blank page is not a secure context, so it has no clipboard. Obsidian
  // does. Keep the pending image exactly as the panel hands it over.
  window.blocked=false;
  window.ClipboardItem=class{constructor(items){this.items=items}getType(type){return this.items[type]}};
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{write:async([item])=>{
   if(blocked)throw new DOMException('Not focused','NotAllowedError');
   window.copied=await item.getType('image/png');
  }}});
 });
 for(const tool of ['roadmap','tree']){
  const part=await editable(page,'slide-'+tool,'volvelle-'+tool,specimen(tool).source);
  const button=name=>part.getByRole('button',{name});
  const preview=part.locator('.slide img');
  await button('Copy for slide →').click();
  for(const [size,width,height] of [['wide',1280,720],['standard',960,720],['half',640,720]]){
   await part.getByLabel('Slide size').selectOption(size);
   await page.waitForFunction(([id,w])=>document.getElementById(id).firstElementChild.shadowRoot.querySelector('.slide img').width&&
    document.getElementById(id).firstElementChild.shadowRoot.querySelector('.slide img').naturalWidth===w,['slide-'+tool,width]);
   const claimed=Number((await part.locator('.slide .sub').innerText()).match(/Smallest text ([\d.]+) pt/)[1]);
   // Measure the painted letters, not the numbers used to place them.
   const drawn=await preview.evaluate(img=>{
    const box=document.createElement('div');
    box.innerHTML=decodeURIComponent(img.src.slice(img.src.indexOf(',')+1));
    document.body.append(box);
    const page=box.firstElementChild.getBoundingClientRect();
    const texts=[...box.querySelectorAll('text')].filter(el=>el.textContent.trim());
    const sizes=texts.map(el=>parseFloat(getComputedStyle(el).fontSize)*el.getScreenCTM().a*.75);
    const outside=texts.filter(el=>{
     const r=el.getBoundingClientRect();
     return r.left<page.left||r.right>page.right||r.top<page.top||r.bottom>page.bottom;
    }).map(el=>el.textContent);
    box.remove();
    return {smallest:Math.min(...sizes),outside,width:page.width,height:page.height};
   });
   assert.deepEqual([drawn.width,drawn.height],[width,height],tool+' '+size);
   assert.deepEqual(drawn.outside,[],tool+' '+size+' clips text');
   assert.ok(Math.abs(drawn.smallest-claimed)<.11,tool+' '+size+' claims '+claimed+' and draws '+drawn.smallest);
   // One full slide and one half are enough. Each encoding can wait for idle.
   if(size!==(tool==='tree'?'half':'wide'))continue;
   await button('Copy image').click();
   // Chromium may defer PNG encoding by up to ten seconds until it is idle.
   await part.getByText('Copied. Paste it into your slide.').waitFor({timeout:20000});
   const image=await page.evaluate(async()=>{
    const bitmap=await createImageBitmap(copied),canvas=document.createElement('canvas');
    canvas.width=bitmap.width/6;canvas.height=bitmap.height/6;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    const {data}=ctx.getImageData(0,0,canvas.width,canvas.height);
    let marks=0;
    for(let i=0;i<data.length;i+=4)if(data[i]+data[i+1]+data[i+2]<450)marks++;
    window.copied=null;
    return {width:bitmap.width,height:bitmap.height,paper:data[0]+data[1]+data[2],alpha:data[3],marks};
   });
   assert.deepEqual([image.width,image.height],[width*3,height*3]);
   assert.ok(image.paper>690&&image.alpha===255&&image.marks>200,JSON.stringify(image));
  }
  const light=await preview.getAttribute('src');
  const paper=async()=>decodeURIComponent(await preview.getAttribute('src')).match(/<rect width="100%" height="100%" fill="(#\w+)"/)?.[1];
  assert.equal(await part.getByLabel('Background').inputValue(),'white');
  assert.equal((await paper()).toLowerCase(),'#ffffff');
  await part.getByLabel('Background').selectOption('dark');
  assert.match(await paper(),/^#[0-3]/);
  await part.getByLabel('Background').selectOption('own');
  assert.match((await paper()).toLowerCase(),/^#f[^f]/);
  await part.getByLabel('Include title').uncheck();
  await part.getByText('6 in, with room for your slide title').waitFor();
  assert.doesNotMatch(decodeURIComponent(await preview.getAttribute('src')).replace(/<(title|desc)>.*?<\/\1>| aria-label="[^"]*"/g,''),/The next six weeks|The value of a pilot/);
  if(tool==='tree'){
   await part.getByLabel('Background').selectOption('clear');
   await button('Copy image').click();
   await part.getByText('Copied. Paste it into your slide.').waitFor({timeout:20000});
   const [size,corner]=await page.evaluate(async()=>{
    const bitmap=await createImageBitmap(copied),canvas=document.createElement('canvas');
    canvas.width=canvas.height=40;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(bitmap,0,0);
    return [[bitmap.width,bitmap.height],ctx.getImageData(0,0,1,1).data[3]];
   });
   assert.deepEqual(size,[1920,1728]);
   assert.equal(corner,0,'no background');
  }
  // The next figure in a deck starts with the same choices.
  await button('Close slide').click();
  await button('Copy for slide →').click();
  assert.equal(await part.getByLabel('Include title').isChecked(),false);
  assert.equal(await part.getByLabel('Slide size').inputValue(),'half');
  await part.getByLabel('Include title').check();
  await part.getByLabel('Background').selectOption('white');
  assert.equal(await preview.getAttribute('src'),light);
  await page.evaluate(()=>{window.blocked=true});
  await button('Copy image').click();
  await part.getByText('The copy was blocked. Choose Save PNG instead.').waitFor();
  await page.evaluate(()=>{window.blocked=false});
  const saved=page.waitForEvent('download',{timeout:20000});
  await button('Save PNG').click();
  assert.equal((await saved).suggestedFilename(),tool+'-slide.png');
  if(tool==='roadmap'){
   await part.getByLabel('Roadmap view').selectOption('register');
   assert.notEqual(await preview.getAttribute('src'),light,'the slide follows the view on screen');
  }
  // A draft is never what gets copied.
  await button(tool==='tree'?'Explore decision →':'Edit work →').click();
  assert.equal(await part.locator('.slide').count(),0);
  assert.equal(await button('Copy for slide →').count(),0);
  await button('Close draft').click();
  await button('Copy for slide →').waitFor();
  assert.equal(await page.evaluate(()=>note===originalNote),true);
 }
 // A crowded plan explains itself instead of copying unreadable text.
 const busy='title: Everything\n'+['NOW','NEXT','LATER'].map(h=>h+'\n'+Array.from({length:16},(_,i)=>'Lane '+(i%4+1)+': '+h+' piece of work number '+(i+1)).join('\n')).join('\n');
 const crowded=await editable(page,'crowded','volvelle-roadmap',busy);
 await crowded.getByRole('button',{name:'Copy for slide →'}).click();
 await crowded.getByLabel('Slide size').selectOption('wide');
 await crowded.getByText('is too small to read on a slide').waitFor();
 assert.ok(await crowded.getByRole('button',{name:'Copy image'}).isDisabled());
 assert.ok(await crowded.getByRole('button',{name:'Save PNG'}).isDisabled());
 await page.setViewportSize({width:320,height:800});
 assert.ok(await crowded.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 // Published pages use the same reader and keep their current controls.
 await page.evaluate(async([code,source])=>{
  const reader=await import(URL.createObjectURL(new Blob([code],{type:'text/javascript'})));
  const host=document.createElement('section');host.id='published';document.body.append(host);
  reader.mount(host,'volvelle roadmap',source);
 },[adapter,specimen('roadmap').source]);
 const published=page.locator('#published');
 await published.getByRole('button',{name:'Edit work →'}).waitFor();
 assert.equal(await published.getByRole('button',{name:'Copy for slide →'}).count(),0);
 assert.deepEqual(errors,[]);
});

test('a styled figure starts on its own background',async t=>{
 const browser=await chromium.launch();
 t.after(()=>browser.close());
 const page=await browser.newPage({offline:true,viewport:{width:840,height:900}});
 await page.setContent('<body class="theme-light">');
 await page.evaluate(setup);
 await page.addScriptTag({content:plugin});
 await page.evaluate(()=>{window.plugin=new module.exports.default();plugin.onload()});
 const part=await editable(page,'styled','volvelle-tree','paper: #ddeeff\n'+specimen('tree').source);
 await part.getByRole('button',{name:'Copy for slide →'}).click();
 assert.equal(await part.getByLabel('Background').inputValue(),'own');
 assert.match(decodeURIComponent(await part.locator('.slide img').getAttribute('src')),/<rect width="100%" height="100%" fill="#ddeeff"/i);
});

test('every registered figure offers a slide in a note',async t=>{
 const browser=await chromium.launch();
 t.after(()=>browser.close());
 const page=await browser.newPage({offline:true,viewport:{width:840,height:900}});
 page.setDefaultTimeout(8000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.setContent('<body class="theme-light">');
 await page.evaluate(setup);
 await page.addScriptTag({content:plugin});
 const note=calculationExamples.map(e=>'```volvelle'+(e.tool==='decision'?' tree':'-metrics')+'\n'+e.source+'\n```').join('\n\n');
 const languages=await page.evaluate(note=>{
  window.plugin=new module.exports.default();
  const file={path:'example.md',name:'example.md',extension:'md'};
  plugin.app={vault:{getFileByPath:path=>path===file.path?file:null,cachedRead:async()=>note,on:()=>({}),offref(){}},
   workspace:{on:()=>({}),offref(){},getLeavesOfType:()=>[]},metadataCache:{on:()=>({}),offref(){}}};
  plugin.onload();
  return Object.keys(handlers);
 },note);
 // Two languages name their tool in the fence. All the others are figures.
 const figures=languages.filter(name=>!['volvelle','dsl','volvelle-decision'].includes(name));
 assert.ok(figures.length>=39,figures.length+' languages');
 // One language draws both a plain tree and a linked decision.
 for(const [language,name] of [...figures.map(l=>[l,l.replace('volvelle-','')]),['volvelle-tree','decision']]){
  const source=diagramExamples[language]??calculationExamples.findLast(e=>e.tool===name)?.source??(tools.includes(name)?specimen(name).source:null);
  assert.ok(source,language+' needs an example before it can be checked');
  await page.evaluate(([language,source])=>{
   for(const child of children.splice(0))child.dispose?.();
   document.body.replaceChildren();
   const host=document.createElement('section');document.body.append(host);
   handlers[language](source,host,{sourcePath:'example.md',addChild:c=>children.push(c),getSectionInfo:()=>null});
  },[language,source]);
  const button=page.getByRole('button',{name:'Copy for slide →'});
  await button.waitFor().catch(()=>assert.fail(language+' has no slide button'));
  await button.click();
  assert.equal(await page.locator('.slide img').count(),1,language+': '+await page.locator('.slide .sub').innerText());
  assert.equal(await page.getByRole('button',{name:'Copy image'}).isEnabled(),true,language+' is not readable');
  await page.setViewportSize({width:375,height:900});
  const shape=await page.locator('.slide img').evaluate(img=>img.clientWidth/img.clientHeight);
  assert.ok(Math.abs(shape-16/9)<.02,language+' shows its slide at '+shape.toFixed(2)+' on a phone');
  await page.setViewportSize({width:840,height:900});
  await page.getByRole('button',{name:'Close slide'}).click();
  assert.equal(await page.locator('.slide').count(),0,language);
 }
 await page.evaluate(()=>add('retired','volvelle-decision','A?\n  B: 1\n  C: 2'));
 await page.locator('#retired').getByText('Change “volvelle-decision” to “volvelle tree”').waitFor();
 // Opening the editor hands the space to the draft.
 await page.evaluate(source=>add('loop','volvelle-loop',source),diagramExamples['volvelle-loop']);
 const loop=page.locator('#loop');
 await loop.getByRole('button',{name:'Copy for slide →'}).click();
 await loop.getByText('Edit causal loop').click();
 await loop.locator('.slide').waitFor({state:'detached'});
 assert.equal(await loop.getByRole('button',{name:'Copy for slide →'}).count(),0);
 assert.deepEqual(errors,[]);
});
