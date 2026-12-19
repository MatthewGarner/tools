import {reader} from './path-reader.js';
import {specimen} from './catalog.js';
import {decodeHash} from '../assets/series.js';
const data=location.hash?await decodeHash(location.hash.slice(1)):specimen('paths');
if(typeof data?.source==='string'){
 document.querySelector('figcaption').textContent=data.caption||'';
 reader(document.getElementById('paths'),data.source,data.day||new Date().toLocaleDateString('sv-SE'));
}else document.querySelector('figure').textContent='This diagram could not be opened.';
