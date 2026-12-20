const factor=1000000n,limit=10n**21n;
function label(v){
 const a=v<0n?-v:v;
 const fraction=String(a%factor).padStart(6,'0').replace(/0+$/,'');
 return (v<0n?'−':'')+(a/factor).toLocaleString('en-GB')+(fraction?'.'+fraction:'');
}

// All additions use the written decimal amounts. Map to floating point
// only for drawing lengths. A label must still show a subpixel change.
export function waterfall(lines,axes,{unit}){
 if(!unit)throw Error('Add unit: with the shared unit of the amounts.');
 if(lines.length<3)throw Error('Give a starting amount, at least one change and a final = total line.');
 const seen=new Set();
 let running=0n;
 const rows=lines.map(({text,n},i)=>{
  const [name,raw,...extra]=text.split('=').map(v=>v.trim());
  const issue=message=>{throw Error('Line '+n+' · '+message)};
  if(!name||!raw||extra.length)issue('Write a label, = and an amount.');
  if(seen.has(name))issue('Give each step a distinct name.');
  seen.add(name);
  const end=i===lines.length-1,step=i>0&&!end;
  const before=step?running:0n;
  let amount=running;
  if(end){
   if(raw!=='total')issue('Finish with a label and = total. The last amount is calculated.');
  }else{
   const match=/^([+-]?)(\d+)(?:\.(\d{1,6}))?$/.exec(raw);
   if(!match)issue('Use a decimal amount with up to six places.');
   amount=(match[1]==='-'?-1n:1n)*(BigInt(match[2])*factor+BigInt((match[3]||'').padEnd(6,'0')));
   if(step&&amount!==0n&&!match[1])issue('Write the sign of the change, for example +40 or -20.');
   running+=amount;
   if([running,amount].some(v=>v>limit||v< -limit))issue('Keep changes and balances within ±10¹⁵.');
  }
  const number=v=>Number(v)/1e6;
  return {n,name,step,value:number(amount),from:number(before),to:number(running),
   amount:(step&&amount>0n?'+':'')+label(amount),balance:label(running)};
 });
 return {rows,total:rows.at(-1).to};
}
