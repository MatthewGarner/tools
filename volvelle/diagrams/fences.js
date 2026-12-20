// The host may recognise the language before loading any renderers.
export const names={
 loop:'Causal loop',
 fermi:'Fermi estimate',
 influence:'Influence diagram',
 frontier:'Trade-off frontier',
 boundary:'Decision boundary',
 scenarios:'Scenario comparison',
 waterfall:'Waterfall chart',
 sensitivity:'Sensitivity chart',
 forecast:'Forecast record',
 network:'Dependency network',
 evidence:'Evidence map'
};
export const fences=Object.keys(names).map(key=>'volvelle-'+key);
