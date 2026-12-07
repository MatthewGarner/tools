import {makeScenario} from '../../signal-vs-noise/engine.js';
import {renderCollapse} from '../../signal-vs-noise/render.js';
import {base,object,int,num,array,choice,range,context} from './classic-shared.js';
const v1=base('signal-vs-noise','Signal vs noise','Compare random variation with a known signal in a simulated process.',
 {seed:42,params:{noiseSd:3},calls:[],resume:{turn:7,phase:'done'}},object({seed:int(0,4294967295),params:object({noiseSd:num(1,8)}),calls:array(object({person:int(0,5),quarter:int(0,7)}),0,48),resume:object({turn:choice([7]),phase:choice(['done'])})}),
 {noise:range('Routine variation (standard deviation)',['params','noiseSd'],1,8,.5)},
 {reveal:{title:'Result',description:'The known signal and the routine variation after 8 simulated quarters.',controls:['noise'],render(s,ctx){const m=makeScenario(s.seed,s.params),c=context(ctx);return {svg:renderCollapse(m,c.colors,s.calls,{width:c.width}),summary:'Simulated outputs for 6 people over 8 quarters. '+m.names[m.signalPerson]+' has a sustained signal from quarter '+(m.signalQuarter+1)+'. The routine variation band comes from the known parameters of the simulation. It is not an estimate from these points.'};}}});

v1.views['reveal'].defaultControls=['noise'];
export const definition=v1;
