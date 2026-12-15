import {forecast,rankChanges,recovery} from './forecast.js';
self.onmessage=({data})=>{
  const {text,day,changes,target,level,excluded}=data;
  try{
    const base=forecast(text,day),ranked=rankChanges(base,changes,target,level);
    self.postMessage({ranked,route:recovery(base,changes,target,level,ranked,excluded)});
  }catch(e){self.postMessage({error:e.message});}
};
