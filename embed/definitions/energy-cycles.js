import {parse,complete} from '../../energy/cycles/parse.js';
import {simulate} from '../../energy/cycles/engine.js';
import {render} from '../../energy/cycles/render.js';
import {sourceDefinition,context,sourceSummary,boundedModel,choice,select} from './classic-shared.js';
const source='title: Cycle budget\nbattery: 100MW / 200MWh\nspread: 35..85\ncharge: 15..45\nsecond: 35..60%\ndrift: -4..0 %/yr\nrte: 86..90%\nfade: 0.006..0.012 %/cycle\ncalendar: 1.0..1.8 %/yr\ncycles: 6000 over 15yr\naugment: 120..180 £/kWh\ndiscount: 7..10%';
const v1=sourceDefinition({id:'energy-cycles',title:'Cycle budget',description:'A battery cycle budget that you can edit.',source,
  validate(s){const m=boundedModel(parse(s.t));if(!complete(m))throw new Error('Add the battery, spread, rte, fade, calendar and cycles lines.');if(m.cycles.years>30||m.cycles.years<1)throw new Error('The horizon must be 1 to 30 years.');},
  views:{model:{title:'Model',description:'The full model.',controls:['source'],render(s,ctx,projection){const {m,out}=projection||definition.project(s),c=context(ctx);return {svg:render(m,out,c,{edit:false}),summary:sourceSummary('Cycle budget',m,'Dispatch threshold and lifetime value of a battery, for the spread, fade and warranty ranges in the source. The simulation uses a fixed seed.')} ;}}}
});

// The native 10,000-draw projection costs about a second; the host runs it off-thread.
export const definition=v1;

definition.worker=true;
definition.project=s=>{const m=parse(s.t);return {m,out:simulate(m)};};
