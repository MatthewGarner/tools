export const workshopSubject=method=>method==='Premortem'?'Risk':method==='Pairwise ranking'?'Contender':
  ['Group estimates','Offline estimates'].includes(method)?'Question':null;
export const dissentMarker=' Open question or disagreement — ';

// A result can motivate a decision. Authorisation and past reviews stay empty.
function line(text){
  const value = String(text ?? '').trim();
  if (/[\r\n]|(^|\s)\/\//.test(value))
    throw Error('Keep each entry on one line. Remove any // comment marker so the whole sentence survives.');
  if (/\/(gauge|premortem|rank|duel)\/?(?:\?\S*)?#/i.test(value)) throw Error('Remove the session link before sharing this result.');
  return value;
}

export function workshopSource(method, {label,detail,qualification,note,basis,question,first,second,needsA,needsB,reconsider,by}, date){
  const subject = line(label), finding = line(detail), dissent = line(note);
  if(!subject || !finding) throw Error('Add a subject and a finding before sharing.');
  if((line(needsA)&&!line(first)) || (line(needsB)&&!line(second)))
    throw Error('Name the option for each condition.');
  if(by && (!/^\d{4}-\d{2}-\d{2}$/.test(by) || !Number.isFinite(Date.parse(by)) || new Date(by).toISOString().slice(0,10)!==by))
    throw Error('Choose a calendar date for the review.');
  // A link after an arrow turns a Case setting into an exhibit.
  if(/->\s+(?:https?:)?\//i.test(reconsider))throw Error('Keep links out of the review condition.');
  return [
    'title: '+method+' · '+date,
    'status: open',
    line(question) && 'question: '+line(question),
    line(reconsider) && 'reconsider: '+line(reconsider),
    line(by) && 'review-by: '+line(by),
    'claim workshop: '+subject,
    '  basis: '+(basis==='model'?'model':'judgement'),
    '  detail: '+finding,
    '  qualification: '+line(qualification)+(dissent?dissentMarker+dissent:''),
    line(first) && 'option a: '+line(first),
    line(needsA) && '  requires: '+line(needsA),
    line(second) && 'option b: '+line(second),
    line(needsB) && '  requires: '+line(needsB),
  ].filter(Boolean).join('\n');
}
