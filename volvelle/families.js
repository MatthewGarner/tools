// Literal paths allow static serving and preserve code splitting for hosts
// packaging the v1 API. Each module owns its native engine and view support.
export const modules={
 why:()=>import('./figures/why.js'),
 map:()=>import('./figures/map.js'),
 paths:()=>import('./figures/paths.js'),
 roadmap:()=>import('./figures/roadmap.js'),
 timeline:()=>import('./figures/timeline.js'),
 tree:()=>import('./figures/tree.js'),
 wardley:()=>import('./figures/wardley.js'),
 bets:()=>import('./figures/bets.js'),
 case:()=>import('./figures/case.js')
};
