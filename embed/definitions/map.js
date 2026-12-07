import {parse} from '../../map/parse.js';
import {resolve} from '../../map/zones.js';
import {readout} from '../../map/readout.js';
import {render} from '../../map/render.js';
import {sourceDefinition,context,sourceSummary,boundedModel,choice,select} from './classic-shared.js';
const source='preset: assumptions\ntitle: Reading assumptions\nPeople want reminders @ 25,85 :: test: interview five\nWe can sync reliably @ 70,70\nNotification trust @ 35,90';
const v1=sourceDefinition({id:'map',title:'Map',description:'An example map. Edit the source to change the items and zones.',source,
  validate(s){const m=boundedModel(parse(s.t));if(m.items.length>30)throw new Error('An article map has 30 items at most.');},
  views:{model:{title:'Model',description:'The map with its items and zones.',controls:['source'],render(s,ctx){const m=parse(s.t),c=context(ctx);const r=resolve(m);return {svg:render(m,r,readout(m,r),c),summary:sourceSummary('Map',m,m.items.length+' items on the axes and zones. The author chose each position.')} ;}}}
});
export const definition=v1;
