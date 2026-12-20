import {figureViews} from '../assets/figure-fence.js';

const names={why:'Opportunity tree',paths:'Decision paths',roadmap:'Roadmap',timeline:'Timeline',bets:'Portfolio',case:'Decision brief'};

// A preview is local to one mounted reader. Only the original Forecast owns
// its target and confidence. Switching back restores the exact input object.
export function previewFigure(f,view){
 if(!view||view===f.view)return f;
 const {target,level,...rest}=f;
 return {...rest,view};
}

// Hosts include isolated Markdown shadow roots and self-contained HTML.
const css=`
.vvl-picker{display:flex;align-items:center;flex-wrap:wrap;gap:0 10px;max-width:100%;min-width:0;font:600 14px 'DM Sans',system-ui,sans-serif;text-transform:none;letter-spacing:normal;color:inherit}
.vvl-picker label{display:flex;align-items:center;gap:8px;min-height:44px;min-width:0;font:inherit;color:inherit;margin:0}
.vvl-picker select{box-sizing:border-box;min-width:0;width:auto;max-width:100%;field-sizing:content;font:550 16px 'DM Sans',system-ui,sans-serif;cursor:pointer;min-height:44px;appearance:auto;padding:4px 8px;background:transparent;color:inherit;border:1px solid color-mix(in srgb,currentColor 26%,transparent);border-radius:7px}
.vvl-picker option{background:Canvas;color:CanvasText}
.vvl-picker button{min-height:44px;color:inherit;font:inherit;cursor:pointer;padding:0;border:0;background:none;text-decoration:underline;text-underline-offset:3px}
.vvl-picker button[hidden]{display:none}
.vvl-picker :is(button,select):focus-visible{outline:2px solid currentColor;outline-offset:2px}
@media print{.vvl-picker{display:none}}
`;

export function viewPicker(doc,tool,saved,choose,{author=false,current=saved}={}){
 const options=figureViews(tool);
 if(Object.keys(options).length<2)return null;
 const el=tag=>doc.createElement(tag);
 const bar=el('div'),style=el('style'),label=el('label'),select=el('select'),reset=el('button');
 bar.className='vvl-picker';
 style.textContent=css;
 const text=doc.createTextNode('');
 select.setAttribute('aria-label',names[tool]+' view');
 select.title=author?'Set the published view':'Preview a different view without changing the source';
 for(const [value,name] of Object.entries(options)){
  const option=el('option');
  option.value=value;option.textContent=name;
  select.append(option);
 }
 reset.type='button';
 reset.textContent='Reset';
 reset.title='Reset to '+options[saved];
 reset.setAttribute('aria-label',reset.title);
 function sync(value){
  const preview=!author&&value!==saved;
  text.data=author?'Figure view':preview?'Preview':'View';
  select.value=value;
  reset.hidden=!preview;
 }
 function change(value){
  sync(value);
  choose(value===saved&&!author?undefined:value);
  if(bar.isConnected)select.focus({preventScroll:true});
 }
 reset.onclick=()=>change(saved);
 select.onchange=()=>change(select.value);
 label.append(text,select);
 bar.append(style,label,reset);
 sync(current);
 return bar;
}
