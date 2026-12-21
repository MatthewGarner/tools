#!/usr/bin/env node
// Independent of the downloadable reader. Input is explicit Markdown on
// stdin. A reference inside that text never grants permission to read a file.
import {readFileSync} from 'node:fs';
import {futures} from '../decisions/futures.js';
try{
 const flags=process.argv.slice(2);
 if(flags.length&&(flags.length!==1||flags[0]!=='--markdown'))throw Error('Use node dev/decision-study.mjs [--markdown] < request.json');
 const request=JSON.parse(readFileSync(0,'utf8'));
 const {notes,...settings}=request;
 let result=request.kind==='contrast'?await (await import('../decisions/switch-model.js')).replayContrast(request):
  request.kind==='experiments'||request.kind==='followup'?
  (await import('../decisions/experiment-model.js')).compareExperiments(notes,settings):
  futures(request);
 if(request.kind==='followup'){
  const {planFollowUp}=await import('../decisions/stopping-model.js');
  const {stoppingBrief}=await import('../decisions/stopping-handoff.js');
  const plan=planFollowUp(result,settings);
  result={study:result,plan,markdown:stoppingBrief(result,plan)};
 }
 if(flags.length){
  if(!result.markdown)throw Error(result.chartIssue||'A simulation is required to export a chart.');
  process.stdout.write(result.markdown);
 }else console.log(JSON.stringify(result));
}catch(error){
 console.error(error.message);process.exitCode=2;
}
