/* The list under the picture: which uncertain inputs are worth finding out before choosing. Text is the page's, never the figure's. */
import {esc} from '../assets/svg.js';
import {fmtBig} from '../assets/big-number.js';
import {amountIn} from './format.js';

export const SHOWN = 5;
/* {ranged, list} from worth.js, the tree's unit, and which entries have a slider to open. '' when no input is a range. */
export function worthMarkup({ranged, list}, {currency, canExplore = () => true}){
  if(!ranged) return '';
  const head = '<h2>Worth finding out</h2>';
  if(!list.length) return head + '<p>' + (ranged === 1
    ? 'Finding out the exact figure behind the one range here would almost never change the choice.'
    : 'No single range here is worth finding out first. An exact figure for any one of them would almost never change the choice.') + '</p>';
  const money = amountIn(currency || '£', fmtBig), top = list.slice(0, SHOWN), most = top[0].worth;
  const row = e => {
    const name = e.label + (e.option === e.label ? '' : ' · ' + e.option), noun = e.kind === 'prob' ? 'odds' : 'payoff';
    const body = '<span class="fo-name">' + esc(name) + ' <i>' + noun + '</i></span><b>' + esc(money(e.worth)) + '</b>'
      + '<span class="fo-bar" aria-hidden="true"><i style="width:' + Math.max(1, Math.round(e.worth / most * 100)) + '%"></i></span>'
      + '<span class="fo-odds">' + Math.round(e.changes * 100) + '% chance it changes the choice</span>';
    return '<li>' + (canExplore(e)
      ? '<button type="button" data-kind="' + e.kind + '" data-line="' + e.line + '" title="Try other values of this input">' + body + '</button>'
      : '<div>' + body + '</div>') + '</li>';
  };
  return head + '<p>How much better you would do on average if you knew one exact figure before choosing. Paying more than this to find it out is not worth it.</p><ol>' + top.map(row).join('') + '</ol>'
    + (list.length > SHOWN ? '<p>' + (list.length - SHOWN) + ' more are worth less than these.</p>' : '');
}
