import {sessionStats, mergeFinal} from './engine.js';

// The receipt deliberately excludes response rows. Even the regular headline
// can quote two individual rankings or name a one-person cluster.
function describe(s){
  const n=s.n;
  if(n===1) return 'One response. Too few to describe agreement.';
  const count=n+' responses. ';
  if(s.question.type==='prob'){
    // The median and spread of a pair reveal both exact submissions.
    if(n===2)return count+(s.kind==='agreement'?'Estimates were close.':'Estimates diverged.');
    const split=s.camps?' Two clusters of estimates.':'';
    return count+'Median '+s.median+'%. Spread '+s.spread+' percentage points.'+split;
  }
  if(s.question.type==='range'){
    if(n===2)return count+(s.overlap?'The ranges overlap.':'The ranges do not overlap.');
    const unit=s.question.unit?' '+s.question.unit:'';
    return count+'Median range width '+Number(s.medianWidth.toPrecision(6))+unit+'. '+
      (s.overlap?'Every range overlaps at a common value.':'No value lies inside every range.');
  }
  if(s.question.type==='chips'){
    const leading=Math.max(...s.perOption.map(o=>o.votes));
    return count+'Most outright first choices for any option: '+leading+'. Tied first choices: '+s.abstentions+'.';
  }
  if(s.W==null) return count+(s.discuss?'The two orders differ.':'The two orders match.');
  return count+'Kendall’s W '+s.W.toFixed(2)+' (1 means identical orders).'+
    (s.camps.length?' Two groups favour different rankings.':'');
}

export function groupBrief(model, first, second, round=1){
  const choices = [];
  if(!first){
    for(const q of model.questions)
      choices.push({label:q.text,detail:'',qualification:'Facilitator’s account. No individual answers were collected here.'});
    return {method:'Offline estimates', picker:'Question', choices, manual:true,
      guidance:'Each person writes an answer on paper. Reveal together and discuss the spread. No online session starts.'};
  }
  const one = sessionStats(model,first);
  const final = second && sessionStats(model,mergeFinal(first,second));
  for(const [i,s] of one.entries()){
    if(!s.n&&!final?.[i].n)continue;
    let detail = 'Round 1 · '+(s.n?describe(s):'No answers.');
    if(final){
      const revised=second.filter(r=>r.values[i]!=null).length;
      detail+=' Round 2 · '+describe(final[i])+' '+(final[i].n-revised)+' carried over from round 1.';
    }else if(round===2)detail+=' Round 2 has not been revealed.';
    choices.push({label:s.question.text,detail,qualification:'Group judgement only. Agreement does not establish accuracy.'});
  }
  return {method:'Group estimates', picker:'Revealed question', choices,
    guidance:'Only this question and its summary travel. Names, individual rows and session links stay out. Small groups may still be identifiable.'};
}
