// Inputs to diagrams are already estimates or observations. Keep the
// arithmetic deterministic and the model portable as ordinary JSON.
export function check(ok,message,n){
 if(!ok)throw Error((n?'Line '+n+' · ':'')+message);
}
export function pair({text,n}){
 const [name,raw,...extra]=text.split('=').map(v=>v.trim());
 check(name&&raw&&!extra.length,'Separate one label and its values with =.',n);
 return [name,raw];
}
export function parts(raw){return raw.split('|').map(t=>t.trim())}
export function unique(values,n){
 const seen=new Set();
 for(const row of values){
  const key=row.name.toLowerCase();
  check(key&&!seen.has(key),'Give every entry a distinct name.',row.n??n);
  seen.add(key);
 }
}

export function decimal(raw,n){
 check(/^-?(?:\d+(?:\.\d{1,6})?|\.\d{1,6})$/.test(raw),'Use a plain amount with up to six decimal places.',n);
 return raw;
}
// Work in the smallest common authored unit. Exact subtraction matters
// when two options tie for minimax regret, even at a decimal boundary.
export function scaleFor(amounts){
 return 10**Math.max(...amounts.map(value=>value.split('.')[1]?.length||0));
}
export function ticks(raw,n,scale){
 const [a,b='']=raw.split('.');
 const value=Number(a+b.padEnd(String(scale).length-1,'0'));
 check(Math.abs(value)<1e15,'Rescale the amounts to at most 15 digits at their common precision.',n);
 return value||0;
}

// Keep leading minus signs and the precision of input amounts.
const amount=new Intl.NumberFormat('en-GB',{maximumFractionDigits:12});
export const display=value=>amount.format(value).replace('-','−');
