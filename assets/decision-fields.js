// What an assumption map may pass to a new decision.
const line=s=>typeof s==='string'&&!!s.trim()&&!/[\p{Cc}\u2028\u2029]/u.test(s);
export function checkCopy(data){
 if(!data||new TextEncoder().encode(JSON.stringify(data)).length>256*1024)throw Error('Use a smaller map to start a decision.');
 const {kind,title,items}=data;
 if(kind!=='map'||!line(title)||!Array.isArray(items)||!items.length||!items.every(line))
  throw Error('Select assumptions with one line of text each.');
}
