import {catalog,specimen} from './catalog.js';

// Each exercise changes a single piece of the real gallery example. If
// someone has already rewritten it, never guess which new line to replace.
export const lessons={
 why:['? Readers want company','? Readers want company [broken]','Mark a belief as broken','If readers prefer to read alone, which solution loses its support?'],
 map:['@ 19,88','@ 80,88','Strengthen the evidence','Move the most important belief to the right. Notice how the testing priority changes.'],
 paths:['Do circles lift retention?','Do circles lift retention by five points?','Clarify the threshold','Make the size of the effect explicit in the first question. The second check still depends on it.'],
 roadmap:['Private invites [doing]','Private invites [blocked]','Block an invitation task','A status in square brackets changes the state of one piece of work.'],
 timeline:['[lead: 3d]','[lead: 7d]','Allow a week to prepare','The meeting stays fixed. How much sooner does the team need the evidence?'],
 tree:['p=40-55%','p=20%','Lower the chance to 20%','A lower chance of success can change the best option. The remainder adjusts automatically.'],
 wardley:['Invitations @ product','Invitations @ custom','Build invitations in house','Change the stage from a product to a custom component. Its dependencies stay connected.'],
 bets:['stake 12','stake 20','Raise the first stake','Commit another £8,000 to circles. Compare the total stake and chance of a loss.'],
 case:['review-by: 2027-02-26','review-by: 2027-02-12','Bring the review forward','Set an earlier review date while keeping the original decision intact.']
};

export function initial(tool){
 if(!Object.hasOwn(catalog,tool))throw Error('Choose a supported figure.');
 const {source,view}=specimen(tool);
 return {tool,source,id:'pilot-'+tool,...(view?{view}:{})};
}

export function experiment(figure){
 const [from,to]=lessons[figure.tool];
 const i=figure.source.indexOf(from);
 if(i<0||i!==figure.source.lastIndexOf(from))return null;
 const sample=catalog[figure.tool].source.split('\n').find(line=>line.includes(from));
 const line=figure.source.split('\n').find(line=>line.includes(from));
 if(line!==sample)return null;
 return {...figure,source:figure.source.replace(from,to)};
}

// Commands contain only fixed identifiers and a literal example. Never
// interpolate an authored title or any pasted source into shell syntax.
export function commands(tool){
 const {id}=initial(tool);
 return [
  'volvelle describe '+tool,
  'volvelle check --figure '+id+' < note.md',
  "volvelle edit --figure "+id+" --set 'title=Pilot review' < note.md > review.md",
  'volvelle svg --figure '+id+' --article --width 660 < review.md > figure.svg'
 ].join('\n');
}
