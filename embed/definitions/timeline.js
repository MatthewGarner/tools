import {parse} from '../../timeline/parse.js';
import {render,timelineVerdict} from '../../timeline/render.js';
import {sourceDefinition,context,sourceSummary,boundedModel,choice,select} from './classic-shared.js';
const source='title: Reading app launch\ntoday: 2026-10-03\nstyle: field\nApp: Beta cut 2026-10-19 .. 2026-11-02\nAssurance: Privacy audit 2026-10-12 .. 2026-11-23\nLaunch: Campaign ready 2026-11-02 .. 2026-11-16\nLaunch: Conference 2026-12-15 [fixed]';
const v1=sourceDefinition({id:'timeline',title:'Timeline',description:'An editable timeline example.',source,
  validate(s){const m=boundedModel(parse(s.t));if(m.items.length>30)throw new Error('An article timeline can have 30 items or fewer.');},
  views:{model:{title:'Model',description:'The full model in its standard view.',controls:['source'],render(s,ctx){const m=parse(s.t),c=context(ctx);c.today=Math.floor(Date.parse(c.today)/86400000);return {svg:render(m,c,null,{edit:false,intent:c.width<600?'live-narrow':'live-wide'}),summary:sourceSummary('Timeline',m,timelineVerdict(m,m.today??c.today).line+' The forecast ranges are estimates from the source.')} ;}}}
});
export const definition=v1;
