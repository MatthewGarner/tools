import {figureViews} from '../../assets/figure-views.js';
import {parse} from '../../case/parse.js';
import {renderReview} from '../../case/render.js';
import {sourceDefinition,context,sourceSummary,boundedModel} from './classic-shared.js';
const source='title: Search decision\nquestion: Build or buy search?\nheadline: Buy within a reversible pilot.\nstatus: decided\nverdict: Buy only after security and portability checks.\ndecision: Authorise vendor evaluation\nunresolved: Purchase depends on security and portability checks\nowner: Platform lead\ndate: 2026-10-03\nview: brief\noption buy: Buy managed search\n  value: Faster path to a usable search\n  requires: Vendor security approval\n  downside: External dependency\noption build: Build search\n  value: More control over ranking\n  requires: Dedicated engineering capacity\n  downside: Longer delivery time\nclaim constraint: The launch date is fixed\n  basis: judgement\n  detail: Preserve a usable fallback if the vendor gate fails.\n  qualification: This example is an authored decision, not measured evidence.';
const v1=sourceDefinition({id:'case',title:'Case',description:'An editable case file example.',source,
  validate(s){const m=boundedModel(parse(s.t));},
  views:{model:{title:'Model',description:'The full model in its standard view.',controls:['source'],layouts:figureViews('case'),render(s,ctx){
    const m=parse(s.t),layout=m.view;
    const svg=renderReview({...m,view:ctx.preview||layout},context(ctx,280));
    return {svg,layout,summary:sourceSummary('Case',m,(m.title||'Decision brief')+': options, constraints and the stated basis for each claim.')};
  }}}
});
export const definition=v1;
