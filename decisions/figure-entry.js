import {receiveCopy} from '../assets/figure-entry-channel.js';
import {checkCopy} from '../assets/decision-fields.js';

// Quote Markdown punctuation so a branch or a selected map label cannot
// become an embed, a reference, or a new calculation in the note.
const prose=s=>s.replace(/[\\\x60*_\[\]!#|~&$^]/g,'\\$&').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function readFigure(data){
 checkCopy(data);
 const {kind,title,items}=data;
 const context='## Assumptions to check\n\nFrom '+prose(title)+' · Judgements copied from the map.\n\n'+items.map(s=>'- [ ] '+prose(s)).join('\n')+'\n';
 return {kind,title,items,context};
}

export function receiveFigure(){
 return receiveCopy('figure-copy',readFigure);
}
