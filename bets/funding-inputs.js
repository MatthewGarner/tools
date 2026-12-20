import {scanFences} from '../assets/figure-fence.js';
import {parse} from './parse.js';
import {candidates,chooseFunding} from './funding.js';

export const editions=`title: International editions
unit: £k
Publishing
  Licence: stake 3, odds 100%, payoff 0
  Translation: stake 4, odds 50%, payoff 40
    kill: Fewer than 100 orders
  Audio: stake 4, odds 90%, payoff 20
Growth
  Marketing: stake 10, odds 100%, payoff 36`;
export const editionRules={budget:11,needs:[[1,0],[2,0]]};

const header='Funding trial';
const identity=row=>JSON.stringify([row.group,row.bet.name]);

// Refer to rows by number, verify by name and group. Moving or replacing
// a bet must never silently give it someone else's commitments.
export function fundingInputs(model,{budget,rows}){
  return [header,'Unit = '+JSON.stringify(model.unit),'Budget = '+budget,
    ...rows.map(r=>(r.i+1)+'. '+identity(r)+' '+r.policy+
      (r.rangedStake?' stake '+r.stake:'')+
      (r.direct.length?' needs '+r.direct.map(n=>n+1).join(','):''))
  ].join('\n');
}

export function readFundingNote(text){
  if(text.length>200000)throw Error('Paste only the two blocks under Original inputs.');
  const {blocks}=scanFences(text,info=>['text','volvelle bets'].includes(info.trim())?{tool:info.trim()}:null);
  const matches=blocks.filter(b=>b.figure.tool==='text'&&b.figure.source.split('\n')[0]===header);
  if(matches.length!==1)throw Error('Paste one funding note with its original inputs and Funding trial block.');
  const block=matches[0],board=blocks[blocks.indexOf(block)-1];
  if(!board||text.slice(board.after,block.index).trim())throw Error('Keep the original board immediately before Funding trial.');
  const source=board.figure.source,model=parse(source),rows=candidates(model);
  const [,unit,cap,...lines]=block.figure.source.split('\n');
  if(unit!=='Unit = '+JSON.stringify(model.unit))throw Error('Use the same unit for the board and the budget.');
  if(!cap?.startsWith('Budget = '))throw Error('Keep the budget line in Funding trial.');
  const rules={budget:cap.slice(9),firm:[],policies:[],needs:[]};
  if(lines.length!==rows.length)throw Error('Keep one funding instruction per bet, in board order.');
  for(const [i,row] of rows.entries()){
    const prefix=(i+1)+'. '+identity(row)+' ';
    if(!lines[i].startsWith(prefix))throw Error('Check the group, name and order of bet '+(i+1)+'.');
    const match=/^(open|must|out)(?: stake ([\d.,]+))?(?: needs ([1-9]\d?(?:,[1-9]\d?)*))?$/.exec(lines[i].slice(prefix.length));
    if(!match||!!match[2]!==row.rangedStake)throw Error('Check the instruction for '+row.label+'. Set a stake only for a range.');
    rules.policies[i]=match[1];
    if(row.rangedStake)rules.firm[i]=match[2];
    if(match[3]){
      const targets=match[3].split(',');
      if(new Set(targets).size!==targets.length)throw Error('Keep only one copy of each prerequisite.');
      for(const target of targets)rules.needs.push([i,Number(target)-1]);
    }
  }
  // Recalculate from the two explicit blocks. Never trust the prose,
  // simulated numbers or the independently editable funded figure.
  chooseFunding(rows,rules);
  return {model,source,rules};
}
