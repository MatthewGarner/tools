/* The what-if "previewing" line floats at the bottom of the viewport, so starting a preview moves nothing below the roadmap,
   shows the line wherever the person is looking, and never covers the target they just pressed. Returns [name, ok] pairs. */
const FILLER = Array.from({length: 8}, (_, i) => 'Core: Steady work ' + (i + 1)).join('\n');
/* the Next column's own filler pushes its bet below the fold on a wide board, where the page can then scroll it to the bottom edge */
const NEXT_FILLER = Array.from({length: 6}, (_, i) => 'Core: Planned work ' + (i + 1)).join('\n');
export const floatDoc = style => 'style: ' + style + '\nNOW\nCore: Foundation\nCore: Reminders engine [bet: reminders]\n' + FILLER +
  '\nNEXT\nCore: Nice UI [if reminders]\nCore: Fallback plan [unless reminders]\n' + NEXT_FILLER + '\nCore: Offline mode [bet: offline]\nLATER\nCore: Book clubs';
const box = (page, sel, i = 0) => page.evaluate(([s, n]) => {
  const el = document.querySelectorAll(s)[n]; if(!el) return null;
  const r = el.getBoundingClientRect(); return {l: r.left, t: r.top, r: r.right, b: r.bottom};
}, [sel, i]);
const hit = (a, b) => a && b && a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;

export async function whatIfFloatChecks(page, base, {style, reduced, label}){
  const out = [], ok = (name, v) => out.push([label + ': ' + name, !!v]);
  await page.goto(base + '/roadmap/#' + Buffer.from(floatDoc(style), 'utf8').toString('base64'), {waitUntil: 'networkidle'});
  await page.reload({waitUntil: 'networkidle'});
  await page.waitForFunction(() => document.querySelector('#preview svg rect[data-whatif]'));
  await page.waitForTimeout(300);
  /* the target nearest the middle of the viewport: the previewing line is centred, so a target at the left edge
     (the first one on a wide board) would never be under it and the no-cover check below would pass whatever the page did */
  const target = '#preview svg rect[data-whatif]';
  const pick = await page.evaluate(sel => {
    const mid = innerWidth / 2, rects = [...document.querySelectorAll(sel)];
    const gap = r => { const b = r.getBoundingClientRect(); return b.left > mid ? b.left - mid : b.right < mid ? mid - b.right : 0; };
    return rects.reduce((a, r, i) => a < 0 || gap(r) < gap(rects[a]) ? i : a, -1);
  }, target);
  await page.evaluate(() => { window.__chipAnims = 0; document.getElementById('whatifchip').addEventListener('animationstart', () => window.__chipAnims++); });
  /* put the target on the very bottom edge of the viewport, so the no-cover scroll has to act */
  await page.evaluate(([s, n]) => { const r = document.querySelectorAll(s)[n].getBoundingClientRect(); scrollBy(0, r.bottom - innerHeight + 2); }, [target, pick]);
  await page.waitForTimeout(300);
  const before = await page.evaluate(() => ({h: document.documentElement.scrollHeight,
    top: document.getElementById('conditionality').getBoundingClientRect().top + scrollY}));
  const tb = await box(page, target, pick);
  await page.mouse.click((tb.l + tb.r) / 2, Math.min((tb.t + tb.b) / 2, (await page.evaluate(() => innerHeight)) - 2));
  await page.waitForFunction(() => !document.getElementById('whatifchip').hidden);
  await page.waitForTimeout(900);
  const after = await page.evaluate(() => ({h: document.documentElement.scrollHeight, top: scrollY,
    cond: document.getElementById('conditionality').getBoundingClientRect().top + scrollY}));
  ok('starting a preview leaves the page height unchanged', after.h === before.h);
  ok('starting a preview leaves the content below the roadmap where it was', Math.abs(after.cond - before.top) < 1);
  const vp = await page.evaluate(() => ({w: innerWidth, h: innerHeight}));
  const chip = await box(page, '#whatifchip');
  ok('the previewing line is inside the viewport', chip && chip.t >= 0 && chip.b <= vp.h && chip.l >= 0 && chip.r <= vp.w);
  const t2 = await box(page, target, pick);
  if(!(t2 && chip && t2.l < chip.r && t2.r > chip.l)) throw new Error(label + ': the pressed target is not under the previewing line, so the no-cover check proves nothing');
  ok('the previewing line does not cover the target that was pressed', !hit(t2, chip));
  const n1 = await page.evaluate(() => window.__chipAnims);
  ok(reduced ? 'with reduced motion the line has no animation' : 'the line enters with exactly one animation',
    reduced ? n1 === 0 && (await page.evaluate(() => document.getElementById('whatifchip').getAnimations().length)) === 0 : n1 === 1);
  /* a group label toggles the world it names, so the second press goes to the 'unless' label; a bet's own target cycles on */
  const other = await page.evaluate(() => { const el = document.querySelector('#preview svg rect[data-whatif][data-zone$="|unless"]'); if(!el) return null;
    el.scrollIntoView({block: 'center'}); const r = el.getBoundingClientRect(); return {l: r.left, t: r.top, r: r.right, b: r.bottom}; });
  const t3 = other || t2;
  await page.mouse.click((t3.l + t3.r) / 2, (t3.t + t3.b) / 2);
  await page.waitForFunction(() => /does not pay off/.test(document.getElementById('whatifchip').textContent));
  await page.waitForTimeout(400);
  const n2 = await page.evaluate(() => window.__chipAnims);
  ok(reduced ? 'switching the world adds no animation' : 'switching the world does not animate the line again', n2 === n1);
  return out;
}
