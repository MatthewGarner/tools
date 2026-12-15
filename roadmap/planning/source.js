import {renderChapter} from '../chapter-paint.js';
import {loadChapterFonts} from '../../assets/chapter-font-loader.js';
import {measure,isDark} from '../../assets/app-common.js';
import {parse,stamp,audienceModel} from './model.js';
import {esc} from './ui.js';

// The editor owns typing history until Apply. The outer plan sees one ordinary,
// undoable source edit. A plain input still works if the editor fails to load.
export function mountSource(host,plan){
  const field=host.querySelector('[name=text]');
  const box=host.querySelector('.editorBox'),pane=host.querySelector('.srcPreview');
  const note=host.querySelector('.srcWarnings'),toggle=host.querySelector('[data-source-mode]');
  const doc=host.querySelector('.srcCount');
  let cm,timer,alive=true,fonts=false;
  function draw(){
    if(!alive)return;
    const m=parse(field.value);
    cm?.setHorizons(m.horizons);
    doc.textContent=m.items.length+' initiatives · '+m.horizons.length+' horizons';
    note.innerHTML=m.warnings.map(w=>{
      const match=/^line (\d+):/.exec(w);
      return match?`<button type="button" data-jump="${match[1]}">${esc(w)}</button>`:`<p>${esc(w)}</p>`;
    }).join('');
    if(!fonts)return;
    if(!m.items.length){pane.textContent='Add work below a horizon heading to preview it here.';return;}
    const width=Math.max(300,pane.clientWidth);
    const view=audienceModel(m,plan);
    const context={width,measure,dark:isDark(),today:stamp(),phone:width<810};
    pane.innerHTML=renderChapter(view,context);
  }
  function schedule(){clearTimeout(timer);timer=setTimeout(draw,120);}
  function display(plain){
    if(!cm)return;
    field.hidden=!plain;field.required=plain;box.hidden=plain;
    toggle.textContent=plain?'Syntax editor':'Plain text';
    if(!plain&&cm.getText()!==field.value)cm.setText(field.value);
    if(!plain)cm.view.requestMeasure();
  }
  function set(text){
    field.value=text;
    if(cm)cm.setText(text);
    draw();
  }
  for(const button of host.querySelectorAll('[data-pane]'))button.onclick=()=>{
    const look=button.dataset.pane==='look';
    host.classList.toggle('showDraft',look);
    for(const tab of host.querySelectorAll('[data-pane]'))tab.setAttribute('aria-pressed',String(tab===button));
    if(!look)cm?.view.requestMeasure();
    draw();
  };
  toggle.onclick=()=>display(field.hidden);
  note.onclick=e=>{
    const line=Number(e.target.dataset.jump);
    if(!line)return;
    if(host.classList.contains('showDraft'))host.querySelector('[data-pane=write]').click();
    if(cm&&field.hidden){
      const at=cm.view.state.doc.line(line);
      cm.view.dispatch({selection:{anchor:at.from,head:at.to},scrollIntoView:true});
      cm.view.focus();
    }else{
      const lines=field.value.split('\n'),start=lines.slice(0,line-1).join('\n').length+(line>1?1:0);
      field.focus();field.setSelectionRange(start,start+lines[line-1].length);
    }
  };
  field.oninput=schedule;
  host.querySelector('[data-local-undo]').onclick=()=>cm?.undo();
  const observer=new ResizeObserver(schedule);
  observer.observe(pane);
  loadChapterFonts().then(()=>{fonts=true;draw();}).catch(e=>{if(alive)pane.textContent=e.message;});
  import('../editor.js').then(({createEditor})=>{
    if(!alive)return;
    cm=createEditor({parent:box,doc:field.value,onChange:()=>{field.value=cm.getText();schedule();}});
    toggle.hidden=false;display(host.getRootNode().activeElement===field);draw();
  }).catch(()=>{if(alive)field.hidden=false;});
  draw();
  // A closed dialog keeps its markup: take the preview with it, so no second copy of the plan stays in the page.
  return {set,destroy(){alive=false;clearTimeout(timer);observer.disconnect();cm?.view.destroy();pane.replaceChildren();}};
}
