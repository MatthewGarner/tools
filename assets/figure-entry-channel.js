// Exchange a single checked copy between tabs of this origin. Only the
// random channel identifier travels in the fragment and is removed on read.
const expired='The copy expired. Keep this tab open, allow pop-ups and try again from the original.';
const unsupported='This browser cannot copy directly between tabs. Download Markdown to keep your note.';
const invalid='The copy is unavailable. Open a new copy from the original tab.';
const lifetime=10000;

function exchange(topic,id,send,read){
 if(typeof BroadcastChannel==='undefined')throw Error(unsupported);
 return new Promise((resolve,reject)=>{
  const channel=new BroadcastChannel(topic+'/'+id);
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
     channel.postMessage(send);
    }else if(sent&&data==='accepted')finish();
    else if(data==='rejected')finish(null,invalid);
   }else{
    try{
     const text=read(data);
     channel.postMessage('accepted');
     finish(text);
    }catch(error){
     channel.postMessage('rejected');
     finish(null,error.message);
    }
   }
  };
  try{
   if(send)window.open('/decisions/linked/#'+topic+'='+id,'_blank','noopener');
   else channel.postMessage('ready');
  }catch{finish(null,unsupported)}
 });
}

export function sendCopy(topic,payload){
 if(!globalThis.crypto?.randomUUID)throw Error(unsupported);
 return exchange(topic,crypto.randomUUID(),payload);
}

export function receiveCopy(topic,read){
 const prefix='#'+topic+'=';
 if(!location.hash.startsWith(prefix))throw Error(invalid);
 const id=location.hash.slice(prefix.length);
 history.replaceState(history.state,'',location.pathname+location.search);
 if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id))throw Error(invalid);
 return exchange(topic,id,null,read);
}
