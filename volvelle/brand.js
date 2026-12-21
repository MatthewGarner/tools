import {SCHEME_NAMES} from '../assets/palette-names.js';
import {typeKeys,setTypeface} from './typography.js';

const colors=['palette','ink','paper','accent'];
export const brandKeys=[...colors,...typeKeys];

// A profile contains only authored settings. In particular, a tool's native
// default palette isn't the same thing as an explicit palette in an article.
export function brandSettings({m,type},source){
 const brand={};
 for(const key of colors){
  if(m[key]&&new RegExp('^ *'+key+' *:','im').test(source))brand[key]=m[key];
 }
 for(const key of typeKeys)if(type[key])brand[key]=type[key];
 return brand;
}

// Treat omission as a reset. A profile should look the same after switching
// from custom colours as it does on a fresh document.
export function validateBrand(profile){
 if(!profile||typeof profile!=='object'||Array.isArray(profile))throw Error('Choose a brand object.');
 const entries=Object.entries(profile);
 for(const [key,value] of entries){
  if(!brandKeys.includes(key))throw Error('Unknown brand setting “'+key+'”.');
  if(typeof value!=='string'||!value.trim()||/[\r\n]/.test(value))throw Error('Supply a single value for '+key+'.');
  if(typeKeys.includes(key))setTypeface('',key,value);
  else if(key==='palette'){
   if(!SCHEME_NAMES.includes(value))throw Error('Choose a palette from '+SCHEME_NAMES.join(', ')+'.');
  }else if(!/^#[\da-f]{6}$/i.test(value))throw Error('Use six-digit hex colours such as #225566.');
 }
 return Object.fromEntries(entries);
}

export const styleSets={
 Journal:{palette:'sage','display-font':'Instrument Serif','body-font':'DM Sans'},
 Studio:{palette:'ocean','display-font':'DM Sans','body-font':'DM Sans'},
 Press:{palette:'ember','display-font':'Georgia','body-font':'Arial'},
 Ledger:{palette:'slate','display-font':'monospace','body-font':'DM Sans','number-font':'monospace'}
};

export function readStyle(text){
 if(text.length>4096)throw Error('Choose a saved Volvelle style.');
 let file;
 try{file=JSON.parse(text)}catch{}
 if(file?.format!=='volvelle-style/1')throw Error('Choose a saved Volvelle style.');
 return validateBrand(file.brand);
}
export const writeStyle=brand=>JSON.stringify({format:'volvelle-style/1',brand:validateBrand(brand)},null,2);
