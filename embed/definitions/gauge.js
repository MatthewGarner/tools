import {parse} from '../../gauge/parse.js';
import {sampleResponses} from '../../gauge/sample.js';
import {sessionStats} from '../../gauge/engine.js';
import {renderOverlay} from '../../gauge/render-overlay.js';
import {sourceDefinition,context,boundedModel,fullTool} from './classic-shared.js';
const v1=sourceDefinition({id:'gauge',title:'Gauge',description:'Compare the spread of group responses using sample data.',source:'title: Launch confidence\nnames: off\nWe can launch before December :: prob\nRemaining engineering effort :: range person-weeks',
 validate(s){const m=boundedModel(parse(s.t));if(!m.questions.length||m.questions.length>6)throw new Error('Use 1 to 6 questions.');},
 views:{sample:{title:'Sample responses',description:'Eight example responses with a fixed seed.',controls:['source'],render(s,ctx){const m=parse(s.t),c=context(ctx),responses=sampleResponses(m);return {svg:renderOverlay(m,sessionStats(m,responses),c,{sample:true,width:c.width}),summary:'Illustrative Gauge: '+m.questions.length+' questions with 8 sample responses. The responses show a spread. They are not participant data.'};}}}
});
v1.fullTool=fullTool('gauge',{label:'Open these questions in Gauge',description:'The full tool receives the questions. The sample responses stay in the article. No live session opens.'});
export const definition=v1;
