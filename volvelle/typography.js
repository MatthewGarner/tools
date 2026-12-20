// Volvelle type is portable in the native DSL. Original tools read these lines
// as comments and keep their own layout and font controls.
export const typeKeys=['display-font','body-font'];
const directive=/^\s*\/\/\s*volvelle\.(display-font|body-font)\s*:\s*(.*)$/i;
const generics=new Set(['serif','sans-serif','monospace','system-ui','ui-serif','ui-sans-serif','ui-monospace','ui-rounded']);
const sans="'DM Sans',Arial,sans-serif",book="'Instrument Serif',Georgia,serif";
const hint='Choose one local font name of up to 64 characters, using letters, digits, spaces or hyphens.';
const valid=name=>/^[\p{L}\p{N}][\p{L}\p{M}\p{N} -]{0,63}$/u.test(name);
export function typography(source){
 const type={warnings:[]};
 if(!/volvelle\./i.test(source))return type;
 for(const [i,line] of source.split(/\r?\n/).entries()){
  const m=directive.exec(line);
  if(!m)continue;
  const name=m[2].trim();
  if(!valid(name)){type.warnings.push('Line '+(i+1)+': '+hint);continue}
  type[m[1].toLowerCase()]=name;
 }
 return type;
}
export function setTypeface(source,key,value){
 const name=value.trim();
 if(!typeKeys.includes(key)||name&&!valid(name))throw Error(hint);
 const ending=source.includes('\r\n')?'\r\n':'\n';
 const lines=source.split(/\r?\n/);
 const matches=line=>directive.exec(line)?.[1].toLowerCase()===key;
 if(!name)return lines.filter(line=>!matches(line)).join(ending);
 const line='// volvelle.'+key+': '+name;
 const i=lines.findLastIndex(matches);
 if(i<0)return line+(source?ending+source:'');
 lines[i]=line;
 return lines.join(ending);
}
function family(name,fallback){
 if(!name||!valid(name))return fallback;
 if(generics.has(name.toLowerCase()))return name.toLowerCase();
 if(name==='DM Sans')return sans;
 if(name==='Instrument Serif')return book;
 return "'"+name+"',"+fallback;
}
export function faces(type,model,legacy=false){
 const title=type?.['display-font'];
 const plain=title?['DM Sans','system-ui','sans-serif','ui-sans-serif'].includes(title):
  model?.font==='DM Sans'||model?.font==='dm-sans';
 return {sans:family(type?.['body-font'],sans),serif:family(title,plain?sans:legacy?'Georgia,serif':book),plain};
}

// A static SVG can't reflow when opened on a machine without the brand
// font. Reserve room for the actual embedded fallback as well. Figures
// without a local override keep the original single measurement.
export function portableMeasure(measure,type){
 if(!type?.['body-font']&&!type?.['display-font'])return measure;
 return (text,font)=>{
  const width=measure(text,font);
  const fallback=font.replace(/px '(?!DM Sans'|Instrument Serif')[^']+',/,'px ');
  return font===fallback?width:Math.max(width,measure(text,fallback));
 };
}
