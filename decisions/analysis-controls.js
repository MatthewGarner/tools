// The worked launch and any linked note offer the same Tools controls.
// The independent reader can keep the lightweight, single-test path.
export function analysisControls(example=false,initial=''){
 return {
   startWithComparison:initial==='simulation'||initial==='target',
   afterComparison({form,settings,report,deeper,study,issue,ranges,option,add,make,money,value}){
    if(ranges.length<=2){
     const map=make(deeper,'Map these ranges',()=>launchMap(map,issue,{study,ranges}));
    }else add(deeper,'p','To see the choices on a map, compare one or two ranges.','help');
    for(const [kind,label] of [['simulation','Simulate uncertain inputs'],['target','Work backwards from a target']]){
     const open=make(deeper,label,async()=>{
      open.disabled=true;
      try{
       const {showFutures}=await import('./future-panel.js');
       if(!open.isConnected||settings.hidden)return;
       showFutures({form,settings,report,open,study,kind,ranges,option,add,make,money,value});
      }catch(e){issue.textContent=e.message}
      finally{open.disabled=false}
     });
     if(initial===kind){initial='';open.click()}
    }
   },
   async compareTests({form,settings,report,controls,issue,add,make,entry,study,money}){
    if(study.catalogue.min)return;
    let choice=study.catalogue.test;
    if(!choice){
     try{
      const {reportChoice}=await import('./experiment-signals.js');
      if(!form.isConnected||!(choice=reportChoice(entry.now)))return;
     }catch{issue.textContent='Could not check this decision for experiments.';return}
    }
    const open=make(controls,'Compare experiments',async()=>{
     open.disabled=true;issue.textContent='';
     let panel;
     function back(){
      panel?.remove();settings.hidden=report.hidden=false;
      open.disabled=false;open.focus();
     }
     try{
      const [{showTests},matrix]=await Promise.all([
       import('./experiment-panel.js'),choice.outcomes?import('./experiment-matrix.js'):null
      ]);
      if(!open.isConnected||settings.hidden)return;
      panel=add(form,'section','','experiments');
      settings.hidden=report.hidden=true;
      showTests({box:panel,add,make,entry,study,choice,money,example,back,matrix});
     }catch(error){back();issue.textContent=error.message}
     finally{open.disabled=false}
    });
    if(initial==='experiments'){initial='';open.click()}
   }
 };
}

async function launchMap(open,status,context){
 if(open.disabled)return;
 open.disabled=true;
 status.textContent='';
 try{
  const {showChallenge}=await import('./challenge-panel.js');
  if(open.isConnected)await showChallenge(open,context);
 }catch(error){status.textContent=error.message}
 finally{open.disabled=false}
}

// Direct probability links have a known scale. All other cases use the
// ranges the person entered under Compare assumptions.
export function offerChallenge(control,context){
 const {entry,entries,example}=context;
 if(!entry.refs.some(ref=>ref.mode==='live'&&ref.prob&&entries.some(e=>{
  if(e.path!==(ref.note||entry.path)||e.model?.id!==ref.id)return false;
  const row=e.model.rows.get(ref.measure);
  return row&&!row.op&&!row.mode;
 })))return;
 const open=document.createElement('button');
 open.type='button';
 open.style.marginRight='18px';
 open.textContent='Explore two futures';
 open.setAttribute('aria-haspopup','dialog');
 const status=document.createElement('div');
 status.setAttribute('role','status');
 control.before(open);
 control.after(status);
 open.onclick=()=>launchMap(open,status,context);
 if(example)open.click();
}
