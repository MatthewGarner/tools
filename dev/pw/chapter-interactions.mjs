/* Real touch edits, source persistence and export recovery in the Chapter shell. */
import {chromium} from 'playwright';
import {checkModelLink} from './model-link-check.mjs';
import {checkAssistantBrief} from './assistant-brief-check.mjs';
import assert from 'node:assert/strict';
import {waitChapterSource} from './chapter-state.mjs';
import {until} from './_harness.mjs';
import {whatIfFloatChecks} from './whatif-float.mjs';
import {whatIfStillChecks} from './whatif-still.mjs';
const browser=await chromium.launch();
const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
const page=await context.newPage();page.setDefaultTimeout(5000);
const base=process.env.BASE||'http://localhost:8087';
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const saved=expected=>waitChapterSource(page,expected);
async function source(src){
  if(await page.locator('.workspace').evaluate(e=>e.classList.contains('collapsed')))await page.locator('#railtab').tap();
  await page.locator('.cm-content').fill(src);
  await saved(src);
  await page.locator('#railtab').tap();
}
const card=()=>page.locator('[data-item-title="Resume your reading"]');
async function settledTap(target,position){
  // A repaint (two at load, more under load) can replace an SVG target mid-action: aim again at the new node.
  for(let attempt=0;;attempt++){
    try{
      await target.scrollIntoViewIfNeeded();
      // Native touch scroll settles before a person taps; the shared popover closes on scroll.
      await page.waitForTimeout(300);
      await target.tap(position?{position}:{});
      return;
    }catch(e){ if(attempt>=2||!/not attached/i.test(e.message))throw e; }
  }
}
async function note(value, target=card()){
  const title=await target.getAttribute('data-item-title');
  await settledTap(target,{x:12,y:12});
  await page.getByRole('menuitem',{name:'Edit note…',exact:true}).tap();
  await page.getByRole('textbox',{name:'Edit note',exact:true}).fill(value);
  await page.getByRole('textbox',{name:'Edit note',exact:true}).press('Enter');
  await page.waitForFunction(({title,value})=>[...document.querySelectorAll('[data-item-title]')].some(el=>el.dataset.itemTitle===title&&el.dataset.noteRaw===value),{title,value});
  assert.ok(!(await page.locator('[aria-live]').allTextContents()).join(' ').includes('That option can’t be edited here.'), 'successful Roadmap edit must not announce an unsupported edit');
}
try{
  await page.goto(base+'/roadmap/');
  await checkModelLink(page);
  await page.locator('#preview svg').first().waitFor();
  await page.locator('#railtab').tap();
  const visibleReturn = await page.getByRole('button',{name:'Read roadmap', exact:true}).evaluate(b => {
    const r = b.getBoundingClientRect();
    return Number.parseFloat(getComputedStyle(b).fontSize) >= 14 && r.width >= 44 && r.height >= 44 && r.top >= 0 && r.bottom <= innerHeight;
  });
  assert.ok(visibleReturn, 'Read roadmap has visible text and a reachable touch target');
  await page.waitForFunction(() => {
    const el = document.activeElement;
    if(!el.matches('.cm-content')) return false;
    const r = getSelection().getRangeAt(0).getBoundingClientRect();
    return r.height > 0 && r.top >= 0 && r.bottom <= innerHeight;
  });
  await page.locator('.cm-content').fill('title: Immediate copy\nNOW\nKeep this revision');
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {configurable:true, value:{writeText:async text => {window.markdownCopy=text;}}});
    document.querySelector('#copymd').click();
  });
  await page.waitForFunction(() => window.markdownCopy);
  const copied = await page.evaluate(async () => {
    const {decodeHash} = await import('/assets/series.js');
    return {text: window.markdownCopy, state: await decodeHash(window.markdownCopy.match(/#(z:[\w-]+)/)?.[1] || '')};
  });
  assert.match(copied.text, /Keep this revision/);
  assert.equal(copied.state.t, 'title: Immediate copy\nNOW\nKeep this revision');
  await page.evaluate(() => {delete navigator.clipboard;});
  await page.locator('#railtab').tap();
  await page.getByRole('button',{name:'Edit source',exact:true}).waitFor();
  assert.equal(await page.locator('#preview svg').first().evaluate(el=>el.getBoundingClientRect().top < innerHeight),true);

  await checkAssistantBrief(page, {tap: true});
  await page.locator('[data-shell-file] summary').tap();
  await page.locator('[data-shell-file] [data-act=examples]').tap();
  const menu = await page.locator('[data-shell-file] .tool-menu').boundingBox();
  assert.ok(menu.y >= 0 && menu.x >= 0 && menu.x + menu.width <= 390, 'File menu with Examples open sits inside the phone viewport');
  await page.getByRole('button', {name:'Reading app roadmap',exact:true}).tap();
  assert.equal(await page.locator('[data-shell-file]').getAttribute('open'), null, 'choosing an example closes the File menu');
  await page.waitForFunction(()=>document.querySelector('#fontstatus').hidden);
  for(const style of ['focus','board','grid','register']){
    const src=`title: Touch review\nstyle: ${style}\nfont: Chapter\naccent: #254C3D\nNOW\nCore: Resume your reading [doing] -- Original commentary\nNEXT\nPlatform: Offline downloads\nLATER\nCore: Book clubs`;
    await source(src);
    if(style==='focus'){
      // Two deliberate controls are two undo steps even inside CM's typing group delay.
      await page.locator('#appearance summary').tap();
      await page.locator('[data-typeface=display-font]').fill('DM Sans');await page.locator('[data-typeface=display-font]').press('Enter');
      await page.locator('#palette-accent').evaluate(el=>{el.value='#663b59';el.dispatchEvent(new Event('change',{bubbles:true}));});
      await page.locator('#appearance summary').tap();
      const changed=src.replace('font: Chapter','font: DM Sans').replace('#254C3D','#663b59');
      await saved(changed);
      await page.getByRole('button',{name:'Undo',exact:true}).tap();
      await saved(src.replace('font: Chapter','font: DM Sans'));
      await page.getByRole('button',{name:'Undo',exact:true}).tap();await saved(src);
      console.log('independent typography and accent undo');
      // Independent local families affect the actual title, labels and dateline.
      await page.locator('#appearance summary').tap();
      const roles=[['display','Georgia'],['body','Verdana'],['number','Courier New']];
      let styled=src;
      for(const [key,name] of roles){
        const field=page.locator('[data-typeface='+key+'-font]');
        await field.fill(name);await field.press('Enter');
        styled='// volvelle.'+key+'-font: '+name+'\n'+styled;
        await saved(styled);
      }
      await page.waitForFunction(names=>{
        const faces=Array.from(document.querySelectorAll('#preview svg text'),text=>getComputedStyle(text).fontFamily);
        return names.every(name=>faces.some(f=>f.includes(name)));
      },roles.map(([,name])=>name));
      await page.locator('.pal-reset').tap();await saved(src);
      await page.locator('#appearance summary').tap();
      await page.getByRole('button',{name:'Undo',exact:true}).tap();await saved(styled);
      await page.locator('#appearance summary').tap();
      await page.locator('.pal-reset').tap();await saved(src);
      await page.locator('#appearance summary').tap();
      console.log('custom display, body and number faces reset in one undoable edit');
      /* the palette half of Appearance (2026-12-11): eight swatches a thumb can hit, a swatch clears custom colours,
         Back to palette, and the line that says when the guard moved a custom colour */
      const text=()=>page.evaluate(()=>[...document.querySelectorAll('.cm-line')].map(l=>l.textContent).join('\n'));
      await page.locator('#appearance summary').tap();
      const radios=page.locator('#palettemenu [role=radiogroup] input[type=radio]');
      await until(async()=>await radios.count()===8,{timeout:4000});
      const faces=await page.locator('#palettemenu .pal-face').evaluateAll(els=>els.map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.height),Math.round(r.left),Math.round(r.right)];}));
      assert.ok(faces.length===8&&faces.every(([h,l,r])=>h>=44&&l>=0&&r<=390),'every palette swatch is 44px tall and inside the phone: '+JSON.stringify(faces));
      assert.ok(await page.locator('#palettemenu .pal-back').isVisible(),'a custom accent offers Back to palette');
      assert.equal(await radios.evaluateAll(r=>r.filter(x=>x.checked).length),0,'no swatch reads as chosen while a custom accent is in force');
      await page.locator('#palettemenu .pal-face',{hasText:'Ember'}).tap();
      await until(async()=>{const t=await text();return /^palette: ember$/m.test(t)&&!/^accent:/m.test(t);},{timeout:4000});
      await until(async()=>await page.locator('#palettemenu input[value=ember]').isChecked(),{timeout:4000,message:'Ember reads as chosen'});
      await until(async()=>!(await page.locator('#palettemenu .pal-back').isVisible()),{timeout:4000,message:'Back to palette hides with no custom colour'});
      await page.locator('#palette-ink').evaluate(el=>{el.value='#eeeeee';el.dispatchEvent(new Event('change',{bubbles:true}));});
      await until(async()=>/^ink: #eeeeee$/m.test(await text()),{timeout:4000});
      await until(async()=>/Ink darkened to stay readable/.test(await page.locator('#palettemenu .pal-note').textContent()),{timeout:4000});
      await page.locator('#palettemenu .pal-back').tap();
      await until(async()=>{const t=await text();return !/^ink:/m.test(t)&&/^palette: ember$/m.test(t);},{timeout:4000});
      await until(async()=>await page.locator('#palettemenu .pal-note').textContent()==='',{timeout:4000,message:'the guard note clears with the custom ink'});
      await page.locator('#appearance summary').tap();
      for(let i=0;i<3;i++)await page.getByRole('button',{name:'Undo',exact:true}).tap();
      await saved(src);
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));   // the batched repaint lands
      console.log('palette swatches, custom ink, guard note, Back to palette, each one undo step');
      if(process.env.CHAPTER_UNDO_ONLY)break;
      await note('Available without a connection.',page.locator('[data-item-title="Offline downloads"]'));
      await saved(src.replace('Platform: Offline downloads','Platform: Offline downloads -- Available without a connection.'));
      await page.getByRole('button',{name:'Undo',exact:true}).tap();await saved(src);
      console.log('Spotlight supporting item commentary edit and undo');
    }
    await note('Pick up on any device.');await saved(src.replace('Original commentary','Pick up on any device.'));
    await page.getByRole('button',{name:'Undo',exact:true}).tap();await saved(src);
    await note('Ready for the deck.');const revised=src.replace('Original commentary','Ready for the deck.');await saved(revised);
    // The folded link is readable without an editor. Check the entire URL
    // revision and painted note, then add directly on the cold reading view.
    await page.reload();
    assert.equal(await page.evaluate(async () => (await (await import('/assets/series.js')).readHashState()).t), revised);
    await page.waitForFunction(()=>document.querySelector('[data-item-title="Resume your reading"]')?.dataset.noteRaw==='Ready for the deck.');
    assert.equal(await page.locator('.cm-editor').count(), 0, 'the folded view still has no editor');
    const add=page.getByRole('button',{name:'Add item to Now',exact:true});
    // Reload may expose restored item text before the responsive paint installs
    // its Add target, and that paint can replace the button between waitFor and the
    // measurement. Poll until the button has a box, then assert its height.
    await add.waitFor({state:'visible'});
    const addBox=await until(()=>add.boundingBox(),{timeout:5000});
    assert.ok(addBox&&addBox.height>=44,'Add item to Now is a tap target of at least 44px');
    await settledTap(add);await page.getByRole('textbox',{name:'Edit additem',exact:true}).fill('New initiative');await page.getByRole('textbox',{name:'Edit additem',exact:true}).press('Enter');
    await saved(revised.replace('\nNEXT','\nNew initiative\nNEXT'));
    await page.getByRole('button',{name:'Undo',exact:true}).tap();await saved(revised);
    console.log(style+' touch edit, undo, reload and add');
  }
  if(!process.env.CHAPTER_UNDO_ONLY){
    /* Spotlight on a phone: a group's label is a what-if target for a finger, and a grouped row still opens its card menu */
    await source('title: Touch groups\nstyle: focus\nNOW\nCore: Foundation\nCore: Reminders engine [bet: reminders]\nNEXT\nCore: Nice UI [if reminders]\nCore: Fallback plan [unless reminders]');
    const label=page.locator('#preview svg rect[data-whatif][data-zone]').first();
    assert.equal(await label.getAttribute('role'),'button','the group label is a button on a touch device too');
    await settledTap(label);
    await page.waitForFunction(()=>document.querySelector('#preview svg [data-zone-rule="live"]'));
    assert.ok(!(await page.locator('#whatifchip').isHidden()),'tapping the label previews the world');
    const rules=()=>page.evaluate(()=>[...document.querySelectorAll('#preview svg [data-zone-rule]')].map(r=>r.dataset.zone+'='+r.dataset.zoneRule).join());
    assert.equal(await rules(),'reminders|if=live,reminders|unless=dropped','the if label shows the pays-off world first');
    await settledTap(page.locator('#preview svg rect[data-whatif][data-zone]').nth(1));
    await page.waitForFunction(()=>document.querySelector('#preview svg [data-zone="reminders|unless"][data-zone-rule="live"]'));
    assert.equal(await rules(),'reminders|if=dropped,reminders|unless=live','the unless label shows the does-not-pay-off world first');
    await settledTap(page.locator('#preview svg rect[data-whatif][data-zone]').nth(1));
    await page.waitForFunction(()=>[...document.querySelectorAll('#preview svg [data-zone-rule]')].every(r=>r.dataset.zoneRule==='open'));
    assert.equal(await rules(),'reminders|if=open,reminders|unless=open','tapping it again returns to open');
    await settledTap(page.locator('[data-item-title="Nice UI"]'),{x:12,y:12});
    await page.getByRole('menuitem',{name:'Edit note…',exact:true}).waitFor();
    await page.keyboard.press('Escape');
    console.log('spotlight group label tap flips the world; a grouped row still opens its card menu');
  }
  if(!process.env.CHAPTER_UNDO_ONLY){
    const fp=await context.newPage();fp.setDefaultTimeout(5000);
    for(const [name,ok] of await whatIfFloatChecks(fp,base,{style:'focus',reduced:true,label:'phone Spotlight what-if line'}))assert.ok(ok,name);
    await fp.close();
    console.log('the previewing line floats, stays in view and clears the pressed target');
    for(const [name,ok] of await whatIfStillChecks(browser,base))assert.ok(ok,name);
    console.log('a what-if preview moves no row in Horizons, Time grid or Register');
  }
  if(!process.env.CHAPTER_UNDO_ONLY)await source('title: Export recovery\nheadline: '+('Very long framing '.repeat(1000))+'\nNOW\nKeep this item -- Keep this commentary');
  if(!process.env.CHAPTER_UNDO_ONLY){
  await page.locator('#exportdeck').tap();
  // Slide delivery is fetched on demand. Assert the completed dialog, not
  // the gap between the touch event and the module arriving.
  await page.locator('#slidepreviewdialog[open]').waitFor();
  assert.ok(await page.locator('#slideerror').isVisible());
  assert.match(await page.locator('#slideerror').textContent(),/Shorten the headline/);
  assert.equal(await page.locator('#slidedownload').isVisible(),false);
  console.log('oversized framing has an actionable export error');
  }
  assert.deepEqual(errors,[]);
}finally{ await browser.close(); }
