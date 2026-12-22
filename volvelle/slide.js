// Fit a figure to a slide by reflowing it, never by stretching or cropping.
// Sizes are CSS pixels at 96 per inch, so 1280 × 720 is PowerPoint's own
// 13.33 × 7.5 in widescreen page and three quarters of a pixel is a point.
export const slideSizes={
 wide:{name:'Widescreen 16:9',width:1280,height:720},
 standard:{name:'Standard 4:3',width:960,height:720},
 half:{name:'Half of a 16:9 slide',width:640,height:720}
};
// Without its own title a figure goes under the slide's. Leave 1.5 in for it.
export const slideArea=(key,title=true)=>title?slideSizes[key]:{...slideSizes[key],height:576};
export const inches=({width,height})=>[width,height].map(n=>Number((n/96).toFixed(2))).join(' × ')+' in';
// Below this a figure needs fewer items or more room, not a smaller scale.
export const smallestType=8;
// A small figure keeps some space around it. Its captions never outgrow this.
export const largestCaption=18;
const margin=16;

const number=(svg,name)=>Number(svg.match(new RegExp('^<svg\\b[^>]*\\s'+name+'="([\\d.]+)"'))?.[1]);
function measureDrawing(svg){
 const box=svg.match(/^<svg\b[^>]*\sviewBox="([^"]+)"/)?.[1].trim().split(/[\s,]+/).map(Number);
 const [x,y,width,height]=box??[0,0,number(svg,'width'),number(svg,'height')];
 const type=[...svg.matchAll(/font-size(?:="|:\s*)([\d.]+)/g)].map(m=>Number(m[1]));
 if(!(width>0&&height>0)||!type.length)throw Error('This figure has no size to fit.');
 return {x,y,width,height,type:Math.min(...type)};
}

// draw({width,article}) returns the ordinary render result. A slide should
// look like the figure in the note, so the wide drawing has to be clearly
// better at this shape to replace the reading layout.
const familiar=1.15;
export function fitSlide(draw,size,{transparent=false}={}){
 const w=size.width-2*margin,h=size.height-2*margin;
 let best;
 for(const article of [true,false])for(let width=360;width<=1600;width+=40){
  const result=draw({width,article}),box=measureDrawing(result.svg);
  const scale=Math.min(w/box.width,h/box.height,largestCaption/(box.type*.75)),points=box.type*scale*.75;
  const cover=box.width*box.height*scale*scale/(w*h);
  // Past 14 points larger captions stop helping. Use the space instead.
  const score=Math.min(points,14)*Math.sqrt(cover)*(article?familiar:1);
  if(!best||score>best.score+1e-9)best={...result,article,box,scale,points,cover,score};
 }
 const {svg,box,scale}=best;
 const width=box.width*scale,height=box.height*scale;
 const paper=svg.match(/<rect\b[^>]*\sfill="(#[\da-f]{3,8})"/i)?.[1]??'#ffffff';
 // Every drawing starts with its paper. Marks filled with paper keep it, so
 // a line never shows through a node.
 const inner=(transparent?svg.replace(/<rect\b[^>]*>/,''):svg).replace(/^<svg\b[^>]*>/,tag=>tag.replace(/\s(?:x|y|width|height|viewBox)="[^"]*"/g,'')
  .replace('<svg',`<svg x="${(size.width-width)/2}" y="${(size.height-height)/2}" width="${width}" height="${height}" viewBox="${box.x} ${box.y} ${box.width} ${box.height}"`));
 return {
  svg:`<svg xmlns="http://www.w3.org/2000/svg" width="${size.width}" height="${size.height}" viewBox="0 0 ${size.width} ${size.height}">${transparent?'':`<rect width="100%" height="100%" fill="${paper}"/>`}${inner}</svg>`,
  points:best.points,cover:best.cover,article:!!best.article,legible:best.points>=smallestType
 };
}
