// The linked decision a page shows: its Markdown, its picture and its trial.
// Reads and writes the real editor, whose lines are drawn only when in view.
export function linked(page){
 const view=()=>page.locator('.cm-content');
 const source={
  waitFor:()=>page.waitForFunction(()=>document.querySelector('.cm-content')?.cmTile),
  async inputValue(){await this.waitFor();return view().evaluate(el=>el.cmTile.view.state.doc.toString())},
  // One change, as a paste makes. Waits for the figures of the new text.
  async fill(text){
   await this.waitFor();
   await view().evaluate((el,insert)=>{
    window.stale=document.querySelector('#notes .figures')?.firstElementChild;
    const v=el.cmTile.view;
    v.dispatch({changes:{from:0,to:v.state.doc.length,insert},userEvent:'input.paste'});
   },text);
   await page.waitForFunction(()=>{
    const now=document.querySelector('#notes .figures')?.firstElementChild;
    return document.querySelector('#notes')?.hidden||now&&now!==window.stale;
   });
  },
  selected:()=>view().evaluate(el=>{const {state}=el.cmTile.view,{from,to}=state.selection.main;return state.sliceDoc(from,to)})
 };
 const card=page.locator('#notes .primary-choice');
 return {source,card,choice:card.locator('.study .choice').first(),notes:page.locator('#notes'),
  undo:()=>page.locator('.stage .touch-undo, .stage [data-touch-undo]').first().click(),
  estimates:async()=>{const b=page.locator('[data-do=fold]');if(await b.isVisible()&&await b.getAttribute('aria-expanded')==='false')await b.click()},
  trace:()=>page.locator('[data-do=trace]').click(),
  ready:()=>card.locator('.study .choice').first().waitFor()};
}
export const atTree=(page,origin)=>page.waitForURL(url=>url.origin===new URL(origin).origin&&url.pathname==='/tree/');
