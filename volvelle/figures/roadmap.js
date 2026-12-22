import {parse as roadmap,KEYS as roadmapKeys} from '../../roadmap/parse.js';
import {renderChapter} from '../../roadmap/chapter-paint.js';
import {roadmapArticle} from '../roadmap-article.js';
import {addStatus,clearStatus,STATUSES,setLane,setNote,renameKeepingNeeds,applies as editWork,validators as validWork} from '../../roadmap/edit-targets.js';
import {roadmapDiff} from '../../roadmap/diff.js';
import {setConfigLine} from '../../assets/config-line.js';
import {warnings,noteList} from './common.js';
import {roadmapFindings} from '../../roadmap/findings.js';

function setting(source,key,value,headers){
 // Roadmap allows a lane named Links below a horizon. A setting edit
 // must never replace or remove those work items, even when clearing.
 if(key==='links'&&/^\s*links\s*:/im.test(source)){
  const lines=source.split(/\r?\n/);
  const items=new Set(roadmap(source).items.map(item=>item.srcLine));
  const matches=(line,i)=>!items.has(i)&&/^\s*links\s*:/i.test(line);
  const ending=source.includes('\r\n')?'\r\n':'\n';
  if(!String(value??'').trim())return lines.filter((line,i)=>!matches(line,i)).join(ending);
  const at=lines.findLastIndex(matches);
  if(at<0)lines.unshift(setConfigLine('',key,value,headers));
  else lines[at]=setConfigLine(lines[at],key,value,headers);
  return lines.join(ending);
 }
 return setConfigLine(source,key,value,headers);
}
export default {
 settings:[...roadmapKeys.split('|'),'links'],setting,
 itemFields:['title','status','lane','note'],
 diff:({m:previous},{m},label)=>roadmapDiff(previous,m,label),
 inspect(f){
  const m=roadmap(f.source);
  return {m,p:null,view:m.style||'grid',warnings:warnings(m.warnings)};
 },
 notes:({m})=>noteList(roadmapFindings(m)),
 render:(f,c,{m,view})=>c.article&&!c.diff&&view==='grid'&&m.items.length?roadmapArticle(m,c,f.source):renderChapter(m,c),
 revise(f,m,i,field,value){
  const lines=f.source.split('\n'),t=m.items[i];
  if(field==='status'){
   if(value&&!STATUSES.includes(value))throw Error('Choose a Roadmap status.');
   const cleared=clearStatus(f.source,t.srcLine);
   return value?addStatus(cleared,t.srcLine,value):cleared;
  }
  let result;
  if(field==='lane')result=setLane(f.source,t.srcLine,value);
  if(field==='note'&&validWork.note(value))result=setNote(f.source,t.srcLine,value);
  if(field==='title'&&validWork.title(value)){
   const line=editWork.title(lines[t.srcLine],t.title,value);
   result=renameKeepingNeeds(f.source,m,t.srcLine,line,value);
  }
  const after=result&&roadmap(result).items[i];
  if(!after||(after[field]??'')!==value.trim()||field!=='lane'&&t.lane!==after.lane)throw Error('This would change the item structure. Use Source instead.');
  return result;
 }
};
