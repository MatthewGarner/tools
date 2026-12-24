/* The living register table (HTML string): ranked by average exposure, an inline
   P10–P90 band bar, staleness class + text marker, status pill, tag/cluster chips,
   the portfolio line with its independence caveat, and a stale-count nag. */
import {esc} from '../assets/svg.js';
import {fmt} from '../assets/series.js';
import {ranked, staleness, staleCount, isRisk, isScoreable, isOpportunity, modeOf} from './register.js';

const heading = (doc, kind) => '<div class="reghead" role="heading" aria-level="2" tabindex="-1">' + kind +
  (doc.title ? ' for <span class="regsubject">' + esc(doc.title) + '</span>' : '') + '</div>';

export function renderRegister(doc, exp, now = new Date(), {interactive = true} = {}){
  if(modeOf(doc) === 'success') return renderSuccessRegister(doc, now, interactive);
  const risks = (doc.entries || []).filter(isRisk);   // the register is risks only; board items live on the board
  const rows = ranked(risks, exp);
  const u = doc.unit ? ' ' + esc(doc.unit) : '';
  const port = exp.portfolio || {mean: 0, p10: 0, p90: 0};
  const stale = staleCount(risks, now);
  const maxP90 = Math.max(1, ...rows.filter(isScoreable).map(e => (exp.get(e.id) || {}).p90 || 0));
  const lead = rows.find(isScoreable);
  const leadExposure = lead ? (exp.get(lead.id) || {}).mean : null;
  /* a currency symbol goes in front of the number: unit "£k" makes £46.7k */
  const [, sign = '', rest = ''] = /^([£$€¥]?)(.*)$/s.exec(doc.unit || '');
  const money = (...v) => esc(sign) + v.map(fmt).join('–') + (rest ? (sign ? '' : ' ') + esc(rest) : '');
  const review = lead
    ? 'Review first' + (leadExposure == null ? '' : ', at <b>' + money(leadExposure) + '</b> average exposure') + ': ' + esc(lead.text.replace(/\.$/, '')) + '.'
    : 'No risk has a complete likelihood and impact range yet.';

  const body = rows.map((e, i) => {
    const sc = isScoreable(e);
    const x = sc ? (exp.get(e.id) || {mean: 0, p10: 0, p90: 0}) : null;
    const st = staleness(e, now);
    const bandX = sc ? (x.p10 / maxP90 * 100).toFixed(1) : 0;
    const bandW = sc ? Math.max(2, (x.p90 - x.p10) / maxP90 * 100).toFixed(1) : 0;
    const acts = e.actions.length;
    return '<tr class="rrow ' + st + '" data-id="' + e.id + '">' +
      '<td class="rnum">' + (i + 1) + '</td>' +
      '<td class="rtext">' + esc(e.text) +
        (e.tag ? '<span class="tagchip ' + e.tag + '">' + esc(e.tag.replace('-', ' ')) + '</span>' : '') +
        (e.cluster ? '<span class="clusterchip">' + esc(e.cluster) + '</span>' : '') +
        (acts ? '<span class="actcount">' + acts + ' action' + (acts === 1 ? '' : 's') + '</span>' : '') + '</td>' +
      '<td class="rexp">' + (sc
        ? '<b>' + fmt(x.mean) + '</b><span class="band" title="P10–P90"><span class="bandfill" style="left:' +
          bandX + '%;width:' + bandW + '%"></span></span><span class="bandtext">' + fmt(x.p10) + '–' + fmt(x.p90) + '</span>'
        : '<span class="unscored">unscored</span>') + '</td>' +
      '<td class="rp">' + (sc ? e.p[0] + '–' + e.p[1] + '%' : '—') + '</td>' +
      '<td><span class="statuspill ' + e.status + '">' + esc(e.status) + '</span></td>' +
      '<td class="rstale">' + st + (st !== 'fresh' ? ' <span class="stalemark">·</span>' : '') + '</td>' +
    '</tr>';
  }).join('');

  return heading(doc, 'Risk register') +
    '<p class="register-conclusion">' + review + '</p>' +
    '<div class="registerwrap"><table class="register"><thead><tr>' +
    '<th></th><th>Risk</th><th>Exposure' + u + '</th><th>Likely</th><th>Status</th><th>Age</th></tr></thead>' +
    '<tbody>' + body + '</tbody></table></div>' +
    '<div class="portfolio"><h3>Portfolio exposure</h3><ul>' +
    '<li><b>' + money(port.mean) + '</b> Average exposure across the risks, each averaged over how likely it is. 8 runs out of 10 fall in <span class="range">' + money(port.p10, port.p90) + '</span>.</li>' +
    (port.loss ? '<li><b>' + money(port.loss.p10, port.loss.p90) + '</b> What it could cost, in 8 runs out of 10. This is wider because each risk either happens or does not.</li>' +
      '<li><b>' + money(port.loss.tail) + '</b> Average cost in the worst 5% of runs.</li>' : '') +
    '</ul><p>These figures treat the risks as independent. Risks that happen together widen the range.</p></div>' +
    (stale ? '<p class="stalenag">' + stale + ' risk' + (stale === 1 ? '' : 's') +
      ' not reviewed in 90 days. Review them or close them.</p>' : '') +
    (interactive ? '<div class="actions">' +
    '<button class="btn" data-act="copylink">Copy link</button>' +
    '<button class="btn" data-act="copydoc" data-capability="presentationExports.markdown">Copy as Markdown</button>' +
    '<button class="btn" data-act="reviewall">Mark all reviewed today</button>' +
    '<span class="method">The register stays in this browser. A link gives someone else their own copy.</span></div>' : '');
}

function renderSuccessRegister(doc, now, interactive){
  const opportunities = (doc.entries || []).filter(isOpportunity).slice().sort((a, b) =>
    Number(b.essential) - Number(a.essential) ||
    b.actions.reduce((s, x) => s + (x.votes || 0), 0) - a.actions.reduce((s, x) => s + (x.votes || 0), 0));
  const stale = staleCount(opportunities, now);
  const body = opportunities.map((e, i) => {
    const votes = e.actions.reduce((s, a) => s + (a.votes || 0), 0);
    const st = staleness(e, now);
    return '<tr class="rrow ' + st + '" data-id="' + e.id + '"><td class="rnum">' + (i + 1) + '</td>' +
      '<td class="rtext">' + esc(e.text) + (e.essential ? '<span class="commitpill">must make true</span>' : '<span class="supportpill">supporting</span>') +
      (e.cluster ? '<span class="clusterchip">' + esc(e.cluster) + '</span>' : '') + '</td>' +
      '<td>' + e.actions.length + ' action' + (e.actions.length === 1 ? '' : 's') + '</td><td>' + votes + ' vote' + (votes === 1 ? '' : 's') +
      '</td><td><span class="statuspill ' + e.status + '">' + esc(e.status) + '</span></td><td class="rstale">' + st + '</td></tr>';
  }).join('');
  return heading(doc, 'Success register') +
    '<p class="registernote">A pre-parade records conditions we choose to make true. It is not a forecast, and it carries no invented upside score.</p>' +
    '<div class="registerwrap"><table class="register successregister"><thead><tr><th></th><th>Opportunity</th><th>Actions</th><th>Votes</th><th>Status</th><th>Review</th></tr></thead><tbody>' + body + '</tbody></table></div>' +
    (stale ? '<p class="stalenag">' + stale + ' ' + (stale === 1 ? 'opportunity' : 'opportunities') + ' not reviewed in 90 days. Revisit the commitments or close them.</p>' : '') +
    (interactive ? '<div class="actions"><button class="btn" data-act="copylink">Copy link</button><button class="btn" data-act="copydoc" data-capability="presentationExports.markdown">Copy as Markdown</button><button class="btn" data-act="reviewall">Mark all reviewed today</button><span class="method">The register stays in this browser. A link gives someone else their own copy.</span></div>' : '');
}
