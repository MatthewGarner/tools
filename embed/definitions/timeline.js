import {figureViews} from '../../assets/figure-views.js';
import {parse} from '../../timeline/parse.js';
import {render,timelineVerdict} from '../../timeline/render.js';
import {sourceDefinition,context,sourceSummary,boundedModel} from './classic-shared.js';
const source='title: Reading app launch\ntoday: 2026-10-03\nstyle: field\nApp: Beta cut 2026-10-19 .. 2026-11-02\nAssurance: Privacy audit 2026-10-12 .. 2026-11-23\nLaunch: Campaign ready 2026-11-02 .. 2026-11-16\nLaunch: Conference 2026-12-15 [fixed]';
const v1=sourceDefinition({id:'timeline',title:'Timeline',description:'An editable timeline example.',source,
  validate(s){const m=boundedModel(parse(s.t));if(m.items.length>30)throw new Error('An article timeline can have 30 items or fewer.');},
  views:{model:{title:'Model',description:'The full model in its standard view.',controls:['source'],layouts:figureViews('timeline'),async render(s,ctx){
    const m=parse(s.t),layout=m.style||'field',c=context(ctx,280),today=Math.floor(Date.parse(c.today)/86400000);
    const view=c.preview||layout;
    let svg;
    if(view==='forecast'){
      const {default:timeline}=await import('../../volvelle/figures/timeline.js');
      svg=timeline.render({source:s.t,view},{...c,article:true});
    }else svg=render({...m,style:view},{...c,today},null,{edit:false,intent:c.width<600?'live-narrow':'live-wide'});
    return {svg,layout,summary:sourceSummary('Timeline',m,timelineVerdict(m,m.today??today).line+' The forecast ranges are estimates from the source.')};
  }}}
});
export const definition=v1;
