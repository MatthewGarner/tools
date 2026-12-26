import {applyFigureType} from './palette-wiring.js';
import {typeDirective} from './typography.js';
import {button,esc} from './workbench-ui.js';
import {keepView, lastView} from './last-view.js';

const sheet=new URL('workbench.css',import.meta.url).href;
function island(host){
  const shadow=host.attachShadow({mode:'open'});
  shadow.innerHTML=`<link rel="stylesheet" href="${sheet}"><div></div>`;
  return shadow.querySelector('div');
}

export function mountWorkbench(app,makeViews){
  const {editor,ws}=app;
  const workspace=document.getElementById('workspace'),stage=workspace.querySelector('.stage');
  const strip=document.createElement('div'),panel=document.createElement('div');
  strip.id='workbench-bar';
  panel.id='workbench-panel';
  workspace.before(strip);
  const handoff=stage.querySelector('#handoffstrip');
  if(handoff)handoff.after(panel);
  else stage.prepend(panel);
  const nav=island(strip),body=island(panel);
  const views=makeViews(app,stage,panel);
  const narrow=matchMedia('(max-width:900px)');
  const status=()=>!ws.collapsed()&&!ws.reading()&&!ws.readingPending();
  let source,form,mode,style,lastContent,kept=lastView(views.tabs.map(([key])=>key));
  const summary=document.createElement('p');
  summary.className='export-scope';
  stage.querySelector('.actions').before(summary);

  // Keep the source toggle, undo and their accessible state attached to the
  // original workspace handlers, including keyboard and restored URL state.
  const sourceToggle=document.getElementById('railtab');
  const undo=stage.querySelector('.touch-undo');
  // On a wide page the toggle stands in the title row (assets/workspace.js); a narrow one brings it back here.
  const placeToggle=()=>{
    if(sourceToggle.closest('.tool-titlerow'))return;
    sourceToggle.classList.remove('railtab');
    sourceToggle.slot='editor-actions';
    strip.prepend(sourceToggle);
  };
  undo.slot='editor-actions';
  strip.append(undo);
  placeToggle();
  matchMedia('(min-width:901px)').addEventListener('change',placeToggle);
  nav.innerHTML=`<nav aria-label="Workspace">${views.tabs.map(([key,label])=>button(label,key,'',false)).join('')}
    <div class="end"><slot name="editor-actions"></slot></div></nav>`;
  function select(view){
    mode=view;
    workspace.dataset.surface=view;
    workspace.classList.toggle('graphic',views.graphic(view));
    for(const tab of nav.querySelectorAll('[data-act]'))tab.setAttribute('aria-pressed',String(tab.dataset.act===view));
  }
  function paint(opening){
    const model=app.model();
    if(!model)return;
    const text=editor.getText();
    if(source!==text){
      // A type-only edit must not discard rehearsal choices or guardrails.
      const content = value => {
        const plain = value.split(/\r?\n/).filter(line=>!typeDirective.test(line)).join('\n');
        return views.content ? views.content(plain) : plain;
      };
      if(source==null || content(source)!==content(text)) views.reset();
      source=text;
      applyFigureType(panel,model);
    }
    // An explicit figure in the source also controls the first view of a shared link.
    const nextStyle=app.style?.();
    if(nextStyle!==style){
      if(nextStyle||views.graphic(mode))select(nextStyle==='agenda'?'learning':'figures');
      style=nextStyle;
    }
    // A note can explicitly open a trial while retaining an authored style.
    // Apply it once, after the new model has selected its default surface.
    if(opening||kept)select(opening||kept);
    kept=null;
    const figure=app.figure?.();
    summary.hidden=views.graphic(mode)||mode==='delivery';
    summary.textContent=figure?`Exports use the authored ${figure}. Rehearsal choices stay here.`:
      'Exports use the authored test. Guardrail selections stay here.';
    const open=Array.from(body.querySelectorAll('details'),d=>d.open);
    const content=views.render(mode,model);
    if(content===lastContent)return;
    body.innerHTML=content;
    lastContent=content;
    body.querySelectorAll('details').forEach((d,i)=>d.open=!!open[i]);
  }
  function go(view,arg){
    if(mode!==view)body.querySelectorAll('details').forEach(d=>d.open=false);
    select(view);
    keepView(view);
    strip.scrollIntoView({block:'nearest'});
    views.enter?.(view,arg);
    app.refresh();
  }
  async function showSource(line){
    const opening=line!=null||!status();
    ws.setCollapsed(!opening);
    if(!opening)return;
    if(!editor.view)await editor.prepare();
    const view=editor.view;
    if(!view||!status())return;
    if(line!=null&&line>=0&&line<view.state.doc.lines){
      const l=view.state.doc.line(line+1);
      view.dispatch({selection:{anchor:l.from,head:l.to},scrollIntoView:true});
    }
    view.focus();
    if(narrow.matches)document.getElementById('cmhost').scrollIntoView({block:'start'});
  }

  function edit([title,fields,action='Apply edit'],revise,onSaved,line){
    const dialog=document.createElement('dialog');
    const snapshot=source;
    dialog.setAttribute('aria-label',title);
    dialog.innerHTML=`<form><h3>${esc(title)}</h3>${fields}<p class="error" role="alert"></p>
      <div class="row">${button('Cancel','cancel')}<button class="save" type="submit">${esc(action)}</button></div></form>`;
    body.after(dialog);
    dialog.onclose=()=>{form=null;dialog.remove()};
    dialog.querySelector('[data-act="cancel"]').onclick=()=>dialog.close();
    const raw=dialog.querySelector('[data-act="raw"]');
    if(raw)raw.onclick=()=>{dialog.close();showSource(line)};
    dialog.querySelector('form').onsubmit=e=>{
      e.preventDefault();
      try{
        if(editor.getText()!==snapshot)throw Error('The source changed. Reopen this edit.');
        const values=Object.fromEntries(new FormData(e.target));
        const next=revise(snapshot,values);
        if(next!==snapshot)editor.setText(next,'input.complete');
        dialog.close();
        app.refresh();
        onSaved?.(values);
      }catch(err){dialog.querySelector('.error').textContent=err.message}
    };
    form=dialog;
    // Shadow DOM retargets input keys to the panel at document level.
    dialog.addEventListener('keydown',event=>event.stopPropagation());
    dialog.showModal();
  }
  function click(event){
    const el=event.target.closest('button[data-act]');
    if(!el||form)return;
    const key=el.dataset.act,i=Number(el.dataset.i);
    if(editor.getText()!==source){
      app.refresh();
      if(!nav.contains(el))return;
    }
    if(key==='source')return showSource();
    if(key==='line')return showSource(i);
    if(views.tabs.some(([k])=>key===k)){
      go(key);
      nav.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
      return;
    }
    views.act(key,i,{edit,go,body});
    if(form)return;
    paint();
    if(key==='release')body.querySelector('aside').scrollIntoView({block:'nearest'});
    const matching=body.querySelectorAll(`button[data-act="${key}"][data-i="${el.dataset.i}"]`);
    Array.from(matching).find(b=>b.offsetWidth)?.focus({preventScroll:true});
  }
  body.onchange=e=>{
    if(e.target.matches('.picker select')){
      views.pick(+e.target.value);
      paint();
      body.querySelector('.picker select')?.focus({preventScroll:true});
    }
  };
  body.onclick=nav.onclick=click;
  workspace.classList.add('workbench');
  select(views.tabs[0][0]);
  paint();
  paint.open=go;
  return paint;
}
