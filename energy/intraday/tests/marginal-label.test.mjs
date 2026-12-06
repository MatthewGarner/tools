/* The marginal plant's badge ("MARGINAL · sets the price", or the plant's name on a phone) must stay clear of the dotted
   demand line, the demand and clearing-price labels and the chart card's edge, at every hour of every preset, at desktop and
   phone widths. The boxes are re-derived from the SVG renderStack drew. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderStack, MERIT_PALETTE} from '../../merit-order/diagram.js';
import {runDay, hourStack, DAY_DEFAULTS, PRESETS} from '../day.js';

const C = {bg: '#fff', card: '#fff', border: '#ccc', ink: '#111', muted: '#777', accent: '#c05621', err: '#b00'};
const measure = t => String(t).length * 6.6;
const attr = (tag, a) => { const r = tag.match(new RegExp('\\s' + a + '="([^"]*)"')) || tag.match(new RegExp("\\s" + a + "='([^']*)'")); return r ? r[1] : null; };
const hit = (a, b, pad) => a.x0 < b.x1 + pad && b.x0 < a.x1 + pad && a.y0 < b.y1 + pad && b.y0 < a.y1 + pad;
const boxOf = t => {
  const size = +attr(t, 'font-size'), s = t.replace(/<[^>]+>/g, ''), w = measure(s), x = +attr(t, 'x'), an = attr(t, 'text-anchor');
  const x0 = an === 'middle' ? x - w / 2 : an === 'end' ? x - w : x;
  return {s, x0, x1: x0 + w, y0: +attr(t, 'y') - size * 0.8, y1: +attr(t, 'y') + size * 0.2};
};

const DAYS = [['default', DAY_DEFAULTS], ...Object.entries(PRESETS).map(([k, v]) => [k, {...DAY_DEFAULTS, ...v.mutate}])];
for(const [name, p] of DAYS) for(const width of [1200, 900, 720, 390, 358]){
  test('marginal badge clear of the demand line: ' + name + ' @ ' + width, () => {
    const result = runDay(p);
    const x0 = width < 520 ? 44 : 116, x1 = width - 32;
    for(let hour = 0; hour < 24; hour++){
      const net = result.flat.hours[hour].demand;
      const svg = renderStack({generators: hourStack(p, hour), demand: net}, {width, colors: C, palette: MERIT_PALETTE.light, measure},
        {labelCollide: 'drop', legendStorageNote: false});
      const dl = svg.match(/<line class='demand-line'[^>]*>/)[0];
      const dx = +attr(dl, 'x1');
      const group = (svg.match(/<g data-plant=[^>]*>[\s\S]*?<\/g>/g) || []).filter(g => /<text /.test(g));
      assert.equal(group.length, 1, name + ' h' + hour + ': one badge');
      const badge = boxOf(group[0].match(/<text [^>]*>[^<]*<\/text>/)[0]);
      const where = name + ' h' + hour + ' "' + badge.s + '" ' + badge.x0.toFixed(0) + '..' + badge.x1.toFixed(0) + ' demand line ' + dx.toFixed(0);
      assert.ok(badge.x1 < dx - 3 || badge.x0 > dx + 3, 'clear of the demand line: ' + where);
      assert.ok(badge.x0 >= x0 - 12 && badge.x1 <= x1 + 12, 'inside the chart card: ' + where);
      for(const t of svg.match(/<text [^>]*>[^<]*<\/text>/g)){
        const o = boxOf(t);
        if(o.s === badge.s) continue;
        if(/^(demand |net demand |clears at|paying|no price|last offer|\d+(\.\d+)?\/MWh|£[\d.]+\/MWh)/.test(o.s) || /^£?-?[\d.]+\/MWh/.test(o.s))
          assert.ok(!hit(badge, o, 1), 'badge meets "' + o.s + '": ' + where);
      }
    }
  });
}
