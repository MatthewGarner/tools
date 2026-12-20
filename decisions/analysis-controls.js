// The worked launch and any linked note offer the same Tools controls.
// The independent reader can keep the lightweight, single-test path.
export function analysisControls(example=false,initial=''){
 return {
   startWithComparison:initial==='simulation'||initial==='target',
   afterComparison({form,settings,report,deeper,study,issue,ranges,option,add,make,money,value}){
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
   compareTests({form,settings,report,controls,issue,add,make,entry,study,money}){
    const open=make(controls,'Compare experiments',async()=>{
     open.disabled=true;issue.textContent='';
     let panel;
     function back(){
      panel?.remove();settings.hidden=report.hidden=false;
      open.disabled=false;open.focus();
     }
     try{
      const {showTests}=await import('./experiment-panel.js');
      if(!open.isConnected||settings.hidden)return;
      panel=add(form,'section','','experiments');
      settings.hidden=report.hidden=true;
      showTests({box:panel,add,make,entry,study,money,example,back});
     }catch(error){back();issue.textContent=error.message}
     finally{open.disabled=false}
    });
    if(initial==='experiments'){initial='';open.click()}
   }
 };
}
