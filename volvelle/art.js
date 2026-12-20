const strokes={
 plus:'M5 12h14M12 5v14',undo:'M9 5l-6 6 6 6M3 11h11a7 7 0 0 1 7 7',arrow:'M3 12h17m-7-7 7 7-7 7',out:'M5 19 19 5H7m12 0v12',back:'M20 12H4l7-7M4 12l7 7',
 copy:'M9 8H21V21H9ZM4 16H3V3H15V4',edit:'M3 21l5-1L21 7l-4-4L4 16ZM14 6l4 4',saved:'M5 12l5 5L20 6',upload:'M12 16V3L6 9m6-6 6 6M3 16v5h18v-5',download:'M12 3v13l6-6m-6 6-6-6M3 17v4h18v-4',code:'M7 6l-6 6 6 6M17 6l6 6-6 6M14 3l-4 18',
 book:'M12 21c-3-3-6-3-10-3V4c4 0 7 0 10 3 3-3 6-3 10-3v14c-4 0-7 0-10 3ZM12 7v14',
 theme:'M12 2a10 10 0 1 1 0 20a10 10 0 1 1 0-20M12 2v20M16 4v16M19 6v12',close:'M5 5l14 14M5 19 19 5',play:'M6 3l14 9L6 21Z',up:'M5 15l7-7 7 7',down:'M5 9l7 7 7-7',
 stack:'M1 7l11-5 11 5-11 5ZM2 12l10 5 10-5M2 17l10 5 10-5',expand:'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6',
 grid:'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z',tune:'M3 7h5m5 0h8M3 17h10m5 0h3M8 5h5v4H8ZM13 15h5v4h-5Z',
 fork:'M2 12h6c6 0 5-7 10-7h4M8 12c6 0 5 7 10 7h4',left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',list:'M3 5h3M10 5h11M3 12h3M10 12h11M3 19h3M10 19h11'
};
export const icon=(k,w=17)=>`<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${strokes[k]}"/></svg>`;
export const symbol=`<svg class="symbol" viewBox="0 0 36 36" width="36" height="36" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="18" r="16"/><path d="M18 2v4m16 12h-4M18 34v-4M2 18h4"/></g><path fill="currentColor" fill-rule="evenodd" d="M27 12a11 11 0 1 1-6-4L29 7zm-6 6a3 3 0 1 0-6 0 3 3 0 1 0 6 0"/></svg>`;
// Keep each illustration legible at a phone's reading width. The examples
// share a story with the DSL starters, so the gallery needs no layout engine.
const text=(x,y,v,c='')=>`<text x="${x}" y="${y}" class="${c}">${v}</text>`;
const path=(d,c='')=>`<path d="${d}" class="${c}"/>`;
const dot=(x,y,r=5,c='')=>`<circle cx="${x}" cy="${y}" r="${r}" class="${c}"/>`;
const plate=(x,y,w,h,c='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" class="${c}"/>`;
const captions=(labels,x)=>labels.map((l,i)=>text(x[i],21,l,'fine')).join('');
const diamond=(x,y,r=7)=>path(`M${x-r} ${y}l${r} -${r} ${r} ${r} -${r} ${r}Z`,'solid');
const target=(x,y)=>dot(x,y,14,'soft')+dot(x,y,6,'solid');

export function illustration(tool){
 let artwork;
 if(tool==='loop'){
  artwork=path('M85 36H264Q278 36 278 51V64m-6-7 6 7 6-7 M269 138H87Q73 138 73 123V110m-6 7 6-7 6 7','accent')+
   path('M73 65V36H85M278 111V138H269')+text(42,95,'Riders','label')+text(224,95,'Fare income','label')+
   dot(175,36,12)+text(170,42,'+','label')+dot(175,138,12)+text(170,144,'+','label')+text(147,95,'R +','label');
 }else if(tool==='fermi'){
  artwork=text(5,28,'Saturday trips','fine')+text(4,62,'360 – 800 rides','headline')+
   path('M17 76V155H42M17 99H42','accent')+dot(17,99,4,'solid')+dot(17,155,4,'solid')+
   text(54,105,'Travellers')+text(234,105,'240 – 400','label')+text(54,161,'Rides each')+text(234,161,'1.5 – 2','label');
 }else if(tool==='influence'){
  artwork=path('M102 43L167 85M101 139L167 94M186 89H258','accent')+
   plate(6,24,96,38,'soft')+text(16,49,'Dispatch','label')+dot(53,136,30,'soft')+text(19,142,'Demand')+
   dot(176,89,9,'solid')+text(136,62,'Crowding')+diamond(265,89,8)+text(282,95,'Service','label');
 }else if(tool==='network'){
  artwork=path('M14 42H147L234 87H341M14 136L147 42M14 136H147L234 87')+
   path('M14 42H147L234 87H341','accent')+target(14,42)+dot(147,42)+dot(14,136)+dot(147,136)+dot(234,87)+dot(341,87,6,'solid')+
   text(4,23,'Route','label')+text(112,23,'Maps')+text(4,164,'Buses')+text(116,164,'Drivers')+text(214,119,'Brief')+text(295,70,'Launch','label');
 }else if(tool==='frontier'){
  artwork=path('M23 5V141H351')+path('M43 122L120 74L224 54L334 13','accent')+
   target(120,74)+dot(43,122)+dot(224,54)+dot(334,13)+text(39,20,'Riders ↑','fine')+text(28,169,'Cost →','fine')+
   text(42,52,'High Street','label')+text(164,121,'×')+text(300,86,'×')+text(275,46,'Market');
 }else if(tool==='boundary'){
  artwork=text(4,20,'Expected rides','fine')+text(213,20,'Busy · 65%','label')+
   text(2,56,'200','fine')+text(2,132,'60','fine')+
   path('M45 48H292M45 127H292','grid')+path('M45 127L292 48M45 82H292')+
   path('M45 82H186L292 48','accent')+path('M206 39V134','dashed')+
   dot(186,82,6)+dot(206,76,6,'solid')+text(300,53,'West','label')+text(300,87,'East')+
   text(43,162,'0%','fine')+text(92,162,'Chance of Busy','fine')+text(249,162,'100%','fine');
 }else if(tool==='scenarios'){
  artwork=path('M114 5V166M241 5V166','grid')+path('M241 5V166','dashed')+
   ['Usual','Rain','Free fares','Festival'].map((name,i)=>{
    const y=23+i*43,x=[241,196,279,333][i];
    return text(3,y+6,name,i===3?'label':'')+path('M114 '+y+'H'+x,i===3?'accent':'')+dot(x,y,5,i===3?'solid':'');
   }).join('');
 }else if(tool==='waterfall'){
  artwork=text(3,19,'Saturday rides','fine')+path('M300 50V66M342 77V94M316 105V122M309 133V150','dashed')+
   ['Forecast','Rail closure','Rain','Late start','Actual'].map((name,i)=>{
    const y=45+i*28,[a,b]=[[118,300],[300,342],[316,342],[309,316],[118,309]][i];
    return text(3,y+6,name)+plate(a,y-5,b-a,10,i===0||i===4?'':'solid');
   }).join('');
 }else if(tool==='distribution'){
  artwork=text(3,19,'Outcome','fine')+text(284,19,'Chance','fine')+
   [-220,-80,120,220,320].map((v,i)=>{
    const y=45+i*28,percent=[10,15,40,25,10][i];
    return text(4,y+6,(v<0?'−':'')+'£'+Math.abs(v))+path('M74 '+y+'H264','grid')+
     plate(74,y-5,percent*4.7,10,i===2?'solid':'')+text(296,y+6,percent+'%',i===2?'label':'');
   }).join('');
 }else if(tool==='histogram'){
  artwork=text(210,25,'120 waits','fine')+
   [8,24,38,27,13,7,3,0].map((v,i)=>v?'<g opacity="'+(i===2?1:.5)+'">'+plate(14+i*40,135-v*2.5,40,v*2.5,'solid')+'</g>':'').join('')+
   text(103,27,'38','label')+path('M14 136H334')+
   [0,10,20,30,40].map((v,i)=>path('M'+(14+80*i)+' 136v5')+text(6+i*80,162,v)).join('');
 }else if(tool==='fan'){
  artwork=text(3,22,'Saturday rides','fine')+path('M8 113L74 89L140 71L206 55L272 28L338 10L338 141L272 130L206 124L140 126L74 118Z','soft')+
   path('M8 113L74 98L140 81L206 70L272 57L338 48L338 109L272 102L206 104L140 109L74 111Z','soft')+
   path('M8 113L74 104L140 93L206 84L272 77L338 73','accent')+dot(338,73,5,'solid')+text(3,164,'March')+text(284,164,'August');
 }else if(tool==='regret'){
  artwork=captions(['Busy','Quiet','Festival','Worst'],[76,139,201,291])+
   ['West','East','Split'].map((name,i)=>{
    const y=52+i*44;
    return text(4,y+6,name,i===2?'label':'')+[[0,80,0,80],[60,0,70,70],[30,35,30,35]][i].map((v,j)=>{
     const x=[71,135,205,284][j],best=i===2&&j===3;
     return (v?plate(x,y-17,56,34,best?'solid':'soft'):'')+text(x+(v?17:22),y+6,String(v),best?'white':'');
    }).join('');
   }).join('');
 }else if(tool==='calibration'){
  artwork=text(3,17,'Observed','fine')+text(242,170,'Predicted','fine')+
   path('M12 31V141H344')+path('M12 141L344 18','dashed')+
   [[.1,.16],[.3,.325],[.5,.525],[.7,.625],[.9,.8]].map(([p,r])=>{
    const x=12+332*p,y=141-123*r;
    return path('M'+x+' '+(141-123*p)+'V'+y,'accent')+dot(x,y,5,'solid');
   }).join('');
 }else if(tool==='cascade'){
  artwork=text(10,19,'Renew in two minutes','label')+path('M13 38V80H35V123H57V153','accent')+
   dot(13,48,6,'solid')+dot(35,96,6)+dot(57,143,6)+text(32,54,'Returning residents')+
   text(54,102,'Confirm details')+text(77,149,'Match records')+
   path('M218 34V162','grid')+text(232,19,'Set aside','fine')+
   text(232,54,'New permits')+text(232,102,'Fresh form')+text(232,149,'Uploads');
 }else if(tool==='capability'){
  artwork=captions(['North','Central','East'],[137,208,303])+
   ['Repair','Audio loans','Digitising','Home visits'].map((name,i)=>{
    const y=30+i*36;
    return text(4,y+23,name)+[['1/2','3/2','2/2'],['2/2','1/3','?/2'],['0/3','2/2','1/2'],['3/3','2/2','2/2']][i].map((v,j)=>{
     const x=129+j*77,gap=v[2]-v[0];
     return (gap===2?plate(x,y,71,32,'soft'):'')+plate(x,y,71,32,gap===3?'solid':gap>0?'soft':v[0]==='?'?'dashed':'grid')+
      text(x+22,y+22,v,gap===3?'white':'');
    }).join('');
   }).join('');
 }else if(tool==='allocation'){
  artwork=text(4,20,'Ranger days','fine')+text(254,20,'Capacity','fine')+
   [['Marsh',18,18],['Heath',15,12],['Dunes',12,15]].map(([name,used,limit],i)=>{
    const y=52+47*i;
    return text(4,y+6,name)+plate(76,y-7,180,14,'soft')+plate(76,y-7,used*10,14,'solid')+
     path('M'+(76+limit*10)+' '+(y-16)+'v32')+text(275,y+6,used+' / '+limit,used>limit?'label':'');
   }).join('');
 }else if(tool==='matrix'){
  artwork=captions(['50%','30%','20%','Score'],[122,176,229,300])+
   [['Town hall',4,3,5,3.9],['Arts centre',3,5,4,3.8],['Old mill',5,4,5,4.7]].map(([name,a,b,c,score],i)=>{
    const y=55+48*i;
    return (i?'':plate(0,30,357,38,'soft'))+text(5,y,name,i?'':'label')+text(132,y,a)+text(186,y,b)+text(239,y,c)+
     text(311,y,score,i?'':'label');
   }).join('')+path('M4 117H355','grid')+text(77,151,'Veto','label');
 }else if(tool==='causal'){
  artwork=text(126,24,'Market day','label')+path('M150 32L74 83m0-10v10h10 M211 32L285 83m0-10v10h-10')+
   plate(2,87,122,34,'soft')+text(12,110,'More buses','label')+plate(235,87,120,34,'soft')+text(268,110,'Riders','label')+
   path('M64 121L108 152m-9 1 9-1-1-9 M240 152L285 123m-9-1 9 1-1 9','accent')+text(117,162,'Less waiting');
 }else if(tool==='sequence'){
  artwork=captions(['Rider','Desk','Driver'],[12,156,291])+path('M34 31V173M175 31V173M320 31V173','dashed')+
   path('M34 56H175m-7-5 7 5-7 5M175 94H320m-7-5 7 5-7 5 M320 126H175m7-5-7 5 7 5 M175 165H34m7-5-7 5 7 5','accent')+
   text(46,49,'Request')+text(193,87,'Check ramp')+text(193,119,'Tested')+text(46,158,'Confirm');
 }else if(tool==='worlds'){
  artwork=captions(['Light','Heavy'],[108,243])+text(4,75,'Full','fine')+text(4,148,'Short','fine')+
   path('M68 106H356M210 34V176','grid')+plate(211,107,145,68,'soft')+
   text(80,75,'Spare seats')+text(224,75,'Busy market')+text(80,148,'Quiet streets')+text(224,148,'Long queues','label');
 }else if(tool==='options'){
  artwork=text(3,24,'12 June','label')+text(251,24,'Deadline','fine')+
   [['Coach',107,229,'14'],['Minibus',173,295,'20'],['Shared',262,328,'23']].map(([name,a,b,d],i)=>{
    const y=56+i*47;
    return text(3,y+6,name)+path('M107 '+y+'H328','grid')+plate(a,y-5,b-a,10,i<2?'solid':'soft')+
     (i===2?path('M262 '+y+'H328'):'')+text(335,y+5,d,'fine');
   }).join('')+path('M206 35V168','dashed')+dot(206,56,6)+dot(206,103,6)+dot(206,150,6);
 }else if(tool==='stock'){
  artwork=text(5,22,'Available buses','fine')+text(248,22,'Net +2','label')+
   plate(115,47,124,90,'soft')+path('M115 47V137H239V47','accent')+
   path('M5 91H105m-8-6 8 6 -8 6M249 91H350m-8-6 8 6 -8 6')+
   text(23,78,'Inflow','fine')+text(41,117,'6','label')+text(143,77,'Closing','fine')+
   text(156,113,'20','headline')+text(264,78,'Outflow','fine')+text(293,117,'4','label');
 }else if(tool==='behaviour'){
  artwork=text(3,20,'Wait (min)','fine')+text(212,20,'West','label')+text(298,20,'East')+
   path('M9 39H340M9 88H340M9 137H340','grid')+path('M172 14H202M9 57L75 39L141 66L207 102L273 128L339 137','accent')+
   path('M269 14H292M9 110L75 102L141 75L207 93L273 84L339 102','dashed')+
   dot(339,137,4,'solid')+dot(339,102,4)+text(3,164,'March')+text(284,164,'August');
 }else if(tool==='intervention'){
  artwork=path('M14 32V133m-5-6 5 6 5-6','accent')+
   dot(14,23,6,'solid')+dot(14,83,6)+dot(14,143,6,'solid')+
   text(33,29,'Leave earlier','label')+text(33,89,'Longer transfer')+text(33,149,'Catch the train','label')+
   path('M187 5V163','grid')+text(203,28,'Risk','fine')+text(203,56,'Late shifts miss')+text(203,80,'the bus')+
   text(203,121,'Watch','fine')+text(203,149,'Taxi requests');
 }else if(tool==='hypotheses'){
  artwork=captions(['Fare','Shift','Works'],[152,217,284])+
   ['Daytime use','Timing','Pass holders','Factories'].map((name,i)=>{
    const y=48+35*i;
    return text(3,y+6,name)+[...['−+0','00−','+?0','?+?'][i]].map((s,j)=>{
     const x=170+70*j;
     return (s==='−'||s==='+'?dot(x,y,13,s==='−'?'solid':''):'')+text(x-5,y+6,s,s==='−'?'white':'');
    }).join('');
   }).join('');
 }else if(tool==='critical'){
  artwork=text(3,20,'Earliest finish','fine')+text(264,20,'8 days','label')+
   ['Route','Buses','Drivers','Maps','Brief'].map((name,i)=>{
    const [start,finish,slack]=[[0,3,0],[0,2,1],[3,7,0],[3,5,2],[7,8,0]][i],y=45+28*i;
    return text(3,y+6,name,slack?'':'label')+path('M99 '+y+'H339','grid')+
     plate(99+30*start,y-5,30*(finish-start),10,slack?'':'solid')+
     (slack?path('M'+(99+30*finish)+' '+y+'h'+(30*slack),'dashed'):'');
   }).join('')+diamond(340,157,6);
 }else if(tool==='sensitivity'){
  artwork=text(3,19,'Surplus per Saturday','fine')+text(248,19,'Base £120','label')+
   ['Riders','Fare','Crew cost','Extra trips'].map((name,i)=>{
    const y=48+i*35,[a,b]=[[122,350],[177,295],[185,270],[179,208]][i];
    return text(3,y+6,name,i===0?'label':'')+path('M122 '+y+'H350','grid')+
     plate(a,y-6,Math.min(b,236)-a,12,'solid')+(b>236?plate(238,y-6,b-238,12):'');
   }).join('')+path('M236 32V169','accent');
 }else if(tool==='forecast'){
  artwork=captions(['Target','No','Yes','Chance'],[4,85,234,281])+
   ['6 Mar','13 Mar','20 Mar','27 Mar'].map((day,i)=>{
    const y=47+i*35,chance=[80,35,70,65][i],x=94+chance*1.55,end=i===0?249:94;
    return text(4,y+6,day)+path('M94 '+y+'H249','grid')+
     (i===3?'':path('M'+x+' '+y+'H'+end+'m0 -9v18','accent'))+
     dot(x,y,6,i===3?'':'solid')+text(286,y+6,chance+'%',i===3?'':'label');
   }).join('');
 }else if(tool==='evidence'){
  artwork=text(5,28,'A later service?','headline')+path('M5 48H350','grid')+
   ['38 missed trips a week','Six seats filled in the trial','Who knew about the trial?'].map((name,i)=>{
    const y=73+40*i;
    return dot(18,y,13,'soft')+text(13,y+6,['+','−','?'][i],'label')+text(45,y+6,name);
   }).join('');
 }else if(tool==='metrics'){
  artwork=text(7,22,'Hours to spare','fine')+text(6,69,'+6 hours','headline')+path('M9 90H348','grid')+
   text(7,121,'12 shifts × 4 hours')+text(252,121,'48 hours','label')+
   text(7,159,'Demand')+text(252,159,'42 hours');
 }else if(tool==='decision'){
  artwork=text(8,26,'Chance of a busy day','fine')+text(9,71,'Rotate')+text(189,71,'Book cover','label')+
   path('M15 105H341')+path('M127 105H341','accent')+path('M127 57V136','dashed')+target(211,105)+
   text(7,135,'0%','fine')+text(89,161,'34.21%')+text(189,135,'60%','label')+text(304,135,'100%','fine');
 }else if(tool==='why'){
  artwork=path('M18 89H87C121 89 111 42 145 42H342','accent')+
   path('M87 89C121 89 111 137 145 137H342')+
   target(18,89)+text(4,52,'Readers','label')+text(4,72,'return','label')+
   dot(148,42)+text(131,26,'No ritual')+dot(148,137)+text(131,121,'Lost place')+
   diamond(240,42)+text(233,26,'Circles','label')+text(233,68,'Testing','note')+
   diamond(240,137)+text(233,121,'Recaps','label')+text(233,163,'Candidate','note')+
   dot(342,42,4,'solid')+dot(342,137,4);
 }else if(tool==='map'){
  artwork=plate(34,7,157,67,'soft')+path('M34 7V142H351')+path('M191 7V142M34 74H351','dashed')+
   text(35,167,'Evidence  →','fine')+'<g transform="translate(18 143) rotate(-90)">'+text(0,0,'Importance  →','fine')+'</g>'+
   target(68,33)+text(85,39,'Company','label')+
   dot(238,45)+text(251,51,'Invites')+dot(141,87)+text(73,111,'Small groups')+
   dot(303,112)+text(251,118,'Sync');
 }else if(tool==='paths'){
  artwork=path('M13 90H120C173 90 149 44 205 44H344','accent')+path('M120 90C173 90 149 139 205 139H344','dashed')+
   dot(13,90,5,'solid')+diamond(120,90,9)+
   text(5,49,'Retention','label')+text(5,70,'up 5 pts?','label')+
   text(5,116,'Week four','note')+text(183,30,'Yes','fine')+text(220,30,'Invite review','label')+
   text(183,125,'No','fine')+text(220,125,'Try recaps')+dot(344,44,6,'solid')+dot(344,139,6);
 }else if(tool==='timeline'){
  artwork=captions(['16 FEB','22 FEB','26 FEB'],[101,201,292])+
   path('M113 31V166M226 31V166','grid')+path('M321 31V166','dashed')+
   text(4,61,'Retention')+text(4,106,'Invites')+text(4,151,'Review','label')+
   plate(113,43,113,26,'soft')+plate(169,88,129,26,'soft')+path('M113 56H226 M169 101H298','accent')+
   dot(113,56,5,'solid')+dot(226,56)+dot(169,101,5,'solid')+dot(298,101)+diamond(321,146,10);
 }else if(tool==='tree'){
  artwork=path('M23 89H89V52H219V33H340','accent')+path('M219 52V95H340M89 89V150H340')+
   text(4,49,'Fund a')+text(4,69,'pilot?')+plate(8,81,16,16,'solid')+
   text(104,37,'Run circles','label')+text(104,136,'Stay solo')+dot(219,52,7,'solid')+
   text(240,22,'£28–48k','label')+text(240,82,'£0')+dot(340,33,5,'solid')+dot(340,95)+dot(340,150);
 }else if(tool==='wardley'){
  artwork=path('M6 5V140H353M85 5V140M177 5V140M267 5V140','grid')+
   text(4,166,'Genesis','fine')+text(94,166,'Custom','fine')+text(186,166,'Product','fine')+text(274,166,'Utility','fine')+
   path('M50 20L106 59L197 90L289 119','accent')+path('M106 59L118 121')+
   dot(50,20)+text(62,25,'Reader')+target(106,59)+text(124,61,'Private circle','label')+
   dot(197,90)+text(209,92,'Invites')+dot(289,119)+text(300,124,'Email')+dot(118,121)+text(31,126,'Progress');
 }else if(tool==='bets'){
  artwork=plate(34,7,157,67,'soft')+path('M34 7V142H352')+path('M191 7V142M34 74H352','dashed')+
   text(34,167,'Stake  →','fine')+'<g transform="translate(18 142) rotate(-90)">'+text(0,0,'Odds  →','fine')+'</g>'+
   dot(154,43,16,'solid')+text(62,49,'Recaps','label')+dot(243,83,22)+text(276,89,'Circles')+
   dot(64,116,11)+text(88,122,'Reminders');
 }else if(tool==='case'){
  artwork=text(7,25,'Decision  /  February','fine')+
   text(6,68,'Fund a six-week pilot','headline')+path('M6 91H350','grid')+
   text(7,121,'Stake','fine')+text(7,149,'£12,000','label')+text(125,121,'Owner','fine')+text(125,149,'Discovery')+
   text(256,121,'Review','fine')+text(256,149,'26 Feb')+dot(322,26,22,'soft')+path('M311 26l8 8 15-17','accent');
 }else{
  artwork=captions(['Now','Next','Later'],[4,125,245])+path('M4 31H354 M115 31V171 M235 31V171','grid')+
   path('M105 59H125M225 59H245M115 59V104H125','accent')+
   [[4,42,'Pilot','solid'],[4,87,'Invites','soft'],[125,42,'Expand','dashed'],[125,87,'Recaps','dashed'],[125,132,'Reports','soft'],[245,42,'Discovery','dashed']].map(([x,y,t,c])=>plate(x,y,x===245?109:101,34,c)+text(x+10,y+23,t,c==='solid'?'white':'')).join('');
 }
 return `<svg class="drawing" aria-hidden="true" viewBox="0 0 360 176">${artwork}</svg>`;
}
