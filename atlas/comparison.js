import {inspect} from './library.js';
import {whyComparisonSafety,whyDiff,whyDiffView} from '../why/diff.js';
import {timelineDiff,timelineDiffView} from '../timeline/diff.js';
import {roadmapDiff} from '../roadmap/diff.js';
import {comparisonSafety as wardleySafety} from '../wardley/render.js';
import {comparisonSafety as betsSafety,betsDiff,betsDiffView} from '../bets/diff.js';

export const comparable=['why','timeline','roadmap','wardley','bets'];
const safety={why:whyComparisonSafety,wardley:wardleySafety,bets:betsSafety};
export function comparison(f,current,baseline,day){
 if(!baseline)return current;
 if(!comparable.includes(f.tool)||typeof baseline.source!=='string')throw Error('Supply a supported comparison source.');
 const m=current.m,{m:previous,p}=inspect({tool:f.tool,source:baseline.source},day);
 const result=safety[f.tool]?.(previous,m);
 const warn=message=>({...current,warnings:[...current.warnings,message]});
 if(result&&!result.safe)return warn(result.warning);
 const label=baseline.label||'Baseline';
 switch(f.tool){
 case 'why':return {...current,diff:whyDiffView(whyDiff(previous,m),label)};
 case 'timeline':return {...current,diff:timelineDiffView(timelineDiff(previous,m),label)};
 case 'roadmap':return {...current,diff:roadmapDiff(previous,m,label)};
 case 'wardley':return {...current,diff:{prev:previous,label}};
 case 'bets':
  if(current.view!=='board')return warn('Switch to Board to see a comparison.');
  return {...current,diff:{...betsDiffView(betsDiff(previous,m),label),prevSim:p,previousUnit:previous.unit}};
 }
}
