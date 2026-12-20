// The host may recognise the language before loading any renderers.
export const names={
 loop:'Causal loop',
 fermi:'Fermi estimate',
 influence:'Influence diagram',
 frontier:'Trade-off frontier',
 boundary:'Decision boundary',
 scenarios:'Scenario comparison',
 waterfall:'Waterfall chart',
 distribution:'Probability distribution',
 histogram:'Histogram',
 fan:'Fan chart',
 regret:'Regret matrix',
 calibration:'Calibration plot',
 sensitivity:'Sensitivity chart',
 forecast:'Forecast record',
 network:'Dependency network',
 evidence:'Evidence map',
 cascade:'Strategy choice cascade',
 capability:'Capability heatmap',
 allocation:'Resource allocation',
 matrix:'Weighted decision matrix',
 stock:'Stock and flow',
 behaviour:'Behaviour over time',
 intervention:'Intervention map',
 hypotheses:'Competing hypotheses',
 critical:'Critical path'
};
export const fences=Object.keys(names).map(key=>'volvelle-'+key);
