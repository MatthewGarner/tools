import {parse,STAGES,stageOf} from '../../volvelle/wardley/parse.js';

export const stages=STAGES.map(s=>s.name);
export const stageName=value=>stageOf(value).name;

export function components(source){
 const {anchors,components,edges}=parse(source);
 const rows=new Map([...components].map(([key,c])=>[key,{...c,key,needs:[],requiredBy:[]}]));
 const names=new Map(anchors.map(a=>[a.name.toLowerCase(),a.name]));
 const name=k=>names.get(k)??components.get(k).name;
 for(const {from,to} of edges){
  rows.get(from)?.needs.push(name(to));
  rows.get(to)?.requiredBy.push(name(from));
 }
 return [...rows.values()];
}

// The native drag rounds to hundredths. Notes also support exact decimals,
// and a dependency may name a component without declaring a position.
export function positionComponent(source,key,position){
 const value=position.trim();
 const stage=STAGES.find(s=>s.name===value);
 if(!stage&&(!/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value)||!(Number(value)<=1)))
  throw Error('Choose a stage or enter an evolution from 0 to 1.');
 const {components,edges}=parse(source);
 const c=components.get(key);
 if(!c)throw Error('Select a component first.');
 const lines=source.split('\n'),i=c.srcLine;
 if(edges.some(e=>e.srcLine===i)){
  // Never replace an edge, even when both ends are unplaced.
  lines.splice(i,0,c.name+' @ '+value);
 }else{
  const raw=lines[i],end=raw.search(/\s+\/\/|\s*$/);
  const code=raw.slice(0,end);
  const at=code.match(/^(.*?@\s*).+$/);
  lines[i]=(at?at[1]:code+' @ ')+value+raw.slice(end);
 }
 const result=lines.join('\n'),after=parse(result);
 const next=after.components.get(key);
 if(!next||next.ghost||next.x!==(stage?.mid??Number(value))||next.stage!==(stage?.name??null)||
    next.name!==c.name||after.components.size!==components.size||after.edges.length!==edges.length)
  throw Error('This would change a dependency. Declare this component in source.');
 return {source:result,key};
}
