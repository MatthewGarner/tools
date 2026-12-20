import {stylePanel} from './note-style-panel.js';
import {withBlockStyle} from './block-style.js';
import {calculationColours} from './calculation-style.js';
import {rewriteCalculations} from './style-source.js';

export function styleCalculations({entries,index,markdown,render,current,commit}){
 const figures=entries.map((e,i)=>({
  source:e.source,tool:e.tool||'metrics',i,caption:e.title||e.model?.title||e.model?.id||'Metric tree'
 }));
 return stylePanel({figures,index,current,
  drawProof(proof,{profile,source,i},{dark}){
   const entry=entries[i];
   if(entry.error)throw Error('Resolve the error in this calculation first.');
   calculationProof(proof,entry,profile,source,dark,render);
  },
  commit(profile,all){
   if(all&&entries.some(e=>e.error))throw Error('Fix the errors before styling all calculations.');
   const next=rewriteCalculations(markdown,(figure,i)=>all||index===i?
    withBlockStyle(figure.source,profile,figure.tool):figure.source);
   commit(next);
  }
 });
}

export function calculationProof(proof,entry,profile,source,dark,render){
 const host=proof.ownerDocument.createElement('div');
 const colours=calculationColours(profile,dark);
 const style={palette:'',ink:'',accent:'',paper:'',...profile};
 const preview={...entry,source};
 if(entry.now)preview.now={...entry.now,model:{...entry.now.model,...style}};
 else preview.model={...entry.model,...style};
 Object.assign(host.dataset,colours);
 host.style.colorScheme=dark?'dark':'light';
 host.style.background=colours.paper;
 host.style.color=colours.ink;
 proof.replaceChildren(host);
 render(host,preview);
 host.shadowRoot.querySelectorAll('button').forEach(b=>b.hidden=true);
}
