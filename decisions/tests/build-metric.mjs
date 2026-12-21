import {test} from 'node:test';
import assert from 'node:assert/strict';
import {metricBlock,appendCalculation,comparisonBlock,nextID,estimateUse} from '../build-metric.js';
import {calculationsIn,resolveCalculations} from '../../volvelle/metric-decision.js';

const read=text=>resolveCalculations(new Map([['Work',calculationsIn(text)]]));
const interest={id:'interest',title:'Early interest',first:'Interested',value:'3',unit:'people',op:'/',second:'Asked',other:'5',measure:'people'};
const decision={question:'Run an evening service?',option:'Start now',alternative:'Wait',currency:'£',win:'900',loss:'-100',fixed:'300'};

test('turn a ratio into a live choice without replacing the original note',()=>{
 const text=appendCalculation('# Survey\r\n\r\nWe asked five people.\r\n',metricBlock(interest));
 const [estimate]=read(text);
 assert.equal(estimateUse(estimate),'chance');
 const note=appendCalculation(text,comparisonBlock(estimate,decision));
 assert.ok(note.startsWith(text));
 assert.doesNotMatch(note,/(?<!\r)\n/);
 const [input,choice]=read(note);
 assert.equal(input.usedBy.length,1);
 assert.equal(choice.now.value,500);
 const [,changed]=read(note.replace('Interested = 3','Interested = 1'));
 assert.equal(changed.now.choice,'Wait');
 assert.equal(changed.before.choice,'Start now');
});

test('a result can feed another calculation and a monetary option, preserving units',()=>{
 const text=metricBlock({id:'volume',title:'Hours',first:'Hours',value:'8',unit:'hours'});
 assert.equal(estimateUse(read(text)[0]),'');
 const next=appendCalculation(text,metricBlock({id:'total',title:'Net value',first:'Hours',value:8,unit:'hours',from:'volume',op:'*',second:'Net per hour',other:12,measure:'€/hours'}));
 const [,input]=read(next);
 assert.equal(estimateUse(input),'amount');
 const [,cost,choice]=read(appendCalculation(next,comparisonBlock(input,decision)).replace('Hours = 8 hours','Hours = 35 hours'));
 assert.equal(cost.result.value,420);
 assert.equal(choice.currency,'€');
 assert.equal(choice.now.value,420);
 assert.equal(choice.before.value,300);
});

test('protect existing connections and reject units, invalid arithmetic, ambiguous markup and incomplete notes',()=>{
 const broken=read(metricBlock({...interest,from:'missing'}));
 assert.equal(estimateUse(broken[0]),'');
 assert.equal(nextID(broken,'Work','Missing'),'missing-2');
 assert.equal(nextID(broken,'Work','Interest'),'interest-2');
 for(const changes of [{other:'0'},{op:'+',measure:'hours'},{first:'A\nB'},{unit:'people live [[#a]]'},{title:'X\nid: y'},{value:'Infinity'}])
  assert.throws(()=>metricBlock({...interest,...changes}));
 assert.throws(()=>appendCalculation('```js\nunfinished',metricBlock(interest)));
 assert.throws(()=>appendCalculation((metricBlock(interest)+'\n').repeat(32),metricBlock(interest)));
 const [estimate]=read(metricBlock(interest));
 for(const patch of [{option:'One: 500'},{option:'One (p=0.9)'},{question:'Choice\nX'},{fixed:''},{currency:'0'}])
  assert.throws(()=>comparisonBlock(estimate,{...decision,...patch}));
});
