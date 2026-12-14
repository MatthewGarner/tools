import {renderChapter,renderChapterPages} from '../chapter-paint.js';
import {loadChapterFonts,embedChapterFonts} from '../../assets/chapter-font-loader.js';
import {measure,svgToCanvas,download,isDark} from '../../assets/app-common.js';
import {createSlideZip} from '../../assets/export-zip.js';
import {stamp} from './model.js';

export async function pages(model,opts={}){
  await loadChapterFonts();
  const result=renderChapterPages(model,{...opts,measure,today:stamp(),dark:isDark()});
  if(!result.complete)throw Error('This layout needs more space. Shorten the text or split the plan before exporting.');
  return result.pages.map(embedChapterFonts);
}

export async function fullImage(model,{titlesOnly,diff}){
  await loadChapterFonts();
  const content=titlesOnly?{...model,items:model.items.map(i=>({...i,note:''}))}:model;
  return embedChapterFonts(renderChapter(content,{measure,diff,today:stamp(),dark:isDark()}));
}

export function png(svg){
  return new Promise((resolve,reject)=>svgToCanvas(svg,
    canvas=>canvas.toBlob(b=>b?resolve(b):reject(Error('Could not encode this image.')),'image/png'),
    e=>reject(Error(e.detail))));
}
export async function zip(svgs,record){
  const files=record?[{name:'decisions.md',bytes:new TextEncoder().encode(record)}]:[];
  for(const [j,svg] of svgs.entries()){
    const blob=await png(svg);
    files.push({name:'slide-'+(j+1)+'.png',bytes:new Uint8Array(await blob.arrayBuffer())});
  }
  download('roadmap.zip',createSlideZip(files));
}
export function copyImage(svg){
  return navigator.clipboard.write([new ClipboardItem({'image/png':png(svg)})]);
}

export async function audienceZip(views,progress){
  const files=[];
  for(const [index,v] of views.entries()){
    progress(v.name);
    const slides=await pages(v.model,{titlesOnly:v.titles});
    const name=v.name.replace(/[^a-zA-Z0-9_-]+/g,'-').slice(0,65);
    for(const [page,svg] of slides.entries()){
      const image=await png(svg);
      files.push({name:`${index+1}-${name}-${page+1}.png`,bytes:new Uint8Array(await image.arrayBuffer())});
    }
  }
  download('audience-decks.zip',createSlideZip(files));
}
