/* Intraday's portable artefact is deliberately composite: a full day is only
   useful with the selected-hour stack that explains it. Prove the three export
   actions use that one snapshot, in both real themes, including the browser's
   native SVG→canvas→PNG decode path rather than a string-only imitation. */
import {chromium} from 'playwright';
import {trackErrors, report, tally} from './_harness.mjs';

const BASE = process.env.BASE || 'http://localhost:8087';
const browser = await chromium.launch();
const results = [];
const check = (name, ok) => results.push((ok ? 'PASS ' : 'FAIL ') + name);

async function downloadBytes(page, selector){
  const disclosure = page.locator('details.action-disclosure');
  if(!(await disclosure.evaluate(el => el.open))) await disclosure.locator('summary').click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator(selector).click(),
  ]);
  const stream = await download.createReadStream();
  if(!stream) throw new Error(`download ${selector} has no readable stream`);
  const chunks = [];
  for await(const chunk of stream) chunks.push(chunk);
  return {name: download.suggestedFilename(), bytes: Buffer.concat(chunks)};
}

async function nativePngDetails(page, bytes){
  return page.evaluate(async base64 => {
    const data = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([data], {type: 'image/png'}));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d', {willReadFrequently: true});
    ctx.drawImage(bitmap, 0, 0);
    const pixels = ctx.getImageData(0, 0, bitmap.width, bitmap.height).data;
    const inkIn = (from, to) => {
      let count = 0;
      for(let y = Math.floor(bitmap.height * from); y < Math.floor(bitmap.height * to); y += 16)
        for(let x = 0; x < bitmap.width; x += 16){
          const i = (y * bitmap.width + x) * 4, r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
          if(Math.min(r, g, b) < 205 || Math.max(r, g, b) - Math.min(r, g, b) > 40) count++;
        }
      return count;
    };
    return {width: bitmap.width, height: bitmap.height, priceInk: inkIn(.10, .51), stackInk: inkIn(.55, .96)};
  }, bytes.toString('base64'));
}

for(const theme of ['light', 'dark']){
  const page = await browser.newPage({colorScheme: theme, reducedMotion: 'reduce'});
  const errors = trackErrors(page);
  try{
    await page.goto(BASE + '/energy/intraday/', {waitUntil: 'networkidle'});
    await page.locator('#fleetGW').fill('6');
    await page.locator('#fleetGW').dispatchEvent('input');
    await page.locator('#scrub').fill('18');
    await page.locator('#scrub').dispatchEvent('input');
    await page.waitForFunction(() => document.querySelector("[data-cursor='18']"));

    check(`intraday export(${theme}): Copy PNG names the day and stack handoff`,
      await page.locator('#copypng').textContent() === 'Copy PNG of the day and stack');
    check(`intraday export(${theme}): Copy PNG explains the composite`,
      await page.locator('#copypng').getAttribute('aria-label') === 'Copy PNG of the day and stack');

    const svgDownload = await downloadBytes(page, '#dlsvg');
    const svg = svgDownload.bytes.toString('utf8');
    const root = svg.match(/^<svg[^>]*\bwidth="(\d+)"\s+height="(\d+)"[^>]*data-tool="intraday-day-stack"/);
    const header = svg.match(/SELECTED HOUR · (\d\d):00/);
    const cursor = svg.match(/data-cursor='(\d+)'/);
    const verdict = (svg.match(/^<svg[^>]*aria-label="[^"]*?illustrative\. ([^"]+)"/) || [])[1];   // the result sentence, as the export's label states it, must also be drawn
    check(`intraday export(${theme}): SVG download has the composite filename`, svgDownload.name === 'intraday-day-stack.svg');
    check(`intraday export(${theme}): SVG carries the full day, selected stack and verdict`,
      !!root && svg.includes('INTRADAY PRICE') && svg.includes("class='stack'") && !svg.includes('>RESULT<') && !!verdict && svg.slice(svg.indexOf('>')).includes('>' + verdict.slice(0, 40)));
    check(`intraday export(${theme}): SVG snapshot does not mix the selected hour`,
      !!header && !!cursor && Number(header[1]) === Number(cursor[1]));

    const pngDownload = await downloadBytes(page, '#dlpng');
    const png = pngDownload.bytes;
    const pngDetails = await nativePngDetails(page, png);
    check(`intraday export(${theme}): PNG download has the composite filename`, pngDownload.name === 'intraday-day-stack.png');
    check(`intraday export(${theme}): PNG has a native image signature`,
      png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])));
    check(`intraday export(${theme}): PNG decodes at the shared 2× export size`,
      !!root && pngDetails.width === Number(root[1]) * 2 && pngDetails.height === Number(root[2]) * 2);
    check(`intraday export(${theme}): PNG paints both the day and selected stack panels`,
      pngDetails.priceInk > 40 && pngDetails.stackInk > 40);

    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.locator('#copypng').click();
    await page.waitForFunction(() => document.getElementById('copypng').textContent.startsWith('Copied'), null, {timeout: 6000});
    check(`intraday export(${theme}): Copy PNG completes after native rasterisation`, true);

    await page.locator('#play').click();
    await page.waitForFunction(() => document.querySelector("[data-cursor='1']"), null, {timeout: 3000});
    const raced = (await downloadBytes(page, '#dlsvg')).bytes.toString('utf8');
    const racedHour = raced.match(/SELECTED HOUR · (\d\d):00/)?.[1];
    const racedCursor = raced.match(/data-cursor='(\d+)'/)?.[1];
    check(`intraday export(${theme}): playback-adjacent export remains one hour snapshot`,
      racedHour !== undefined && racedCursor !== undefined && Number(racedHour) === Number(racedCursor));
    check(`intraday export(${theme}): no console errors`, errors.length === 0);
  }catch(error){
    check(`intraday export(${theme}): complete flow reports instead of crashing (${error.message})`, false);
  }finally{
    await page.close();
  }
}


/* Audit 2026-12 wiring: the preset note, the no-fleet outcome line, the Markdown export and the export date label. */
{
  const page = await browser.newPage({colorScheme: 'light', reducedMotion: 'reduce'});
  const errors = trackErrors(page);
  try{
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto(BASE + '/energy/intraday/', {waitUntil: 'networkidle'});
    const outcome = () => page.locator('.energy-outcome').textContent();
    check('intraday outcome: with no fleet only the raw spread is quoted', /^Illustrative day · raw spread £\d+\/MWh$/.test(await outcome()));
    const NOTE = "Gas spike changes nothing on this day: gas sets no hour's price.";
    for(const [w, h] of [[1280, 900], [390, 844]]){
      await page.setViewportSize({width: w, height: h});
      await page.goto(BASE + '/energy/intraday/', {waitUntil: 'networkidle'});
      const note = page.locator('#presetnote');
      const empty = await note.boundingBox();
      check(`intraday preset note @${w}: empty and takes no height before any preset`, !empty || empty.height === 0);
      await page.locator('#presets [data-preset="gasSpike"]').click();
      await page.waitForFunction(() => /changes nothing/.test(document.getElementById('presetnote')?.textContent || ''));
      const box = await note.boundingBox();
      check(`intraday preset note @${w}: Gas spike on a day gas does not set shows the sentence, visibly`,
        (await note.textContent()) === NOTE && await note.isVisible() && box && box.width > 0 && box.height > 0);
      check(`intraday preset note @${w}: it is a polite live region`, (await note.getAttribute('aria-live')) === 'polite');
      check(`intraday preset note @${w}: it does not wrap past the viewport`, box && box.x >= 0 && box.x + box.width <= w + 1);
      check(`intraday preset note @${w}: the sticky outcome line does not repeat it`, !/changes nothing/.test(await outcome()));
      await page.locator('#presets [data-preset="winter"]').click();
      await page.waitForFunction(() => !/changes nothing/.test(document.getElementById('presetnote').textContent));
      const gone = await note.boundingBox();
      check(`intraday preset note @${w}: Winter weekday clears it and it takes no height`, !(await note.isVisible()) || !gone || gone.height === 0);
      /* Presets always start from the defaults (app.js), so Gas spike after Winter weekday is the same day as a fresh Gas spike: the note returns. */
      await page.locator('#presets [data-preset="gasSpike"]').click();
      await page.waitForFunction(() => /changes nothing/.test(document.getElementById('presetnote').textContent));
      check(`intraday preset note @${w}: Gas spike after Winter weekday is the same day as a fresh Gas spike, so the note returns`, await note.isVisible());
      const contrast = await page.evaluate(() => {
        const el = document.getElementById('presetnote'), cs = getComputedStyle(el);
        const lum = c => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
        let bg = el; while(bg && /rgba\(.*, 0\)|transparent/.test(getComputedStyle(bg).backgroundColor)) bg = bg.parentElement;
        const L1 = lum(cs.color), L2 = lum(getComputedStyle(bg || document.body).backgroundColor);
        return (Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05);
      });
      check(`intraday preset note @${w}: ink on its ground is at least 4.5:1 (${contrast.toFixed(1)})`, contrast >= 4.5);
    }
    await page.setViewportSize({width: 1280, height: 900});
    await page.goto(BASE + '/energy/intraday/', {waitUntil: 'networkidle'});
    await page.locator('#presets [data-preset="gasSpike"]').click();
    await page.locator('#gas').fill('120'); await page.locator('#gas').dispatchEvent('input');
    await page.waitForFunction(() => document.getElementById('presetnote').textContent === '');
    check('intraday preset note: the next edit clears it', (await page.locator('#presetnote').textContent()) === '');
    await page.locator('#presets [data-preset="bigFleet"]').click();
    await page.waitForFunction(() => /with fleet/.test(document.querySelector('.energy-outcome').textContent));
    check('intraday outcome: with a fleet both spreads are quoted', /raw spread £\d+ → with fleet £\d+\/MWh/.test(await outcome()));
    await page.locator('details.action-disclosure > summary').click();
    await page.locator('#copydoc').click();
    await page.waitForFunction(() => /Copied/.test(document.getElementById('copydoc').textContent), null, {timeout: 6000});
    const md = await page.evaluate(() => navigator.clipboard.readText());
    check('intraday markdown: Copy as Markdown puts the day on the clipboard (verdict, 24-hour table, fleet total, link)',
      md.startsWith('**Intraday**: ') && (md.match(/^\| \d\d:00 \|/gm) || []).length === 24 && /discharges [\d.]+ GWh/.test(md) && /\[Open this model\]\(https:\/\/energy\.matthewgarner\.me\/intraday\/#/.test(md));
    const svg = (await downloadBytes(page, '#dlsvg')).bytes.toString('utf8');
    check('intraday export: the date is labelled as the export date and the day is named, not dated',
      /Exported \d+ \w{3} \d{4}/.test(svg) && !/Illustrative day · \d/.test(svg) && />Summer weekday · /.test(svg));
    check('intraday export: the title is the page title', svg.includes('>A day through the stack<') && !svg.includes('A battery’s trading day'));
    check('intraday markdown: no console errors', errors.length === 0);
  }catch(error){
    check(`intraday audit wiring: reports instead of crashing (${error.message})`, false);
  }finally{ await page.close(); }
}

console.log(results.join('\n'));
await browser.close();
report('intraday-export', {...tally(results), min: 38});
