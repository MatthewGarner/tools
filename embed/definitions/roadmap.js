import {figureViews} from '../../assets/figure-views.js';
import {parse} from '../../roadmap/parse.js';
import {renderChapter} from '../../roadmap/chapter-svg.js';
import {sourceDefinition,context,sourceSummary,boundedModel} from './classic-shared.js';
const source='title: Reading roadmap\nheadline: Make returning to a book easier\ndate: 2026-10-03\nstyle: grid\nNOW\nCore: Resume position [doing]\nCore: Curated shelves [bet: shelves]\nNEXT\nGrowth: Share a shelf [if shelves]\nGrowth: Reading digest [unless shelves]\nLATER\nPlatform: Offline reading';
const v1=sourceDefinition({id:'roadmap',title:'Roadmap',description:'An editable roadmap example.',source,
  validate(s){const m=boundedModel(parse(s.t));},
  views:{model:{title:'Model',description:'The full model in its standard view.',controls:['source'],layouts:figureViews('roadmap'),render(s,ctx){
    const m=parse(s.t),layout=m.style||'grid';
    const svg=renderChapter({...m,style:ctx.preview||layout},context(ctx,280));
    return {svg,layout,summary:sourceSummary('Roadmap',m,(m.title||'Delivery work')+': work grouped by horizon. Conditional items keep their bet context.')};
  }}}
});
// Versions 1 and 2 stay frozen as published.
export const definition=v1;
