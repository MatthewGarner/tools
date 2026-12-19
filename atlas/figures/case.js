import {views} from '../notation.js';
import {parse as parseCase,CONFIG_KEYS as caseKeys} from '../../case/parse.js';
import {setConfig as setCase} from '../../case/edit-targets.js';
import {renderReview} from '../../case/render.js';


const caseFile={
 settings:caseKeys,setting:setCase,views:views.case,
 inspect(f){
  const m=parseCase(f.source);
  return {m,p:null,view:m.view,warnings:m.warnings};
 },
 setView({view,...f},id){return {...f,source:setCase(f.source,'view',id)};},
 render(f,ctx,{m}=caseFile.inspect(f)){
  return renderReview(m,{...ctx,dark:m.theme==='system'?ctx.dark:m.theme==='dark'});
 }
};
export default caseFile;
