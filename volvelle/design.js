import {esc} from '../assets/svg.js';

const escape=value=>esc(String(value??''));
function field(key,label,value,placeholder=''){
 return `<label>${esc(label)}<input data-setting="${key}" value="${escape(value)}" placeholder="${esc(placeholder)}"></label>`;
}
function select(key,label,value,options){
 return `<label>${esc(label)}<select data-setting="${key}">${options.map(([id,name])=>
  `<option value="${esc(id)}"${id===value?' selected':''}>${esc(name)}</option>`).join('')}</select></label>`;
}
const disclosure=(summary,body)=>`<details class="advanced-settings"><summary>${esc(summary)}</summary>${body}</details>`;

// A figure publishes no conclusion of its own. The writer can add one or ask
// for the computed line, which follows later edits.
function verdict(m){
 return field('verdict','Verdict',m.autoVerdict?'auto':m.verdict,'Nothing shown')+
  '<p>Write your own conclusion, or enter “auto” to show the line Volvelle works out. Leave it blank to show neither.</p>';
}
function roadmap(m){
 const horizons=m.horizons.map(h=>[h,h]);
 const focus=m.horizons.find(h=>h.toLowerCase()===m.focus?.toLowerCase());
 if(m.focus&&!focus)horizons.push([m.focus,m.focus+' (missing)']);
 return disclosure('Spotlight, comparison & links',
  select('focus','Spotlight horizon',focus||m.focus||'',[['','First non-empty horizon'],...horizons])+
  field('story','What changed since the baseline',m.story)+
  '<p>The story appears only when comparing plans.</p>'+
  field('links','Tracker address',m.linksBase,'https://example.com/issues/{key}')+
  '<p>Place {key} where the tracker key goes. Without it, the key goes at the end.</p>'+
  verdict(m));
}
function decision(m){
 return disclosure('Decision & review',
  select('status','Status',m.status,[['open','Open'],['decided','Decided'],['parked','Parked']])+
  field('unresolved','What remains undecided',m.unresolved)+
  field('constraints','Constraints',m.constraints)+
  field('date','Decision date',m.date,'YYYY-MM-DD or a description')+
  field('review-by','Review by',m.reviewBy,'YYYY-MM-DD or a description')+
  field('reconsider','Reconsider if',m.reconsider)+
  field('verdict','Verdict',m.verdict)+
  '<p>A decided case needs a verdict. The figure shows it when the headline is blank.</p>'+
  select('theme','Figure theme',m.theme,[['system','Match the page'],['light','Light'],['dark','Dark']]));
}

// The surrounding Design panel owns appearance and view settings.
// Map's own editor handles axes, zones and its three verdict states.
export function advancedSettings(f,{m}){
 switch(f.tool){
  case 'case':return decision(m);
  case 'roadmap':return roadmap(m);
  case 'paths':return disclosure('Published date & verdict',
   field('date','Published date',m.dateStr,'YYYY-MM-DD or off')+
   '<p>This date labels the figure. The evaluation date still determines which decisions are due.</p>'+verdict(m));
  case 'timeline':
  case 'why':
  case 'bets':
  case 'tree':
  case 'wardley':return disclosure('Published verdict',verdict(m));
  default:return '';
 }
}
