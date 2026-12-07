import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {planInterface,writePlan,acceptEntry} from './embed-interface.mjs';
import {loadDefinitions} from './embed-registry.mjs';
import {frozenGraph,graphDigest} from './embed-graph.mjs';
export async function main(args=process.argv.slice(2),root=path.resolve(import.meta.dirname,'..')){
 const [command='check',...rest]=args;
 if(command==='inspect'){
  for(const item of await loadDefinitions(root)){const graph=frozenGraph(root,[item.file]);console.log(item.id+': '+graph.size+' model/assets, '+[...graph.values()].reduce((sum,b)=>sum+b.length,0)+' bytes, '+graphDigest(graph).slice(0,12));}
  return;
 }
 if(command==='accept'){
  const [address,flag,article,...extra]=rest;
  if(flag!=='--article'||extra.length)throw Error('Usage: node dev/embed-catalogue.mjs accept <tool>/<name> --article <slug>');
  const entry=await acceptEntry(root,address,article);console.log('Accepted '+address+' for '+article+' ('+entry.digest.slice(0,12)+').');return;
 }
 if(!['check','sync'].includes(command)||rest.length)throw Error('Usage: node dev/embed-catalogue.mjs inspect|check|sync|accept <tool>/<name> --article <slug>');
 const plan=await planInterface(root);writePlan(root,plan,{check:command==='check'});
 console.log((command==='sync'?'Synced ':'Verified ')+plan.catalogue.tools.length+' live tool routes.');
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url)main().catch(error=>{console.error(error.message);process.exitCode=1;});
