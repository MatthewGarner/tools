// Uniform synodic month for the paper dial. The age starts at new moon.
// Angle increases clockwise. The daylight boundary projects as an ellipse.
export const month=29.5;
export function lunarDay(age){
 const angle=360*age/month;
 const cosine=Math.cos(angle*Math.PI/180);
 const waxing=age<month/2;
 const name=age===0?'New moon':
  Math.abs(age-month/2)<.5?'Near full moon':
  Math.abs(age-month/4)<.5?'Near first quarter':
  Math.abs(age-3*month/4)<.5?'Near last quarter':
  (waxing?'Waxing ':'Waning ')+(cosine>0?'crescent':'gibbous');
 const percent=Math.round(50*(1-cosine));
 // Start at the top. Follow the outer rim on the sunlit side, then
 // return along the terminator, switching its arc at each quarter.
 const rx=Math.abs(cosine)*38;
 const lit=age===0?'':`M0 -38 A38 38 0 0 ${+waxing} 0 38 A${rx} 38 0 0 ${+(waxing!==(cosine>0))} 0 -38Z`;
 return {angle,name,percent,lit};
}

// Drag angles need the whole arc between the printed marks.
export function wrap(age){
 return ((age%month)+month)%month;
}
export function shortTurn(from,to){
 return wrap(to-from+month/2)-month/2;
}
export function ageAt(x,y){
 if(Math.hypot(x,y)<.12)return null;
 return wrap(Math.atan2(x,-y)*month/(Math.PI*2));
}
export function nearestDay(age){
 // The final half-day is a short interval between day 29 and day 0.
 return age>=29.25?0:Math.round(age);
}
