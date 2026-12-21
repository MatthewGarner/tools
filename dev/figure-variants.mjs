// Each selectable reading should exercise its actual source or fence setter.
// A gallery card alone only tests one default layout.
import {tools, specimen, change, describe} from '../volvelle/api.js';
import {PRESET_NAMES} from '../map/zones.js';
import {EXAMPLES} from '../map/examples.js';
import {groups} from '../roadmap/planning/settings.js';
import {parse} from '../roadmap/parse.js';

export function figureVariants(){
  const cases=[];
  for(const tool of tools){
    const f=specimen(tool);
    const views=Object.keys(describe(tool).views);
    if(!views.length)cases.push([tool,f]);
    for(const view of views){
      const figure=change(f,'view',view);
      cases.push([tool+'.'+view,figure]);
      if(tool==='roadmap'&&view==='register'){
        for(const key of Object.keys(groups))if(key!==parse(figure.source).group)
          cases.push(['roadmap.register.'+key,change(figure,'group',key)]);
      }
      if(tool==='roadmap'&&view==='focus'){
        for(const key of parse(figure.source).horizons)
          cases.push(['roadmap.focus.'+key,change(figure,'focus',key)]);
      }
    }
    if(tool==='map'){
      for(const key of [...PRESET_NAMES,'']){
        if(f.source.includes('preset: '+(key||'custom')))continue;
        // Include the named axes and zones that belong to each example.
        const example=EXAMPLES.find(e=>e.src.startsWith('preset: '+key+'\n'));
        cases.push(['map.'+(key||'custom'),example?{...f,source:example.src}:change(f,'preset',key)]);
      }
    }
  }
  return cases;
}
