/* Use the tools' own parsers, projections and deterministic simulation caches.
   The two URL views (Forecast and Quadrant) leave the source untouched. */
import {setConfigLine} from '../assets/config-line.js';
import {chosen} from '../assets/schemes.js';
import {chartColors} from '../assets/accent.js';
import {parse as parseTree} from '../tree/parse.js';
import {createEvalMemo} from '../tree/eval-memo.js';
import {render as drawTree} from '../tree/render.js';
import {parse as parseMap} from '../wardley/parse.js';
import {layoutMap} from '../wardley/layout.js';
import {renderMap,GEOM,NARROW} from '../wardley/render.js';
import {parse as parseBets} from '../bets/parse.js';
import {createSimMemo} from '../bets/sim-memo.js';
import {renderBoard} from '../bets/render.js';
import {renderQuadrant} from '../bets/render-quadrant.js';
import {warningText} from '../bets/format.js';
import {parse as parseCase,CONFIG_KEYS as caseKeys} from '../case/parse.js';
import {setConfig as setCase} from '../case/edit-targets.js';
import {renderReview} from '../case/render.js';
import {parse as parseTimeline,parseDate,STYLES} from '../timeline/parse.js';
import {setConfig as setTimeline} from '../timeline/edit-targets.js';
import {forecast,limitations,initialTarget} from '../timeline/forecast/forecast.js';
import {render as drawTimeline} from '../timeline/render.js';
import {withForecast} from './instruments-forecast.js';

const appearance=['title','palette','accent','paper','ink'];
const results=createEvalMemo(),simulations=createSimMemo();
const intent=(ctx,limit=520)=>ctx.width<limit?'live-narrow':'live-wide';

// A child called “Title: 50” is a payoff, and a bet called “Unit” is a bet.
// Edit only the leading settings so an ignored key or a child cannot shadow one.
function headerSettings(keys,flushLeft=false){
 const header=new RegExp('^('+keys.join('|')+')\\s*:','i');
 return (source,key,value)=>{
  const lines=source.split('\n');
  const start=lines.findIndex(line=>line.trim()&&!line.trim().startsWith('//')&&!header.test(flushLeft?line:line.trim()));
  if(start<0)return setConfigLine(source,key,value,header);
  const lead=setConfigLine(lines.slice(0,start).join('\n'),key,value,header);
  return (lead?lead+'\n':'')+lines.slice(start).join('\n');
 };
}
const treeKeys=[...appearance,'currency','verdict'];
const wardleyKeys=[...appearance,'verdict'];
const betsKeys=[...appearance,'unit'];

const tree={
 toolName:'Tree',label:'Compare',name:'Decision tree',
 question:'What would make the pilot worth funding?',
 body:'A six-week pilot costs £12,000. We can stop there if it fails. If it clears both checks, we estimate the extra margin over the next year at £28,000 to £48,000 after rollout costs.',
 caption:'The expected value depends on our estimate of the chance of clearing both checks.',
 guide:'Indent options under a decision. Add (p=40%) or (p=rest) for chance branches and put the payoff after a colon.',
 source:`title: The value of a pilot
currency: £
Fund a pilot?
  Run circles: -12k
    Pilot result
      Both checks pass (p=40-55%): 28k to 48k
      Stop (p=rest): 0
  Keep solo reading: 0`,
 settings:treeKeys,setting:headerSettings(treeKeys),views:{tree:'Tree'},setView:f=>({...f}),
 inspect(f){
  const m=parseTree(f.source),p=results.get(m);
  const warnings=[...m.warnings,...p.warnings];
  if(!m.root)warnings.push('Add a decision and indent its options beneath it.');
  return {m,p,view:'tree',warnings};
 },
 render(f,ctx,{m,p}=tree.inspect(f)){
  if(!m.root)throw Error('Add a decision and indent its options beneath it.');
  return drawTree(m,p,{...ctx,edit:false,intent:intent(ctx)});
 }
};

const wardley={
 toolName:'Wardley',label:'Position',name:'Wardley map',
 question:'Which parts should we build ourselves?',
 body:'A private reading circle needs a shared place in the book and a way to invite a friend. We can test the reading ritual without building a messaging service.',
 caption:'The team places each component by how established it is. Each line connects a need to something it depends on.',
 guide:'Start with “anchor: Reader”. Place components with “Name @ custom” and link dependencies with “Reader -> Name”.',
 source:`title: Reading with a friend
anchor: Reader
Private circle @ custom
Shared progress @ custom
Invitations @ product
Book catalogue @ commodity
Email delivery @ commodity
Reader -> Private circle -> Shared progress -> Book catalogue
Private circle -> Invitations -> Email delivery`,
 settings:wardleyKeys,setting:headerSettings(wardleyKeys),views:{map:'Map'},setView:f=>({...f}),
 inspect(f){
  const m=parseMap(f.source);
  return {m,p:null,view:'map',warnings:m.warnings};
 },
 render(f,ctx,{m}=wardley.inspect(f)){
  const mode=intent(ctx,NARROW);
  const layout=layoutMap(m,{measure:ctx.measure,intent:mode,geom:GEOM});
  const colors=chosen(m)?chartColors(m,ctx):ctx.colors;
  return renderMap(m,layout,{...ctx,colors,intent:mode},{intent:mode,edit:false,compare:ctx.diff});
 }
};

const bets={
 toolName:'Bets',label:'Allocate',name:'Portfolio bets',
 question:'How much could we lose if the bets fail together?',
 body:'Several experiments rely on readers returning after a break. If the same readers ignore every prompt, the bets could fail together. Compare that risk with the independent estimate before setting a budget.',
 caption:'Each stake buys a separate experiment. Payoffs are conditional on success and expressed in thousands of pounds.',
 guide:'Indent each bet under a group. Give it a stake, odds and payoff, then indent a kill condition beneath it.',
 source:`title: Retention experiments
unit: £k
Reading together
  Private circles: stake 12, odds 40-55%, payoff 28-48
    kill: Week-four lift below five points
  Buddy reminders: stake 5, odds 30-45%, payoff 10-16
    kill: Two unwanted reminders per 100
Reading alone
  Chapter recaps: stake 8, odds 50-70%, payoff 14-24
    kill: No increase in chapters finished`,
 settings:betsKeys,setting:headerSettings(betsKeys,true),views:{board:'Board',quadrant:'Quadrant'},
 inspect(f){
  const m=parseBets(f.source),p=simulations.get(m),warnings=m.warnings.map(warningText);
  if(!p.bets.size)warnings.push('Add a group and indent a bet beneath it.');
  return {m,p,view:f.view==='quadrant'?'quadrant':'board',warnings};
 },
 setView(f,view){return {...f,view};},
 render(f,ctx,{m,p,view}=bets.inspect(f)){
  if(!p.bets.size)throw Error('Add a group and indent a bet beneath it.');
  return (view==='quadrant'?renderQuadrant:renderBoard)(m,p,{...ctx,compare:ctx.diff,edit:false,intent:intent(ctx)});
 }
};

const caseFile={
 toolName:'Case file',label:'Record',name:'Decision brief',
 question:'What exactly are we approving?',
 body:'The decision today covers the pilot only. Discovery will bring the retention comparison and invitation reports back to the team in February.',
 caption:'The record separates the pilot commitment from the conditions for a wider launch.',
 guide:'State a decision and what remains unresolved. Use option, claim or review followed by an ID and indent the details.',
 source:`title: Private reading circles
question: Should we test reading with a friend?
headline: Fund a six-week pilot
status: decided
decision: Approve £12,000 for a private pilot.
unresolved: A wider launch needs a separate decision.
owner: Discovery
date: 2027-01-05
review-by: 2027-02-26
verdict: Review retention and invitation reports before expanding.
view: brief

option pilot: Test private circles
  value: Learn whether a shared ritual brings readers back.
  requires: A solo comparison group and invitation reporting.
  downside: Unwanted invitations could put readers off.

option solo: Keep solo reading
  value: Preserve the current experience.
  requires: No additional spending.
  downside: We learn little about reading together.

claim return: 32 of 100 new readers returned in week four.
  basis: observation
  qualification: One cohort, before the pilot.

claim company: A friend gives readers a reason to return.
  basis: assumption
  detail: Look for a lift of at least five percentage points.

review safety: Set an invitation limit
  date: 2027-01-05
  change: Trust requested an explicit safety check.
  implication: Require fewer than two unwanted invitations per 100 sent.
  decision: Keep the pilot private.`,
 settings:caseKeys,setting:setCase,views:{brief:'Brief',compare:'Compare',review:'Review'},
 inspect(f){
  const m=parseCase(f.source);
  return {m,p:null,view:m.view,warnings:m.warnings};
 },
 setView({view,...f},id){return {...f,source:setCase(f.source,'view',id)};},
 render(f,ctx,{m}=caseFile.inspect(f)){
  return renderReview(m,{...ctx,dark:m.theme==='system'?ctx.dark:m.theme==='dark'});
 }
};

// Timeline allows a lane named “Style” or “Title”. Its native writer protects
// those milestones. Keep an inline aside when replacing an existing setting.
function timelineSetting(source,key,value){
 const raw=String(value??'').trim();
 if(!raw||/[\r\n]/.test(raw))return setTimeline(source,key,raw);
 const items=new Set(parseTimeline(source).items.map(i=>i.srcLine));
 const re=new RegExp('^'+key+'\\s*:','i'),lines=source.split('\n');
 const i=lines.findLastIndex((s,k)=>!items.has(k)&&re.test(s.trim()));
 if(i<0)return setTimeline(source,key,raw);
 lines[i]=setConfigLine(lines[i],key,raw,re);
 return lines.join('\n');
}
const timeline={
 toolName:'Timeline',label:'Forecast',name:'Delivery forecast',
 question:'Will the evidence be ready for the review?',
 body:'The retention analysis and the invitation audit can run in parallel. We need both before we can make a recommendation at the end of February.',
 caption:'Ranges show median and 90th percentile finish dates. The fixed meeting gives us a deadline for preparing the decision.',
 guide:'Use a date range for a forecast. Add [fixed] to a calendar event and [lead: 3d] for the time needed to prepare.',
 source:`title: Evidence for the February review
today: 2027-01-05
style: field
Discovery: Retention analysis 2027-02-16 .. 2027-02-22
Trust: Invitation audit 2027-02-19 .. 2027-02-25
Team: Review meeting 2027-02-26 [fixed] [lead: 3d]`,
 settings:[...appearance,'style','font','today','verdict'],setting:timelineSetting,
 views:{field:'Field',forecast:'Forecast',decisions:'Decisions',register:'Register',review:'Review'},
 inspect(f,asOf,comparing=false){
  const p=forecast(f.source,parseDate(asOf)??undefined),m=p.model;
  const view=f.view==='forecast'?'forecast':m.style,warnings=[...m.warnings];
  if(view==='review'&&!comparing)warnings.push('Review needs a baseline. Showing current dates only.');
  if(view==='forecast'){
   p.target=Number.isInteger(f.target)&&f.target>=p.today&&f.target<=parseDate('9999-12-31')?f.target:initialTarget(p);
   p.level=[50,60,70,75,80,85,90,95].includes(f.level)?f.level:80;
   if(f.target!=null&&p.target!==f.target)warnings.push('Forecast date outside the available range. Showing the default target.');
   warnings.push(...limitations(p));
  }
  return {m,p,view,warnings};
 },
 setView(f,id){
  if(id==='forecast')return {...f,view:id};
  if(!STYLES.includes(id))throw Error('Choose a Timeline view.');
  const {view,target,level,...rest}=f;
  return {...rest,source:timelineSetting(f.source,'style',id)};
 },
 render(f,ctx,{m,p,view}=timeline.inspect(f,ctx.today)){
  const mode=intent(ctx,600);
  const field=drawTimeline(m,{...ctx,today:p.today,intent:mode},ctx.diff,{edit:false,intent:mode});
  return view==='forecast'&&p.valid?withForecast(field,p,ctx):field;
 }
};

export const instruments={timeline,tree,wardley,bets,case:caseFile};
