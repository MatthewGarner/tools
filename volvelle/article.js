import {load} from './v1.js';
import {reader} from './path-reader.js';
import {specimen} from './catalog.js';
import {decodeHash} from '../assets/series.js';
const data=location.hash?await decodeHash(location.hash.slice(1)):specimen('paths');
if(typeof data?.source==='string'){
 document.querySelector('figcaption').textContent=data.caption||'';
 const {render}=await load('paths');
 const figure={tool:'paths',source:data.source,view:data.view??'ripple'};
 reader(document.getElementById('paths'),figure,data.day||new Date().toLocaleDateString('sv-SE'),render);
}else document.querySelector('figure').textContent='This diagram could not be opened.';
