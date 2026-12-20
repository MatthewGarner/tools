// The host may recognise the language before loading any renderers.
export const names={
 loop:'Causal loop',
 fermi:'Fermi estimate',
 influence:'Influence diagram',
 frontier:'Trade-off frontier',
 scenarios:'Scenario comparison',
 sensitivity:'Sensitivity chart',
 network:'Dependency network',
 evidence:'Evidence map'
};
export const fences=Object.keys(names).map(key=>'volvelle-'+key);
