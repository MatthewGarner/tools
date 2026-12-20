import {scanFences} from '../../atlas/notation.js';

export const lf=s=>s.replace(/\r\n?/g,'\n');

// Pasting a return block edits only its body. Never silently import another
// figure's identity, references, surrounding text or a second block.
export function draftSource(value,figure){
 const text=lf(value);
 if(!/^[ \t]*(?:`{3,}|~{3,})/m.test(text))return text;
 const input=text.trim(),{blocks}=scanFences(input);
 const only=blocks[0];
 if(blocks.length!==1||only.index!==0||only.after!==input.length||only.figure.tool!=='tree')
  throw Error('Paste just one decision tree block or its source.');
 const {id,from,source}=only.figure;
 if((id&&id!==figure.id)||(from&&from!==figure.from))
  throw Error('This block has a different ID or source. Check the tree before copying its body.');
 return source;
}

export function changeSpan(original,next){
 const a=lf(original).split('\n'),b=lf(next).split('\n');
 let start=0,tail=0;
 const size=Math.min(a.length,b.length);
 while(start<size&&a[start]===b[start])start++;
 while(start+tail<size&&a.at(-1-tail)===b.at(-1-tail))tail++;
 return {start,removed:a.slice(start,a.length-tail),added:b.slice(start,b.length-tail)};
}
