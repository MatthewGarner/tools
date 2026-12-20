import {contrast} from './export-checks.mjs';
import {encodeHash} from '../../assets/series.js';

// Two equal names, one of them also the lane. Selecting by visible words or
// keeping the first match after an edit would replace the wrong source text.
export async function sourceRoundTrip(browser, base, tool, check){
  const roadmap = tool === 'roadmap';
  const page = await browser.newPage(roadmap
    ? {viewport:{width:390,height:800}, hasTouch:true, isMobile:true, colorScheme:'dark'}
    : {viewport:{width:1280,height:800}});
  const original = roadmap
    ? 'style: board\nNOW\nCore: Core\n// Keep this\nCore: Core [doing] -- Core\nNEXT\nCore: Later work'
    : 'title: Contract\nDecide\n  Core: 10\n// Keep this\n  Core: 20';
  const revised = original.replace(roadmap ? 'Core [doing]' : 'Core: 20', roadmap ? 'Launch [doing]' : 'Launch: 20');
  const menu = line => '#preview [data-menu][data-line="' + line + '"]';
  const source = page.locator('.cm-content');
  const editorText = () => source.evaluate(async el => {
    const {EditorView} = await import('/assets/vendor/codemirror.js');
    return EditorView.findFromDOM(el).state.doc.toString();
  });
  const lineVisible = () => source.evaluate(async el => {
    const {EditorView} = await import('/assets/vendor/codemirror.js');
    const view = EditorView.findFromDOM(el);
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const line = view.coordsAtPos(view.state.selection.main.from);
    const bar = document.querySelector('.source-location').getBoundingClientRect();
    return line && line.top >= bar.bottom && line.bottom <= innerHeight;
  });
  try{
    await page.goto(new URL('/'+tool+'/#'+await encodeHash({t:original,e:0}),base).href);
    const target = page.locator(menu(4));
    await target.waitFor();
    await target.focus();
    await page.keyboard.press('Enter');
    const jump = page.getByRole('menuitem',{name:'Show in source'});
    if(roadmap) await jump.tap();
    else await jump.press('Enter');
    await page.waitForSelector('.cm-content:focus');
    check(tool+': the second matching label is selected in the existing editor', await source.evaluate(async el=>{
      const {EditorView} = await import('/assets/vendor/codemirror.js');
      const {doc, selection:{main}} = EditorView.findFromDOM(el).state;
      return doc.lineAt(main.from).number === 5 && doc.sliceString(main.from, main.to) === 'Core';
    }));
    check(tool+': the source header leaves the selected line visible', await lineVisible());
    await page.waitForSelector('.cm-selectionBackground');
    const [ink, selection] = await source.evaluate(el => {
      const ctx = document.createElement('canvas').getContext('2d');
      const rgb = colour => {
        ctx.fillStyle = colour; ctx.fillRect(0, 0, 1, 1);
        return [...ctx.getImageData(0, 0, 1, 1).data];
      };
      const ink = rgb(getComputedStyle(el).color);
      rgb(getComputedStyle(el.closest('.cm-editor')).backgroundColor);
      return [ink, rgb(getComputedStyle(document.querySelector('.cm-selectionBackground')).backgroundColor)];
    });
    check(tool+': selected words remain legible in the editor', contrast(ink, selection) >= 4.5);
    await page.keyboard.insertText('Launch');
    if(roadmap) await page.getByRole('button',{name:'Show in roadmap'}).tap();
    else await page.keyboard.press('Alt+Enter');
    await page.waitForSelector(menu(4)+'[aria-label*="Launch"]:focus');
    check(tool+': returning to the selected item preserves every other character', await editorText() === revised);
    await page.keyboard.press('ControlOrMeta+z');
    await page.waitForSelector(menu(4)+'[aria-label*="Core"]');
    check(tool+': one undo restores the complete source', await editorText() === original);
    await source.locator('.cm-line').nth(2).click();
    await page.waitForSelector('#preview .source-mark');
    check(tool+': moving the caret marks the other item without changing focus', await page.evaluate(selector=>
      document.activeElement.matches('.cm-content') && !!document.querySelector(selector)?.closest('.source-mark'),menu(2)));
    await page.keyboard.press('ArrowDown');
    check(tool+': a comment clears the location', await page.locator('#preview .source-mark').count() === 0);
    if(roadmap){
      check('roadmap: Next is outside the phone window', await page.locator(menu(6)).count() === 0);
      await source.locator('.cm-line').nth(6).tap();
      await page.getByRole('button',{name:'Show in roadmap'}).tap();
      await page.waitForSelector(menu(6)+':focus');
      check('roadmap: reveal the hidden horizon without rewriting the plan', await editorText() === original);
      // A long plan has its own scroller. CodeMirror revealing a line there
      // may leave it behind the sticky toolbar in the outer page.
      const long = 'style: focus\nNOW\n' + 'Lane: An earlier title\n'.repeat(18) + 'NEXT\nLane: Deep title\n' + '// Note\n'.repeat(12);
      await page.goto(new URL('/roadmap/?long#'+await encodeHash({t:long,e:1}),base).href);
      const deep = page.locator(menu(21));
      await deep.locator('rect[data-hit]').first().tap();
      await jump.tap();
      await page.waitForSelector('.cm-content:focus');
      check('roadmap: nested scrolling keeps a deep line visible', await lineVisible());
    } else {
      // A long tree can put the entire virtualised editor above the viewport.
      const long = ['title: Contract','Options', ...Array.from({length:110}, (_,i) => '  Choice '+i+': '+i)].join('\n');
      await page.goto(new URL('/tree/?long#'+await encodeHash({t:long,e:1}),base).href);
      const deep = page.locator(menu(63));
      await page.evaluate(() => document.fonts.ready);
      await page.locator('.cm-content .cm-line').nth(3).click();
      await page.keyboard.press('Alt+Enter');
      await page.waitForSelector(menu(3)+':focus');
      check('tree: the focused control is visible in a wide register', await page.evaluate(()=>{
        const menu = document.activeElement.getBoundingClientRect();
        const pane = document.querySelector('#preview').getBoundingClientRect();
        return menu.left >= pane.left && menu.right <= pane.right;
      }));
      await deep.focus();
      await page.keyboard.press('Enter');
      await jump.press('Enter');
      await page.waitForSelector('.cm-content:focus');
      check('tree: a deep register row reveals its source', await lineVisible());
      for(let n=0;n<25;n++) await page.keyboard.press('ArrowUp');
      check('tree: the sticky header leaves the moving caret visible', await lineVisible());
    }
  } finally { await page.close(); }
}
