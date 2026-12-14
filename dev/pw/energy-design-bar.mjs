/* Design audit regressions: receipts survive delivery; coarse controls expose
   the same edits as the chart without requiring a precise hit. */
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const BASE=process.env.BASE || 'http://localhost:8087';
const route=tool=>`${BASE}/energy/${tool}/`;
const browser=await chromium.launch();
try{
 for(const tool of ['cycles','risk','frequency','merit-order','intraday']){
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',permissions:['clipboard-read','clipboard-write']});
  const page=await context.newPage(), errors=[]; page.on('pageerror',e=>errors.push(e.message));
  await page.goto(route(tool)); await page.locator('#verdict:not([hidden])').waitFor();
  if(['cycles','risk'].includes(tool)){
   await page.locator('#preview:not([inert]) svg').waitFor();
   assert.equal(await page.locator('#assumptionrow').getByRole('button',{name:'Edit assumption',exact:true}).count(),1,'Edit assumption sits in the row at the top of main');
   await page.getByRole('button',{name:'Edit assumption',exact:true}).click();
   await page.locator('.eip-input').waitFor();
   assert.doesNotMatch((await page.locator('[role=status]').allTextContents()).join(' '),/can.t be edited/);
   await page.keyboard.press('Escape');
  }else{
   const range=page.locator('input[type=range]').first();
   assert.ok((await range.boundingBox()).height>=44,'full slider lane must be hittable');
   await range.focus(); await page.keyboard.press('ArrowRight');
   await page.waitForFunction(()=>document.querySelector('.energy-outcome').textContent.length>20);
   assert.equal(await page.locator('.energy-outcome').isVisible(),true);
  }
  if(['merit-order','intraday'].includes(tool)){
   await page.getByRole('button',{name:'Inspect plant',exact:true}).click();
   await page.locator('.mo-callout').waitFor(); await page.keyboard.press('Escape');
  }
  if(tool==='frequency'){
   const staysTogether=await page.locator('.energy-outcome').evaluate(line=>{
    const node=document.createTreeWalker(line,NodeFilter.SHOW_TEXT);
    while(node.nextNode()){
     const m=/[−-]?[\d.]+ Hz\/s/.exec(node.currentNode.data);
     if(!m) continue;
     const range=document.createRange();
     range.setStart(node.currentNode,m.index); range.setEnd(node.currentNode,m.index+m[0].length);
     return range.getClientRects().length===1;
    }
    return false;
   });
   assert.ok(staysTogether, 'Frequency rate and unit stay on the same line');
   await page.locator('[data-preset="stack"]').click();
   await page.waitForFunction(()=>document.querySelector('#effinertia').textContent.includes('= 100'));
  }
  await page.locator('[data-act=share]').click(); await page.waitForFunction(()=>/Link copied/.test(document.querySelector('[data-tool-header] [role=status]').textContent));
  const link=await page.evaluate(()=>navigator.clipboard.readText()); assert.ok(new URL(link).hash.length>10);
  const expectedVerdict=await page.locator('#verdict').textContent();
  const recipient=await context.newPage(); await recipient.goto(route(tool)+new URL(link).hash); await recipient.locator('#verdict:not([hidden])').waitFor();
  await recipient.waitForFunction(expected=>document.querySelector('#verdict').textContent===expected,expectedVerdict);
  await recipient.close();
  await page.getByText('Export',{exact:true}).click();
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#dlsvg').click()]);
  const stream=await download.createReadStream();let svg='';for await(const chunk of stream) svg+=chunk;
  if(tool==='frequency'){ assert.match(svg,/80 GVA·s synchronous/); assert.match(svg,/= 100 GVA·s effective inertia/); }
  assert.match(svg,/data-receipt="true"/); assert.match(svg,/ILLUSTRATIVE MODEL/);
  assert.match(svg,/href="https:\/\/energy.matthewgarner.me\//);
  assert.deepEqual(errors,[]); console.log(`PASS Energy ${tool}: edit controls, phone feedback, recipient and complete SVG receipt`);
  await context.close();
 }
}finally{await browser.close();}

/* Slider tracks: the painted track must reach 3:1 (WCAG 1.4.11) against the surface it sits on, in both themes.
   Merit order's track was --track on the card (1.04:1 light, 1.08:1 dark) and Frequency's --mg-line on the page (1.6:1, 2.4:1). */
{
 const browser2=await chromium.launch();
 try{
  const lum=c=>{const [r,g,b]=c.map(v=>{v/=255;return v<=0.03928?v/12.92:((v+0.055)/1.055)**2.4});return 0.2126*r+0.7152*g+0.0722*b};
  const ratio=(a,b)=>{const [hi,lo]=[lum(a),lum(b)].sort((x,y)=>y-x);return (hi+0.05)/(lo+0.05)};
  const rgb=s=>s.match(/rgba?\(([^)]+)\)/)[1].split(',').slice(0,3).map(Number);
  for(const tool of ['merit-order','frequency']) for(const scheme of ['light','dark']) for(const width of [1280,390]){
   const context=await browser2.newContext({viewport:{width,height:844},colorScheme:scheme,reducedMotion:'reduce'});
   const page=await context.newPage(); await page.goto(route(tool)); await page.locator('#verdict:not([hidden])').waitFor();
   const {track,surface}=await page.locator('input[type=range]').first().evaluate(el=>{
    const cs=getComputedStyle(el);
    const track=(cs.backgroundImage.match(/rgba?\([^)]+\)/)||[cs.backgroundColor])[0];
    let n=el,surface='rgb(255, 255, 255)';
    for(;n;n=n.parentElement){const c=getComputedStyle(n).backgroundColor;if(c&&!/rgba\(0, 0, 0, 0\)|transparent/.test(c)){surface=c;break}}
    return {track,surface};
   });
   const r=ratio(rgb(track),rgb(surface));
   assert.ok(r>=3,`${tool} ${scheme} ${width}px: slider track ${track} on ${surface} is ${r.toFixed(2)}:1, needs 3:1`);
   await context.close();
  }
  console.log('PASS Energy merit-order and frequency: slider tracks reach 3:1 in light and dark, desktop and phone');
 }finally{await browser2.close();}
}

/* An Energy page the reader has not touched writes nothing: a clean URL, nothing in localStorage, and one Back press
   leaves it. The first real change writes the model to the URL; a link that carries that model opens to it and stays put.
   (Frequency, Merit order and Intraday used to write their default state into the URL two seconds after opening.) */
{
 const browser3=await chromium.launch();
 try{
  for(const tool of ['cycles','risk','frequency','merit-order','intraday']) for(const [seen,viewport] of [['desktop',{width:1280,height:800}],['phone',{width:390,height:844}]]){
   const context=await browser3.newContext({viewport,reducedMotion:'reduce'});
   const page=await context.newPage();
   await page.goto('about:blank');
   await page.goto(route(tool),{waitUntil:'networkidle'}); await page.locator('#verdict:not([hidden])').waitFor();
   await page.waitForTimeout(1500);   // KEPT SETTLE: the URL write is debounced ~400ms after a render, so a stray write has landed by now
   const untouched=await page.evaluate(()=>({hash:location.hash,keys:Object.keys(localStorage)}));
   assert.equal(untouched.hash,'',`${tool} (${seen}): an untouched page has a clean URL, found ${untouched.hash.slice(0,40)}`);
   assert.deepEqual(untouched.keys,[],`${tool} (${seen}): an untouched page saves nothing`);
   await page.goBack();
   assert.equal(page.url(),'about:blank',`${tool} (${seen}): one Back press leaves the page`);
   await page.goForward(); await page.locator('#verdict:not([hidden])').waitFor();
   if(['cycles','risk'].includes(tool)){
    if(seen==='phone'){await context.close();continue;}   // the phone edits through the card menu; the desktop editor is enough to prove the first change writes
    if(!(await page.locator('.cm-content').first().isVisible())) await page.locator('#railtab').click();   // the source rail opens collapsed on a first visit
    await page.locator('.cm-content').first().click(); await page.keyboard.press('ControlOrMeta+End'); await page.keyboard.type(' ');
    await page.keyboard.type('# note');
   }else{
    const range=page.locator('input[type=range]').first();
    await range.focus(); await page.keyboard.press('ArrowRight');
   }
   await page.waitForFunction(()=>location.hash.length>10,null,{timeout:4000}).catch(()=>assert.fail(`${tool} (${seen}): the first change writes the model to the URL`));
   const hash=await page.evaluate(()=>location.hash);
   const verdict=await page.locator('#verdict').textContent();
   const shared=await context.newPage(); await shared.goto(route(tool)+hash,{waitUntil:'networkidle'}); await shared.locator('#verdict:not([hidden])').waitFor();
   await shared.waitForTimeout(1500);   // KEPT SETTLE: as above
   assert.equal(await shared.locator('#verdict').textContent(),verdict,`${tool} (${seen}): a shared link opens to the model it carries`);
   assert.equal(await shared.evaluate(()=>location.hash),hash,`${tool} (${seen}): and leaves its URL as it found it`);
   await context.close();
  }
  console.log('PASS Energy pages: untouched means a clean URL and nothing saved; the first change writes; a shared link opens to its model and stays put');
 }finally{await browser3.close();}
}

/* Merit order on a phone: the space inside the first card (above its first line, below its last) and the gap to the next
   card are one rhythm. The picker's own 12px margin and the metrics' 18px top margin used to make them 35, 41 and 24. */
{
 const browser4=await chromium.launch();
 try{
  const context=await browser4.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  const page=await context.newPage(); await page.goto(route('merit-order')); await page.locator('#verdict:not([hidden])').waitFor();
  const m=await page.evaluate(()=>{
   const [a,b]=document.querySelectorAll('.board > .card'); const ra=a.getBoundingClientRect(), rb=b.getBoundingClientRect();
   const first=[...a.children].find(e=>e.getBoundingClientRect().height>0).getBoundingClientRect(), last=[...a.children].reverse().find(e=>e.getBoundingClientRect().height>0).getBoundingClientRect();
   const lastStyle=getComputedStyle([...a.children].reverse().find(e=>e.getBoundingClientRect().height>0));
   const firstB=[...b.children].find(e=>e.getBoundingClientRect().height>0).getBoundingClientRect();
   return {top:first.top-ra.top-1, bottom:ra.bottom-last.bottom-1-0, gap:rb.top-ra.bottom, nextTop:firstB.top-rb.top-1};
  });
  const spread=Math.max(m.top,m.bottom,m.gap,m.nextTop)-Math.min(m.top,m.bottom,m.gap,m.nextTop);
  assert.ok(spread<=3,`merit-order (phone): card spacing is one rhythm, found ${JSON.stringify(m)}`);
  console.log('PASS Energy merit-order (phone): the inset above, below and between the first two cards is one rhythm');
  await context.close();
 }finally{await browser4.close();}
}

/* Intraday's three sections are separate cards (each has its own border and shadow), so they sit the family's 24px apart,
   as Merit order's do. They had gap 0: the cards were stacked by .wrap's flex gap until the shared shell moved them into <main>. */
{
 const browser5=await chromium.launch();
 try{
  for(const [seen,viewport] of [['desktop',{width:1280,height:800}],['phone',{width:390,height:844}]]){
   const context=await browser5.newContext({viewport,reducedMotion:'reduce'});
   const page=await context.newPage(); await page.goto(route('intraday')); await page.locator('#verdict:not([hidden])').waitFor();
   const gaps=await page.evaluate(()=>{const c=[...document.querySelectorAll('main > .card')].map(e=>e.getBoundingClientRect());return c.slice(1).map((r,i)=>Math.round(r.top-c[i].bottom))});
   assert.equal(gaps.length,2,'intraday has three cards');
   for(const g of gaps) assert.ok(Math.abs(g-24)<=2,`intraday (${seen}): cards sit 24px apart, found ${gaps}`);
   await context.close();
  }
  console.log('PASS Energy intraday: its three cards sit the family gap apart on desktop and phone');
 }finally{await browser5.close();}
}

/* Merit order on a phone: the rotated fuel labels under the x axis never overlap each other or the axis captions
   ("0 GW", "N GW offered"), in the default world and in every world and condition chip. The page's rule is to drop a label
   whose run is under 22px wide; this holds the result, whatever the rule. Boxes are the rotated label rectangles (SAT). */
{
 const browser6=await chromium.launch();
 try{
  const context=await browser6.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  const page=await context.newPage(); await page.goto(route('merit-order')); await page.locator('#verdict:not([hidden])').waitFor();
  const labelsOverlap=()=>page.evaluate(()=>{
   const svg=document.querySelector('#chartwrap svg'); if(!svg) return {bad:['no chart'],n:0};
   const H=svg.viewBox.baseVal.height, texts=[...svg.querySelectorAll('text')].filter(t=>{const b=t.getBBox(),m=t.getScreenCTM(),s=svg.getScreenCTM();return b.y>H*0.78});
   const quad=t=>{const b=t.getBBox(),m=t.getScreenCTM();return [[b.x,b.y],[b.x+b.width,b.y],[b.x+b.width,b.y+b.height],[b.x,b.y+b.height]].map(([x,y])=>[m.a*x+m.c*y+m.e,m.b*x+m.d*y+m.f])};
   const axes=q=>[[q[1][0]-q[0][0],q[1][1]-q[0][1]],[q[3][0]-q[0][0],q[3][1]-q[0][1]]];
   const sep=(p,q)=>{for(const [ax,ay] of [...axes(p),...axes(q)]){const pr=Q=>Q.map(([x,y])=>x*ax+y*ay),a=pr(p),b=pr(q);if(Math.max(...a)<=Math.min(...b)+0.5||Math.max(...b)<=Math.min(...a)+0.5) return true}return false};
   const items=texts.map(t=>({s:t.textContent,q:quad(t)})), bad=[];
   for(let i=0;i<items.length;i++) for(let j=i+1;j<items.length;j++) if(!sep(items[i].q,items[j].q)) bad.push(items[i].s+' / '+items[j].s);
   return {bad,n:items.length};
  });
  const states=[['default',null]];
  for(const w of ['gbToday','ht','ee','he']) states.push(['world '+w,`#worlds [data-world="${w}"]`]);
  for(const c of ['windy','coldPeak','gasSpike','negative']) states.push(['condition '+c,`#presets [data-preset="${c}"]`]);
  for(const [name,sel] of states){
   if(sel){ await page.locator(sel).click(); await page.waitForTimeout(500); }
   const {bad,n}=await labelsOverlap();
   /* the clearing-price label (12.5px, ends "/MWh" or "— paying") never sits over a plant's bar */
   const over=await page.evaluate(()=>{
    const svg=document.querySelector('#chartwrap svg'); const L=[...svg.querySelectorAll('text')].find(t=>t.getAttribute('font-size')==='12.5'&&/\/MWh( — paying)?$/.test(t.textContent));
    if(!L) return null; const a=L.getBoundingClientRect();
    const hit=[...svg.querySelectorAll('[data-plant] rect')].find(r=>{const b=r.getBoundingClientRect();return b.width>0&&b.height>0&&a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1});
    return hit?L.textContent+' meets a bar':'';
   });
   assert.ok(over===''||over===null,`merit-order (phone, ${name}): ${over}`);
   assert.ok(n>=3,`merit-order (phone, ${name}): the check saw ${n} axis labels, expected at least 3`);
   assert.deepEqual(bad,[],`merit-order (phone, ${name}): axis labels overlap: ${bad.join('; ')}`);
  }
  console.log('PASS Energy merit-order (phone): no two axis labels overlap in any world or condition');
  await context.close();
 }finally{await browser6.close();}
}

/* A chosen chip that the pointer is over keeps legible text: the shared .chip:hover inverts to an ink fill, and the page's
   own .chip.on kept its accent text, which on that fill is 2.4:1 to 2.6:1. Intraday and Merit order, light and dark. */
{
 const browser7=await chromium.launch();
 try{
  const lum=c=>{const [r,g,b]=c.map(v=>{v/=255;return v<=0.03928?v/12.92:((v+0.055)/1.055)**2.4});return 0.2126*r+0.7152*g+0.0722*b};
  const ratio=(a,b)=>{const [hi,lo]=[lum(a),lum(b)].sort((x,y)=>y-x);return (hi+0.05)/(lo+0.05)};
  const rgb=s=>s.match(/rgba?\(([^)]+)\)/)[1].split(',').slice(0,3).map(Number);
  for(const [tool,chip] of [['intraday','#presets .chip'],['merit-order','#worlds .chip']]) for(const scheme of ['light','dark']){
   const context=await browser7.newContext({viewport:{width:1280,height:800},colorScheme:scheme,reducedMotion:'reduce'});
   const page=await context.newPage(); await page.goto(route(tool)); await page.locator('#verdict:not([hidden])').waitFor();
   const target=page.locator(chip).nth(1); await target.click(); await target.hover();
   await page.waitForFunction(sel=>{const e=document.querySelectorAll(sel)[1];return e.classList.contains('on')&&e.matches(':hover')},chip);
   await page.waitForTimeout(400);   // KEPT SETTLE: the chip's colour transition is ~150ms
   const {color,bg}=await target.evaluate(e=>({color:getComputedStyle(e).color,bg:getComputedStyle(e).backgroundColor}));
   const r=ratio(rgb(color),rgb(bg));
   assert.ok(r>=4.5,`${tool} ${scheme}: a chosen chip under the pointer is ${color} on ${bg}, ${r.toFixed(2)}:1, needs 4.5:1`);
   await context.close();
  }
  console.log('PASS Energy intraday and merit-order: a chosen chip under the pointer stays legible in light and dark');
 }finally{await browser7.close();}
}

/* Cycles and Risk, robustness round (2026-12): a refused model is marked as the last good one and nothing is exported from it;
   a long title wraps inside the page and the artefact; Copy says whether it worked; the target picker holds at large text. */
{
 const browser8=await chromium.launch();
 try{
  const setSource=async(page,text)=>{
   if(!(await page.locator('.cm-content').first().isVisible())) await page.locator('#railtab').click();
   await page.click('.cm-content'); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(text);
  };
  const getSource=page=>page.evaluate(()=>[...document.querySelectorAll('.cm-content .cm-line')].map(l=>l.textContent).join('\n'));
  /* 1. Cycles: a refused model keeps the last good picture, marked as such, with exports and edits off */
  {
   const context=await browser8.newContext({viewport:{width:1280,height:800},reducedMotion:'reduce'});
   const page=await context.newPage(); await page.goto(route('cycles')); await page.locator('#preview:not([inert]) svg').waitFor();
   const src=await getSource(page);
   await setSource(page,src.replace(/^battery:.*$/m,'battery: 0MW / 0MWh'));
   await page.waitForFunction(()=>document.querySelector('.stage').classList.contains('held'));
   const s=await page.evaluate(()=>({note:document.getElementById('heldnote').hidden?'':document.getElementById('heldnote').textContent,
    dim:[getComputedStyle(document.getElementById('preview')).opacity,getComputedStyle(document.querySelector('.vwrap')).opacity].map(Number),
    off:['copypng','copymd','dlpng','dlsvg'].map(id=>document.getElementById(id).disabled),
    inert:[document.getElementById('preview').hasAttribute('inert'),document.querySelector('.vwrap').hasAttribute('inert')]}));
   assert.match(s.note,/last model that the tool calculated/,'cycles: a refused model says the picture is the last good one');
   assert.ok(s.dim.every(o=>o<1),`cycles: the picture and verdict are dimmed (${s.dim})`);
   assert.deepEqual(s.off,[true,true,true,true],'cycles: Copy PNG, Copy as Markdown and both downloads are off while the picture is held');
   assert.deepEqual(s.inert,[true,true],'cycles: the held picture and verdict cannot be edited');
   await setSource(page,src);
   await page.waitForFunction(()=>!document.querySelector('.stage').classList.contains('held')&&!document.getElementById('copypng').disabled);
   console.log('PASS Energy cycles: a refused model is marked as the last good one, exports and edits off, and it clears when the text is fixed');
   await context.close();
  }
  /* 2. a long title wraps (or is cut with an ellipsis) inside the page and the artefact, on a phone and a desktop */
  for(const tool of ['cycles','risk']) for(const [vw,vh] of [[390,844],[1280,800]]) for(const [name,title] of [['words','Wexcombe long title '.repeat(60)],['one word','W'.repeat(300)]]){
   const context=await browser8.newContext({viewport:{width:vw,height:vh},reducedMotion:'reduce'});
   const page=await context.newPage(); await page.goto(route(tool)); await page.locator('#preview:not([inert]) svg').waitFor();
   const src=await getSource(page); await setSource(page,src.replace(/^title:.*$/m,'title: '+title));
   await page.waitForFunction(t=>document.querySelector('.metrics .model')&&document.querySelector('.metrics .model').textContent.length>0&&document.querySelector('#preview svg text'),0);
   await page.waitForTimeout(600);   // KEPT SETTLE: the preview repaints after the edit's 120ms debounce
   const m=await page.evaluate(()=>{const svg=document.querySelector('#preview svg'),vb=svg.viewBox.baseVal,sr=svg.getBoundingClientRect();
    const texts=[...svg.querySelectorAll('text')].filter(t=>/^W|Wexcombe/.test(t.textContent)), k=sr.width/vb.width;
    return {sw:document.documentElement.scrollWidth,iw:innerWidth,lines:texts.length,right:Math.max(...texts.map(t=>(t.getBoundingClientRect().right-sr.left)/k)),W:vb.width,
     modelRight:document.querySelector('.metrics .model').getBoundingClientRect().right}});
   assert.ok(m.sw<=m.iw,`${tool} ${vw} (${name}): a long title widened the page to ${m.sw}px`);
   assert.ok(m.lines>=1&&m.lines<=4,`${tool} ${vw} (${name}): the artefact title is ${m.lines} lines, expected 1 to 4`);
   assert.ok(m.right<=m.W-20,`${tool} ${vw} (${name}): the artefact title runs to ${Math.round(m.right)} of ${m.W}`);
   assert.ok(m.modelRight<=m.iw,`${tool} ${vw} (${name}): the metrics-row title runs past the viewport`);
   await context.close();
  }
  console.log('PASS Energy cycles and risk: a long title wraps inside the page and the artefact at 390 and 1280; one long word is cut with an ellipsis');
  /* 3. Copy PNG and Copy as Markdown say whether they worked, refused or allowed */
  for(const tool of ['cycles','risk']) for(const mode of ['denied','allowed']){
   const context=await browser8.newContext({viewport:{width:1280,height:800},reducedMotion:'reduce',permissions:mode==='allowed'?['clipboard-read','clipboard-write']:[]});
   if(mode==='denied') await context.addInitScript(()=>{const no=()=>Promise.reject(new DOMException('denied','NotAllowedError'));navigator.clipboard.writeText=no;navigator.clipboard.write=no;});
   const page=await context.newPage(); page.on('dialog',d=>d.dismiss());
   await page.goto(route(tool)); await page.locator('#preview:not([inert]) svg').waitFor();
   for(const id of ['copypng','copymd']){
    if(id==='copymd') await page.getByText('Export',{exact:true}).click();
    await page.locator('#'+id).click();
    const want=mode==='denied'?/Copy blocked/:/copied/i;
    await page.waitForFunction(re=>{const e=document.getElementById('exportstatus');return e&&!e.hidden&&new RegExp(re.source,re.flags).test(e.textContent)},{source:want.source,flags:want.flags});
   }
   await context.close();
  }
  console.log('PASS Energy cycles and risk: Copy PNG and Copy as Markdown say so when the clipboard works and when it is refused');
  /* 4. at 200% text the Edit assumption row stays inside the screen */
  for(const tool of ['cycles','risk']){
   const context=await browser8.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
   const page=await context.newPage(); await page.goto(route(tool)); await page.locator('#preview:not([inert]) svg').waitFor();
   await page.addStyleTag({content:'html{font-size:200% !important}'}); await page.evaluate(()=>document.documentElement.style.setProperty('-webkit-text-size-adjust','200%'));
   await page.waitForTimeout(500);   // KEPT SETTLE: text size change reflows after one frame
   const r=await page.evaluate(()=>{const g=document.querySelector('.energy-target-picker'),b=g.querySelector('button').getBoundingClientRect(),s=g.querySelector('select').getBoundingClientRect();return {cw:document.documentElement.clientWidth,btn:b.right,sel:s.right}});
   assert.ok(r.btn<=r.cw&&r.sel<=r.cw,`${tool}: at 200% text the Edit assumption row runs to ${Math.round(Math.max(r.btn,r.sel))} of ${r.cw}`);
   await context.close();
  }
  console.log('PASS Energy cycles and risk: at 200% text the Edit assumption row stays inside the screen');
 }finally{await browser8.close();}
}
