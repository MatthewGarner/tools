#!/usr/bin/env node
import {readFileSync} from 'node:fs';
import {calculateNotes,trialMarkdown,sensitivityNotes,describeLinks,previewReference} from './calculate.js';
import {describe,render,tools} from '../../volvelle/api.js';
import {styleSets,readStyle} from '../../volvelle/brand.js';
import {checkMarkdown,editMarkdown,styleMarkdown} from './edit.js';

const help=`volvelle describe [tool]
volvelle check [--figure ID]
volvelle calculate [--notes]
volvelle links
volvelle relink [--markdown]
volvelle trial [--markdown]
volvelle sensitivity [--markdown]
volvelle style (--preset Journal|Press|Studio|Ledger | --file style.json) [--markdown]
volvelle edit --figure ID --set key=value [--set key=value …]
volvelle svg --figure ID [--width N] [--article] [--dark]
Check, edit and svg read Markdown on stdin and accept --today YYYY-MM-DD.`;

function run([command,...args]){
 if(command==='--help'){console.log(help);return}
 if(command==='style'){
  const [key,value,write]=args;
  if(!value||args.length>3||args.length===3&&write!=='--markdown')throw Error(help);
  let profile;
  if(key==='--preset'&&Object.hasOwn(styleSets,value))profile=styleSets[value];
  else if(key==='--file')profile=readStyle(readFileSync(value,'utf8'));
  else throw Error(help);
  const {markdown,...report}=styleMarkdown(readFileSync(0,'utf8'),profile);
  if(write)process.stdout.write(markdown);
  else console.log(JSON.stringify(report));
  return;
 }
 if(command==='sensitivity'){
  if(args.length&&(args.length!==1||args[0]!=='--markdown'))throw Error(help);
  const {notes,...settings}=JSON.parse(readFileSync(0,'utf8'));
  const result=sensitivityNotes(notes,settings);
  if(args.length){
   if(!result.markdown)throw Error(result.chartIssue||'Choose one or more ranges for the chart.');
   process.stdout.write(result.markdown);
  }else console.log(JSON.stringify(result));
  return;
 }
 if(command==='links'){
  if(args.length)throw Error(help);
  console.log(JSON.stringify(describeLinks(JSON.parse(readFileSync(0,'utf8')))));
  return;
 }
 if(command==='trial'||command==='relink'){
  if(args.length&&(args.length!==1||args[0]!=='--markdown'))throw Error(help);
  const {notes,change}=JSON.parse(readFileSync(0,'utf8'));
  if(!change)throw Error('Supply a change with the expected source.');
  const {markdown,source,...report}=(command==='trial'?trialMarkdown:previewReference)(notes,change);
  if(args.length)process.stdout.write(markdown);
  else console.log(JSON.stringify(report));
  return;
 }
 if(command==='calculate'){
  if(args.length&&(args.length!==1||args[0]!=='--notes'))throw Error(help);
  const text=readFileSync(0,'utf8');
  const report=calculateNotes(args.length?JSON.parse(text):{'':text});
  console.log(JSON.stringify(report));
  if(!report.verified)process.exitCode=1;
  return;
 }
 if(command==='describe'&&args.length<=1){
  console.log(JSON.stringify(args.length?describe(args[0]):tools.map(describe)));
  return;
 }
 if(!['check','edit','svg'].includes(command))throw Error(help);
 const options={},changes=[];
 let id;
 for(let i=0;i<args.length;i++){
  const arg=args[i];
  if(arg==='--figure'&&!id){
   id=args[++i];
   if(!id)throw Error('Provide a figure ID.');
  }else if(arg==='--today'&&!options.today){
   const day=args[++i];
   if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day)throw Error('Use a calendar date as YYYY-MM-DD.');
   options.today=day;
  }else if(command==='edit'&&arg==='--set'){
   const pair=/^([^=]+)=(.*)$/.exec(args[++i]||'');
   if(!pair)throw Error('Use --set key=value.');
   changes.push(pair.slice(1));
  }else if(command==='svg'&&arg==='--width'&&!options.width){
   options.width=Number(args[++i]);
   if(!Number.isInteger(options.width)||options.width<240||options.width>8192)throw Error('Use a width from 240 to 8192.');
  }else if(command==='svg'&&arg==='--dark')options.dark=true;
  else if(command==='svg'&&arg==='--article')options.article=true;
  else throw Error(help);
 }
 if(!id&&command!=='check')throw Error('Select a figure with --figure ID.');
 const text=readFileSync(0,'utf8');
 const pending=links=>links.some(l=>l.status!=='reviewed');
 if(command==='edit'){
  const {markdown,report,connections}=editMarkdown(text,id,changes,options);
  process.stdout.write(markdown);
  if(report.warnings.length||pending(connections)){
   console.error(JSON.stringify({id,report,connections}));
   process.exitCode=1;
  }
  return;
 }
 const doc=checkMarkdown(text,options);
 const unread=(doc.unread||[]).map(b=>' Line '+b.line+': '+b.message).join('');
 if(!doc.figures.length)throw Error(unread.trim()||'No Volvelle figures found. Use “volvelle calculate” for metrics and for a tree with a goal, a link, a plan or a test.');
 const match=id&&doc.figures.find(f=>f.figure.id===id);
 if(id&&!match)throw Error('Unknown figure “'+id+'”.'+unread);
 if(command==='svg'){
  process.stdout.write(render(match.figure,options).svg);
  if(match.report.warnings.length)console.error(JSON.stringify(match.report));
 }else console.log(JSON.stringify(match||doc));
 if(match?match.report.warnings.length:doc.unread||doc.figures.some(f=>f.report.warnings.length)||pending(doc.connections))process.exitCode=1;
}
try{run(process.argv.slice(2))}
catch(error){console.error(JSON.stringify({error:error.message}));process.exitCode=2}
