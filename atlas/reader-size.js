// Every offline figure starts with an SVG snapshot. Measure it in the
// actual font, then replace it only for width or theme changes. A draw can
// change height, so never write inside the ResizeObserver delivery.
export function observeReader(host,draw){
 const theme=matchMedia('(prefers-color-scheme: dark)');
 let current,night,pending,disposed=false;
 function render(){
  pending=null;
  const width=host.clientWidth;
  if(!width||disposed||current===width&&night===theme.matches)return;
  current=width;night=theme.matches;
  draw(width,night);
 }
 function schedule(){
  if(pending==null&&(host.clientWidth!==current||theme.matches!==night))
   pending=requestAnimationFrame(render);
 }
 const observer=new ResizeObserver(schedule);
 document.fonts.ready.then(()=>{
  if(disposed)return;
  observer.observe(host);
  theme.addEventListener('change',schedule);
  render();
 });
 return ()=>{
  disposed=true;
  if(pending!=null)cancelAnimationFrame(pending);
  observer.disconnect();
  theme.removeEventListener('change',schedule);
 };
}
