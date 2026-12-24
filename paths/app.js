import {offer as provide} from '../assets/recent-ui.js';
import {mountAssistantItems} from '../assets/assistant-items.js';
import {mountModelLink} from '../assets/model-link.js';
/* State, refresh loop, saved paths, exports, boot. */
import {parse, CONFIG_KEYS} from './parse.js';
import {unreadLines} from './unread.js';
import {project} from './project.js';
import {cloneNames, displayName, UNTITLED} from './names.js';
import {oversizedUrlWarning} from './evaluate.js';
import {treeProjection} from './tree.js';
import {treeLayout} from './layout-tree.js';
import {renderTree, renderOutline} from './render-tree.js';
import {renderPlans, renderPlansNarrow} from './render-plans.js';
import {decisionImpactProjection, overviewProjection} from './overview.js';
import {learningAgendaNextAction, learningAgendaProjection} from './learning-agenda.js';
import {projectLearningCloseOut} from './learning-closeout.js';
import {renderOverview, renderOverviewNarrow, briefMinWidth} from './render-overview.js';
import {renderDependencies, renderDependenciesNarrow} from './render-dependencies.js';
import {renderQuestionLens, renderQuestionLensNarrow} from './render-question-lens.js';
import {renderConditions, renderConditionsNarrow} from './render-conditions.js';
import {renderLearningAgenda, renderLearningAgendaNarrow,
  renderLearningAgendaReceipt} from './render-learning-agenda.js';
import {renderLearningCloseOut} from './render-learning-closeout.js';
import {buildRoadmapProjection, deliveryAssignment, inspectRoadmapProjection,
  projectionAcceptance, roadmapProjectionChoices} from './handoff-roadmap.js';
import {verdict} from './verdict.js';
import {auditableAnswerDraft, decisionEditSurface, resolveSelectedDecision} from './inspector.js';
import {applyOps, clearAnswer, decisionOps, setStyle, kinds as inspectorKinds, closeOutKinds, setCloseOutField} from './edit-targets.js';
import {sourceEditor} from '../assets/source-editor.js';
import {attachEditInPlace} from '../assets/edit-in-place.js';
import {debounced, rafBatched} from '../assets/schedule.js';
import {wireExports} from '../assets/exports.js';
import {wirePrintArtefact, lightTheme} from '../assets/print-artefact.js';
import {loadHouseFont, houseFontReady, embedHouseFont, houseFontOrTimeout} from '../assets/house-font.js';
import {useHouseLive} from './face.js';
import './face-house.js';
import {measure, isDark, themeColors, onThemeChange, slugify} from '../assets/app-common.js';
import {renderWarningList} from '../assets/warning-list.js';
import {readHashState, writeHashState} from '../assets/series.js';
import {chartColors} from '../assets/accent.js';
import {handoffHref, handoffMeta, handoffReturnHref, targetHashState, validHandoffMeta} from '../assets/handoff.js';
import {narrowWidth, watchNarrowBucket} from '../assets/narrow-width.js';
import {autoloadExample, adoptExample, shouldPersist, rememberSource, unreadableLink} from '../assets/mobile.js';
import {initWorkspace, setActionsEnabled, mountTouchUndo} from '../assets/workspace.js';
import {mountMotion, scrollPageTo} from '../assets/motion.js';
import {wireSyntaxTry} from '../assets/syntax-try.js';
import {starterFor} from './starter.js';
import {shiftDates, isExampleOfAnotherDay} from './dates.js';

const $ = id => document.getElementById(id);
const preview = $('preview');

function localToday(){
  const now = new Date();
  const pad = value => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
const todayString = localToday();

const LANTERN = `title: Lantern

decision reminders:
  question: Do adaptive reminders improve week-four retention?
  signal: week-four retention in the reminder experiment
  reading: +6 percentage points
  learn: Compare week-four retention for adaptive and fixed reminder cohorts
  enough: Yes at +5 percentage points or more; no at +1 or less; otherwise keep the question open
  owner: Core
  answer-by: 2026-07-24
  answer: yes 2026-07-22 -- experiment LTN-42
  close-out:
    basis-kind: experiment
    carry-forward: scoped-finding
    decision-use: keep adaptive reminders for the tested cohort while the broader rollout stays open
    claim: adaptive reminders improved week-four retention in the tested cohort
    scope: opted-in solo users in the four-week reminder experiment
    review-by: 2026-10-31
    reconsider-if: a replicated cohort no longer shows the retention lift
    next-check: compare the next opted-in cohort before widening rollout

decision groups:
  question: Will people invite three friends without prompting?
  signal: invites per active user
  reading: 2.4 invites per active user
  learn: Run an unprompted invitation pilot with 100 newly active people
  enough: Yes at 3 invites per active user or more; no below 1; otherwise keep the question open
  owner: Growth
  answer-by: 2026-09-15

decision pricing:
  question: Will publishers accept a revenue share?
  signal: accepted offers in the publisher pilot
  reading: 3 of 10 accepted
  learn: Put the revenue-share offer to 20 publishers using the same script
  enough: Yes at 12 acceptances or more; no at 6 or fewer; otherwise keep the question open
  owner: Storefront
  answer-by: 2026-08-01
  assume: no 2026-08-02

NOW
  Core: Resume position fix [done]
  Core: Adaptive reminder rollout [doing] [if reminders]
  Growth: Friend invite prompt [risk] [if groups]

NEXT
  Platform: Group moderation [blocked] [if groups and not pricing]
  Storefront: Fixed-fee publisher pilot [if not pricing]

LATER
  Core: Weekly digest [unless reminders]
  Growth: Club challenges [if groups]`;

/* The example is dated so that on its authoring day it shows an overdue question being worked to an
   assumption. Its dates move by whole days to today, so it shows that state on any day, not a stale one. */
const LANTERN_AUTHORED_ON = '2026-08-10';
const lanternToday = () => shiftDates(LANTERN, LANTERN_AUTHORED_ON, todayString);
const EXAMPLES = [{name:'Lantern', src:lanternToday}];
let model = null, projection = null, topology = null, overview = null, overviewImpact = null;
let syncAppearance = () => {};   // keeps the palette menu in step with the source once it has opened
let lastSvg = '', hashTimer = null, inboundHandoff = null;
let urlStateOversized = false, hashAttempt = 0;
let selectedDecision = null;
let selectedOverviewDecision = null;
const expandedOverviewGroups = new Set();
let focusInspectorAfterRender = false;
let focusOverviewReceiptAfterRender = false;
let focusOverviewReturnAfterRender = false;
let focusCloseOutReturnAfterRender = false;
let focusFocusLensAfterRender = false;
let overviewMode = 'overview';
let overviewReceiptSheetOpen = false;
/* A receipt is useful after a person deliberately chooses a question. On a
   constrained desktop it must not be the thing that first obscures the brief. */
let overviewReceiptOverlayOpen = false;
let overviewReceiptReturnKey = null;
let treeInspectorReturnKey = null;
let sourceAutoFolded = false;
const overviewSheetBackground = new Map();
/* Plans compares grouped work shapes. A delivery Roadmap needs one exact world;
   keep its selection separately from the visual view state and re-inspect it
   against the editor bytes before any navigation. */
let selectedProjectionKey = null, selectedProjectionAnswers = null, selectedProjectionFingerprint = null;
let acceptedProjectionAssumptions = new Set(), projectionPanelMessage = '';

function selectProjection(choice){
  selectedProjectionKey = choice.key;
  selectedProjectionAnswers = cloneNames(choice.answers);
  selectedProjectionFingerprint = choice.inspected.fingerprint;
  acceptedProjectionAssumptions = new Set();
  projectionPanelMessage = '';
}

function resetProjectionChoice(){
  selectedProjectionKey = null;
  selectedProjectionAnswers = null;
  selectedProjectionFingerprint = null;
  acceptedProjectionAssumptions = new Set();
  projectionPanelMessage = '';
}

function answerName(key){ return displayName(model?.decisionByName?.[key] || key); }
function answerLabel(key, direction){ return `${answerName(key)}: ${direction === 'yes' ? 'Yes' : 'No'}`; }

function projectionChoices(){
  const planRefs = new Map();
  for(const [planIndex, plan] of (projection?.worlds?.plans || []).entries()) for(const assignment of plan.assignments || []){
    const answers = deliveryAssignment(model, assignment.answers);
    const inspected = answers && inspectRoadmapProjection(model, todayString, answers);
    if(inspected?.ok){
      if(!planRefs.has(inspected.fingerprint)) planRefs.set(inspected.fingerprint, new Set());
      planRefs.get(inspected.fingerprint).add(planIndex + 1);
    }
  }
  const worlds = roadmapProjectionChoices(model, todayString);
  if(!worlds.ok) return {choices:[], problem:worlds.reason};
  return {problem:'', choices:worlds.choices.map((entry, index) => {
    const receipt = entry.inspected.ok ? [...entry.inspected.receipt.known, ...entry.inspected.receipt.assumed] :
      Object.entries(entry.answers).map(([key, direction]) => ({key, direction}));
    const refs = [...(planRefs.get(entry.inspected.fingerprint) || [])];
    const plan = refs.length === 1 ? `Possible plan ${refs[0]}` : refs.length ? `Possible plans ${refs.join(', ')}` : 'Delivery-only outcome';
    return {key:entry.assignmentKey, answers:entry.answers, inspected:entry.inspected,
      reference:`${plan} · Exact outcome ${index + 1}`,
      label:receipt.length ? receipt.map(entry => answerLabel(entry.key, entry.direction)).join(' · ') : 'Current answered world'};
  })};
}

function receiptReason(entry){
  if(entry.reason?.kind === 'moot') return `Not needed because ${entry.reason.host || entry.reason.hostKey || 'an earlier decision'} made it unnecessary.`;
  if(entry.reason?.kind === 'dormant'){
    const waiting = (entry.reason.waitingFor || []).map(answerName);
    return waiting.length ? `Not open in this world. It waits for ${waiting.join(', ')}.` : 'Not open in this world.';
  }
  return 'Not open in this world.';
}

function projectionLedger(title, entries, empty, renderEntry){
  const section = node('section', 'projection-ledger');
  section.appendChild(node('h4', '', title));
  if(!entries.length){ section.appendChild(node('p', 'projection-ledger-empty', empty)); return section; }
  const list = node('ul', 'projection-ledger-list');
  for(const entry of entries) list.appendChild(renderEntry(entry));
  section.appendChild(list);
  return section;
}

function renderProjectionPanel(){
  const host = $('roadmap-projection');
  if($('workspace').dataset.surface !== 'delivery'){ host.hidden = true; host.replaceChildren(); return; }
  /* the panel is rebuilt wholesale: remember which control the reader was on (by identity) and put focus back on its
     replacement without moving the page */
  const held = host.contains(document.activeElement) ? document.activeElement : null;
  const heldKey = !held ? null : held.matches?.('input[type="radio"]') ? 'radio:' + held.value
    : held.matches?.('.projection-assumption input') ? 'assume:' + held.value
    : held.id === 'createroadmap' ? 'create' : null;
  const y0 = scrollY;
  host.hidden = false; host.replaceChildren();
  const head = node('header', 'projection-head');
  head.appendChild(node('p', 'projection-kicker', 'Delivery projection'));
  const title = node('h2', '', 'Choose one exact outcome'); title.id = 'roadmap-projection-title'; title.tabIndex = -1; head.appendChild(title);
  head.appendChild(node('p', 'projection-intro', 'Possible plans group work of the same shape. A Roadmap needs one exact set of answers.'));
  host.appendChild(head);
  const body = node('div', 'projection-body');
  const choicesHost = node('fieldset', 'projection-choices'); choicesHost.appendChild(node('legend', '', 'Exact outcomes'));
  const {choices, problem} = projectionChoices();
  if(!choices.length) choicesHost.appendChild(node('p', 'projection-empty', problem || 'This conditional plan has no exact outcome.'));
  for(const choice of choices){
    const label = node('label', 'projection-choice'); label.dataset.available = String(choice.inspected.ok);
    const radio = node('input', ''); radio.type = 'radio'; radio.name = 'roadmap-projection-world'; radio.value = choice.key;
    radio.checked = choice.key === selectedProjectionKey && choice.inspected.fingerprint === selectedProjectionFingerprint;
    radio.disabled = !choice.inspected.ok; label.appendChild(radio);
    const copy = node('span', 'projection-choice-copy');
    copy.appendChild(node('span', 'projection-choice-reference', choice.reference));
    copy.appendChild(node('span', 'projection-choice-line', choice.label));
    copy.appendChild(node('span', 'projection-choice-state', choice.inspected.ok ? 'Ready to confirm' : `Unavailable: ${choice.inspected.reason}`));
    label.appendChild(copy); choicesHost.appendChild(label);
  }
  choicesHost.appendChild(node('p', 'projection-scope', 'Select one ready outcome. Only decisions that affect delivery show here. Other questions stay in the conditional plan.'));
  body.appendChild(choicesHost);
  const selected = choices.find(choice => choice.key === selectedProjectionKey && choice.inspected.ok && choice.inspected.fingerprint === selectedProjectionFingerprint);
  if(!selected){
    body.classList.add('is-unselected');
    if(projectionPanelMessage) head.appendChild(node('p', 'projection-message', projectionPanelMessage));
  }
  if(selected){
    const receipt = selected.inspected.receipt, confirmation = node('section', 'projection-confirmation');
    confirmation.setAttribute('aria-live', 'polite'); confirmation.appendChild(node('h3', '', 'Confirm this delivery basis'));
    confirmation.appendChild(projectionLedger('Recorded answers', receipt.known, 'No open decision has a recorded answer in the conditional plan.', entry => {
      const item = node('li', ''); item.append(node('strong', '', answerLabel(entry.key, entry.direction)), node('span', '', `Answered ${entry.date}`)); return item;
    }));
    confirmation.appendChild(projectionLedger('Assumed for this delivery projection', receipt.assumed, 'This outcome needs no assumption.', entry => {
      const item = node('li', ''), label = node('label', 'projection-assumption'), check = node('input', '');
      check.type = 'checkbox'; check.value = entry.key; check.checked = acceptedProjectionAssumptions.has(entry.key);
      const wording = node('span', ''); wording.append(node('strong', '', answerLabel(entry.key, entry.direction)), node('span', '', `Treat as true on ${entry.date} for this projection`));
      label.append(check, wording); item.appendChild(label); return item;
    }));
    confirmation.appendChild(projectionLedger('Not part', receipt.omitted, 'Every relevant decision is open in this outcome.', entry => {
      const item = node('li', ''); item.append(node('strong', '', entry.name), node('span', '', receiptReason(entry))); return item;
    }));
    const foot = node('div', 'projection-foot'); foot.appendChild(node('p', 'projection-separation', 'This creates a new Roadmap. It does not change the conditional plan.'));
    if(projectionPanelMessage){ const message = node('p', 'projection-message', projectionPanelMessage); message.setAttribute('role', 'status'); foot.appendChild(message); }
    const create = node('button', 'btn primary projection-create', 'Create Roadmap with this basis'); create.type = 'button'; create.id = 'createroadmap'; create.dataset.createRoadmap = ''; create.dataset.handoffContract = 'paths-to-roadmap-projection';
    create.disabled = !receipt.assumed.every(entry => acceptedProjectionAssumptions.has(entry.key)); foot.appendChild(create); confirmation.appendChild(foot); body.appendChild(confirmation);
  }
  host.appendChild(body);
  if(heldKey){
    const again = heldKey === 'create' ? $('createroadmap')
      : [...host.querySelectorAll(heldKey.startsWith('radio:') ? 'input[type="radio"]' : '.projection-assumption input')].find(i => i.value === heldKey.slice(heldKey.indexOf(':') + 1));
    if(again && !again.disabled) again.focus({preventScroll:true});
  }
  if(Math.abs(scrollY - y0) > 1) scrollTo(scrollX, y0);
}

function isRoadmapStyle(style = model?.style){
  return style === 'brief' || style === 'question' || style === 'conditions' || style === 'agenda' ||
    style === 'overview' || style === 'dependencies';
}

function canonicalRoadmapStyle(style = model?.style){
  if(style === 'overview') return 'brief';
  if(style === 'dependencies') return 'question';
  return style;
}

function setStyleInSource(style){
  if(canonicalRoadmapStyle() === style) return;
  const ops = setStyle(editor.getText(), style);
  if(ops?.length) editor.apply(ops, applyOps);
  refreshNow();
}

function syncViewControls(){
  const style = canonicalRoadmapStyle();
  document.querySelectorAll('[data-paths-view]').forEach(button => {
    const active = button.dataset.pathsView === style;
    button.setAttribute('aria-pressed', String(active));
    button.classList.toggle('primary', active);
  });
  const hasReceipt = style === 'agenda' && !!selectedOverviewDecision;
  ['agenda-receipt-svg', 'agenda-receipt-png'].forEach(id => {
    const scoped = $(id);
    if(scoped) scoped.hidden = !hasReceipt;
  });
  const decision = overviewImpact?.decision;
  const hasCloseOut = !!decision && !!closeOutFor(decision);   // an authored close-out only: nothing to export otherwise
  ['closeout-receipt-svg', 'closeout-receipt-png'].forEach(id => {
    const scoped = $(id);
    if(scoped) scoped.hidden = !hasCloseOut;
  });
}

function overviewSurfaceMetrics(){
  const host = $('overview-live');
  const surface = host.clientWidth ? host : preview;
  const width = surface.clientWidth || 0;
  const narrow = narrowWidth(surface) !== undefined;
  /* The decision margin is a 350px rail (and a 16px gap) beside the Brief, open on landing. The live Brief is laid out for the width
     that is left (render-overview.js briefFit); it stays readable down to briefMinWidth, which grows with the number of periods.
     Narrower than that the margin sits above the artefact, so nothing is ever drawn under it. */
  const needs = briefMinWidth(overview?.periods?.length || 0);
  const receiptLayout = narrow ? 'sheet' : width - 366 >= needs ? 'rail' : width >= 900 ? 'inline' : 'overlay';
  return {width, narrow, receiptLayout,
    previewWidth:receiptLayout === 'rail' ? width - 366 : width,
    focusLayout:width >= 760 ? 'split' : 'stacked'};
}

function receiptMetricsForStyle(metrics = overviewSurfaceMetrics()){
  const style = canonicalRoadmapStyle();
  if(style !== 'question' && style !== 'conditions' && style !== 'agenda') return metrics;
  /* The comparison and condition maps need their full canvas. Reserve a rail
     only where there is genuinely room; otherwise place a compact docket
     above the artefact. A phone selection becomes the same accessible sheet
     as Brief, so it never starts below an off-screen diagram. */
  const sheet = metrics.narrow || matchMedia('(pointer: coarse)').matches;
  if(style === 'agenda'){
    const receiptLayout = sheet ? 'sheet' : metrics.width >= 1240 ? 'rail' : 'inline';
    return {...metrics, receiptLayout,
      previewWidth:receiptLayout === 'rail' ? Math.max(720, metrics.width - 366) : metrics.width};
  }
  const receiptLayout = sheet ? 'sheet' : metrics.width >= 1240 ? 'rail' : 'inline';
  return {...metrics, receiptLayout,
    previewWidth:receiptLayout === 'rail' ? Math.max(720, metrics.width - 366) : metrics.width};
}

function overviewReceiptUsesSheet(metrics = overviewSurfaceMetrics()){
  return isRoadmapStyle() &&
    (metrics.narrow || matchMedia('(pointer: coarse)').matches);
}

/* aria-modal alone does not remove the roadmap/editor from a screen reader's
   virtual cursor. Isolate every sibling on the sheet's ancestry path, while
   preserving any state the page already owned so closing is lossless. */
function isolateOverviewSheet(host, active){
  if(active){
    if(overviewSheetBackground.size) return;
    let branch = host;
    while(branch?.parentElement){
      const parent = branch.parentElement;
      for(const sibling of parent.children){
        if(sibling === branch || !(sibling instanceof HTMLElement)) continue;
        overviewSheetBackground.set(sibling, {
          inert:sibling.inert,
          hadAriaHidden:sibling.hasAttribute('aria-hidden'),
          ariaHidden:sibling.getAttribute('aria-hidden'),
        });
        sibling.inert = true;
        sibling.setAttribute('aria-hidden', 'true');
      }
      branch = parent;
      if(parent === document.body) break;
    }
    return;
  }
  for(const [element, state] of overviewSheetBackground){
    element.inert = state.inert;
    if(state.hadAriaHidden) element.setAttribute('aria-hidden', state.ariaHidden);
    else element.removeAttribute('aria-hidden');
  }
  overviewSheetBackground.clear();
}

function setOverviewSheetState(host, active){
  document.body.classList.toggle('overview-sheet-open', active);
  if(active){
    host.dataset.sheet = 'true';
    host.setAttribute('role', 'dialog');
    host.setAttribute('aria-modal', 'true');
  } else {
    delete host.dataset.sheet;
    host.removeAttribute('role');
    host.removeAttribute('aria-modal');
  }
  isolateOverviewSheet(host, active);
}

function colorsFor(current){
  return chartColors(current || {}, {colors:themeColors(), dark:isDark()});
}

function context(current, extra = {}){
  return {type:current?.type, colors:colorsFor(current), measure, dark:isDark(), today:projection?.today || todayString,
    projection, ...extra};
}

function renderWarnings(){
  const warnings = projection ? [...projection.warnings] : [];
  for(const decision of projection?.decisions || []){
    const closeOut = projectLearningCloseOut(decision, projection?.today || todayString);
    if(closeOut?.warnings?.length) warnings.push(...closeOut.warnings);
  }
  if(urlStateOversized) warnings.push(oversizedUrlWarning());
  renderWarningList($('warns'), warnings.map(warning => warning.message || String(warning)));
}

function node(tag, className, text){
  const element = document.createElement(tag);
  if(className) element.className = className;
  if(text !== undefined) element.textContent = text;
  return element;
}

function editableValue(view, field){
  const row = node('div', 'inspector-field ' + (field.className || ''));
  row.appendChild(node('span', 'inspector-label', field.label));
  const button = node('button', 'inspector-value', field.raw || field.fallback);
  button.type = 'button';
  button.dataset.edit = field.kind;
  button.dataset.line = String(view.srcLine);
  button.dataset.raw = field.raw;
  button.setAttribute('aria-label', 'Edit ' + field.label.toLowerCase());
  if(!field.raw) button.classList.add('empty');
  row.appendChild(button);
  return row;
}

function clearInspector(){
  const host = $('decision-inspector');
  host.hidden = true;
  host.replaceChildren();
}

function appendImpactList(host, entries, empty){
  if(!entries.length){
    host.appendChild(node('p', 'impact-empty', empty));
    return;
  }
  const list = node('ul', 'impact-list');
  for(const entry of entries){
    const item = node('li', '');
    item.appendChild(node('span', 'impact-copy', entry.sentence));
    list.appendChild(item);
  }
  host.appendChild(list);
}

function appendImpactSection(host, label, entries, empty = ''){
  if(!entries.length && !empty) return;
  const section = node('section', 'impact-section');
  section.appendChild(node('h3', '', label));
  appendImpactList(section, entries, empty);
  host.appendChild(section);
}

function appendAgendaOutcome(host, direction, outcome){
  const entries = [
    ...(outcome?.work || []).map(entry => ({sentence:`${entry.title}: ${entry.effect}`})),
    ...(outcome?.decisions || []).map(entry => ({sentence:`${entry.question}: ${entry.effect}`})),
  ];
  appendImpactSection(host, `If ${direction}, the plan changes`, entries,
    `No plan or later changes if ${direction}.`);
}

const closeOutLabel = value => String(value || 'Not stated').replace(/-/g, ' ')
  .replace(/^./, first => first.toUpperCase());

function closeOutFor(decision){
  return decision ? projectLearningCloseOut(decision, projection?.today || todayString) : null;
}

function closeOutEligible(decision){
  return !!decision && (!!decision.answer?.direction || !!decision.reading);
}

function closeOutStatusGrid(receipt){
  const grid = node('dl', 'closeout-status-grid');
  const facts = receipt ? [
    ['Record', closeOutLabel(receipt.record)],
    ['Carry-forward', closeOutLabel(receipt.carryForward)],
    ['Currency', closeOutLabel(receipt.currency)],
  ] : [
    ['Record', 'Not documented'], ['Carry-forward', 'Not stated'], ['Currency', 'Not applicable'],
  ];
  for(const [term, description] of facts){
    const item = node('div', 'closeout-status');
    item.dataset.fact = term.toLowerCase();
    item.append(node('dt', '', term), node('dd', '', description));
    grid.appendChild(item);
  }
  return grid;
}

function closeOutCurrencyCopy(receipt){
  if(!receipt) return 'No carry-forward statement is documented yet.';
  if(receipt.currency === 'review-due') return 'The earlier receipt stays on record. Review it before you cite it as current.';
  if(receipt.currency === 'challenged') return 'A later inside-scope observation challenges this statement. The earlier receipt stays visible.';
  if(receipt.currency === 'retired') return 'This statement is history. Do not cite it as current.';
  return 'The statement is current within its scope and until its review date.';
}

function appendCloseOutSummary(host, decision){
  if(!closeOutEligible(decision)) return;
  const receipt = closeOutFor(decision);
  const section = node('section', 'receipt-closeout');
  const head = node('div', 'receipt-closeout-head');
  head.appendChild(node('h3', '', 'Learning close-out'));
  head.appendChild(node('span', 'closeout-currency', receipt ? closeOutLabel(receipt.currency) : 'Not documented'));
  section.appendChild(head);
  section.appendChild(closeOutStatusGrid(receipt));
  section.appendChild(node('p', 'closeout-guidance', closeOutCurrencyCopy(receipt)));
  section.appendChild(node('p', 'receipt-basis', receipt?.qualifier ||
    'Document what the author says can carry forward. This does not certify the evidence quality or the cause.'));
  const open = node('button', 'btn receipt-closeout-open', receipt ? 'Open learning close-out' : 'Document learning close-out');
  open.type = 'button';
  open.dataset.openCloseout = '';
  open.setAttribute('aria-label', `${open.textContent} for ${decision.question || decision.name}`);
  section.appendChild(open);
  host.appendChild(section);
}

function closeOutEditable(decision, field, labelText, fallback){
  const property = {
    'basis-kind':'basisKind', 'carry-forward':'carryForward', 'decision-use':'decisionUse', claim:'claim',
    scope:'scope', 'review-by':'reviewBy', 'reconsider-if':'reconsiderIf', 'next-check':'nextCheck',
  }[field];
  return editableValue({srcLine:decision.srcLine}, {
    kind:`closeout-${field}`, label:labelText, raw:decision.closeOut?.[property] || '', fallback,
    className:'closeout-edit-field',
  });
}

function appendCloseOutHistory(host, receipt){
  const events = receipt?.events || [
    ...(receipt?.reviews || []).map(event => ({kind:'review', ...event})),
    ...(receipt?.retirements || []).map(event => ({kind:'retirement', ...event})),
  ].sort((left, right) => (left.srcLine ?? 0) - (right.srcLine ?? 0));
  if(!events.length) return;
  const section = node('section', 'closeout-history');
  section.appendChild(node('h3', '', 'Append-only history'));
  const list = node('ol', 'closeout-history-list');
  for(const [index, event] of events.entries()){
    const item = node('li', '');
    if(event.kind === 'review'){
      item.appendChild(node('strong', '', `Event ${index + 1} · Review · ${closeOutLabel(event.relation)} · ${closeOutLabel(event.effect)}`));
      item.appendChild(node('span', '', event.newObservation || 'Observation incomplete'));
      item.appendChild(node('small', '', `Prior claim: ${event.priorClaim || 'Not written'} · Prior scope: ${event.priorScope || 'Not written'}`));
      if(event.newScope) item.appendChild(node('small', '', `New scope: ${event.newScope}`));
      if(event.reviewedOn) item.appendChild(node('time', '', event.reviewedOn));
    } else {
      item.appendChild(node('strong', '', `Event ${index + 1} · Retirement · ${closeOutLabel(event.effect)}`));
      item.appendChild(node('span', '', event.reason || 'Reason incomplete'));
      if(event.retiredOn) item.appendChild(node('time', '', event.retiredOn));
    }
    list.appendChild(item);
  }
  section.appendChild(list);
  host.appendChild(section);
}

function renderLearningCloseOutDetail(host, {sheet = false} = {}){
  const decision = overviewImpact?.decision;
  if(!closeOutEligible(decision)) return false;
  const receipt = closeOutFor(decision);
  host.replaceChildren();
  host.dataset.closeoutDetail = 'true';
  const head = node('div', 'focus-head closeout-head');
  const identity = node('div', 'focus-identity');
  identity.appendChild(node('p', 'inspector-kicker', 'Learning close-out · one decision'));
  const title = node('h2', '', decision.question || decision.name);
  title.id = sheet ? 'overview-receipt-title' : 'focus-lens-title';
  title.tabIndex = -1;
  identity.appendChild(title);
  identity.appendChild(node('p', 'focus-state', decision.answer?.direction
    ? `Answered ${decision.answer.date || 'without a recorded date'}`
    : 'A reading is recorded. No answer is recorded.'));
  head.appendChild(identity);
  const back = node('button', 'btn focus-return', 'Return to decision receipt');
  back.type = 'button';
  back.dataset.returnCloseout = '';
  head.appendChild(back);
  host.appendChild(head);

  host.appendChild(closeOutStatusGrid(receipt));
  host.appendChild(node('p', 'closeout-guidance', closeOutCurrencyCopy(receipt)));
  const boundary = node('p', 'closeout-boundary', receipt?.qualifier ||
    'The author states these contents. They do not certify the evidence, the cause or the research quality.');
  boundary.appendChild(document.createTextNode(' The close-out does not change the answer, the conditional plan or a Roadmap projection.'));
  host.appendChild(boundary);

  const truth = node('section', 'closeout-truth');
  truth.appendChild(node('h3', '', 'Learning contract and current truth'));
  const truthGrid = node('dl', 'closeout-truth-grid');
  const facts = [
    ['Question', decision.question || decision.name],
    ['Learn', decision.learn || 'No learning move written'],
    ['Enough', decision.enough || 'No evidence standard written'],
    ['Answer', decision.answer?.direction ? `${decision.answer.direction}${decision.answer.date ? ` · ${decision.answer.date}` : ''}` : 'No answer recorded'],
    ['Latest reading', decision.reading || 'No reading recorded'],
  ];
  for(const [term, description] of facts){
    const item = node('div', ''); item.append(node('dt', '', term), node('dd', '', description)); truthGrid.appendChild(item);
  }
  truth.appendChild(truthGrid);
  host.appendChild(truth);

  const stated = node('section', 'closeout-authoring');
  stated.appendChild(node('h3', '', 'Stated'));
  const statedFields = node('div', 'closeout-edit-grid');
  statedFields.append(
    closeOutEditable(decision, 'basis-kind', 'Basis kind', 'Choose observation / experiment / judgement / calculation / synthesis'),
    closeOutEditable(decision, 'claim', 'Claim', 'The finding, with its limits'),
    closeOutEditable(decision, 'decision-use', 'Decision use', 'How this informs a later decision'),
  );
  stated.appendChild(statedFields);
  host.appendChild(stated);

  const travel = node('section', 'closeout-authoring');
  travel.appendChild(node('h3', '', 'Carry-forward'));
  const travelFields = node('div', 'closeout-edit-grid');
  travelFields.append(
    closeOutEditable(decision, 'carry-forward', 'Carry-forward', 'Choose operating-claim / scoped-finding / no-carry-forward'),
    closeOutEditable(decision, 'scope', 'Scope', 'Population, context and time boundary'),
    closeOutEditable(decision, 'review-by', 'Review by', 'YYYY-MM-DD'),
  );
  travel.appendChild(travelFields);
  host.appendChild(travel);

  const reconsider = node('section', 'closeout-authoring');
  reconsider.appendChild(node('h3', '', 'Reconsider'));
  const reconsiderFields = node('div', 'closeout-edit-grid');
  reconsiderFields.append(
    closeOutEditable(decision, 'reconsider-if', 'Trigger', 'What weakens this statement'),
    closeOutEditable(decision, 'next-check', 'Next check', 'The check to make before wider use'),
  );
  reconsider.appendChild(reconsiderFields);
  host.appendChild(reconsider);
  appendCloseOutHistory(host, receipt);
  host.appendChild(node('p', 'closeout-source-note',
    'Reviews and retirements are append-only source events, in source order. Add a new event in the editor. Do not overwrite an earlier event.'));
  requestAnimationFrame(() => title.focus({preventScroll:false}));
  return true;
}

function nextDecisionAction(decision){
  if(canonicalRoadmapStyle() === 'agenda') return learningAgendaNextAction(decision);
  if(decision.repairEvidence?.length)
    return 'Complete the missing or invalid decision fields before you plan the evidence move.';
  if(decision.availability === 'moot') return 'No learning move is due. This question no longer applies.';
  if(decision.availability === 'dormant')
    return `Wait until ${decision.when?.source || 'the opening condition'} opens this question.`;
  if(decision.effectiveAnswer) return 'No learning move is due. This answer is current.';
  return `Get ${decision.signal} from ${decision.owner} by ${decision.answerBy}.`;
}

function renderOverviewReceipt(){
  const host = $('overview-receipt');
  const metrics = receiptMetricsForStyle();
  const sheet = overviewReceiptUsesSheet(metrics);
  const overlay = metrics.receiptLayout === 'overlay';
  const style = canonicalRoadmapStyle();
  const receiptEligible = style === 'brief' || style === 'question' || style === 'conditions' ||
    style === 'agenda';
  const closeoutDetail = overviewMode === 'closeout' && closeOutEligible(overviewImpact?.decision);
  if(!sheet){
    overviewReceiptSheetOpen = false;
  }
  if(!receiptEligible || !isRoadmapStyle() || !overviewImpact || overviewMode === 'focus' ||
      (sheet && !overviewReceiptSheetOpen) || (overlay && !overviewReceiptOverlayOpen) ||
      (style === 'brief' && metrics.receiptLayout === 'inline' && !(selectedKey && selectedKey === selectedOverviewDecision?.key))){   // no rail beside the Brief: the margin appears on a click
    if(!isRoadmapStyle() || !overviewImpact){
      overviewReceiptSheetOpen = false;
      overviewReceiptReturnKey = null;
    }
    host.hidden = true;
    host.replaceChildren();
    setOverviewSheetState(host, false);
    return;
  }
  const impact = overviewImpact;
  const decision = impact.decision;
  const narrative = impact.narrative;
  const agendaEntry = style === 'agenda'
    ? overview?.entries?.find(entry => entry.key === decision.key) || null : null;
  host.hidden = false;
  host.replaceChildren();
  host.dataset.decisionKey = impact.key;
  host.dataset.layout = metrics.receiptLayout;
  setOverviewSheetState(host, sheet);
  if(closeoutDetail){
    renderLearningCloseOutDetail(host, {sheet});
    return;
  }
  delete host.dataset.closeoutDetail;

  const head = node('div', 'receipt-head');
  const identity = node('div', 'receipt-identity');
  identity.appendChild(node('p', 'inspector-kicker', 'Decision margin'));
  const title = node('h2', '', decision.question || decision.name);
  title.id = 'overview-receipt-title';
  title.tabIndex = -1;
  identity.appendChild(title);
  identity.appendChild(node('p', 'receipt-state',
    (agendaEntry?.currentState || impact.currentState).sentence));
  head.appendChild(identity);
  if(!sheet && !overlay){
    const toQ = node('button', 'btn receipt-back', 'Back to question');
    toQ.type = 'button'; toQ.dataset.backToQuestion = '';
    head.appendChild(toQ);
  }
  if(sheet || overlay){
    const close = node('button', 'receipt-close', 'Close');
    close.type = 'button';
    close.dataset.receiptClose = '';
    close.setAttribute('aria-label', `Close decision receipt for ${decision.question || decision.name}`);
    head.appendChild(close);
  }
  host.appendChild(head);

  const ledger = node('dl', 'receipt-ledger');
  const facts = [
    ['Signal', decision.signal || 'Needs repair'],
    ['Latest reading', decision.reading || 'No reading recorded'],
    ['Owner', decision.owner || 'Needs repair'],
    ['Answer by', decision.answerBy || 'Needs repair'],
  ];
  if(decision.when?.source) facts.push(['Opens when', decision.when.source]);
  for(const [label, value] of facts){
    const row = node('div', 'receipt-fact');
    row.appendChild(node('dt', '', label));
    row.appendChild(node('dd', '', value));
    ledger.appendChild(row);
  }
  host.appendChild(ledger);
  const provenance = node('div', 'receipt-provenance');
  provenance.appendChild(node('span', '', `Plan source · decision ${decision.key} · line ${decision.srcLine + 1}`));
  const editSource = node('button', 'receipt-edit-source', 'Edit in source');
  editSource.type = 'button';
  editSource.dataset.editDecisionSource = '';
  editSource.setAttribute('aria-label', `Edit ${decision.question || decision.name} in plan source`);
  provenance.appendChild(editSource);
  host.appendChild(provenance);

  const nextAction = nextDecisionAction(agendaEntry || decision);
  if(agendaEntry){
    const contract = node('section', 'receipt-contract');
    contract.appendChild(node('h3', '', 'Learning contract'));
    const contractFields = node('div', 'receipt-contract-fields');
    const contractView = {srcLine:decision.srcLine};
    contractFields.appendChild(editableValue(contractView, {
      kind:'learn', label:'Learning move', raw:decision.learn || '',
      fallback:'Add the learning move', className:'learning-contract-field',
    }));
    contractFields.appendChild(editableValue(contractView, {
      kind:'enough', label:'Enough to decide', raw:decision.enough || '',
      fallback:'Add the evidence standard', className:'learning-contract-field',
    }));
    contract.appendChild(contractFields);
    host.appendChild(contract);
  }
  if(!agendaEntry || nextAction !== agendaEntry.learningMove){
    const next = node('section', 'receipt-next');
    next.appendChild(node('h3', '', agendaEntry ? 'Current next action' : 'Next action'));
    next.appendChild(node('p', '', nextAction));
    host.appendChild(next);
  }

  appendImpactSection(host, 'Continues while unresolved', narrative.continues,
    'No work continues unchanged under this answer.');
  if(agendaEntry){
    appendAgendaOutcome(host, 'yes', agendaEntry.outcomes?.yes);
    appendAgendaOutcome(host, 'no', agendaEntry.outcomes?.no);
    host.appendChild(node('p', 'receipt-basis',
      'The changes follow from the current conditions on the evaluation date. They are not a delivery commitment.'));
  } else appendImpactSection(host, 'Changes directly with this answer', narrative.direct,
    'No work changes directly.');
  appendImpactSection(host, 'Also needs …', narrative.alsoNeeds);
  appendImpactSection(host, 'Either can unlock', narrative.eitherCanUnlock);
  appendImpactSection(host, 'Can open / becomes irrelevant',
    [...narrative.mayOpen, ...narrative.makesIrrelevant]);
  appendImpactSection(host, 'Completed history', narrative.completedHistory);
  appendImpactSection(host, 'Repair evidence', narrative.repairEvidence);
  appendCloseOutSummary(host, decision);

  let open = null;
  if(!sheet){
    open = node('button', 'btn receipt-focus', 'Open focus');
    open.type = 'button';
    open.dataset.openFocus = '';
    open.setAttribute('aria-label', `Open focus for ${decision.question || decision.name}`);
    host.appendChild(open);
  }
  if(focusOverviewReceiptAfterRender){
    focusOverviewReceiptAfterRender = false;
    title.focus({preventScroll:style !== 'agenda'});
  }
  if(focusOverviewReturnAfterRender){
    focusOverviewReturnAfterRender = false;
    open?.focus({preventScroll:true});
  }
  if(focusCloseOutReturnAfterRender){
    focusCloseOutReturnAfterRender = false;
    host.querySelector('[data-open-closeout]')?.focus({preventScroll:true});
  }
}

function focusBranch(direction, branch){
  const column = node('section', 'focus-branch');
  column.dataset.direction = direction;
  column.appendChild(node('h3', '', `If answered ${direction}`));
  const note = node('p', 'focus-branch-note', 'This is not today’s plan.');
  column.appendChild(note);

  const work = node('div', 'focus-kind');
  work.appendChild(node('h4', '', 'Work'));
  if(!branch.work.length) work.appendChild(node('p', 'impact-empty', 'No conditional work changes.'));
  else {
    const list = node('ul', 'impact-list focus-work');
    for(const entry of branch.work){
      const item = node('li', '');
      item.appendChild(node('span', 'impact-copy', entry.title));
      item.appendChild(node('span', 'impact-meta',
        `${entry.relation} · requires ${entry.requirement} · ${entry.sentence}`));
      list.appendChild(item);
    }
    work.appendChild(list);
  }
  column.appendChild(work);

  const decisions = node('div', 'focus-kind');
  decisions.appendChild(node('h4', '', 'Conditional decisions'));
  if(!branch.decisions.length) decisions.appendChild(node('p', 'impact-empty', 'No decision opens or closes.'));
  else {
    const list = node('ul', 'impact-list focus-decisions');
    for(const entry of branch.decisions){
      const item = node('li', '');
      item.appendChild(node('span', 'impact-copy', entry.question));
      item.appendChild(node('span', 'impact-meta', `${entry.relation} · ${entry.sentence}`));
      list.appendChild(item);
    }
    decisions.appendChild(list);
  }
  column.appendChild(decisions);
  return column;
}

function renderFocusLens(){
  const host = $('focus-lens');
  if(!isRoadmapStyle() || overviewMode !== 'focus' || !overviewImpact){
    host.hidden = true;
    host.replaceChildren();
    return;
  }
  delete host.dataset.closeoutDetail;
  const impact = overviewImpact;
  const narrative = impact.narrative;
  host.hidden = false;
  host.replaceChildren();

  const head = node('div', 'focus-head');
  const identity = node('div', 'focus-identity');
  identity.appendChild(node('p', 'inspector-kicker', 'Decision focus'));
  const title = node('h2', '', impact.decision.question || impact.decision.name);
  title.id = 'focus-lens-title';
  title.tabIndex = -1;
  identity.appendChild(title);
  identity.appendChild(node('p', 'focus-state', impact.currentState.sentence));
  head.appendChild(identity);
  const returnLabels = {question:'Return to question lens', conditions:'Return to conditions',
    agenda:'Return to learning agenda', brief:'Return to brief'};
  const back = node('button', 'btn focus-return',
    returnLabels[canonicalRoadmapStyle()] || 'Return to brief');
  back.type = 'button';
  back.dataset.returnOverview = '';
  head.appendChild(back);
  host.appendChild(head);

  const relations = node('div', 'focus-relations');
  appendImpactSection(relations, 'Also needs …', narrative.alsoNeeds);
  appendImpactSection(relations, 'Either can unlock', narrative.eitherCanUnlock);
  appendImpactSection(relations, 'Can open / becomes irrelevant',
    [...narrative.mayOpen, ...narrative.makesIrrelevant]);
  if(relations.childElementCount) host.appendChild(relations);

  const branches = node('div', 'focus-branches');
  branches.appendChild(focusBranch('yes', narrative.branches.yes));
  branches.appendChild(focusBranch('no', narrative.branches.no));
  host.appendChild(branches);

  const history = node('div', 'focus-evidence');
  appendImpactSection(history, 'Completed history', narrative.completedHistory);
  appendImpactSection(history, 'Repair evidence', narrative.repairEvidence);
  if(history.childElementCount) host.appendChild(history);
  if(focusFocusLensAfterRender){
    focusFocusLensAfterRender = false;
    title.focus({preventScroll:true});
  }
}

function renderOverviewSurface(overviewView, metrics = overviewSurfaceMetrics()){
  const live = $('overview-live');
  const focusActive = overviewView && overviewMode === 'focus' && !metrics.narrow && overviewImpact;
  const closeoutActive = overviewView && overviewMode === 'closeout' && !overviewReceiptUsesSheet(metrics) &&
    closeOutEligible(overviewImpact?.decision);
  if(overviewMode === 'focus' && !focusActive) overviewMode = 'overview';
  live.dataset.view = overviewView ? 'overview' : 'other';
  live.dataset.mode = closeoutActive ? 'closeout' : focusActive ? 'focus' : 'overview';
  live.dataset.receiptLayout = overviewView ? metrics.receiptLayout : 'none';
  live.dataset.focusLayout = metrics.focusLayout;
  live.dataset.style = overviewView ? canonicalRoadmapStyle() : 'other';
  preview.hidden = !!(focusActive || closeoutActive);
  renderOverviewReceipt();
  renderFocusLens();
}

function renderInspector(){
  const host = $('decision-inspector');
  const resolved = resolveSelectedDecision(projection, selectedDecision);
  if(!resolved){
    selectedDecision = null;
    host.hidden = true;
    host.replaceChildren();
    return;
  }
  selectedDecision = {key:resolved.key, srcLine:resolved.srcLine};
  const selectedQuestion = topology?.questions?.find(question => question.key === resolved.key);
  const surface = decisionEditSurface(selectedQuestion);
  if(!surface){
    selectedDecision = null;
    host.hidden = true;
    host.replaceChildren();
    return;
  }
  const {view, fields} = surface;
  const editField = kind => fields.find(field => field.kind === kind);
  host.hidden = false;
  host.replaceChildren();

  const head = node('div', 'inspector-head');
  const identity = node('div', 'inspector-identity');
  identity.appendChild(node('p', 'inspector-kicker', 'Decision margin'));
  const title = node('h2', '', view.name);
  title.id = 'decision-inspector-title';
  title.tabIndex = -1;
  identity.appendChild(title);
  head.appendChild(identity);
  const toQ = node('button', 'btn receipt-back', 'Back to question');
  toQ.type = 'button'; toQ.dataset.backToQuestion = '';
  head.appendChild(toQ);
  const close = node('button', 'inspector-close', 'Close');
  close.type = 'button';
  close.dataset.inspectorClose = '';
  close.setAttribute('aria-label', 'Close decision inspector');
  head.appendChild(close);
  host.appendChild(head);

  host.appendChild(editableValue(view, editField('question')));

  const flags = node('div', 'inspector-flags');
  for(const flag of [view.availability, view.testability]){
    const chip = node('span', 'inspector-flag', flag.label);
    chip.dataset.state = flag.kind;
    flags.appendChild(chip);
  }
  host.appendChild(flags);

  const contract = node('section', 'inspector-contract');
  contract.appendChild(node('h3', '', 'Learning contract'));
  const contractFields = node('div', 'inspector-contract-fields');
  for(const kind of ['learn', 'enough'])
    contractFields.appendChild(editableValue(view, editField(kind)));
  contract.appendChild(contractFields);
  host.appendChild(contract);

  const ledger = node('div', 'inspector-ledger');
  for(const kind of ['signal', 'reading', 'owner', 'answer-by', 'assume', 'when'])
    ledger.appendChild(editableValue(view, editField(kind)));
  host.appendChild(ledger);

  const arms = node('section', 'inspector-arms');
  arms.setAttribute('aria-label', 'Affected work by answer');
  for(const [direction, label] of [['yes', 'If so'], ['no', 'If not']]){
    const arm = node('div', 'inspector-arm');
    arm.appendChild(node('h3', '', label));
    const items = view.arms[direction];
    if(!items.length) arm.appendChild(node('p', 'inspector-arm-empty',
      'No work depends on this answer.'));
    else {
      const list = node('ul', 'inspector-work');
      for(const item of items){
        const entry = node('li', '');
        entry.appendChild(node('span', 'inspector-work-title', item.title));
        entry.appendChild(node('span', 'inspector-work-meta',
          [item.status ? item.status[0].toUpperCase() + item.status.slice(1) : '', item.treatment, item.reason].filter(Boolean).join(' · ')));
        list.appendChild(entry);
      }
      arm.appendChild(list);
    }
    arms.appendChild(arm);
  }
  host.appendChild(arms);

  const provenance = node('div', 'receipt-provenance');
  provenance.appendChild(node('span', '', `Plan source · decision ${resolved.key} · line ${resolved.srcLine + 1}`));
  const editSource = node('button', 'receipt-edit-source', 'Edit in source');
  editSource.type = 'button';
  editSource.dataset.editDecisionSource = '';
  editSource.setAttribute('aria-label', `Edit ${view.name} in plan source`);
  provenance.appendChild(editSource);
  host.appendChild(provenance);

  const answer = node('div', 'inspector-answer');
  answer.appendChild(editableValue(view, editField('answer')));
  const controls = node('div', 'inspector-answer-actions');
  controls.appendChild(node('p', 'inspector-answer-help', view.answerActionsEnabled
    ? 'Choose a direction. Then confirm the date and the receipt.'
    : 'This answer is source history. It is not in use here.'));
  for(const direction of ['yes', 'no']){
    const button = node('button', 'btn', 'Answer ' + direction);
    button.type = 'button';
    button.dataset.answerDirection = direction;
    button.setAttribute('aria-pressed', String(resolved.answer?.direction === direction));
    button.disabled = !view.answerActionsEnabled;
    controls.appendChild(button);
  }
  const clear = node('button', 'btn', view.answerActionsEnabled ? 'Clear answer' : 'Clear held answer');
  clear.type = 'button';
  clear.dataset.clearAnswer = '';
  clear.disabled = !resolved.answers?.length;
  controls.appendChild(clear);
  answer.appendChild(controls);
  if(view.answerNotice) answer.appendChild(node('p', 'inspector-answer-notice', view.answerNotice));
  host.appendChild(answer);
  if(focusInspectorAfterRender){
    focusInspectorAfterRender = false;
    title.focus({preventScroll:true});
  }
}

async function writeHash(){
  if(!shouldPersist()) return;
  const attempt = ++hashAttempt;
  const ok = await writeHashState(modelLinkState());
  if(attempt !== hashAttempt) return;
  const oversized = !ok;
  if(oversized !== urlStateOversized){
    urlStateOversized = oversized;
    renderWarnings();
  }
}

let workbench,openingSurface;
// Resize and font loading can replace a focused question between Tab and
// Enter. Remember its identity, never an element from the outgoing SVG.
function focusedControl(){
  const el = document.activeElement;
  if(preview.contains(el)){
    const {decisionKey, stateGroup} = el.dataset;
    if(el.matches('[data-select-decision]')) return () => selectedOpener(decisionKey);
    if(el.matches('[data-toggle-decision-group]')) return () => groupOpener(stateGroup);
  }
  const receipt = $('overview-receipt');
  if(!receipt.contains(el)) return null;
  const key = receipt.dataset.decisionKey;
  const target = ['#overview-receipt-title', '[data-back-to-question]', '[data-open-focus]',
    '[data-open-closeout]', '[data-receipt-close]'].find(selector => el.matches(selector));
  return target && (() => receipt.dataset.decisionKey === key ? receipt.querySelector(target) : null);
}

function doRefresh(){
  const restoreFocus = pendingFocus || focusedControl();
  const text = editor.getText();
  model = parse(text);
  syncAppearance(model);
  const style = canonicalRoadmapStyle(model.style);
  projection = project(model, todayString);
  const plansView = model.style === 'plans';
  const treeView = model.style === 'tree';
  const briefView = style === 'brief';
  const questionView = style === 'question';
  const conditionsView = style === 'conditions';
  const agendaView = style === 'agenda';
  const roadmapView = briefView || questionView || conditionsView || agendaView;
  topology = treeView ? treeProjection(projection) : null;
  overview = agendaView ? learningAgendaProjection(model, projection)
    : roadmapView ? overviewProjection(projection) : null;
  const retained = treeView ? resolveSelectedDecision(projection, selectedDecision) : null;
  selectedDecision = retained ? {key:retained.key, srcLine:retained.srcLine} : null;
  const retainedOverview = roadmapView
    ? resolveSelectedDecision({decisions:overview.decisions}, selectedOverviewDecision)
    : null;
  const overviewChoice = retainedOverview || overview?.initialSelection || null;
  selectedOverviewDecision = overviewChoice
    ? {key:overviewChoice.key, srcLine:overviewChoice.srcLine} : null;
  overviewImpact = roadmapView && selectedOverviewDecision
    ? decisionImpactProjection(model, projection, selectedOverviewDecision.key) : null;
  if(overviewMode === 'closeout' && !closeOutEligible(overviewImpact?.decision)) overviewMode = 'overview';
  if(!roadmapView) overviewMode = 'overview';
  renderWarnings();
  updateUnread(text, model);
  const readout = verdict(projection);
  const counts = `${projection.decisions.length} ${projection.decisions.length === 1 ? 'question' : 'questions'}, ` +
    `${projection.items.length} ${projection.items.length === 1 ? 'item' : 'items'}`;
  const selectedAgendaEntry = agendaView && overviewImpact
    ? overview?.entries?.find(entry => entry.key === overviewImpact.decision.key) : null;
  const selectedStatus = overviewImpact
    ? ` Selected question: ${overviewImpact.decision.question || overviewImpact.decision.name}. ${(selectedAgendaEntry?.currentState || overviewImpact.currentState).sentence}.`
    : '';
  $('summary').textContent = `${model.title || UNTITLED}. ${counts}${readout?.line ? `. ${readout.line}` : ''}${selectedStatus}`;
  // A shared link can open any figure. Reveal its panel before measuring,
  // otherwise a hidden 0px preview gets the 1160px export layout on phones.
  workbench?.(openingSurface);
  openingSurface=undefined;
  const surfaceMetrics = overviewSurfaceMetrics();
  /* A wide rail is part of the Brief composition. At laptop widths, begin with
     the roadmap fully visible; a decision click is the deliberate reveal. */
  if(briefView && surfaceMetrics.receiptLayout === 'overlay' &&
      overviewReceiptReturnKey == null && !focusOverviewReceiptAfterRender)
    overviewReceiptOverlayOpen = false;
  /* Question lens and Conditions include their own explanation in the artefact.
     Giving them Brief's external receipt would hide the very comparison/matrix
     they exist to show, especially in a constrained desktop stage. */
  const overviewMetrics = receiptMetricsForStyle(surfaceMetrics);
  const live = $('overview-live');
  live.dataset.receiptLayout = roadmapView ? overviewMetrics.receiptLayout : 'none';
  live.dataset.focusLayout = overviewMetrics.focusLayout;

  if(!model.items.length && !model.decisions.length){
    lastSvg = '';
    preview.innerHTML = `<p class="placeholder">${text.trim()
      ? 'No paths yet. Add a decision or an item under a period.'
      : 'Type a plan or load an example.'}</p>`;
  } else {
    const width = roadmapView ? overviewMetrics.previewWidth : preview.clientWidth;
    const narrow = width > 0 && width < 520;
    /* A comparison or conditions audit has a real stacked composition between
       phone and full-stage width. Letting its 1120px export canvas merely pan
       here hides the question or columns a person came to inspect. */
    const stackedLens = (questionView || conditionsView) && width > 0 && width < 720;
    let svg;
    if(plansView){
      svg = narrow
        ? renderPlansNarrow(projection, context(model, {width}))
        : renderPlans(projection, context(model, {width:width || 1160}));
    } else if(treeView){
      const interactive = {interactive:true, selectedKey:selectedDecision?.key || null};
      svg = narrow
        ? renderOutline(topology, context(model, {width, ...interactive}))
        : renderTree(topology, treeLayout(topology, {type:model.type, width:width || 1160, measure}),
          context(model, interactive));
    } else if(questionView){
      const interactive = {interactive:true, selectedKey:selectedOverviewDecision?.key || null,
        impact:overviewImpact, showReceipt:false};
      svg = stackedLens
        ? renderQuestionLensNarrow(overview, context(model, {width, ...interactive}))
        : renderQuestionLens(overview, context(model, {width:width || 1160, ...interactive}));
    } else if(conditionsView){
      const interactive = {interactive:true, selectedKey:selectedOverviewDecision?.key || null,
        impact:overviewImpact, showReceipt:false};
      svg = stackedLens
        ? renderConditionsNarrow(overview, context(model, {width, ...interactive}))
        : renderConditions(overview, context(model, {width:width || 1160, ...interactive}));
    } else if(agendaView){
      const interactive = {interactive:true, selectedKey:selectedOverviewDecision?.key || null,
        impact:overviewImpact, showReceipt:false};
      svg = narrow
        ? renderLearningAgendaNarrow(overview, context(model, {width, ...interactive}))
        : renderLearningAgenda(overview, context(model, {width:width || 1160, ...interactive}));
    } else {
      const interactive = {interactive:true, selectedKey:selectedOverviewDecision?.key || null,
        expandedGroups:expandedOverviewGroups, impact:overviewImpact,
        showReceipt:false,
        fit:overviewMetrics.receiptLayout === 'rail' || (overviewMetrics.receiptLayout === 'inline' && width < 1100)};
      svg = narrow
        ? renderOverviewNarrow(overview, context(model, {width, ...interactive}))
        : renderOverview(overview, context(model, {width:width || 1160, ...interactive}));
    }
    if(svg !== lastSvg){
      /* a view switch cross-fades (the shared ghost); every other repaint swaps in place. No reveal: the spec is empty. */
      paint.reset(); paint(svg, {}, {onSwap: ws.applyZoom, mode: motionOverride}); lastSvg = svg; motionOverride = undefined;
    }
  }

  renderOverviewSurface(roadmapView, overviewMetrics);
  syncViewControls();
  if(treeView) renderInspector();
  else clearInspector();
  renderProjectionPanel();
  const projectionJump = $('paths-projection-jump');
  projectionJump.hidden = !plansView;
  if(plansView){
    const ready = projectionChoices().choices.filter(choice => choice.inspected.ok).length;
    projectionJump.textContent = `Choose exact outcome · ${ready} ready`;
  }
  $('view-method').textContent = roadmapView && overviewMode === 'closeout'
    ? 'The close-out covers one decision. The export of the full plan stays the same.'
    : roadmapView && overviewMode === 'focus'
    ? 'Focus compares the plan under each answer. Each export is the full plan.'
    : questionView
    ? 'The question lens compares the answers. Each export shows the selected decision.'
    : conditionsView
    ? 'Conditions shows the full logic from decision to work. Each export is the full matrix.'
    : agendaView
    ? 'Learning moves run in parallel. Each export is the full agenda. The selected receipt covers one decision.'
    : plansView
    ? 'The phone view groups work by possible plan. Each export is the wide matrix.'
    : treeView
      ? 'The phone view is an outline. Each export is the wide tree.'
      : 'The brief shows the roadmap and the questions together. Each export is the full plan.';

  updateSelectedBar();
  if(restoreFocus){
    pendingFocus = null;
    const ae = document.activeElement;
    if(!ae || ae === document.body || !ae.isConnected) restoreFocus()?.focus({preventScroll:true});   // never from a reader who moved on
  }
  setActionsEnabled(!!lastSvg);
  rememberSource('paths-src', text);
  clearTimeout(hashTimer);
  hashTimer = setTimeout(writeHash, 400);
}
const refresh = rafBatched(doRefresh);
const typed = debounced(refresh, 120);
/* a discrete edit (a commit, a menu pick, a view) paints at once; the debounce is for typing in the source only */
function refreshNow(){ typed.cancel(); refresh(); }
let motionOverride;                 // 'fade' for a view switch
let detailReturn = null;            // {y, style}: where the page was before "Show details" took the reader to the detail
let selectedWords = '', selectedKey = null, selectedShown = false, barFrame = 0;
/* The detail of the selected question (the Tree view's inspector, or the inline receipt) can be off screen. Selecting never moves
   the page; instead a one-line bar pinned over the artefact says what is selected and offers to go to the detail. A rail or a
   phone sheet is on screen by construction. */
function detailElement(){
  const ins = $('decision-inspector'), rec = $('overview-receipt');
  if(!ins.hidden) return ins;
  if(!rec.hidden && rec.dataset.sheet !== 'true' && rec.dataset.layout === 'inline') return rec;
  return null;
}
function detailOutOfSight(el){
  const b = el.getBoundingClientRect();
  return !(b.top >= -10 && b.top <= innerHeight - 160);
}
function updateSelectedBar(){
  const bar = $('selected-bar'), el = selectedKey ? detailElement() : null;
  const show = !!el && detailOutOfSight(el);
  if(show) $('selected-words').textContent = selectedWords;
  if(show === selectedShown) return;
  selectedShown = show; bar.hidden = !show;
  $('selected-live').textContent = show ? `Selected: ${selectedWords}. Its details are out of view. Show details is available.` : '';
}
function scheduleBar(){ if(!barFrame) barFrame = requestAnimationFrame(() => { barFrame = 0; updateSelectedBar(); }); }
addEventListener('scroll', scheduleBar, {passive:true});
addEventListener('resize', scheduleBar);
function backToQuestion(){
  const back = detailReturn; detailReturn = null;
  const opener = selectedOpener(selectedKey);
  if(back && back.style === model?.style) scrollPageTo(back.y);
  else if(opener) scrollPageTo(scrollY + opener.getBoundingClientRect().top - innerHeight * 0.35);
  opener?.focus({preventScroll:true});
}
function showDetails(){
  const el = detailElement();
  if(!el) return;
  if(!detailReturn || detailReturn.style !== model?.style) detailReturn = {y:scrollY, style:model?.style};
  scrollPageTo(scrollY + el.getBoundingClientRect().top - 72);
  el.querySelector('h2')?.focus({preventScroll:true});
}
function returnFromDetail(){
  const back = detailReturn; detailReturn = null;
  if(back && back.style === model?.style) scrollPageTo(back.y);
}
document.addEventListener('click', event => {
  if(event.target.closest?.('#selected-show')) showDetails();
  else if(event.target.closest?.('[data-back-to-question]')) backToQuestion();
});
let pendingFocus = null;            // what to focus once the next render lands (by identity): a selected question, a group toggle, a view button
const paint = mountMotion(preview);

const editor = sourceEditor($('cmhost'), () => import('./editor.js'), typed);

$('paths-projection-jump').addEventListener('click', () => {
  workbench.open('delivery');
  $('roadmap-projection-title')?.focus({preventScroll:true});
});

$('roadmap-projection').addEventListener('change', event => {
  const radio = event.target.closest?.('input[name="roadmap-projection-world"]');
  if(radio){
    const choice = projectionChoices().choices.find(choice => choice.key === radio.value && choice.inspected.ok);
    if(!choice) return;
    selectProjection(choice);
    renderProjectionPanel();
    return;
  }
  const check = event.target.closest?.('.projection-assumption input[type="checkbox"]');
  if(!check) return;
  if(check.checked) acceptedProjectionAssumptions.add(check.value); else acceptedProjectionAssumptions.delete(check.value);
  renderProjectionPanel();
});

$('roadmap-projection').addEventListener('click', async event => {
  const create = event.target.closest?.('[data-create-roadmap]');
  if(!create || create.disabled || !selectedProjectionAnswers) return;
  /* Editor refresh is debounced. Reinspect the exact current source rather
     than trusting the rendered panel, then bind the outgoing basis to it. */
  const source = editor.getText(), latest = parse(source);
  const inspected = inspectRoadmapProjection(latest, todayString, selectedProjectionAnswers);
  if(!inspected.ok || inspected.assignmentKey !== selectedProjectionKey || inspected.fingerprint !== selectedProjectionFingerprint){
    resetProjectionChoice(); projectionPanelMessage = inspected.ok ? 'The conditional plan changed. Choose the exact outcome again.' : inspected.reason;
    renderProjectionPanel(); return;
  }
  if(!inspected.receipt.assumed.every(entry => acceptedProjectionAssumptions.has(entry.key))) return;
  const built = buildRoadmapProjection(latest, todayString, selectedProjectionAnswers,
    inspected.receipt.assumed.length ? projectionAcceptance(inspected) : null);
  if(!built.ok){ projectionPanelMessage = built.reason; renderProjectionPanel(); return; }
  create.disabled = true; create.textContent = 'Creating…';
  const returnTo = await handoffReturnHref('/paths/',
    {t:source, ...ws.railHash()});
  const href = returnTo && await handoffHref('/roadmap/', {t:built.text},
    handoffMeta('paths', 'delivery-projection', latest.title || UNTITLED, returnTo));
  if(source !== editor.getText() || !href){
    const changed = source !== editor.getText();
    resetProjectionChoice(); projectionPanelMessage = changed
      ? 'The conditional plan changed while the Roadmap was in preparation. Choose the outcome again.'
      : 'This projection is too large for a Roadmap link that can also return here.';
    renderProjectionPanel(); return;
  }
  location.href = href;
});

function closeOutOps(kind, line, value){
  if(!kind.startsWith('closeout-')) return null;
  return setCloseOutField(editor.getText(), line, kind.slice('closeout-'.length), value);
}

attachEditInPlace($('decision-inspector'), {
  kinds:inspectorKinds,
  onCommit(kind, line, _raw, value){
    const ops = decisionOps(editor.getText(), kind, line, value);
    if(ops?.length){ editor.apply(ops, applyOps); refreshNow(); }
  },
});

attachEditInPlace($('overview-receipt'), {
  kinds:{...inspectorKinds, ...closeOutKinds},
  onCommit(kind, line, _raw, value){
    const ops = kind.startsWith('closeout-') ? closeOutOps(kind, line, value) : decisionOps(editor.getText(), kind, line, value);
    if(ops?.length){ editor.apply(ops, applyOps); refreshNow(); }
  },
});

attachEditInPlace($('focus-lens'), {
  kinds:closeOutKinds,
  onCommit(kind, line, _raw, value){
    const ops = closeOutOps(kind, line, value);
    if(ops?.length){ editor.apply(ops, applyOps); refreshNow(); }
  },
});

const selectedOpener = key => [...preview.querySelectorAll('[data-select-decision]')].find(e => e.dataset.decisionKey === key) || null;
const groupOpener = key => [...preview.querySelectorAll('[data-toggle-decision-group]')].find(e => e.dataset.stateGroup === key);
function chooseDecision(target, focusInspector = false){
  const choice = {key:target.dataset.decisionKey, srcLine:Number(target.dataset.line)};
  if(isRoadmapStyle()){
    const resolved = resolveSelectedDecision({decisions:overview?.decisions || []}, choice);
    if(!resolved) return;
    selectedOverviewDecision = {key:resolved.key, srcLine:resolved.srcLine};
    overviewMode = 'overview';
    const sheet = overviewReceiptUsesSheet();
    overviewReceiptSheetOpen = sheet;
    overviewReceiptOverlayOpen = true;
    overviewReceiptReturnKey = sheet || overviewSurfaceMetrics().receiptLayout === 'overlay'
      ? resolved.key : null;
    focusOverviewReceiptAfterRender = focusInspector || sheet;
    selectedKey = resolved.key; selectedWords = resolved.question || resolved.name || '';
    pendingFocus = () => selectedOpener(resolved.key);
    lastSvg = '';
    refresh();
    return;
  }
  const resolved = resolveSelectedDecision(projection, choice);
  if(!resolved) return;
  selectedDecision = {key:resolved.key, srcLine:resolved.srcLine};
  treeInspectorReturnKey = resolved.key;
  focusInspectorAfterRender = focusInspector;
  selectedKey = resolved.key; selectedWords = resolved.question || resolved.name || '';
  pendingFocus = () => selectedOpener(resolved.key);
  lastSvg = '';
  refresh();
}

function toggleOverviewGroup(target){
  if(canonicalRoadmapStyle() !== 'brief') return false;
  const key = target.closest?.('[data-toggle-decision-group]')?.dataset.stateGroup;
  if(!key) return false;
  if(expandedOverviewGroups.has(key)) expandedOverviewGroups.delete(key);
  else expandedOverviewGroups.add(key);
  pendingFocus = () => groupOpener(key);
  lastSvg = '';
  refresh();
  return true;
}

preview.addEventListener('click', event => {
  if(toggleOverviewGroup(event.target)){
    event.preventDefault();
    return;
  }
  const target = event.target.closest?.('[data-select-decision]');
  if(!target || !preview.contains(target)) return;
  event.preventDefault();
  chooseDecision(target, false);
});
preview.addEventListener('keydown', event => {
  if(event.key !== 'Enter' && event.key !== ' ' && event.key !== 'Spacebar') return;
  if(toggleOverviewGroup(event.target)){
    event.preventDefault();
    return;
  }
  const target = event.target.closest?.('[data-select-decision]');
  if(!target || !preview.contains(target)) return;
  event.preventDefault();
  chooseDecision(target, true);
});

$('overview-receipt').addEventListener('click', event => {
  if(event.target.closest?.('[data-edit-decision-source]')){
    editDecisionSource(overviewImpact?.decision, {closeReceipt:true});
    return;
  }
  if(event.target.closest?.('[data-return-closeout]')){
    overviewMode = 'overview';
    focusCloseOutReturnAfterRender = true;
    /* Re-render the surface, not just the receipt. On desktop Close-out replaces
       the roadmap with a full-width selected-decision layer; its return must
       restore Brief's rail and roadmap together. */
    refresh();
    return;
  }
  if(event.target.closest?.('[data-open-closeout]') && closeOutEligible(overviewImpact?.decision)){
    overviewMode = 'closeout';
    if(overviewReceiptUsesSheet()) renderOverviewReceipt();
    else refresh();
    return;
  }
  if(event.target.closest?.('[data-receipt-close]')){
    closeOverviewReceiptSheet();
    return;
  }
  if(!event.target.closest?.('[data-open-focus]') || !overviewImpact || overviewSurfaceMetrics().narrow) return;
  overviewMode = 'focus';
  focusFocusLensAfterRender = true;
  refresh();
});

function selectedOverviewOpener(){
  return [...preview.querySelectorAll('[data-select-decision]')]
    .find(element => element.dataset.decisionKey === overviewReceiptReturnKey) || null;
}

function closeOverviewReceiptSheet(){
  const metrics = overviewSurfaceMetrics();
  const closingSheet = overviewReceiptSheetOpen;
  const closingOverlay = metrics.receiptLayout === 'overlay' && overviewReceiptOverlayOpen &&
    !$('overview-receipt').hidden;
  if(!closingSheet && !closingOverlay) return false;
  overviewReceiptReturnKey ||= overviewImpact?.key || null;
  if(closingSheet) overviewReceiptSheetOpen = false;
  if(closingOverlay) overviewReceiptOverlayOpen = false;
  focusOverviewReceiptAfterRender = false;
  renderOverviewReceipt();
  requestAnimationFrame(() => {
    selectedOverviewOpener()?.focus({preventScroll:true});
    overviewReceiptReturnKey = null;
  });
  returnFromDetail();
  return true;
}

$('overview-receipt').addEventListener('keydown', event => {
  if(event.key !== 'Tab' || !overviewReceiptSheetOpen) return;
  const focusable = [...event.currentTarget.querySelectorAll(
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), ' +
    'textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
    .filter(element => !element.hidden && element.getClientRects().length);
  if(!focusable.length){
    event.preventDefault();
    return;
  }
  const current = focusable.indexOf(document.activeElement);
  const next = event.shiftKey
    ? (current <= 0 ? focusable.length - 1 : current - 1)
    : (current < 0 || current === focusable.length - 1 ? 0 : current + 1);
  event.preventDefault();
  focusable[next].focus();
});

$('focus-lens').addEventListener('click', event => {
  if(event.target.closest?.('[data-return-closeout]')){
    overviewMode = 'overview';
    focusCloseOutReturnAfterRender = true;
    refresh();
    return;
  }
  if(!event.target.closest?.('[data-return-overview]')) return;
  overviewMode = 'overview';
  focusOverviewReturnAfterRender = true;
  refresh();
});

document.addEventListener('keydown', event => {
  if(event.key !== 'Escape') return;
  if(event.target.closest?.('.eip-input,.eip-pop')) return;
  if(overviewMode === 'closeout'){
    event.preventDefault();
    overviewMode = 'overview';
    focusCloseOutReturnAfterRender = true;
    if(overviewReceiptUsesSheet()) renderOverviewReceipt();
    else refresh();
    return;
  }
  if(closeOverviewReceiptSheet()){
    event.preventDefault();
    return;
  }
  if(detailReturn && $('decision-inspector').hidden && detailElement()){
    event.preventDefault(); backToQuestion(); return;   // an inline receipt the reader went to: back to the question and where they were
  }
  if(overviewMode === 'focus'){
    event.preventDefault();
    overviewMode = 'overview';
    focusOverviewReturnAfterRender = true;
    refresh();
    return;
  }
  if(!$('decision-inspector').hidden){
    event.preventDefault();
    const returnKey = treeInspectorReturnKey;
    selectedDecision = null;
    treeInspectorReturnKey = null;
    lastSvg = '';
    refresh();
    requestAnimationFrame(() => selectedTreeOpener(returnKey)?.focus({preventScroll:true}));
    returnFromDetail();
  }
});

$('decision-inspector').addEventListener('click', event => {
  if(event.target.closest?.('[data-edit-decision-source]')){
    editDecisionSource(resolveSelectedDecision(projection, selectedDecision), {closeInspector:true});
    return;
  }
  if(event.target.closest?.('[data-inspector-close]')){
    const returnKey = treeInspectorReturnKey;
    selectedDecision = null;
    treeInspectorReturnKey = null;
    lastSvg = '';
    refresh();
    requestAnimationFrame(() => selectedTreeOpener(returnKey)?.focus({preventScroll:true}));
    returnFromDetail();
    return;
  }
  const direction = event.target.closest?.('[data-answer-direction]')?.dataset.answerDirection;
  const clear = event.target.closest?.('[data-clear-answer]');
  if(!direction && !clear) return;
  const resolved = resolveSelectedDecision(projection, selectedDecision);
  if(!resolved) return;
  if(direction){
    const target = $('decision-inspector').querySelector('[data-edit="answer"]');
    if(!target) return;
    target.click();
    const input = document.querySelector('.eip-input');
    if(!input) return;
    input.value = auditableAnswerDraft(resolved, direction, projection?.today || todayString);
    input.setAttribute('aria-label', 'Confirm ' + direction + ' answer date and receipt');
    input.placeholder = 'Add a receipt, or delete “--” to keep only the dated answer';
    input.setSelectionRange(input.value.length, input.value.length);
    return;
  }
  const ops = clearAnswer(editor.getText(), resolved.srcLine);
  if(ops?.length){ editor.apply(ops, applyOps); refreshNow(); }
});

function selectedTreeOpener(key = treeInspectorReturnKey){
  return [...preview.querySelectorAll('[data-select-decision]')]
    .find(element => element.dataset.decisionKey === key) || null;
}

async function editDecisionSource(decision, {closeReceipt = false, closeInspector = false} = {}){
  if(!decision || !ws) return;
  /* the page behind the editor stays where the reader had it unless the decision's line is out of sight (below) */
  const y = scrollY, hold = () => { if(Math.abs(scrollY - y) > 1) scrollTo(scrollX, y); };
  if(closeReceipt){
    overviewReceiptSheetOpen = false;
    overviewReceiptOverlayOpen = false;
    renderOverviewReceipt();
  }
  if(closeInspector){
    selectedDecision = null;
    treeInspectorReturnKey = null;
    lastSvg = '';
    refresh();
  }
  ws.setCollapsed(false);
  if(!editor.view && !(await editor.load().catch(() => null))) return;
  /* This action begins from a real button activation. Claim the authoring
     control while that gesture is still live; deferred focus alone is ignored
     by Safari after a collapsing rail has repainted. */
  editor.view.contentDOM.focus({preventScroll:true});
  requestAnimationFrame(() => {
    const lineNumber = Math.min(editor.view.state.doc.lines, Math.max(1, Number(decision.srcLine) + 1));
    const line = editor.view.state.doc.line(lineNumber);
    /* no scrollIntoView: the editor sits in the page's flow, so CodeMirror would scroll the page. The caret is on the decision's
       line; whether the page then moves is decided once the rail has opened. */
    editor.view.dispatch({selection:{anchor:line.from}});
    hold();
    /* Opening the rail changes its width over a short CSS transition. Defer the
       focus until the reveal is usable: otherwise WebKit can keep focus on the
       vanished review control even though the source line was selected. */
    setTimeout(() => {
      editor.view.contentDOM.focus({preventScroll:true}); hold();
      /* the rail has finished opening, so the line is where it will stay: the page moves only if the line is out of sight */
      const lineY = editor.view.documentTop + editor.view.lineBlockAt(line.from).top;
      if(lineY < 72 || lineY > innerHeight - 96) scrollPageTo(scrollY + lineY - innerHeight * 0.35);
    }, 180);
  });
  hold();
}
mountTouchUndo(document.querySelector('.stage .actions'), editor, {onUndo: refreshNow});
const ws = initWorkspace({
  workspace:$('workspace'), tab:$('railtab'), preview, zoomHost:$('zoomctl'),
  initialCollapsed:true, autoFold:true,
  focusEditor:editor.focus,   // opening the rail moves focus into the editor
  collapsedLabel:'Edit source',
  collapsedAriaLabel:'Edit source',
  expandedLabel:'Hide source',
  onCollapseChange(_collapsed, {auto}){
    if(!_collapsed) editor.prepare();
    sourceAutoFolded = !!(auto && _collapsed);
    if(auto) return;
    sourceAutoFolded = false;
    clearTimeout(hashTimer); hashTimer = setTimeout(writeHash, 100);
  },
});

const startFrom = example => editor.setText(typeof example.src === 'function' ? example.src() : example.src);
provide({blank: () => startFrom({src: starterFor(todayString)}), examples: EXAMPLES.map(ex => ({name: ex.name, pick: () => startFrom(ex)}))});


/* The Tree is drawn with small labels for a screen that can zoom; a picture cannot, so it is enlarged until its smallest text is 11px. */
function legibleExport(svg){
  const k = 11 / Math.min(...[...svg.matchAll(/font-size="([\d.]+)"/g)].map(m => +m[1]));
  return k > 1 && isFinite(k) ? svg.replace(/^(<svg[^>]*?) width="([\d.]+)" height="([\d.]+)"/, (_, a, w, h) =>
    `${a} width="${Math.round(w * k)}" height="${Math.round(h * k)}"`) : svg;
}
/* Everything that leaves the page is drawn in the house face and carries it embedded, and shows the view as it is on the page,
   selection included; until the face has loaded there is nothing to export. */
function wideSvg(){
  if(!model || (!model.items.length && !model.decisions.length)) return null;
  const ex = {width:1160, intent:'native'};
  if(model.style === 'plans') return renderPlans(projection, context(model, ex));
  const style = canonicalRoadmapStyle(model.style);
  const overviewSelection = {...ex, selectedKey:selectedOverviewDecision?.key || null, impact:overviewImpact};
  if(style === 'brief') return renderOverview(overview, context(model, overviewSelection));
  if(style === 'question') return renderQuestionLens(overview, context(model, overviewSelection));
  if(style === 'conditions') return renderConditions(overview, context(model, overviewSelection));
  if(style === 'agenda') return renderLearningAgenda(overview, context(model, overviewSelection));
  if(!topology) return null;
  const layout = treeLayout(topology, {type:model.type, width:1160, measure});
  return legibleExport(renderTree(topology, layout, context(model, {intent:'native', selectedKey:selectedDecision?.key || null})));
}
const embedded = svg => svg && houseFontReady() ? embedHouseFont(svg) : null;
const exportSvg = () => embedded(wideSvg());

function selectedAgendaReceiptSvg(){
  if(canonicalRoadmapStyle() !== 'agenda' || !overview || !selectedOverviewDecision) return null;
  return embedded(renderLearningAgendaReceipt(overview,
    context(model, {width:760, intent:'native', selectedKey:selectedOverviewDecision.key})));
}

function selectedCloseOutReceiptSvg(){
  const decision = overviewImpact?.decision;
  if(!closeOutEligible(decision) || !closeOutFor(decision)) return null;
  return embedded(renderLearningCloseOut(model, decision, closeOutFor(decision),
    context(model, {width:900, intent:'native'})));
}

wireExports({
  buttons:{copypng:$('copypng'), dlpng:$('dlpng'), dlsvg:$('dlsvg')},
  editable: {button:$('exportmd'), tool:'paths', read:() => editor.getText(), parse,
    view:publishedView},
  getSvg:exportSvg,
  slug:() => slugify(model?.title, 'paths'),
});

/* the receipts go through the same wiring (status line, reduced-scale note, refusal) as the main exports */
wireExports({
  buttons:{dlpng:$('agenda-receipt-png'), dlsvg:$('agenda-receipt-svg')},
  getSvg:selectedAgendaReceiptSvg,
  descriptions:{dlpng:'Selected decision receipt · PNG', dlsvg:'Selected decision receipt · SVG'},
  slug:() => {
    const decision = overview?.entries?.find(entry => entry.key === selectedOverviewDecision?.key);
    return slugify(`${model?.title || 'paths'} ${decision?.name || decision?.key || 'decision'} receipt`, 'paths-decision-receipt');
  },
});
wireExports({
  buttons:{dlpng:$('closeout-receipt-png'), dlsvg:$('closeout-receipt-svg')},
  getSvg:selectedCloseOutReceiptSvg,
  descriptions:{dlpng:'Selected learning close-out · PNG', dlsvg:'Selected learning close-out · SVG'},
  slug:() => {
    const decision = overviewImpact?.decision;
    return slugify(`${model?.title || 'paths'} ${decision?.name || decision?.key || 'decision'} learning close-out`,
      'paths-learning-close-out');
  },
});

/* Print is the current view's artefact alone, light, whatever theme the page is in, shrunk onto one sheet (a plan is one
   picture, not rows); the Brief alone is cut between its decisions and its roadmap */
wirePrintArtefact({getSvg:() => lightTheme(exportSvg), fitOne:() => canonicalRoadmapStyle() !== 'brief'});   // the Brief is cut between its two blocks, at full width
const fontsLoaded = loadHouseFont();
fontsLoaded.then(() => {
  useHouseLive();
  if(lastSvg){ lastSvg = ''; refresh(); }
  setActionsEnabled(!!lastSvg);
}, () => {
  const line = $('exportstatus');
  if(line){ line.textContent = 'The typeface did not load. Exports are not available. Reload the page to try again.'; line.hidden = false; }
});

wireSyntaxTry(document.querySelector('details.syntax'), editor, CONFIG_KEYS);

document.querySelector('.paths-views').addEventListener('click', event => {
  const button = event.target.closest?.('[data-paths-view]');
  if(!button) return;
  event.preventDefault();
  const more = button.closest('details');
  if(more){ more.open = false; more.querySelector(':scope > summary')?.focus({preventScroll:true}); }   // the picked button leaves with the menu
  else button.focus({preventScroll:true});   // Safari does not focus a button on click
  /* pressed with the press, not a frame behind the view */
  document.querySelectorAll('[data-paths-view]').forEach(b => {
    const on = b === button;
    b.setAttribute('aria-pressed', String(on)); b.classList.toggle('primary', on);
  });
  motionOverride = 'fade';
  setStyleInSource(button.dataset.pathsView);
});

function rerender(){ lastSvg = ''; refresh(); }
watchNarrowBucket(preview, rerender, {skipFirst: true});
/* Overview has two more responsive boundaries than the shared narrow renderer:
   the counterfactual focus changes shape at 760px and the receipt moves into a
   rail at 900px. Observe the stable outer surface and include its effective
   preview width in the key, so crossing either boundary (or resizing within a
   layout) reprojects the SVG at the width it will actually occupy. Height-only
   ResizeObserver notifications are ignored by the unchanged key. */
let lastOverviewSurfaceKey = '';
new ResizeObserver(() => {
  const metrics = overviewSurfaceMetrics();
  const key = [metrics.receiptLayout, metrics.focusLayout,
    Math.round(metrics.previewWidth)].join(':');
  if(key === lastOverviewSurfaceKey) return;
  const firstSight = lastOverviewSurfaceKey === '';
  lastOverviewSurfaceKey = key;
  if(firstSight && lastSvg) return;   // already drawn at this width in the boot render
  if(isRoadmapStyle()) rerender();
}).observe($('overview-live'), {box:'content-box'});
onThemeChange(rerender);

(async function boot(){
  const hash = await readHashState();
  let text = hash && typeof hash.t === 'string' ? hash.t : '';
  const linked = text !== '';
  inboundHandoff = validHandoffMeta(hash?.x, {from:'roadmap', kind:'decision-plan'});
  if(inboundHandoff?.returnTo){
    $('handofftitle').textContent = 'Decision-plan starter from ' + (inboundHandoff.label || 'Roadmap');
    $('handoffreturn').href = inboundHandoff.returnTo;
    $('handoffstrip').hidden = false;
  }
  if(!text){
    try{ text = localStorage.getItem('paths-src') || ''; }catch(_){ }
  }
  await houseFontOrTimeout(300);
  // Restoring an expanded rail starts the editor and schedules a URL write.
  // Seed its document in the same task, even when the font takes time.
  if(linked&&hash.view==='ripple')openingSurface='what';
  if(hash) ws.restoreRail(hash.e);
  /* the first plan is drawn in this task, from the source that is already known: one render */
  /* a link or a save made on another day holds the example with that day's dates: it is still the example, and not the reader's work */
  if(!(hash && typeof hash.t === 'string')) unreadableLink(!!text);
  if(text){ editor.seed(text); adoptExample(() => editor.getText(), [lanternToday(), ...(isExampleOfAnotherDay(text, LANTERN) ? [text] : [])], linked); typed.cancel(); doRefresh(); }
  else if(autoloadExample(() => editor.seed(lanternToday()), () => editor.getText(), [lanternToday()])){ typed.cancel(); doRefresh(); }
  else refresh();
})();

export {LANTERN};

function publishedView(){ return $('workspace').dataset.surface==='what'?'ripple':undefined; }
function modelLinkState(){ return targetHashState(
    {t:editor.getText(), ...(publishedView()?{view:'ripple'}:{}), ...(sourceAutoFolded && ws.collapsed() ? {} : ws.railHash())}, inboundHandoff); }
mountModelLink({getState: modelLinkState});
const updateUnread = mountAssistantItems({tool: 'paths', editor, pasteHost:$('cmhost'), loadEditor:editor.load, parse, unreadLines,
  reset:f => {
    openingSurface=f?.view==='ripple'?'what':undefined;
    if(openingSurface)queueMicrotask(refreshNow);
    else if(f?.view)return applyOps(f.source,setStyle(f.source,f.view));
  }});

/* Appearance: the eight palettes and custom colours, written into the source */
import {wireAppearance} from '../assets/palette-wiring.js';
syncAppearance = wireAppearance({editor, refresh, configRe: /^(title|date|today|style|verdict|palette|accent|paper|ink)\s*:/i, getModel: () => model});

import {mountWorkbench} from '../assets/workbench.js';
import {planViews} from './workbench.js';

function inspectDelivery(selection){
  const answers = deliveryAssignment(model, selection);
  return answers && inspectRoadmapProjection(model, todayString, answers);
}

function enter(view, selection){
  overviewMode = 'overview';
  overviewReceiptSheetOpen = false;
  overviewReceiptOverlayOpen = false;
  if(view === 'delivery' && selection){
    // A matched plan may contain answers irrelevant to delivery. Inspect the
    // exact projected world again, leaving every assumption unconfirmed.
    resetProjectionChoice();
    const inspected = inspectDelivery(selection);
    const choice = inspected?.ok && projectionChoices().choices.find(c =>
      c.inspected.ok && c.inspected.fingerprint === inspected.fingerprint);
    if(choice) selectProjection(choice);
    else projectionPanelMessage = inspected?.reason || 'Choose a delivery outcome below.';
  }
  if(view === 'learning'){
    setStyleInSource('agenda');
    if(selection){
      selectedOverviewDecision = {key:selection.key, srcLine:selection.srcLine};
      selectedKey = selection.key;
      selectedWords = selection.question || selection.name;
      overviewReceiptSheetOpen = overviewReceiptOverlayOpen = true;
      overviewReceiptReturnKey = selection.key;
      focusOverviewReceiptAfterRender = true;
    }
  }
  if(view === 'figures' && canonicalRoadmapStyle() === 'agenda') setStyleInSource('brief');
}

const figureNames = {brief:'brief',agenda:'learning agenda',conditions:'conditions',question:'question lens',tree:'tree',plans:'possible plans'};
workbench = mountWorkbench({
  editor, ws, model:()=>model, projected:()=>projection, today:todayString,
  style:()=>/^style\s*:/im.test(editor.getText()) ? canonicalRoadmapStyle() : undefined, figure:()=>figureNames[canonicalRoadmapStyle()],
  refresh:doRefresh, enter,
  deliveryIssue(selection){
    const inspected = inspectDelivery(selection);
    return inspected?.ok ? '' : inspected?.reason || 'This combination has no exact delivery outcome.';
  },
}, planViews);
