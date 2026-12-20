// Opening a gallery example needs no Markdown parser, editor or renderer.
export function toolState(f){
 const state={t:f.source,e:0};
 if(f.tool==='why'||f.tool==='bets')state.v=f.view||(f.tool==='why'?'ost':'board');
 if(f.tool==='paths'&&f.view==='ripple')state.view='ripple';
 if(f.tool==='timeline'&&f.view==='forecast')Object.assign(state,{view:'forecast',target:f.target,level:f.level});
 return state;
}
