import {figureViews} from '../../assets/figure-views.js';
import {parse} from '../../paths/parse.js';
import {project} from '../../paths/project.js';
import {overviewProjection} from '../../paths/overview.js';
import {renderOverview,renderOverviewNarrow} from '../../paths/render-overview.js';
import {sourceDefinition,context,sourceSummary,boundedModel} from './classic-shared.js';
const source='title: Reading plan\ntoday: 2026-10-03\ndecision reminders:\n  question: Do reminders improve retention?\n  signal: Week-four retention\n  reading: Pilot pending\n  learn: Compare a reminder cohort with a control\n  enough: At least five points improvement\n  owner: Core\n  answer-by: 2026-11-01\nNOW\n  Core: Resume position [doing]\nNEXT\n  Core: Adaptive reminders [if reminders]\n  Core: Weekly digest [unless reminders]';
const v1=sourceDefinition({id:'paths',title:'Paths',description:'An editable example Paths plan.',source,
  validate(s){const m=boundedModel(parse(s.t));if(m.decisions.length>6)throw new Error('Article plans support at most six decisions.');},
  views:{model:{title:'Model',description:'The full plan in the brief view.',controls:['source'],layouts:figureViews('paths'),async render(s,ctx){
    const m=parse(s.t),c=context(ctx,280),p=project(m,c.today);
    const layout=m.style==='overview'?'brief':m.style==='dependencies'?'question':m.style;
    const view=c.preview||layout;
    let svg;
    if(view==='brief')svg=(c.width<520?renderOverviewNarrow:renderOverview)(overviewProjection(p),c);
    else{
      const {default:paths}=await import('../../volvelle/figures/paths.js');
      svg=view==='ripple'?paths.ripple({m,p},c.today,{...c,article:true}):paths.render(s,c,{m,p,view});
    }
    return {svg,layout,summary:sourceSummary('Paths',m,(m.title||'Conditional plan')+': work and its decision conditions. The alternatives are possible worlds. They are not probabilities.')};
  }}}
});
export const definition=v1;
