/* Pure Markdown export for a cleared day: the verdict, the hour-by-hour prices with who set them, the fleet's
   charge and discharge hours and day total, the assumptions and named simplifications, and the share link. */
import {buildDayVerdict, assumptionLines, DAY_LIMITATION} from './render-day.js';

const at = h => String(h).padStart(2, '0') + ':00';
const r1 = n => Math.round(n * 10) / 10;
const hoursOf = flow => flow.map((v, h) => v > 0.01 ? at(h) : null).filter(Boolean).join(', ');

export function toMarkdown(result, p, link = 'https://energy.matthewgarner.me/intraday/', note = ''){
  const {raw, flat, sched} = result;
  const traded = p.fleetGW > 0 && result.dischargedGWh > 0.05;
  const lines = traded
    ? ['| Hour | Raw price (£/MWh) | Price with fleet (£/MWh) | Set by (with fleet) | Fleet (GW) |', '|---|---|---|---|---|']
    : ['| Hour | Price (£/MWh) | Set by |', '|---|---|---|'];
  for(let h = 0; h < 24; h++){
    const flow = sched.discharge[h] > 0.01 ? `discharge ${r1(sched.discharge[h])}` : sched.charge[h] > 0.01 ? `charge ${r1(sched.charge[h])}` : '';
    lines.push(traded
      ? `| ${at(h)} | ${Math.round(raw.prices[h])} | ${Math.round(flat.prices[h])} | ${flat.hours[h].marginal} | ${flow} |`
      : `| ${at(h)} | ${Math.round(raw.prices[h])} | ${raw.hours[h].marginal} |`);
  }
  const fleet = p.fleetGW <= 0 ? 'No storage fleet.'
    : !traded ? `The ${r1(p.fleetGW)} GW × ${r1(p.fleetH)} h fleet trades nothing on this day.`
    : `The ${r1(p.fleetGW)} GW × ${r1(p.fleetH)} h fleet charges ${r1(sched.charge.reduce((a, b) => a + b, 0))} GWh (${hoursOf(sched.charge)}) ` +
      `and discharges ${r1(result.dischargedGWh)} GWh (${hoursOf(sched.discharge)}). Margin on the day: £${Math.round(result.achievedMargin)}k ` +
      `on the prices its own trading makes, £${Math.round(result.plannedMargin)}k as planned on the raw shape.`;
  return `**Intraday** — ${buildDayVerdict(result, p)}\n\n` + (note ? `${note}\n\n` : '') + lines.join('\n') + `\n\n${fleet}\n\n` +
    `**Assumptions.** ${assumptionLines(p).join(' ')}\n\n` +
    `**Limits.** ${DAY_LIMITATION} The model uses flat bids. It has no unit commitment, no start-up costs, no network constraints and no strategic bidding. ` +
    `Imports are fixed at 3 GW at an assumed neighbour price, must-run is off and the solar bell is a shape, not weather.\n\n` +
    `[Open this model](${link})`;
}
