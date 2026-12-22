// Take a decision to the page that edits it. The text travels after the #, so
// it never reaches a server. `own` marks the author's work: the page saves it at
// once and keeps any earlier draft in Your work. A link or an example waits for
// its first edit.
import {encodeHash} from '../assets/series.js';
import {combineNotes,hasTree} from './tree-document.js';

export const treeNote=notes=>[...notes].find(([,text])=>hasTree(text))?.[0];

export async function openTree(text,{own=false,show='',replace=false}={}){
 const open=own?'own':show;
 const url='/tree/'+(open?'?open='+open:'')+'#'+await encodeHash({t:text});
 location[replace?'replace':'assign'](url);
}

// Several notes become one document. The note with the decision holds the rest.
export function openNotesAsTree(notes,path,options){
 const home=hasTree(notes.get(path)??'')?path:treeNote(notes);
 if(home===undefined)throw Error('Open a note with a “volvelle tree” block.');
 return openTree(combineNotes(notes,home).markdown,{own:true,...options});
}
