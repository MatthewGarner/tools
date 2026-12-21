import assert from 'node:assert/strict';

export async function exerciseWheel(page){
 const dial=page.getByRole('slider',{name:'Days since new moon'});
 const age=()=>dial.getAttribute('aria-valuenow');
 const face=page.locator('#disc');
 const angle=()=>face.evaluate(el=>el.transform.baseVal[0].angle);
 const step=360/29.5;
 const settled=day=>page.waitForFunction(a=>Math.abs(document.querySelector('#disc').transform.baseVal[0].angle-a)<.001,step*day);
 await face.waitFor({state:'attached'});
 const {x,y,width}=await dial.boundingBox();
 const point=a=>page.mouse.move(x+width*(.5+.31*Math.sin(a)),y+width*(.5-.31*Math.cos(a)));
 await settled(5);
 await point(Math.PI);
 await page.mouse.down();
 assert.equal(await age(),'5','Grabbing a star must not move the pointer to that star');
 const before=await page.locator('#moon').getAttribute('d');
 // A third of a day moves both pieces of paper before the caption changes.
 await point(Math.PI+2*Math.PI/29.5/3);
 await page.waitForFunction(a=>document.querySelector('#disc').transform.baseVal[0].angle>a,5*step+1,{timeout:2000});
 assert.ok(Math.abs(await angle()-step*(5+1/3))<.8,'The wheel follows a fractional turn');
 assert.notEqual(await page.locator('#moon').getAttribute('d'),before);
 assert.equal(await age(),'5');
 await page.mouse.up();
 await settled(5);

 await dial.press('Home');
 await settled(0);
 // WebKit can answer a fresh query before it notifies the one the dial uses.
 const motion=await page.evaluateHandle(()=>matchMedia('(prefers-reduced-motion: reduce)'));
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.waitForFunction(query=>query.matches,motion);
 await page.getByRole('button',{name:'Previous day'}).click();
 assert.equal(await age(),'29');
 assert.ok(Math.abs(await angle()-step*29)<.001);
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.waitForFunction(query=>!query.matches,motion);
 await motion.dispose();
 // Read in the same task. A button starts a glide, even at the half-day join.
 const start=await face.evaluate(el=>{
  document.querySelector('#next').click();
  return el.transform.baseVal[0].angle;
 });
 assert.ok(Math.abs(start-step*29)<.001);
 assert.equal(await age(),'0');
 await settled(0);
 await page.emulateMedia({reducedMotion:null});
}
