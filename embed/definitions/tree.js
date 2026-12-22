import {parse} from '../../tree/parse.js';
import {evaluate} from '../../tree/engine.js';
import {render,treeVerdictParts} from '../../tree/render.js';
import {sourceDefinition,context,sourceSummary,boundedModel,choice,select} from './classic-shared.js';
const source='title: Bid decision\nRoot\n  Bid: -150k\n    Outcome\n      Win (p=0.3-0.45): 2M to 5M\n      Lose (p=rest): 0\n  No bid: 0';
const v1=sourceDefinition({id:'tree',title:'Tree',description:'An example decision tree. Edit the source to change the options, chances and payoffs.',source,
  validate(s){if(/^ {0,3}[`~]{3,} *volvelle/m.test(s.t))throw new Error('Use a tree with fixed numbers.');const m=boundedModel(parse(s.t));if(!m.root)throw new Error('Enter a decision tree.');if(s.t.split('\n').length>45)throw new Error('An article tree has 45 lines at most.');},
  views:{model:{title:'Model',description:'The decision tree with its expected values.',controls:['source'],render(s,ctx){const m=parse(s.t),c=context(ctx);const r=evaluate(m);return {svg:render(m,r,{...c,intent:c.width<520?'live-narrow':'live-wide'}),summary:sourceSummary('Tree',m,treeVerdictParts(m,r).line+' The values come from the probabilities and payoffs in the source. They are not observed outcomes.')} ;}}}
});
export const definition=v1;
