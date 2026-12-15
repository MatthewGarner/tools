// Private named alternatives are independent of drafts, templates and baselines.
// The suite backup stores this exact key. Never replace unrecognised data.
// asOf (optional, newer records): the day the scenario was calculated on.
import {parseDate} from './forecast.js';
const key='timeline-scenarios';
const plain=x=>x&&typeof x==='object'&&!Array.isArray(x);
function valid(a){
  return plain(a)&&typeof a.name==='string'&&typeof a.text==='string'&&
    Number.isInteger(a.target)&&a.target>=parseDate('1000-01-01')&&a.target<=parseDate('9999-12-31')&&
    plain(a.changes)&&Object.entries(a.changes).every(([id,n])=>/^(0|[1-9]\d*)$/.test(id)&&Number.isInteger(n)&&Math.abs(n)<=28)&&
    Array.isArray(a.excluded)&&a.excluded.every(Number.isInteger)&&
    (a.asOf===undefined||Number.isInteger(a.asOf)&&a.asOf>=parseDate('1000-01-01')&&a.asOf<=parseDate('9999-12-31'));
}
export function readCases(){
  const raw=localStorage.getItem(key);
  const list=raw===null?[]:JSON.parse(raw);
  if(!Array.isArray(list)||!list.every(valid))throw Error('Could not read the scenario library. Back up this browser before restoring it.');
  return list;
}
export function saveCase(a){
  const list=readCases();
  if(!valid(a)||!a.name||list.some(v=>v.name===a.name))throw Error('Enter a unique scenario name.');
  try{localStorage.setItem(key,JSON.stringify([a,...list]));}
  catch{throw Error('The scenario could not be saved. Check available browser storage.');}
}
export function removeCase(a){
  const list=readCases();
  const i=list.findIndex(v=>JSON.stringify(v)===JSON.stringify(a));
  if(i<0)throw Error('This library changed. Reopen Scenarios.');
  list.splice(i,1);
  localStorage.setItem(key,JSON.stringify(list));
}
