// A workshop produces a judgement. It cannot commit a decision, establish
// an observation, or attach the register, facilitator URL or raw responses.
function line(text){
  const value = String(text ?? '').trim();
  if (/[\r\n]|(^|\s)\/\//.test(value))
    throw Error('Keep each entry on one line. Remove any // comment marker so the whole sentence survives.');
  if (/\/gauge\/?#/i.test(value)) throw Error('Remove the session link before sharing this result.');
  return value;
}

export function workshopSource(method, {label,detail,qualification,note}, date){
  const subject = line(label), finding = line(detail), dissent = line(note);
  if(!subject || !finding) throw Error('Add a subject and a finding before sharing.');
  return [
    'title: '+method+' · '+date,
    'status: open',
    'claim workshop: '+subject,
    '  basis: judgement',
    '  detail: '+finding,
    '  qualification: '+line(qualification)+(dissent?' Open question or disagreement — '+dissent:''),
  ].join('\n');
}
