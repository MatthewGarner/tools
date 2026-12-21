import {test} from 'node:test';
import assert from 'node:assert/strict';
import {savedTables} from '../reopen-table.js';
import {encodeHash} from '../../assets/series.js';
import {start} from '../../rank/decision-start.js';

const origin='https://preview.example';
const offers=start('offers'),capacity=start('capacity',offers);
const link=(hash,host=origin)=>'[live table]('+host+'/rank/#'+hash+')';

test('reopen a saved local copy, leaving examples and duplicate links alone',async()=>{
 const [a,b]=await Promise.all([encodeHash(offers),encodeHash(capacity)]);
 const text=['~~~text',link(a),'~~~',link(b,'https://tools.matthewgarner.me'),link(a)+' '+link(a,'')].join('\r\n');
 const {tables,skipped}=await savedTables(text,origin);
 assert.equal(skipped,false);
 assert.deepEqual(tables.map(t=>[t.name,t.href,t.line]),[
  ['capacity plan','/rank/#'+b,4],['priorities','/rank/#'+a,5],
 ]);
});

test('foreign destinations, malformed fragments and repaired models do not become links',async()=>{
 const a=await encodeHash(offers);
 const rejected=[
  link(a,origin+'.invalid'),link(a,origin+'@evil.invalid'),link(a,'//evil.invalid'),
  link(a).replace('/rank/','/rank/?origin=evil'),link(a+'#other'),link('z:bad'),link('x'.repeat(24_001)),
  ...await Promise.all([
   {},{...offers,via:'elsewhere'},{...offers,k:0},{...offers,w:'oops'},{...offers,i:[[null]]},
   {...capacity,u:{c:0,i:[]}}, {...capacity,m:'unknown'},
   {...offers,c:[['C',{toString:null}]]},{...capacity,u:{...capacity.u,unknown:true}},
  ].map(async s=>link(await encodeHash(s)))),
 ];
 for(const bad of rejected)assert.deepEqual(await savedTables(bad,origin),{tables:[],skipped:true});
 const ok=await savedTables(rejected[0]+' '+link(a),origin);
 assert.equal(ok.tables.length,1);
 assert.equal(ok.skipped,true);
});

test('bound the number of compressed states inspected per note',async()=>{
 const links=await Promise.all(Array.from({length:9},async(_,i)=>link(await encodeHash({...offers,w:i}))));
 const result=await savedTables(links.join('\n'),origin);
 assert.equal(result.tables.length,8);
 assert.equal(result.skipped,true);
});
