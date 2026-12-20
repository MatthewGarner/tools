import {scanFences} from '../assets/figure-fence.js';
import {calculationInfo} from './metric-info.js';
import {calculationsIn,resolveCalculations} from './metric-decision.js';
import {reviewEffects} from './input-review.js';

// Switching to a pin means trusting the already recorded literal. Never
// replace a saved value with the current reading, even if it is available.
export function previewMode(notes,entries,entry,ref){
 const {path,source}=entry,markdown=notes.get(path);
 const block=entries.filter(e=>e.path===path).indexOf(entry);
 const {blocks,lines}=scanFences(markdown,calculationInfo);
 const parsed=blocks[block];
 if(parsed?.figure.source!==source)throw Error('This calculation changed. Reopen it and try again.');
 const row=parsed.body[ref.i],before=row.code;
 const marker=ref.mode+' [['+ref.note+'#'+ref.id+']]';
 const start=(ref.end??before.trimEnd().length)-marker.length;
 if(start<0||before.slice(start,start+marker.length)!==marker)
  throw Error('The link changed. Review the latest source.');
 const line=parsed.start+ref.i+1,offset=lines[line].index+row.prefix.length+start;
 const mode=ref.mode==='live'?'pinned':'live';
 const text=markdown.slice(0,offset)+mode+markdown.slice(offset+ref.mode.length);
 const after=before.slice(0,start)+mode+before.slice(start+ref.mode.length);
 const documents=new Map();
 for(const [name,raw] of notes)documents.set(name,calculationsIn(name===path?text:raw));
 const impact=reviewEffects(entries,resolveCalculations(documents),entries.indexOf(entry));
 return {markdown:text,mode,before,after,impact,line:line+1};
}
