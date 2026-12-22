import test from 'node:test';
import assert from 'node:assert/strict';
import {figureVariants} from '../dev/figure-variants.mjs';
import {render, estimate, withBrand, readBrand} from './api.js';
import {SCHEMES} from '../assets/schemes.js';
import {isNumberLabel,faces} from '../assets/typography.js';
import {examples} from './diagrams/examples.js';
import {fences,parse as diagram,render as draw} from './diagrams/index.js';

const profile={'display-font':'Baskerville','body-font':'Verdana','number-font':'Courier New'};
const today='2027-01-05';
function check(svg,dark){
  assert.doesNotMatch(svg,/NaN|Infinity|="undefined"/);
  assert.ok(svg.toUpperCase().includes(SCHEMES.house[+dark][0]),'house paper');
  assert.match(svg,/DM Sans/);
  const sizes=Array.from(svg.matchAll(/font-size="([\d.]+)"/g),m=>Number(m[1]));
  assert.ok(sizes.length&&Math.min(...sizes)>=12,'minimum label size '+Math.min(...sizes));
}

for(const [name,variant] of figureVariants())test('figure identity in both hosts · '+name,()=>{
  // The only number on these figures is in the tool's own line, so ask for it.
  const f=/^(why\.ost|map|wardley\.map)/.test(name)?{...variant,source:'verdict: auto\n'+variant.source}:variant;
  const custom=withBrand(f,profile);
  for(const [key,value] of Object.entries(profile))assert.equal(readBrand(custom)[key],value);
  for(const [width,dark] of [[260,false],[390,true],[720,false],[1240,true]])for(const article of [false,true]){
    const options={today,width,dark,article};
    const original=render(f,options),styled=render(custom,options);
    check(original.svg,dark);
    assert.equal(styled.view,original.view);
    for(const svg of [original.svg,styled.svg]){
      const w=Number(svg.match(/viewBox="0 0 ([\d.]+)/)[1]);
      if(article)assert.ok(w<=width&&w>=Math.min(width,720),'reader should use the available column at '+width+', got '+w);
    }
    assert.match(styled.svg,/Verdana/);
    assert.match(styled.svg,/Baskerville/);
    // A delivery ledger of unnumbered textual claims has no quantity.
    if(name!=='why.map')assert.match(styled.svg,/Courier New/);
    assert.equal(render(f,options).svg,original.svg,'the next figure must not inherit the previous style');
  }
});

test('standalone drawings follow House unless given explicit brand settings',()=>{
  for(const language of fences)for(const dark of [false,true]){
    const model=diagram(language,examples[language]);
    check(draw(model,dark?360:720,dark?'dark':'light',estimate),dark);
  }
});

test('a dependency missing from a Wardley map keeps its ghost, diagnostics and type',()=>{
  const f=withBrand({tool:'wardley',source:'anchor: Reader\nReader -> Missing'},profile);
  const {svg,warnings}=render(f,{article:true,width:720});
  assert.match(svg,/data-volvelle-fallback="unresolved-dependency"/);
  assert.match(svg,/Missing/);
  assert.match(svg,/Verdana/);
  assert.match(warnings.join(' '),/undeclared/);
});

test('quantity labels follow numbers, prose with digits stays prose',()=>{
  for(const label of ['1.3 GWh','12.8 Hz','6 hours','90%','£25k','2026-12-18','4 days','17 items'])assert.ok(isNumberLabel(label),label);
  for(const label of ['Phase 2','2 proposals remain','Version 4'])assert.ok(!isNumberLabel(label),label);
  const f=faces({'body-font':'Verdana','number-font':'Verdana'});
  assert.equal(f.sans,f.number);
});
