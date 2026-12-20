import {scanFences} from '../../volvelle/notation.js';
import {changedLines} from '../../volvelle/operations.js';

export const lf=s=>s.replace(/\r\n?/g,'\n');

// Pasting a return block edits only its body. Never silently import another
// figure's identity, references, surrounding text or a second block.
export function draftSource(value,figure){
 const text=lf(value);
 if(!/^[ \t]*(?:`{3,}|~{3,})/m.test(text))return text;
 const input=text.trim(),{blocks}=scanFences(input);
 const only=blocks[0];
 if(blocks.length!==1||only.index!==0||only.after!==input.length||only.figure.tool!==figure.tool)
  throw Error('Paste just one '+({roadmap:'roadmap',timeline:'timeline',why:'opportunity tree',wardley:'Wardley map',tree:'decision tree',map:'map',paths:'conditional plan',bets:'portfolio',case:'decision brief'}[figure.tool])+' block or its source.');
 const {id,from,source}=only.figure;
 if((id&&id!==figure.id)||(from&&from!==figure.from))
  throw Error('This block has a different ID or source. Check the figure before copying its body.');
 if(only.figure.view&&only.figure.view!==figure.view)throw Error('The view differs. Paste the source alone to keep the current view.');
 if(['target','level'].some(k=>only.figure[k]!=null&&only.figure[k]!==figure[k]))
  throw Error('Forecast settings differ. Check the target and confidence or paste only the source to keep this note’s settings.');
 return source;
}

export function changeSpan(original,next){
 const {line,removed,added}=changedLines(lf(original),lf(next));
 return {start:line-1,removed,added};
}

// Keep shortcuts inside this textarea. They update the draft only, even
// when a note has a second, host-owned shortcut for saving the file.
export function sourceKeys(input,apply,issue){
 const hint=input.ownerDocument.createElement('span');
 hint.className='source-key';
 hint.textContent='Ctrl / ⌘ + Enter';
 apply.after(hint);
 apply.setAttribute('aria-keyshortcuts','Control+Enter Meta+Enter');
 input.addEventListener('keydown',event=>{
  if(event.key!=='Enter'||!(event.ctrlKey||event.metaKey)||event.shiftKey||event.altKey||event.isComposing)return;
  event.preventDefault();event.stopPropagation();
  if(!event.repeat)apply.click();
 });
 input.addEventListener('input',()=>input.removeAttribute('aria-invalid'));
 return error=>{
  issue.textContent=error.message;
  input.setAttribute('aria-invalid','true');
  const line=Number(/\bline (\d+)\b/i.exec(error.message)?.[1]);
  const rows=input.value.split('\n');
  input.focus({preventScroll:true});
  if(line>0&&line<=rows.length&&!/^\s*(?:```|~~~)/.test(input.value)){
   const start=rows.slice(0,line-1).reduce((sum,row)=>sum+row.length+1,0);
   input.setSelectionRange(start,start+rows[line-1].length);
  }
 };
}
