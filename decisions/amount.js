// A display label never changes the unit stored in the calculation.
export function unitLabel(n,unit){
 if(Math.abs(n)!==1)return unit;
 if(unit==='people')return 'person';
 return /^(minutes|hours|days|rides|points)$/.test(unit)?unit.slice(0,-1):unit;
}
const usual=new Intl.NumberFormat('en-GB',{maximumFractionDigits:2});
const small=new Intl.NumberFormat('en-GB',{maximumSignificantDigits:3});
export const fmt=n=>(Math.abs(n)<.01?small:usual).format(n);
export function amount(n,unit){
 const value=fmt(Math.abs(n)),sign=n<0?'−':'';
 if(['£','$','€'].includes(unit))return sign+unit+value;
 return sign+value+(unit==='1'?'':' '+unitLabel(n,unit));
}
