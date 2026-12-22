import {test} from 'node:test';
import assert from 'node:assert/strict';
import {describe,estimate,render,specimen,tools} from '../../volvelle/api.js';
import {examples} from '../../volvelle/diagrams/examples.js';
import {fences} from '../../volvelle/diagrams/fences.js';
import {parse} from '../../volvelle/diagrams/model.js';
import {render as drawDiagram} from '../../volvelle/diagrams/render.js';
import {calculationTypes} from '../../volvelle/metric-info.js';
import {resolveCalculations} from '../../volvelle/metric-decision.js';
import {canSlide,drawEntry} from '../../volvelle/calculation-drawing.js';
import {calculationExamples} from './slide-examples.mjs';
import {fitSlide,slideArea,slideSizes,inches,smallestType} from '../../volvelle/slide.js';

const today='2027-01-05';
const draw=figure=>size=>render(figure,{...size,today});
const close=(a,b,what)=>assert.ok(Math.abs(a-b)<1e-6,what+': '+a+' and '+b);
// Read the placed drawing back from the markup instead of trusting the fit.
function placed(svg){
 const [outer,inner]=[...svg.matchAll(/<svg\b[^>]*>/g)].map(([tag])=>name=>tag.match(new RegExp('\\s'+name+'="([^"]+)"'))[1]);
 const [,,w,h]=inner('viewBox').split(' ').map(Number);
 return {page:[outer('width'),outer('height')].map(Number),x:+inner('x'),y:+inner('y'),width:+inner('width'),height:+inner('height'),w,h};
}

test('a slide keeps its exact size and never stretches or crops the figure',()=>{
 for(const tool of ['roadmap','tree'])for(const [key,size] of Object.entries(slideSizes)){
  const at=placed(fitSlide(draw(specimen(tool)),size).svg),what=tool+' '+key;
  assert.deepEqual(at.page,[size.width,size.height],what);
  close(at.width/at.w,at.height/at.h,what+' scales evenly');
  assert.ok(at.x>=16-1e-6&&at.y>=16-1e-6,what+' keeps a margin');
  close(at.x*2+at.width,size.width,what+' is centred across');
  close(at.y*2+at.height,size.height,what+' is centred down');
 }
});

test('the example figures stay readable and use the room on a full slide',()=>{
 for(const tool of ['roadmap','tree'])for(const [key,size] of Object.entries(slideSizes)){
  const slide=fitSlide(draw(specimen(tool)),size),what=tool+' '+key+' '+slide.points.toFixed(1)+'pt '+slide.cover.toFixed(2);
  assert.ok(slide.legible,what);
  if(key!=='half')assert.ok(slide.cover>.85&&slide.points>9,what);
 }
});

test('the reported type size is the drawn size in points',()=>{
 // 12px type on a 600 × 400 drawing. The wide page leaves 688 of its 720
 // pixels for the height: 688 / 400 × 12 × 3/4 = 15.48pt.
 const box='<svg viewBox="0 0 600 400"><rect fill="#123456"/><text font-size="12">a</text><text font-size="30">b</text></svg>';
 const slide=fitSlide(()=>({svg:box}),slideSizes.wide);
 close(slide.points,15.48,'points');
 assert.match(slide.svg,/<rect width="100%" height="100%" fill="#123456"\/>/);
});

test('a crowded figure is refused, not shrunk',()=>{
 const work=['NOW','NEXT','LATER'].flatMap(h=>[h,...Array.from({length:16},(_,i)=>'Lane '+(i%4+1)+': '+h+' piece of work number '+(i+1)+' [doing]')]);
 const slide=fitSlide(draw({tool:'roadmap',source:'title: Everything\n'+work.join('\n')}),slideSizes.wide);
 assert.equal(slide.legible,false,slide.points.toFixed(1)+'pt');
 assert.ok(slide.points<smallestType);
});

test('the wide drawing replaces the layout in the note only when it is clearly better',()=>{
 // The same drawing at every width, so only the layout can decide.
 const at=type=>`<svg viewBox="0 0 1280 720"><text font-size="${type}">a</text></svg>`;
 const pick=wide=>fitSlide(({article})=>({svg:at(article?12:wide)}),slideSizes.wide).article;
 assert.equal(pick(13),true);
 assert.equal(pick(15),false);
});

test('a figure can go under the title of the slide',()=>{
 assert.equal(inches(slideArea('wide')),'13.33 × 7.5 in');
 assert.equal(inches(slideArea('wide',false)),'13.33 × 6 in');
 const roadmap=specimen('roadmap'),tree=specimen('tree');
 const views=['grid','board','focus','register'].map(view=>({...roadmap,view}));
 for(const figure of [...views,tree])for(const article of [true,false])for(const width of [420,1200]){
  const text=title=>render(figure,{width,article,title,today}).svg.replace(/<title>.*?<\/title>|<desc>.*?<\/desc>/g,'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
  const what=[figure.view??'tree',article,width].join(' '),own=figure.tool==='tree'?/The value of a pilot/:/The next six weeks|Pilot first/;
  assert.match(text(true),own,what);
  assert.doesNotMatch(text(false),own,what);
  assert.doesNotMatch(text(false),/Roadmap|Your roadmap|Decision tree/,what+' has no stand-in title');
  assert.match(text(false),/2027-01-05/,what+' keeps the date');
 }
 // With the date hidden too there is nothing above the work.
 const bare={...roadmap,source:roadmap.source.replace(/^date:.*$/m,'date: off')};
 assert.match(render(bare,{width:1200,title:false}).svg,/^<svg[^>]* height="\d+"/);
});

test('a slide without a background keeps the paper inside its marks',()=>{
 const box='<svg viewBox="0 0 600 400"><rect width="600" height="400" fill="#ffffff"/><circle fill="#ffffff"/><text font-size="12">a</text></svg>';
 const {svg}=fitSlide(()=>({svg:box}),slideSizes.wide,{transparent:true});
 assert.doesNotMatch(svg,/<rect/);
 assert.match(svg,/<circle fill="#ffffff"\/>/);
 for(const tool of ['roadmap','tree'])for(const size of Object.values(slideSizes)){
  const opaque=fitSlide(draw(specimen(tool)),size).svg,clear=fitSlide(draw(specimen(tool)),size,{transparent:true}).svg;
  // One is the slide, one the drawing's own full-size paper.
  assert.equal(opaque.match(/<rect\b/g).length-(clear.match(/<rect\b/g)?.length??0),2,tool+' '+size.name);
 }
});

test('an authored conclusion reaches every slide size',()=>{
 for(const tool of ['roadmap','tree'])for(const size of Object.values(slideSizes)){
  const f=specimen(tool),source='verdict: Zebra\n'+f.source.replace(/^verdict:.*\n/m,'');
  assert.match(fitSlide(draw({...f,source}),size).svg,/Zebra/,tool+' '+size.name);
 }
});

// Every language the plugin can register, from its own registry. A new figure
// type arrives here by itself and has to meet the same rules.
const marker='Quokka ledger',titled=source=>/^title:/m.test(source)?source.replace(/^title:.*$/m,'title: '+marker):'title: '+marker+'\n'+source;
const everyFigure=[
 ...tools.flatMap(tool=>{
  const f=specimen(tool),figure={...f,source:titled(f.source)};
  const views=Object.keys(describe(tool).views??{});
  return [[tool,figure,true],...views.map(view=>[tool+' '+view,{...figure,view},false])];
 }).map(([name,figure,usual])=>[name,options=>render(figure,{...options,today}).svg,usual]),
 ...fences.map(fence=>{
  assert.ok(examples[fence],fence+' needs an example in volvelle/diagrams/examples.js');
  const model=parse(fence,titled(examples[fence]));
  return [fence,({width,title})=>drawDiagram(model,width,'light',undefined,title),true];
 }),
 ...calculationTypes.map(tool=>{
  const records=calculationExamples.filter(e=>e.tool===tool);
  assert.ok(records.length,tool+' needs an example in volvelle/REFERENCE.md');
  // The last example of each type stands alone, with no linked input.
  const [entry]=resolveCalculations(new Map([['',[{tool,source:titled(records.at(-1).source)}]]]));
  assert.equal(entry.error,undefined,tool+': '+entry.error);
  return [tool,options=>drawEntry(entry,{...options,measure:estimate}).svg,true];
 })
];
const words=svg=>new Set(svg.replace(/<title>.*?<\/title>|<desc>.*?<\/desc>/gs,'').replace(/<[^>]+>/g,' ').match(/[\p{L}\d]+/gu));

test('every figure type fits a widescreen slide at a readable size',()=>{
 for(const [name,svg,usual] of everyFigure){
  if(!usual)continue;
  const slide=fitSlide(options=>({svg:svg({...options,title:true})}),slideSizes.wide);
  assert.ok(slide.legible,name+' draws its smallest text at '+slide.points.toFixed(1)+'pt');
  assert.ok(slide.points<=18+1e-6,name+' is blown up to '+slide.points.toFixed(1)+'pt');
 }
});

test('every figure type leaves out its title without putting another in its place',()=>{
 for(const [name,svg] of everyFigure)for(const article of [true,false])for(const width of [420,1200]){
  const [on,off]=[true,false].map(title=>words(svg({width,article,title}))),what=[name,article?'reading':'wide',width].join(' ');
  assert.ok(!off.has('Quokka')&&!off.has('ledger'),what+' still draws its title');
  assert.deepEqual([...off].filter(word=>!on.has(word)),[],what+' adds words');
  assert.ok(off.size>3,what+' is empty');
 }
});

test('a calculation with an unchecked input has no slide',()=>{
 const note=(tool,source)=>resolveCalculations(new Map([['',[{tool,source}]]]))[0];
 assert.equal(canSlide(note('metrics','id: a\nShare = 0.6')),true);
 assert.equal(canSlide(note('metrics','id: a\nShare = 0.6 live [[#gone]]')),false);
 assert.equal(canSlide(note('metrics','id: a\nShare = Missing * 2')),false);
 const linked=calculationExamples.find(e=>e.tool==='decision'&&/ live \[\[/.test(e.source)).source;
 const alone=note('decision',linked);
 assert.equal(alone.error,undefined);
 assert.equal(canSlide(alone),false,'its linked metric is not in this note');
});
