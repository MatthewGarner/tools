/* id → how many hops after the change each node feels it. A node that needs every input goes down with its first loss
   and comes back with its last return; an ANY gate is the other way round. */
export function hops(graph,was,now){
  const out=new Map(),byId=new Map(graph.nodes.map(n=>[n.id,n]));
  const visit=id=>{
    if(out.has(id))return out.get(id);
    const n=byId.get(id);
    if(was[id]===now[id]){out.set(id,null);return null;}
    out.set(id,0);
    const felt=n.inputs.map(visit).filter(v=>v!==null);
    const any=n.kind==='gate'&&n.gate==='OR',last=any===!now[id];
    out.set(id,felt.length?1+Math[last?'max':'min'](...felt):0);
    return out.get(id);
  };
  graph.nodes.forEach(n=>visit(n.id));
  return new Map([...out].filter(([,v])=>v!==null));
}
