// An explicit, one-use handoff between same-origin tabs. The fragment
// names a temporary channel. No Markdown, notes or storage keys in URLs.
import {launch,note} from '../volvelle/launch-model.js';

import {sendCopy,receiveCopy} from '../assets/figure-entry-channel.js';
const invalid='This is not a complete reading club note. No copy was opened.';
const maxBytes=256*1024;

export function checkClubNote(text){
 if(typeof text!=='string'||text.includes('\0'))throw Error(invalid);
 if(text.length>maxBytes||new TextEncoder().encode(text).length>maxBytes)
  throw Error('This note is too large for a direct copy. Download the Markdown instead.');
 const divider='\n\n## Working model\n\n';
 const [earlier,working,...extra]=text.split(divider);
 if(!working||extra.length||!working.endsWith('\n'))throw Error(invalid);
 const source=working.slice(working.indexOf('```volvelle-metrics'),-1);
 try{launch(source)}catch{throw Error(invalid)}
 const [head,tail]=note(source).split(divider);
 if(!earlier.startsWith(head)||tail!==working)throw Error(invalid);
 // An optional dated entry is prose plus independent tree and plan fences.
 // No pasted calculation or external dependency may enter above the model.
 const records=earlier.slice(head.length);
 if(records&&!records.startsWith('\n\n## '))throw Error(invalid);
 for(const record of records.split('\n\n## ').slice(1)){
  if(!/^\d{4}-\d\d-\d\d · (Launch|Wait|Run the pilot) · Pinned\n\n[^\n]+\n\nReview on \d{4}-\d\d-\d\d\./.test(record)||
     !record.includes('\n```volvelle tree\n')||/\[\[|~~~|```(?!(?:volvelle tree|volvelle-roadmap)?(?:\n|$))/.test(record))throw Error(invalid);
 }
 return text;
}

export function sendReadingClub(text){
 return sendCopy('reading-club-copy',{markdown:checkClubNote(text)});
}

export function receiveReadingClub(){
 return receiveCopy('reading-club-copy',data=>checkClubNote(data?.markdown));
}
