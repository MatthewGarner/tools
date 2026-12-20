// Build the public downloads from one checkout. Use only known files in
// disposable staging directories. There are no upload or vault operations.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {chmodSync,copyFileSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,utimesSync,writeFileSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {example,ids,lanternIds,specimen} from '../../volvelle/catalog.js';
import {connect} from '../../volvelle/document.js';
import {markdown} from '../../volvelle/notation.js';
import {examples} from '../../volvelle/diagrams/examples.js';
import {markdown as diagram} from '../../volvelle/diagrams/model.js';
import {example as club,note,launch,record,change} from '../../volvelle/launch-model.js';
import {analyse,defaults} from '../../volvelle/buses-model.js';
import {note as busesNote} from '../../volvelle/buses-note.js';
import {parse} from '../../bets/parse.js';
import {candidates,chooseFunding,fundedModel} from '../../bets/funding.js';
import {simulate} from '../../bets/engine.js';
import {editions,editionRules} from '../../bets/funding-inputs.js';
import {riskReading,fundingRecord} from '../../bets/funding-record.js';
import {publish} from '../../volvelle/portable.js';

const root=fileURLToPath(new URL('.',import.meta.url));
const {version}=JSON.parse(readFileSync(root+'manifest.json'));
const plugin=JSON.parse(readFileSync(root+'../volvelle-markdown/manifest.json'));
if(version!==plugin.version||!/^\d+\.\d+\.\d+$/.test(version)||plugin.id!=='volvelle-figures')
 throw Error('Check the package and plugin manifests before building Volvelle.');
const out=resolve(process.argv[2]||root+'dist/release-'+version);
mkdirSync(out,{recursive:true});
if(readdirSync(out).length)throw Error('Choose an empty release directory.');
const stage=mkdtempSync(join(tmpdir(),'volvelle-downloads-'));
const output=name=>join(out,name);
try{
 execFileSync(process.execPath,[root+'../volvelle-markdown/build.mjs',stage]);
 execFileSync(process.execPath,[root+'pack.mjs',out]);
 const notices=['OFL-DM-Sans.txt','OFL-Instrument-Serif.txt'];
 const pluginFiles=['main.js','manifest.json',...notices];
 function archive(name,dir,entries){
  const files=entries.map(file=>dir+'/'+file);
  for(const file of files){
   const src=join(stage,file);
   chmodSync(src,0o644);
   // File times and the builder's local timezone must not affect the zip.
   utimesSync(src,946684800,946684800);
  }
  execFileSync('zip',['-Xq',output('Volvelle-'+name+'-'+version+'.zip'),...files],{
   cwd:stage,env:{...process.env,TZ:'UTC'}
  });
 }
 archive('Obsidian',plugin.id,pluginFiles);
 archive('browser','browser',['volvelle-markdown.mjs',...notices]);
 for(const name of pluginFiles)copyFileSync(join(stage,plugin.id,name),output(name));

 // The same nine editable figures power the Markdown and offline HTML.
 let figures=ids.map(tool=>({...specimen(tool),id:tool}));
 const at=tool=>figures.findIndex(f=>f.tool===tool);
 for(let i=1;i<lanternIds.length;i++)figures=connect(figures,at(lanternIds[i-1]),at(lanternIds[i]));
 const brief={...example,brief:true,figures};
 writeFileSync(output('Volvelle-reading.md'),markdown(brief)+'\n');
 writeFileSync(output('Volvelle-reading.html'),await publish(brief,{today:'2027-01-05'},url=>readFile(url)));

 const notes=Object.entries(examples).map(([info,source])=>diagram(info,source));
 writeFileSync(output('Volvelle-bus-service.md'),'# Standalone Volvelle examples\n\n'+
  'Explore a Saturday bus service, library branches, conservation work and other fictional decisions. Each diagram stands alone. Changes in one example leave the others untouched.\n\n'+notes.join('\n\n')+'\n');
 const january=launch(club);
 const decision=record(january,{date:'2027-01-15',action:'Launch',review:'2027-07-15',
  reason:'Our first cohort looks promising. At this price the pilot would cost more than its information is worth.'});
 const july=change(january,{chance:20});
 const prompt='## July review\n\nSuppose only a fifth of comparable cohorts retained enough members. Would you launch the next cohort? Change the live Chance from 0.2 to 0.6 and compare it with January. The new estimate is a judgement about future retention.';
 writeFileSync(output('Volvelle-reading-club.md'),note(july,[decision,prompt]));
 writeFileSync(output('Volvelle-Saturday-buses.md'),busesNote(analyse(defaults)));
 const model=parse(editions),result=chooseFunding(candidates(model),editionRules);
 const risk=[result.best,result.next].map(set=>riskReading(simulate(fundedModel(set))));
 writeFileSync(output('Volvelle-funding.md'),fundingRecord({model,result,risk,source:editions,
  reason:'Ask whether an extra £1,000 in expected return justifies the chance of losing money.'}));
 const checksums=readdirSync(out).sort().map(file=>
  createHash('sha256').update(readFileSync(output(file))).digest('hex')+'  '+file+'\n');
 writeFileSync(output('SHA256SUMS'),checksums.join(''));
 console.log('Volvelle',version,out);
}finally{
 rmSync(stage,{recursive:true,force:true});
}
