import {NSIM_TEXT,pctStr} from './engine.js';

// One output of a model. A place in a simulated plan is neither a forecast
// of delivery nor a commitment by anyone in the room.
export function priorityBrief(result, scores){
  let choices;
  if(scores){
    const {items,ww,sw}=scores;
    const {stats,k,n,baseOrder}=result;
    const rows=new Map(stats.map(row=>[row.i,row]));
    const factor=Number((1+ww/100).toFixed(4));
    const weights=ww?'Each weight varies by up to a factor of '+factor+' in the central 90% of draws.':'The model holds weights fixed.';
    const points=sw?'Scores vary by up to '+sw+(sw===1?' point.':' points.'):'Scores stay fixed.';
    choices=baseOrder.map(i=>{
      const row=rows.get(i);
      // Edits to names update the UI without resimulating.
      return {
        label:items[i].name.trim()||'Initiative '+(i+1),basis:'model',
        detail:'In the top '+k+' of '+n+' in '+pctStr(row.ptop)+' of '+NSIM_TEXT+
          ' runs. Median rank '+(row.med+1)+'. Central 90% of ranks from '+(row.p10+1)+' to '+(row.p90+1)+'.',
        qualification:weights+' '+points+' Ties share places.'
      };
    });
  }else{
    const {rows,plan,cap,n,warnings}=result;
    const limits=[
      !plan.exact && 'The central search stopped early.',
      plan.cutShort && 'The search stopped early in '+plan.cutShort+' runs.',
      warnings.length && 'Check the input warnings in the original plan.'
    ].filter(Boolean).join(' ');
    choices=rows.map(row=>({
      label:row.name,basis:'model',
      detail:(row.inPlan?'Included in':'Outside')+' the central plan for '+cap+' weeks. Included in '+
        pctStr(row.pIn)+' of '+n.toLocaleString('en-GB')+' simulated plans.',
      qualification:('Each run chooses a plan from the value and effort estimates. Inclusion does not predict delivery. '+limits).trim()
    }));
  }
  if(scores?.ratings) return {method:'Weighted preferences',picker:'Option',choices,
    guidance:'Take one model result. Other options, their ratings and the table link stay here.'};
  return {method:scores?'Priority ranking':'Capacity plan',picker:'Initiative',choices,
    guidance:'Take one model result. Other initiatives, their scores and the table link stay here.'};
}
