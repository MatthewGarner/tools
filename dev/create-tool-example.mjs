/* Render the live tool once, then write the article manifest/image pair and its corpus entry. */
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {selectView,validateControls,embedFragment} from '../embed/core/definition.js';
import {validateState} from '../embed/core/schema.js';
import {startServer} from './pw/session.mjs';
import {stableJSON} from './embed-interface.mjs';
const root=path.resolve(import.meta.dirname,'..');
const [tool,id,...args]=process.argv.slice(2),options={};
const replace=args.includes('--replace');if(replace)args.splice(args.indexOf('--replace'),1);
for(let i=0;i<args.length;i++){
  const key=args[i];
  if(!['--content','--view','--state','--controls','--title','--summary','--alt','--width'].includes(key)||options[key]!==undefined||!args[i+1]||args[i+1].startsWith('--'))throw Error('Unknown, duplicate or incomplete option: '+key);
  options[key]=args[++i];
}
if(!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(tool??'')||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id??'')||!options['--content'])throw Error('Usage: node dev/create-tool-example.mjs <tool-id> <example-id> --content <website/content> [--view name] [--state state.json] [--controls a,b|none] [--title text] [--summary text] [--alt text] [--width 900] [--replace]');
const width=Number(options['--width']??900);
if(!Number.isSafeInteger(width)||width<320||width>1600)throw Error('Illustration width must be 320–1600 pixels.');
const catalogue=JSON.parse(fs.readFileSync(path.join(root,'embed/catalogue.json'),'utf8')),entry=catalogue.tools.find(item=>item.id===tool);
if(!entry)throw Error('No such tool in the catalogue. Run npm run sync.');
const {definition}=await import(pathToFileURL(path.join(root,'embed/definitions',tool+'.js')));
const supplied=options['--state']?JSON.parse(fs.readFileSync(options['--state'],'utf8')):definition.initialState;
const state=validateState(definition,supplied);
const requested=options['--controls']===undefined?undefined:options['--controls']==='none'?[]:options['--controls'].split(',');
const selection=selectView(definition,options['--view'],requested);
validateControls(definition,state,selection.controls);
const content=path.resolve(options['--content']);
if(!fs.statSync(content).isDirectory())throw Error('The content directory does not exist.');
const imageRelative='assets/tool-examples/'+id+'.png',imagePath=path.join(content,imageRelative),manifestPath=path.join(content,'tool-examples',id+'.json');
const corpusPath=path.join(root,'embed/corpus',tool,id+'.json');
if(!replace)for(const file of [imagePath,manifestPath,corpusPath])if(fs.existsSync(file))throw Error('This example exists; choose a new example id or pass --replace to capture it again. Existing file: '+file);
if(replace&&!fs.existsSync(manifestPath))throw Error('--replace needs an existing example: '+manifestPath);
for(const directory of [path.join(content,'assets'),path.dirname(imagePath),path.dirname(manifestPath)]){
  fs.mkdirSync(directory,{recursive:true});
  if(fs.lstatSync(directory).isSymbolicLink())throw Error('Example output directories cannot be symlinks.');
}
const require=createRequire(path.join(root,'dev/pw/package.json'));
let chromium;
try{({chromium}=require('playwright'));}catch{throw Error('Install the browser harness first: npm ci --prefix dev/pw');}
const server=await startServer();let browser;
try{
  browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width,height:1000},deviceScaleFactor:1,colorScheme:'light',reducedMotion:'reduce',serviceWorkers:'block'}),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(server.base+entry.route+embedFragment({state,view:selection.id,controls:selection.controls}));
  await page.waitForFunction(()=>document.querySelector('#embed')?.dataset.embedState==='ready'||document.querySelector('[role="alert"]:not([hidden])'),{},{timeout:30000});
  if(await page.locator('#embed').getAttribute('data-embed-state')!=='ready')throw Error(await page.locator('[role="alert"]').innerText());
  // The accessible transcript is in collapsed details; innerText can be empty.
  const summary=(await page.locator('.embed-summary').textContent()).trim();
  const clip=await page.evaluate(async()=>{
    const stage=document.querySelector('.embed-stage');document.querySelector('#embed').style.overflow='visible';
    stage.style.maxHeight='none';stage.style.overflow='visible';
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const box=stage.getBoundingClientRect();
    return {x:box.x+scrollX,y:box.y+scrollY,width:Math.ceil(Math.max(box.width,stage.scrollWidth)),height:Math.ceil(Math.max(box.height,stage.scrollHeight))};
  });
  if(clip.width*clip.height>24000000||clip.height>20000)throw Error('This view is too large for an article illustration; use a smaller state or focused view.');
  const png=await page.screenshot({type:'png',clip,animations:'disabled',captureBeyondViewport:true});
  if(errors.length)throw Error('The illustration raised a browser error: '+errors.join('; '));
  const example={interface:1,tool:definition.id,view:selection.id,state,controls:selection.controls,title:options['--title']??definition.title+' — '+selection.view.title,summary:options['--summary']??summary,image:'/'+imageRelative,alt:options['--alt']??summary};
  for(const field of ['title','summary','alt'])if(!example[field].trim())throw Error('Provide a nonempty '+field+'.');
  fs.writeFileSync(imagePath,png);fs.writeFileSync(manifestPath,JSON.stringify(example,null,2)+'\n');
  // The corpus keeps this state readable. Run `accept` once an article publishes it.
  // A published entry is a recorded figure: re-capturing never rewrites it; use accept.
  if(!(fs.existsSync(corpusPath)&&JSON.parse(fs.readFileSync(corpusPath,'utf8')).published===true)){fs.mkdirSync(path.dirname(corpusPath),{recursive:true});fs.writeFileSync(corpusPath,stableJSON({view:selection.id,state,controls:selection.controls,published:false}));}
  console.log(JSON.stringify({manifest:manifestPath,image:imagePath,corpus:corpusPath,tool:tool,view:selection.id,pixels:[clip.width,clip.height]},null,2));
}finally{await browser?.close();server.stop();}
