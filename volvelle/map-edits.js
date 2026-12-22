import {parse} from '../map/parse.js';
import {resolve,PRESET_NAMES} from '../map/zones.js';
import {validators,setPosition,clearPosition,editLabel,addItemLine,removeItemLine,configInsertIndex} from '../map/edit-targets.js';
import {setConfigLine} from '../assets/config-line.js';

const ending=s=>s.includes('\r\n')?'\r\n':'\n';
const config=/^(preset|title|palette|accent|paper|ink|x|y|zones|verdict)\s*:|^zone\s+[^:]+:/i;
const zone=/^\s*(?:zone\s+[^:]+|zones)\s*:/i;
const ensure=(ok,msg)=>{if(!ok)throw Error(msg)};
const setting=(s,key,v)=>setConfigLine(s,key,v,config).split(/\r?\n/).join(ending(s));

function position(line,x,y){
 if(x==null&&y==null)return clearPosition(line);
 ensure([x,y].every(n=>Number.isFinite(n)&&n>=0&&n<=100&&!String(n).includes('e')),'Enter both coordinates between 0 and 100, or clear both to unplace.');
 // Drag writes whole numbers. The precision controls also accept fractions.
 const placed=setPosition(line,x,y);
 return placed.replace(/ @ \d+,\d+(?=\s*(?:::|\/\/|$))/,()=>` @ ${x},${y}`);
}
export function changePosition(source,line,x,y){
 ensure(removeItemLine(source,line),'Select a valid map item.');
 const lines=source.split(/\r?\n/);
 lines[line]=position(lines[line],x,y);
 return lines.join(ending(source));
}
export function removeItem(source,line){
 ensure(removeItemLine(source,line),'Select a valid map item.');
 const lines=source.split(/\r?\n/);
 lines.splice(line,1);
 return lines.join(ending(source));
}

// Keep untouched segments byte-for-byte, including repeated keys, comments
// and arbitrary DSL fields. The form tracks each field by its original index.
export function saveItem(source,line,{label,x,y,fields}){
 const lines=source.split(/\r?\n/),original=parse(source).items.find(t=>t.srcLine===line);
 ensure(original||line==null,'Select a valid map item.');
 label=label.trim();
 ensure(label===original?.label||validators.label(label),'Enter a label without @, :: or //, or edit it in the source.');
 const raw=original?lines[line]:'';
 const comment=raw.match(/\s+\/\/.*$/)?.[0]||'';
 const [head,...rest]=raw.substring(0,raw.length-comment.length).split('::');
 let result=original?editLabel(head,original.label,label):label;
 if(original?.x!==x||original?.y!==y)result=position(result,x,y);
 for(const {key,val,index} of fields){
  const old=original?.fields[index];
  if(!key&&!val&&!old)continue;
  const gap=index>0?rest[index-1].match(/\s*$/)[0]:head.match(/\s*$/)[0];
  if(old&&old.key===key&&old.val===val){result=result.trimEnd()+gap+'::'+rest[index];continue}
  ensure(/^[\w-]+$/.test(key)&&validators.field(val)&&!/(^|\s)\/\//.test(val),'Enter a key and a value for each field. Use letters, numbers, _ or - in keys and avoid :: or comments in values.');
  const rawField=old&&rest[index].match(/^(\s*)([\w-]+)(\s*:\s*)(.*?)(\s*)$/);
  if(rawField)result=result.trimEnd()+gap+'::'+rawField[1]+(old.key===key?rawField[2]:key)+rawField[3]+val.trim()+rawField[5];
  else result=result.trimEnd()+' :: '+key+': '+val.trim();
 }
 result+=comment;
 if(!original)line=source?addItemLine(source).afterLine+1:0;
 if(original||!source)lines[line]=result;
 else lines.splice(line,0,result);
 const next=lines.join(ending(source));
 const item=parse(next).items.find(t=>t.srcLine===line);
 ensure(item?.label===label&&item.x===x&&item.y===y,'This label changes the structure of the item. Edit its line in source instead.');
 return next;
}

export const axisValue=a=>a?a.label+(a.low!=null?' ('+a.low+' → '+a.high+')':''):'';
export function saveAxes(source,{preset,x,y}){
 ensure(!preset||PRESET_NAMES.includes(preset),'Choose an available preset.');
 const original=parse(source);
 if((original.preset||'')!==preset)source=setting(source,'preset',preset);
 for(const [key,value] of Object.entries({x,y})){
  if(axisValue(original.axes[key])===value)continue;
  const axis=parse(key+': '+value).axes[key];
  ensure(!value||axis&&validators.axis(axis.label)&&!/\r|\n|\s\/\//.test(value),
   'Use a label or a label with two ends, like Evidence (none → strong).');
  source=setting(source,key,value);
 }
 return source;
}
export const zoneSource=source=>source.split(/\r?\n/).filter(t=>zone.test(t)).join('\n');
export function inheritedZones(preset){
 const {def}=resolve(parse('preset: '+preset));
 if(!def)return '';
 return [...def.ruleZones.map(z=>'zone '+z.name+': '+z.rules.map(r=>r.expr+' '+r.op+' '+r.val).join(' & ')),
  ...def.cellNames.map(c=>`zone ${c.col},${c.row}: ${c.name}`)].join('\n');
}
export function saveZones(source,value){
 const next=value.split(/\r?\n/).filter(s=>s.trim());
 for(const line of next){
  ensure(zone.test(line),'Use one “zone name: rule”, “zones: grid NxM” or “zone column,row: name” per line.');
  const warnings=parse(line).warnings;
  ensure(!warnings.length,warnings[0]?.replace(/^line \d+: /,''));
 }
 const lines=source.split(/\r?\n/);
 // Replace the zone declarations where they were, leaving comments,
 // settings and interleaved item lines in their original order.
 let last=-1;
 for(let i=0;i<lines.length;i++){
  if(!zone.test(lines[i]))continue;
  if(next.length){lines[i]=next.shift();last=i}
  else lines.splice(i--,1);
 }
 if(next.length)lines.splice(last<0?configInsertIndex(lines):last+1,0,...next);
 const result=lines.join(ending(source));
 const warning=resolve(parse(result)).warnings.find(s=>/^line \d+: zone|^zone "/.test(s));
 ensure(!warning,warning);
 return result;
}
export function saveVerdict(source,mode,text=''){
 if(mode==='automatic')return setting(source,'verdict','auto');
 if(mode==='hidden')return setting(source,'verdict','');
 const line=text.trim();
 ensure(mode==='custom'&&line&&!['off','auto'].includes(line.toLowerCase())&&!/[\r\n]|\s\/\//.test(line),
  'Write a verdict on one line without a trailing comment, or choose the hidden option.');
 return setting(source,'verdict',line);
}
