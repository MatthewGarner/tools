// Display names for fenced figures. The keys remain stable in notes and links.
export const figureNames={
 why:'Opportunity tree',
 map:'Assumption map',
 paths:'Conditional plan',
 roadmap:'Roadmap',
 timeline:'Timeline',
 tree:'Decision tree',
 wardley:'Wardley map',
 bets:'Portfolio of bets',
 case:'Decision brief'
};
export const views={
 why:{ost:'Branches',map:'Delivery lens'},
 map:{},
 paths:{brief:'Brief',conditions:'Conditions',question:'Question lens',agenda:'Learning agenda',tree:'Tree',plans:'Possible plans'},
 roadmap:{grid:'Time grid',board:'Horizons',focus:'Spotlight',register:'Register'},
 timeline:{field:'Field',forecast:'Forecast',decisions:'Decisions',register:'Register',review:'Review'},
 tree:{tree:'Tree'},
 wardley:{map:'Map'},
 bets:{board:'Board',quadrant:'Quadrant'},
 case:{brief:'Brief',compare:'Compare',review:'Review'}
};
// Ripple is a fence view, never a native Paths style.
export function figureViews(tool){
 return tool==='paths'?{...views.paths,ripple:'Ripple'}:{...views[tool]};
}
