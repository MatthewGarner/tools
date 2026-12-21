// All hosts read the same directives. An omitted number face tracks Body
// so changing one family is enough for labels, axes and values.
export const typeKeys=['display-font','body-font','number-font'];
export const typeDirective=new RegExp('^\\s*//\\s*volvelle\\.('+typeKeys.join('|')+')\\s*:\\s*(.*)$','i');
const generics=new Set(['serif','sans-serif','monospace','system-ui','ui-serif','ui-sans-serif','ui-monospace','ui-rounded']);
const sans="'DM Sans',Arial,sans-serif",book="'Instrument Serif',Georgia,serif";
const hint='Choose one local font name of up to 64 characters, using letters, digits, spaces or hyphens.';
const valid=name=>/^[\p{L}\p{N}][\p{L}\p{M}\p{N} -]{0,63}$/u.test(name);
export function typography(source){
 const type={warnings:[]};
 if(!/volvelle\./i.test(source))return type;
 for(const [i,line] of source.split(/\r?\n/).entries()){
  const m=typeDirective.exec(line);
  if(!m)continue;
  const name=m[2].trim();
  if(!valid(name)){type.warnings.push('Line '+(i+1)+': '+hint);continue}
  type[m[1].toLowerCase()]=name;
 }
 return type;
}
// Keep the shape of native models stable when no type was authored.
export function figureType(source){
 return /volvelle\./i.test(source)?{type:typography(source)}:{};
}
export function setTypeface(source,key,value){
 const name=value.trim();
 if(!typeKeys.includes(key)||name&&!valid(name))throw Error(hint);
 const ending=source.includes('\r\n')?'\r\n':'\n';
 const lines=source.split(/\r?\n/);
 const matches=line=>typeDirective.exec(line)?.[1].toLowerCase()===key;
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
export function faces(type,model){
 const title=type?.['display-font'];
 const plain=title?['DM Sans','system-ui','sans-serif','ui-sans-serif'].includes(title):
  model?.font==='DM Sans'||model?.font==='dm-sans';
 const body=family(type?.['body-font'],sans);
 return {sans:body,serif:family(title,plain?sans:book),number:type?.['number-font']===type?.['body-font']?body:family(type?.['number-font'],body),plain};
}

// Use the explicit number face for known quantities. A shared text helper
// can also receive untyped tick labels. Match a whole value, never a digit
// found inside a name, title or sentence.
export function isNumberLabel(value){
 if(typeof value==='number')return true;
 const label=String(value).trim();
 return /\d/.test(label)&&(
  /^[\p{Sc}\d\s.,:()<>≤≥≈±+\-–−%×/]+(?:[kKMBT]|[kKmMgGtT]?[Ww]h?|[x×]|[hmsd]|min|days?|hrs?|hours?|weeks?|pp|Hz|units?|items?|ideas?)?$/iu.test(label)||
  /^(?:\d{1,2} )?(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)(?: \d{2,4})?$/i.test(label)||
  /^(?:Q[1-4]|H[12])(?: \d{2,4})?$/.test(label)
 );
}

// A static SVG can't reflow when opened on a machine without the brand
// font. Reserve room for the actual embedded fallback as well. Figures
// without a local override keep the original single measurement.
export function portableMeasure(measure,type){
 if(!typeKeys.some(key=>type?.[key]))return measure;
 return (text,font)=>{
  // Some layout helpers pass a lazy face with toString(), as Canvas accepts.
  font=String(font??'');
  let width=measure(text,font);
  // A custom number face may fall back to a custom body face, then DM Sans.
  while(true){
   const fallback=font.replace(/px '(?!DM Sans'|Instrument Serif')[^']+',/,'px ');
   if(fallback===font)return width;
   font=fallback;
   width=Math.max(width,measure(text,font));
  }
 };
}
