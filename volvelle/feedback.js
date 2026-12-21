// Feedback travels separately from volvelle/1. Project only the allowed fields,
// never a figure, its DSL, trial answers or the author's private review state.
export const kinds=['Question','Suggestion','Concern','Support'];
const format='volvelle-feedback/1';
const marker=value=>typeof value==='string'&&/^[a-f0-9]{8}$/.test(value);
const string=(v,max)=>typeof v==='string'&&v.length<=max;
export function noteFor(plan,at,kind,text){
 const s=plan.sections[at];
 const section=s?{at,tool:s.tool,id:s.id,stamp:s.stamp}:null;
 return {edition:plan.edition,section,kind,text:text.trim()};
}
export function packNotes(title,author,notes){
 return JSON.stringify({format,title,author:author.trim(),notes},null,2);
}

export function locate(plan,{edition,section}){
 const revised=edition!==plan.edition;
 if(!section)return {status:revised?'Document revised':'Whole document'};
 const matches=s=>s.tool===section.tool&&(section.id?s.id===section.id:s.stamp===section.stamp);
 // Position is only meaningful within the exact edition. After changes
 // never guess between identical anonymous figures, even at the old index.
 const found=plan.sections.flatMap((s,i)=>matches(s)?[i]:[]);
 const at=!revised&&found.includes(section.at)?section.at:found.length===1?found[0]:undefined;
 if(at==null)return {status:'No unique match'};
 const changed=plan.sections[at].stamp!==section.stamp;
 return {at,status:changed?'Section changed':revised?'Document revised':'Current'};
}

function parseNote(n){
 const invalid=()=>{throw Error('A note is incomplete or invalid. No notes added.')};
 if(!marker(n?.edition)||!kinds.includes(n.kind)||!string(n.text,4000)||!n.text.trim())invalid();
 let section=null;
 if(n.section!==null){
  const {at,tool,id,stamp}=n.section||{};
  if(!Number.isSafeInteger(at)||at<0||at>99999||!string(tool,32)||!/^\w+$/.test(tool)||!marker(stamp))invalid();
  if(id!==undefined&&(!string(id,64)||!/^\w[\w-]*$/.test(id)))invalid();
  section={at,tool,id,stamp};
 }
 return {edition:n.edition,section,kind:n.kind,text:n.text.trim()};
}

const key=({author,edition,section,kind,text})=>JSON.stringify([author,edition,section,kind,text]);
export function previewNotes(raw,plan,existing=[]){
 let data;
 try{data=JSON.parse(raw)}catch{}
 if(data?.format!==format||!string(data.title,10000)||!string(data.author,80)||!Array.isArray(data.notes)||!data.notes.length||data.notes.length>500)
  throw Error('Choose a Volvelle feedback file or paste the copied notes.');
 const notes=data.notes.map(n=>({...parseNote(n),author:data.author.trim()}));
 if(data.title!==plan.title&&!notes.some(n=>n.edition===plan.edition||plan.sections.some(s=>s.stamp===n.section?.stamp)))
  throw Error('These notes belong to another document. Open the original and try again.');
 const seen=new Set(existing.map(key));
 const fresh=notes.filter(n=>{
  const k=key(n);
  if(seen.has(k))return false;
  seen.add(k);
  return true;
 });
 if(!fresh.length)throw Error('All these notes are already in this document.');
 return {title:data.title,notes:fresh};
}
