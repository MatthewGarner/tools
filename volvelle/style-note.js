import {load,tools} from './v1.js';
import {styleBlocks,applyNoteStyle} from './markdown-style.js';
import {stylePanel} from './note-style-panel.js';
import {names} from './diagrams/fences.js';
import {parse} from './diagrams/model.js';
import {measure} from '../assets/app-common.js';
import {loadChapterFonts} from '../assets/chapter-font-loader.js';

export async function previewNote(markdown,current,commit){
 const {blocks}=styleBlocks(markdown);
 const figures=blocks.map(({figure},i)=>({...figure,i,
  caption:figure.source.match(/^title:\s*(.+)$/im)?.[1]||figure.id||names[figure.tool.slice(9)]||figure.tool
 }));
 const families=[...new Set(figures.map(f=>f.tool))];
 const engines=new Map(),entries=new Map();
 let drawCalculation,calculationProof,render;
 const prepare=async tool=>engines.set(tool,await load(tool));
 const charts=families.some(t=>t.startsWith('volvelle-'));
 const calculations=figures.filter(f=>['metrics','decision'].includes(f.tool));
 // Only load readers that this note uses. Never follow note references
 // onto disk. Cross-note values are labelled as unavailable in the proof.
 await Promise.all([
  loadChapterFonts().catch(()=>{}),
  ...families.filter(t=>tools.includes(t)).map(prepare),
  charts&&import('./diagrams/render.js').then(m=>{render=m.render}),
  calculations.length&&Promise.all([
   import('./metric-decision.js'),import('./metric-decision-view.js'),import('./style-calculations.js')
  ]).then(([model,view,styles])=>{
   const records=model.resolveCalculations(new Map([['',calculations]]));
   calculations.forEach((f,i)=>entries.set(f.i,records[i]));
   drawCalculation=view.drawCalculation;
   calculationProof=styles.calculationProof;
  })
 ]);
 if(!current())return;
 const adapter=tool=>engines.get(tool);
 await stylePanel({figures,adapter,current,plural:'figures',all:true,
  drawProof(proof,next,ctx){
   if(engines.has(next.tool)){
    const {svg}=adapter(next.tool).render(next,{...ctx,measure});
    proof.innerHTML=svg;
   }else if(entries.has(next.i)){
    const entry=entries.get(next.i);
    if(entry.error)throw Error(entry.error);
    calculationProof(proof,entry,next.profile,next.source,ctx.dark,drawCalculation);
   }else{
    proof.innerHTML=render(parse(next.tool,next.source),ctx.width,ctx.dark?'dark':'light',measure);
   }
  },
  commit(profile,all,selection){
   commit(applyNoteStyle(markdown,profile,adapter,{only:all?undefined:selection}));
  }
 });
}
