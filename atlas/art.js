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
export const symbol=`<svg class="symbol" viewBox="0 0 38 36" width="37" height="36" aria-hidden="true"><path fill="currentColor" d="M1 31 15 4h6L7 31zm9 0L23 6l3 6-10 19zm9 0 9-17 9 17z"/></svg>`;
// The index plates are illustrations of the starter documents.
const text=(x,y,v,c='')=>`<text x="${x}" y="${y}" class="${c}">${v}</text>`;
const path=(d,c='')=>`<path d="${d}" class="${c}"/>`;
const dot=(x,y,r=5,c='')=>`<circle cx="${x}" cy="${y}" r="${r}" class="${c}"/>`;
const plate=(x,y,w,h,c='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" class="${c}"/>`;
const captions=(labels,x)=>labels.map((l,i)=>text(x[i],21,l,'fine')).join('');
export function illustration(tool){
 let artwork;
 if(tool==='why'){
  artwork=captions(['OUTCOME','OPPORTUNITY','SOLUTION'],[14,195,365])+
   path('M21 111H127C166 111 150 70 191 70 H512M127 111C166 111 150 156 191 156H512')+
   dot(20,111,8,'solid')+text(13,91,'Readers return','label')+
   text(195,55,'No shared ritual')+dot(199,70,5)+text(195,141,'Lose the thread')+dot(199,156,5)+
   path('M365 70l7-7 7 7-7 7ZM365 156l7-7 7 7-7 7Z','solid')+
   text(364,55,'Reading circles','label')+text(364,141,'Chapter recaps','label')+
   text(365,94,'Testing','note')+text(365,181,'Candidate','note');
 }else if(tool==='map'){
  artwork=plate(36,10,225,83,'soft')+path('M36 10V176H510')+path('M261 10V176M36 93H510','dashed')+
    text(36,197,'EVIDENCE  →','fine')+'<g transform="translate(19 176) rotate(-90)">'+text(0,0,'IMPORTANCE  →','fine')+'</g>'+
    [[58,42,'Readers want company'],[308,64,'Invites feel welcome'],[165,124,'Small groups last'],[385,145,'Reliable sync']].map(([x,y,t],i)=>dot(x,y,i?5:8,i?'':'solid')+text(x+14,y+5,t,i?'':'label')).join('');
 }else if(tool==='paths'){
  artwork=path('M17 107H195C258 107 235 46 300 46H507','accent')+path('M195 107C258 107 235 162 300 162H507','dashed')+
   dot(18,107,6,'solid')+path('M186 107l9-9 9 9-9 9Z','solid')+
   text(13,56,'PILOT DECISION','fine')+text(13,86,'Do circles lift retention?','label')+
   text(13,134,'Week-four retention','note')+text(286,31,'YES','fine')+text(335,31,'Check invite safety','label')+
   text(286,148,'NO','fine')+text(335,148,'Improve recaps')+dot(506,46,6,'solid')+dot(506,162,6);
 }else if(tool==='timeline'){
  artwork=captions(['FEB 16','FEB 19','FEB 22','FEB 26'],[142,245,347,453])+
   path('M150 33V189M253 33V189M355 33V189','grid')+path('M475 33V189','dashed')+
   text(13,69,'Retention')+text(13,123,'Invites')+text(13,177,'Review','label')+
   plate(150,49,205,30,'soft')+plate(253,103,190,30,'soft')+path('M150 64H355 M253 118H443','accent')+
   dot(150,64,6,'solid')+dot(355,64)+dot(253,118,6,'solid')+dot(443,118)+path('M465 172l10-10 10 10-10 10Z','solid');
 }else if(tool==='tree'){
  artwork=captions(['DECISION','OPTION','PAYOFF'],[14,174,345])+
   path('M35 114H143V64H302V47H501M302 64V106H501M143 114V167H501')+
   text(13,94,'Fund a pilot?','label')+plate(14,104,20,20,'solid')+
   text(174,50,'Run circles')+text(174,154,'Keep solo reading')+dot(302,64,7,'solid')+
   text(345,69,'Pass · £28–48k','label')+text(345,129,'Stop · £0')+dot(501,47,5,'solid')+dot(501,106)+dot(501,167);
 }else if(tool==='wardley'){
  artwork=path('M24 12V172H508M137 12V172M266 12V172M394 12V172','grid')+
   text(25,195,'GENESIS','fine')+text(150,195,'CUSTOM','fine')+text(274,195,'PRODUCT','fine')+text(401,195,'UTILITY','fine')+
   path('M156 28L190 74L302 115L446 146M190 74L161 144L446 146','accent')+
   [[156,28,'Reader'],[190,74,'Private circle'],[302,115,'Invitations'],[446,146,'Email'],[161,144,'Progress']].map(([x,y,t],i)=>dot(x,y,i===1?8:5,i===1?'solid':'')+text(x+11,y-5,t,i===1?'label':'')).join('');
 }else if(tool==='bets'){
  artwork=plate(36,10,225,83,'soft')+path('M36 10V176H510')+path('M261 10V176M36 93H510','dashed')+
   text(36,197,'STAKE  →','fine')+'<g transform="translate(19 176) rotate(-90)">'+text(0,0,'ODDS  →','fine')+'</g>'+
   dot(211,48,17,'solid')+text(62,53,'Chapter recaps','label')+dot(362,109,25)+text(395,114,'Circles')+
   dot(100,142,10)+text(122,147,'Reminders');
 }else if(tool==='case'){
  artwork=plate(14,14,7,177,'solid')+text(45,29,'DECISION  /  FEBRUARY','fine')+
   text(45,69,'Fund a six-week pilot','label')+text(45,98,'Private reading circles')+path('M45 126H509','grid')+
   text(45,157,'STAKE','fine')+text(45,183,'£12,000')+text(215,157,'OWNER','fine')+text(215,183,'Discovery')+
   text(385,157,'REVIEW','fine')+text(385,183,'26 February')+dot(474,59,25,'soft')+path('M462 59l8 8 16-17','accent');
 }else{
  artwork=captions(['NOW','NEXT','LATER'],[13,188,362])+path('M13 32H515 M175 32V192 M349 32V192','grid')+
    path('M163 67H188M337 67H363M175 67V116H188','dashed')+
    [[13,46,'Circles pilot','solid'],[13,95,'Private invites','soft'],[188,46,'Expand circles','dashed'],[188,95,'Chapter recaps','dashed'],[188,144,'Review reports','soft'],[362,46,'Club discovery','dashed']].map(([x,y,t,c])=>plate(x,y,149,40,c)+text(x+11,y+26,t,c==='solid'?'white':'')).join('');
 }
 return `<svg class="drawing" aria-hidden="true" viewBox="0 0 530 206">${artwork}</svg>`;
}
