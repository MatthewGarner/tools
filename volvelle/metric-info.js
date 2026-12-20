// A Markdown reader can recognise a calculation before fetching its engine.
export const calculationTypes=['metrics','decision'];
export function calculationInfo(info){
 const tool=info.trim().match(/^volvelle-(\w+)$/)?.[1];
 return calculationTypes.includes(tool)?{tool}:null;
}
