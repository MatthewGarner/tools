// An explicit, one-use handoff between same-origin tabs. The fragment
// names a temporary channel. No Markdown, notes or storage keys in URLs.
import {launch,note} from '../volvelle/launch-model.js';

const expired='The copy expired. Keep the original tab open and try again.';
const unsupported='This browser cannot copy directly between tabs. Download Markdown to keep your note.';
const invalid='This is not a complete reading club note. No copy was opened.';
const lifetime=10000;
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

function exchange(id,send){
 if(typeof BroadcastChannel==='undefined')throw Error(unsupported);
 return new Promise((resolve,reject)=>{
  const channel=new BroadcastChannel('reading-club-copy/'+id);
  const deadline=Date.now()+lifetime;
  const expire=()=>finish(null,expired);
  const timer=setTimeout(expire,lifetime);
  function finish(value,error){
   clearTimeout(timer);
   window.removeEventListener('pagehide',expire);
   channel.close();
   if(error)reject(Error(error));else resolve(value);
  }
  window.addEventListener('pagehide',expire);
  let sent=false;
  channel.onmessage=({data})=>{
   if(Date.now()>=deadline)return expire();
   if(send){
    if(!sent&&data==='ready'){
     sent=true;
     channel.postMessage({markdown:send});
    }else if(sent&&data==='accepted')finish();
    else if(data==='rejected')finish(null,invalid);
   }else{
    try{
     const text=checkClubNote(data?.markdown);
     channel.postMessage('accepted');
     finish(text);
    }catch(error){
     channel.postMessage('rejected');
     finish(null,error.message);
    }
   }
  };
  try{
   if(send)window.open('/decisions/linked/#reading-club-copy='+id,'_blank','noopener');
   else channel.postMessage('ready');
  }catch{finish(null,unsupported)}
 });
}

export function sendReadingClub(text){
 if(!globalThis.crypto?.randomUUID)throw Error(unsupported);
 return exchange(crypto.randomUUID(),checkClubNote(text));
}

export function receiveReadingClub(){
 const id=location.hash.slice('#reading-club-copy='.length);
 history.replaceState(history.state,'',location.pathname+location.search);
 if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id))throw Error(invalid);
 return exchange(id);
}
