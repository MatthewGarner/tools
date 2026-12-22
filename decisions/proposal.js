import {trialMarkdown} from '../volvelle/input-review.js';
import {previewReference} from '../volvelle/reference-review.js';

// Accept the exact request for a local CLI command. A returned patch,
// Markdown file or impact report is never an instruction to write.
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const only=(v,allowed)=>object(v)&&Object.keys(v).every(k=>allowed.includes(k));
export const limit=4_000_000;
const different='The proposal was made against different notes. Check every open name and original text, then request a fresh proposal.';
export function reviewProposal(open,raw){
 if(typeof raw!=='string'||raw.length>limit)throw Error('Use up to four million characters for a proposal.');
 let data;
 try{data=JSON.parse(raw)}catch{throw Error('Paste a valid JSON request for volvelle trial or volvelle relink.')}
 if(!only(data,['notes','change'])||!object(data.notes)||!object(data.change))
  throw Error('Use the original request with notes and one change. Leave out results and proposed Markdown.');
 let {notes,change}=data;
 // Decision tree holds one unnamed document. A request for that same text may
 // call it anything, such as the name it was downloaded under.
 const [sole,...more]=Object.keys(notes),here=Object.keys(open);
 if(here.length===1&&here[0]===''&&sole&&!more.length&&(change.note??sole)===sole){
  if(notes[sole]!==open[''])throw Error(different);
  notes={'':open['']};change={...change,note:''};
 }
 const name=change.note===undefined?'':change.note;
 if(typeof name!=='string'||!Object.hasOwn(open,name)||!Object.hasOwn(notes,name))
  throw Error('Open the proposed target note under its original name.');
 // Even an unchanged formula can give a different result after another
 // input moves. Match the complete set, including line endings and prose.
 if(Object.keys(open).length!==Object.keys(notes).length||Object.keys(open).some(key=>
    !Object.hasOwn(notes,key)||notes[key]!==open[key]))
  throw Error(different);
 const trial=Object.hasOwn(change,'id');
 const keys=trial?['id','row','value']:['block','input','literal','mode','replacement'];
 if(!only(change,['note','expectedSource',...keys]))
  throw Error('Propose one measurement or one link at a time.');
 const draft=(trial?trialMarkdown:previewReference)(open,change);
 if(draft.markdown===open[name])throw Error('This proposal leaves the note unchanged.');
 return draft;
}
