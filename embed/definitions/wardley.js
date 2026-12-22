import {parse} from '../../volvelle/wardley/parse.js';
import {layoutMap} from '../../volvelle/wardley/layout.js';
import {renderMap,GEOM} from '../../volvelle/wardley/render.js';
import {sourceDefinition,context,sourceSummary} from './classic-shared.js';
const source=`title: A reading service
anchor: Reader
Discover a book @ product
Recommendations @ custom
Catalogue @ commodity
Hosting @ commodity
Reader -> Discover a book -> Recommendations -> Catalogue -> Hosting`;
const v1=sourceDefinition({id:'wardley',title:'Wardley map',description:'A value chain with an evolution position for each component.',source,
  views:{map:{title:'Map',description:'The evolution map. A narrow screen shows a list layout.',controls:['source'],render(s,ctx){const m=parse(s.t),c=context(ctx),intent=c.width<520?'live-narrow':'live-wide',layout=layoutMap(m,{measure:c.measure,intent,geom:GEOM});return {svg:renderMap(m,layout,{...c,intent},{intent}),summary:sourceSummary('Wardley map',m,m.components.size+' components connected to '+m.anchors.length+' user needs. Horizontal position shows evolution. Vertical position follows the dependencies.')};}}},validate(s){const m=parse(s.t);if(m.components.size>30)throw Error('An article map has 30 components at most.');}});
export const definition=v1;
