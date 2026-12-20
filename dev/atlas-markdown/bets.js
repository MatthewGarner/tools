import {portfolio,changeBet,reviewPortfolio} from './bets-model.js';
import {NSIM_TEXT} from '../../bets/format.js';
import {el} from './review.js';
import {selection,fields} from './selection.js';
export {css} from './selection.js';

export const inline='Edit bets →';
export const start=selection({
 name:'Portfolio',noun:'Bet',parse:portfolio,
 empty:'Add a group and indent a bet beneath it in Edit source.',
 rows:source=>portfolio(source).items,
 editing({selected:{key,unit,bet},context,grid,change}){
  const {field,dirty,values}=fields(grid,change);
  const amount=unit?' · '+unit:'';
  if(!bet.stake||!bet.odds||!bet.payoff)el(context,'p','Excluded from the simulation. Check the inputs in Edit source.');
  el(el(context,'p'),'span',NSIM_TEXT+' runs. Every bet costs its stake. Only a win returns the payoff. Use single values or 90% ranges.');
  field('name','Bet name',bet.name);
  field('odds','Success odds (%)',bet.authored.odds);
  const pair=el(grid,'div');pair.className='pair';
  pair.append(field('stake','Stake'+amount,bet.authored.stake).parentElement,
   field('payoff','Payoff on success'+amount,bet.authored.payoff).parentElement);
  field('kill','Stop if',bet.kill?.text,'textarea').rows=1;
  field('by','By date',bet.kill?.by??'').placeholder='YYYY-MM-DD';
  el(grid,'p','A stop condition records when to reconsider. It does not change the simulation.').className='wide sub';
  return {dirty,revise:source=>changeBet(source,key,values())};
 },
 summary:reviewPortfolio
});
