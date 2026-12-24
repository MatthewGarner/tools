/* Edit-in-place browser checks: the shared module itself, belonging to no tool. Run by dev/pw/check-eip.mjs. */
import {devices} from 'playwright';
import {until} from '../_harness.mjs';
import {scope, BASE, browser, check} from './_shared.mjs';

/* Rule 3 mechanism: a kind may declare inputmode and it lands on the input.
   No tool opts in yet, so drive the shared module directly with a synthetic
   kind — this guards the plumbing until the first real opt-in. */
if(!scope.focused){
  // This synthetic shared-module probe is not a witness for a tool journey.
  scope.unscoped();
  const mctx = await browser.newContext({...devices['iPhone 13'], reducedMotion: 'reduce'});
  const p = await mctx.newPage();
  await p.goto(BASE.replace('/tree/', '/why/'), {waitUntil: 'networkidle'});
  const im = await p.evaluate(async () => {
    const {attachEditInPlace} = await import('/assets/edit-in-place.js');
    const host = document.createElement('div');
    host.innerHTML = '<span data-edit="n" data-line="0" data-raw="42">42</span>';
    document.body.appendChild(host);
    attachEditInPlace(host, {kinds: {n: {inputmode: 'decimal'}}, onCommit(){}});
    host.querySelector('[data-edit]').dispatchEvent(new MouseEvent('click', {bubbles: true}));
    const input = document.querySelector('.eip-input');
    return input ? input.inputMode : 'no-input';
  });
  check('phone: a kind\'s declared inputmode lands on the edit input (Rule 3)', im === 'decimal');
  await p.close();
  await mctx.close();
}
