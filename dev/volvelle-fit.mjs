// Render offline in both engines. Use glyph ink above and below each
// baseline: SVG getBBox includes leading, which isn't a collision.
import {readFileSync} from 'node:fs';
import {chromium,webkit} from './pw/node_modules/playwright/index.mjs';
import {bundle} from './volvelle-markdown/bundle.mjs';
import {fontCSS} from '../volvelle/portable.js';
import {blocks} from '../volvelle/api.js';
import {figureVariants} from './figure-variants.mjs';
import {examples,prompts} from '../volvelle/diagrams/examples.js';
import {scanFences} from '../assets/figure-fence.js';

const fixtures=process.argv.includes('--fixtures');
const standalone=process.argv.includes('--diagrams');
if(fixtures&&process.argv.length!==3)throw Error('Use --fixtures on its own.');
const figures=fixtures?[]:standalone?Object.entries(examples).flatMap(([tool,source])=>{
 const [,,,from,to]=prompts[tool.slice('volvelle-'.length)];
 return [{tool,source},{tool,source:source.replace(from,to)}];
}):figureVariants().map(([,f])=>f);
for(const file of process.argv.slice(2).filter(arg=>arg!=='--diagrams'&&arg!=='--fixtures')){
 const text=readFileSync(file,'utf8');
 const extra=standalone?scanFences(text,info=>Object.hasOwn(examples,info.trim())?{tool:info.trim()}:null).blocks.map(b=>b.figure):blocks(text);
 if(!extra.length)throw Error('Expected at least one Volvelle block');
 figures.push(...extra);
}
const entry=fixtures?'dev/golden-figures.mjs':standalone?'volvelle/diagrams/index.js':'volvelle/api.js';
const script=(await bundle({entryPoints:[entry],format:'iife',globalName:'volvelle',write:false})).outputFiles[0].text;
const profiles=[null,'Arial Narrow','Times New Roman','Impact','Helvetica Neue','Baskerville','Gill Sans'];
const widths=[260,286,342,360,390,511,520,579,580,610,660,720,980,1240];

for(const engine of [chromium,webkit]){
 const browser=await engine.launch();
 try{
  const page=await browser.newPage({offline:true,viewport:{width:1080,height:820}});
  await page.setContent('<style>'+await fontCSS(readFileSync)+'body{margin:0}svg{display:block}</style><main></main>');
  await page.addScriptTag({content:script});
  const result=await page.evaluate(async({figures,profiles,widths,standalone})=>{
   await Promise.all(['DM Sans','Instrument Serif'].map(f=>document.fonts.load('16px "'+f+'"')));
   const canvas=document.createElement('canvas').getContext('2d');
   const measure=(text,font)=>{canvas.font=font;return canvas.measureText(text).width};
   const main=document.querySelector('main');
   let count=0,labels=0,failures=0;
   const examples=[];
   function check(svg,width,info){
    count++;
    const boxes=[],bounds=svg.viewBox.baseVal;
    function problem(issue){
     failures++;
     if(examples.length<24)examples.push({...info,width,issue});
    }
    // Some native drawings stop at their natural width on a large screen.
    // In a reading column they must still use at least the first 720px.
    if(width&&info.mode!=='native'&&(bounds.width>width||bounds.width<Math.min(width,720)))
     problem('unexpected reading layout width '+bounds.width);
    // A forecast can contain another SVG. getCTM alone would position
    // its field labels relative to the inset, across the forecast heading.
    const toLocal=svg.getScreenCTM().inverse();
    for(const el of svg.querySelectorAll('text')){
     if(!el.textContent.trim()||!el.y.baseVal.numberOfItems)continue;
     const font=getComputedStyle(el);
     canvas.font=font.fontWeight+' '+font.fontSize+' '+font.fontFamily;
     if(parseFloat(font.fontSize)<12)problem('label below 12px at '+boxes.length);
     const ink=canvas.measureText(el.textContent),box=el.getBBox(),matrix=toLocal.multiply(el.getScreenCTM());
     if(!matrix||Math.abs(matrix.a-1)>.001||matrix.b!==0)continue;
     labels++;
     const x=box.x+matrix.e,right=x+box.width;
     const y=el.y.baseVal.getItem(0).value+matrix.f;
     const top=y-ink.actualBoundingBoxAscent,bottom=y+ink.actualBoundingBoxDescent;
     if(x<-.5||right>bounds.width+.5||top<-.5||bottom>bounds.height+.5)problem('clipping at label '+boxes.length+' ('+el.textContent.slice(0,40)+')');
     const hit=boxes.findIndex(b=>b.x+1<right&&b.right>x+1&&b.top+1<bottom&&b.bottom>top+1);
     if(hit>=0)problem('overlap between labels '+hit+' and '+boxes.length+' ('+el.textContent.slice(0,40)+')');
     boxes.push({x,right,top,bottom});
    }
    if(!boxes.length)problem('no readable labels');
   }
   if(volvelle.goldenFigures){
    const variants=await volvelle.goldenFigures(undefined,measure);
    for(const [name,svg] of Object.entries(variants)){
     main.innerHTML=svg;
     check(main.querySelector('svg'),null,{name,mode:'fixture'});
    }
    return {count,labels,failures,examples};
   }
   for(const [index,name] of profiles.entries()){
    const items=name?figures.map(f=>standalone
     ? {...f,source:'// volvelle.display-font: '+name+'\n// volvelle.body-font: '+name+'\n'+f.source}
     : volvelle.withBrand(f,{'display-font':name,'body-font':name})):figures;
    for(const width of widths){
     const options={width,article:true,measure,dark:index%2===1,today:'2027-01-05'};
     main.innerHTML=items.map((f,j)=>standalone
      ? volvelle.render(volvelle.parse(f.tool,f.source),width,options.dark?'dark':'light',measure)
      : volvelle.render(f,{...options,prefix:'test'+j}).svg).join('');
     if(main.childElementCount!==items.length)throw Error('Expected one drawing per figure at '+width+'px');
     const review=mode=>[...main.children].forEach((svg,j)=>check(svg,width,{name,mode,index:j,tool:items[j].tool,view:items[j].view}));
     review('original');
     if(!name)continue;
     // The recipient keeps the original coordinates and loses the local
     // face. Re-rendering with a different font would miss this failure.
     for(const node of main.querySelectorAll('[font-family]')){
      const face=node.getAttribute('font-family');
      if(face.startsWith("'"+name+"',"))node.setAttribute('font-family',face.slice(name.length+3));
     }
     review('fallback');
    }
   }
   // Separate role choices can change both the label break and the number
   // column. Compare the actual native composition alongside the reading view.
   const profile={'display-font':'Georgia','body-font':'Verdana','number-font':'Courier New'};
   const directives=Object.entries(profile).map(([k,v])=>'// volvelle.'+k+': '+v+'\n').join('');
   for(const width of widths)for(const article of standalone?[true]:[true,false]){
    const options={article,width,measure,dark:true,today:'2027-01-05'};
    main.innerHTML=figures.map((f,j)=>standalone
     ? volvelle.render(volvelle.parse(f.tool,directives+f.source),width,'dark',measure)
     : volvelle.render(volvelle.withBrand(f,profile),{...options,prefix:'roles'+j}).svg).join('');
    if(main.childElementCount!==figures.length)throw Error('Missing diagram with custom type');
    [...main.children].forEach((svg,j)=>check(svg,width,{name:'mixed',mode:article?'reading':'native',index:j,tool:figures[j].tool,view:figures[j].view}));
   }
   return {count,labels,failures,examples};
  },{figures,profiles,widths,standalone});
  console.log(engine.name(),result);
  if(!result.labels||result.failures)process.exitCode=1;
 }finally{await browser.close()}
}
