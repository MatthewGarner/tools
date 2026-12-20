// Open a public worked example in its own tab. No draft or note is sent.
const cases={
 forecast:['register/#forecasts','Compare forecasts across notes'],
 calibration:['register/#forecasts','Check which forecasts can be compared'],
 histogram:['linked/#simulation','Simulate the effect of uncertain inputs'],
 frontier:['service/#chart','Balance waiting times against rides'],
 scenarios:['service/#outcomes','Compare busy and quiet Saturdays'],
 boundary:['service/#switch','Find when the best service plan changes'],
 regret:['service/#compare-title','Compare the worst shortfall for each plan'],
 sensitivity:['launch/#ranges','Test the assumptions behind a launch'],
 waterfall:['#review','Review the return on a funding decision']
};

export function linkExample(anchor,tool,editor){
 const example=cases[tool];
 anchor.hidden=!example&&!editor;
 if(anchor.hidden)return;
 anchor.href=editor||'/decisions/'+example[0];
 const label=editor?'Try the original calculation':example[1];
 anchor.textContent='Tools example · '+label+' ↗';
}
