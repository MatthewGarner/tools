// Small form parts shared by the note plugin and the web guide.
export const el=(parent,name,text)=>{
 const node=parent.ownerDocument.createElement(name);
 if(text!==undefined)node.textContent=text;
 parent.append(node);
 return node;
};
export const action=(parent,text,fn)=>{
 const b=el(parent,'button',text);
 b.type='button';b.onclick=fn;
 return b;
};
export function choice(parent,title,values,value){
 const select=el(el(parent,'label',title),'select');
 for(const [key,text] of values){
  const option=el(select,'option',text);option.value=key;
 }
 select.value=value;
 return select;
}
