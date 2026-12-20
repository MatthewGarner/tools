// CLI has one input stream. Source / diagram output and diagnostics never mix.
import {readFileSync} from 'node:fs';
import {tools,format,check,change,render,describe,links,readDocument,markdown} from './api.js';
import {publish,fontCSS} from './portable.js';
import {encodeHash} from '../assets/series.js';

const [tool,...args]=process.argv.slice(2);
const help='node volvelle/volvelle.mjs <'+tools.join('|')+'|document> [--set key=value] [--source|--markdown|--link|--svg [--article]|--html|--review|--json] < figure.dsl';
const load=url=>readFileSync(url);
async function run(){
 if(tool==='--help'){console.log(help);return}
 if(tool==='--describe'){console.log(JSON.stringify(tools.map(describe)));return}
 const multi=tool==='document';
 if(!multi&&!tools.includes(tool))throw Error(help);
 if(!multi&&args.length===1&&args[0]==='--describe'){console.log(JSON.stringify(describe(tool)));return}
 const opts={},edits=[];
 let output,select;
 for(let i=0;i<args.length;i++){
  const arg=args[i];
  if(arg==='--set'){
   const pair=/^([a-zA-Z0-9.-]+)=(.*)$/.exec(args[++i]||'');
   if(!pair)throw Error(help);
   edits.push(pair.slice(1));
  }else if(arg==='--figure'&&multi){
   select=args[++i];if(!select)throw Error('Provide a figure ID.');
  }else if(arg==='--today'){
   const day=args[++i];
   if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day)throw Error('Use a calendar date as YYYY-MM-DD.');
   opts.today=day;
  }else if(arg==='--width'){
   opts.width=Number(args[++i]);
   if(!Number.isInteger(opts.width)||opts.width<240||opts.width>8192)throw Error('Use a width from 240 to 8192.');
  }else if(arg==='--dark')opts.dark=true;
  else if(arg==='--article')opts.article=true;
  else if(!output&&['--markdown','--source','--link','--svg','--html','--review','--json'].includes(arg))output=arg;
  else throw Error(help);
 }
 const text=readFileSync(0,'utf8');
 const {figures,meta}=await readDocument(text,multi?undefined:tool);
 if(!multi&&figures.length!==1)throw Error('Use document for multiple figures.');
 if(!multi&&figures[0].tool!==tool)throw Error('Input is a '+figures[0].tool+' diagram.');
 const index=select?figures.findIndex(f=>f.id===select):figures.length===1?0:-1;
 if(select&&index<0)throw Error('Unknown figure “'+select+'”.');
 if(index<0&&(edits.length||output==='--source'||output==='--svg'))throw Error('Use --figure ID to select one figure.');
 for(const [key,value] of edits)figures[index]=change(figures[index],key,value);
 const doc={format,...meta,figures},f=figures[index];
 const results=figures.map(item=>({...check(item,opts),...(item.id?{id:item.id}:{})}));
 const connections=links(figures);
 const report=multi?{format,figures:results,connections}:results[0];
 const warnings=results.some(r=>r.warnings.length)||connections.some(e=>e.status!=='reviewed');
 switch(output){
 case '--json':console.log(JSON.stringify(doc,null,2));break;
 case '--source':process.stdout.write(f.source);break;
 case '--markdown':console.log(markdown(doc));break;
 case '--link':console.log('/volvelle/#open/'+await encodeHash(doc));break;
 case '--review':
  if(!doc.brief)throw Error('Use --review with a strategy brief.');
  opts.review=true;
  // fall through
 case '--html':console.log(await publish(doc,opts,load));break;
 case '--svg':{
  const css=await fontCSS(load);
  console.log(render(f,opts).svg.replace(/<svg[^>]*>/,s=>s+'<style>'+css+'</style>'));
  break;
 }
 default:console.log(JSON.stringify(report));
 }
 if(warnings){
  if(output)console.error(JSON.stringify(report));
  process.exitCode=1;
 }
}
run().catch(err=>{console.error(JSON.stringify({error:err.message}));process.exitCode=2});
