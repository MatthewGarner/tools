import {mountAssistantItems} from '../assets/assistant-items.js';
import {workToken} from '../assets/work-reference.js';
import {mountRecentSave} from '../assets/recent-work.js';
import {offer as provide, withdraw} from '../assets/recent-ui.js';
/* Boot, mode routing, compose/solo mode, exports. */
import {parse, displayTitle} from './parse.js';
import {resolveVerdict} from '../assets/verdict-core.js';   // the composer headline is a verdict mirror too
import {sessionStats, sampleMarkdownSummary, verdict} from './engine.js';
import {renderForm} from './render-form.js';
import {addQuestionLine, removeQuestionLine, renameQuestion, setType, setUnit,
  renameOption, addOption, removeOption, addedQuestionTarget} from './edit-targets.js';
import {attachEditInPlace} from '../assets/edit-in-place.js';
import {verdictMenuRows, handleVerdictCommit, validVerdictInput} from '../assets/verdict-edit.js';
import {renderOverlay} from './render-overlay.js';
import {sampleResponses} from './sample.js';
import {createRelay, randomHex, sha256hex} from './relay-client.js';
import {wireExports} from '../assets/exports.js';
import {readHashState, writeHashState} from '../assets/series.js';
import {measure, themeColors, onThemeChange, isDark} from '../assets/app-common.js';
import {renderWarningList} from '../assets/warning-list.js';
import {debounced, rafBatched} from '../assets/schedule.js';
import {narrowWidth, watchNarrowBucket} from '../assets/narrow-width.js';
import {initWorkspace, mountTouchUndo} from '../assets/workspace.js';
import {mountMotion} from "../assets/motion.js";
import {REVEAL} from "./motion-spec.js";
import {wireAppearance} from '../assets/palette-wiring.js';
import {autoloadExample, adoptExample, shouldPersist, rememberSource, unreadableLink} from '../assets/mobile.js';
import {loadSaved, storeSaved} from '../assets/saved-items.js';
import {renderSavedDisclosure, savedSelectionAfterDelete} from '../assets/handoff-ui.js';
import {gaugeImport} from './import-state.js';
import {targetHashState} from '../assets/handoff.js';
import {esc} from '../assets/svg.js';
import {BLANK} from './starter.js';
import {wireRankPicks} from './rank-form.js';
import {loadHouseFont, houseFontReady, embedHouseFont, houseFontOrTimeout} from '../assets/house-font.js';
import './face-house.js';
import {useHouseLive} from './face.js';

const $ = id => document.getElementById(id);
const paint = mountMotion($("preview"));
const ctx = () => ({colors: themeColors(), measure, dark: isDark()});
/* Everything that leaves the page is drawn in the house face and carries it embedded; until the face has loaded there is nothing
   to export (the live picture does not wait: it uses the page's own font). */
const nat = () => ({...ctx(), intent: 'native'});
const sealed = svg => svg && houseFontReady() ? embedHouseFont(svg) : null;
let repaintOnFont = () => {};
const onFont = f => { repaintOnFont = f; };
loadHouseFont().then(() => { useHouseLive(); repaintOnFont(); }, () => {
  for(const id of ['exportstatus', 'exportstatus2']){
    const line = $(id);
    line.textContent = 'The font did not load, so exports are not available. Reload the page to try again.'; line.hidden = false;
  }
});
const relay = createRelay();

const EXAMPLES = [
  {name: 'Q3 commitment review', src:
`title: Q3 commitment review
names: off

We ship the referral loop by end of Q3 :: prob
Weeks to migrate billing :: range weeks
Active teams at end of quarter :: range teams`},
  {name: 'App launch readiness', src:
`title: App launch readiness
names: on

Launch slips past November :: prob
Support tickets in week one :: range tickets
Daily actives a month after launch :: range users
Beta cohort renews :: prob`},
  {name: 'Confidence auction', src:
`title: Feature bets
Pick the Q3 bet :: chips Offline downloads | Book clubs | Onboarding polish
How confident are we in the estimate? :: prob
What should we build first? :: rank Offline downloads | Book clubs | Onboarding polish | Reading goals`},
  {name: 'What does “likely” mean?', src:
`title: What does “likely” mean here?
names: off

// Everyone answers with the probability they hear in each word.
// Reveal the spread, then open a Delphi round 2 — the pooled
// medians become the team's shared translation table.
“Likely” :: prob
“Unlikely” :: prob
“Almost certain” :: prob
“A real possibility” :: prob`},
];

/* Slider <-> output sync for any live form under `root` (compose preview + participant). */
export function wireFormEvents(root){
  wireRankPicks(root);
  root.addEventListener('input', e => {
    const el = e.target;
    if(el.matches && el.matches('input[data-part="prob"]')){
      el.dataset.touched = '1';
      el.style.setProperty('--fill', el.value + '%');
      el.parentElement.querySelector('.probout').textContent = el.value + '%';
    }
  });
}

const sampleReceipt = stats => '<details class="receipt-disclosure"><summary>Text summary · ' +
  stats.length + ' questions</summary><section class="result-receipt" data-result-receipt aria-label="Sample text summary"><ol>' +
  stats.map(s => '<li><strong>' + esc(s.question.text) + '</strong><span>' + s.n + ' response' +
    (s.n === 1 ? '' : 's') + ' · ' + esc(s.headline) + '</span></li>').join('') +
  '</ol></section></details>';
async function initCompose(hash){
  const inbound = gaugeImport(hash);
  let transient = !!inbound, activeSaved = null;
  let model = null, view = 'reveal', lastOut = '', hashTimer = null;
  let syncAppearance = () => {};   // keeps the palette menu in step with the source once it has opened

  /* participants never see the editor — only compose mode pays for CodeMirror */
  const {createEditor} = await import('./editor.js');
  const editor = createEditor({
    parent: $('cmhost'),
    doc: '',
    onChange: debounced(() => refresh(), 120),
  });
  mountTouchUndo(document.querySelector('.stage .actions'), editor);   // phones have no ⌘Z (Rule 2)
  /* try-it specimens: wired here because gauge's editor is composer-lazy */
  wireSyntaxTry(document.querySelector('details.syntax'), editor, ['title', 'names', 'palette', 'accent', 'paper', 'ink', 'verdict']);

  /* Phone-first question authoring: every edit affordance on the compose form
     preview is an undoable TEXT rewrite (gauge/edit-targets.js) dispatched
     through CodeMirror. Text stays the single source of truth; config keys stay
     editor-only. The shared handler is surface-agnostic — these targets are HTML
     spans, not SVG. A line rewrite that returns null (guard fail / no-op) is not
     dispatched. removeq/rmopt are ['×'] cycles (coarse → danger confirm); addopt
     is a one-tap ['add'] capsule; addq/qtype are pickers (nothing on a bare tap).
     ＋ Add question's picker chooses the new question's type. */
  const announceEdit = text => { $('editstatus').textContent = text; };
  const focusFreshAdd = () => {
    requestAnimationFrame(() => {
      const add = $('preview').querySelector('[data-edit="addq"]');
      if(add?.isConnected) add.focus({preventScroll: true});
      else $('viewform').focus({preventScroll: true});
    });
  };
  const addqMenu = ['prob', 'range', 'chips', 'rank'].map(t => ({
    label: {prob: 'Probability', range: 'Range', chips: 'Chips', rank: 'Rank'}[t],
    commit: {kind: 'addq', line: -1, oldRaw: '', value: t},
  }));
  let pendingQuestionAdd = null;
  const insertQuestion = add => {
    const source = editor.view.state.doc.line(add.afterLine + 1);
    editor.view.dispatch({changes: {from: source.to, to: source.to, insert: '\n' + add.newLine},
      userEvent: 'input.complete'});
  };
  const replaceFreshQuestion = (line, text) => {
    const source = editor.view.state.doc.line(line + 1);
    editor.view.dispatch({changes: {from: source.from, to: source.to, insert: text},
      userEvent: 'input.complete'});
  };
  /* the in-place input commits on Enter AND on blur; only Enter should carry on to the next field */
  let enterAt = 0;
  document.addEventListener('keydown', e => { enterAt = e.key === 'Enter' ? performance.now() : 0; }, true);
  const enterJustPressed = () => performance.now() - enterAt < 200;
  const PLACEHOLDER_OPTION = /^Option [A-H]$/;
  const openOption = (line, opt) => void composeEip.openAt({kind: 'opt', line, data: {opt}}, {timeout: 1500});
  /* An option that was just added and still holds its placeholder name is "entry in progress":
     Enter on it (or leaving it untouched) takes it back out and ends the list — never below two
     options — so "type, Enter, type, Enter, Enter" finishes. */
  let entry = null;   // {line, opt, placeholder}
  function addAndOpenOption(line, add = true){
    if(add){
      const grown = addOption(editor.getLine(line));
      if(grown == null) return;
      editor.replaceLine(line, grown);
    }
    const options = parse(editor.getLine(line)).questions[0].options;
    entry = {line, opt: options.length - 1, placeholder: options[options.length - 1]};
    openOption(line, entry.opt);
  }
  function endEntry({focusAdd}){
    const e = entry;
    entry = null;
    if(!e) return;
    const cur = editor.getLine(e.line), q = parse(cur).questions[0];
    let remaining = q && q.options ? q.options.length : 0;
    if(q && q.options && q.options.length > 2 && q.options[e.opt] === e.placeholder && e.opt === q.options.length - 1){
      const next = removeOption(cur, e.opt);
      if(next != null){ editor.replaceLine(e.line, next); remaining--; }
    }
    if(focusAdd){
      /* wait for the card that has already lost the option, so focus is not lost to its repaint */
      const tryFocus = n => {
        const add = $('preview').querySelector('.addopt[data-line="' + e.line + '"]');
        const card = add && add.closest('.author-question');
        if(add && card.querySelectorAll('.chipopt').length === remaining) add.focus({preventScroll: true});
        else if(n < 30) requestAnimationFrame(() => tryFocus(n + 1));
      };
      requestAnimationFrame(() => tryFocus(0));
    }
  }
  document.addEventListener('keydown', e => {
    if(e.key !== 'Enter' || !entry || !e.target.classList?.contains('eip-input')) return;
    if(e.target.value.trim() !== entry.placeholder) return;
    e.preventDefault();
    e.stopPropagation();
    composeEip.close(false);
    endEntry({focusAdd: true});
  }, true);
  /* blur, not focusout: the input removes itself inside its own blur handler, and a capture listener on the
     document runs before that handler */
  document.addEventListener('blur', e => {
    if(!entry || !e.target.classList?.contains('eip-input')) return;
    if(e.target.value.trim() === entry.placeholder) queueMicrotask(() => endEntry({focusAdd: false}));
    else entry = null;   // it was named: entry carries on only from that option's own Enter
  }, true);
  const composeEip = attachEditInPlace($('preview'), {
    kinds: {
      qtext:   {validate: v => renameQuestion('X :: prob', v) != null},
      qtype:   {menu: el => ['prob', 'range', 'chips', 'rank'].map(t => ({
        label: {prob: 'Probability', range: 'Range', chips: 'Chips', rank: 'Rank'}[t], on: t === el.dataset.raw,
        commit: {kind: 'qtype', line: +el.dataset.line, oldRaw: el.dataset.raw, value: t},
      }))},
      unit:    {validate: v => v.trim() !== '' && !v.includes('::')},
      opt:     {validate: v => v.trim() !== '' && !v.includes('|') && !v.includes('::')},
      removeq: {cycle: ['×']},
      rmopt:   {cycle: ['×']},
      addopt:  {cycle: ['add']},   // one-tap add (coarse tap does NOT open a picker)
      addq:    {menu: addqMenu},
      verdict: {menu: () => verdictMenuRows(model && model.verdict)},
      verdictedit: {validate: validVerdictInput,
        placeholder: () => model ? resolveVerdict(model.verdict,
          {line: verdict(sessionStats(model, sampleResponses(model))), fig: ''}).line : ''},
    },
    onCommit(kind, line, raw, value, el){
      if(handleVerdictCommit(kind, value, {
        getText: () => editor.getText(), setText: t => editor.setText(t),
        configRe: /^(title|names|palette|accent|paper|ink|verdict)\s*:/i,
        getLine: () => model ? resolveVerdict(model.verdict,
          {line: verdict(sessionStats(model, sampleResponses(model))), fig: ''}).line : '',
      })) return;
      if(kind === 'addq'){
        // a second add activation while the first's popover hasn't resolved yet
        // would silently close that first input (attachEditInPlace allows only
        // one open target) and orphan its pendingQuestionAdd tracking — no-op instead.
        if(pendingQuestionAdd){ announceEdit('A question is still open. Finish or cancel it first.'); return; }
        const add = addQuestionLine(editor.getText(), value);
        if(!add) return;
        const freshLine = add.afterLine + 1;
        insertQuestion(add);
        const addedText = editor.getText();   // onCancel only rolls back if nothing else changed since
        pendingQuestionAdd = {line: freshLine, newLine: add.newLine};
        void composeEip.openAt(addedQuestionTarget(add), {
          origin: el,
          onCancel(){
            // only safe to roll back if the doc is EXACTLY as the add left it — anything else
            // (an edit elsewhere) and we leave the document alone. Rolling back via undo()
            // (not a forward removeLine dispatch) keeps history clean too: Escape leaves no
            // extra "remove" entry for a stray Ctrl+Z to un-remove — undo() pops the add's
            // own isolated group (insertLinesAfter/'input.complete' tag it as such).
            const removed = editor.getText() === addedText;
            if(removed) editor.undo();
            pendingQuestionAdd = null;
            announceEdit(removed ? 'Question creation cancelled.' : 'Question kept. The document changed.');
            setTimeout(focusFreshAdd, 140);
          },
          onMiss(){ pendingQuestionAdd = null; announceEdit('Question added. The editor for it did not open.'); focusFreshAdd(); },
          timeout: 1200,
        });
        return;
      }
      if(kind === 'removeq'){
        if(removeQuestionLine(editor.getText(), line)) editor.removeLine(line);
        return;
      }
      const cur = editor.getLine(line);
      let next = null;
      if(kind === 'qtext')  next = renameQuestion(cur, value);
      else if(kind === 'qtype') next = setType(cur, value);
      else if(kind === 'unit')  next = setUnit(cur, value);
      else if(kind === 'opt')   next = renameOption(cur, +el.dataset.opt, value);
      else if(kind === 'rmopt') next = removeOption(cur, +el.dataset.opt);
      else if(kind === 'addopt') next = addOption(cur);
      if(next != null && next !== cur){
        if(kind === 'qtext' && pendingQuestionAdd?.line === line){
          replaceFreshQuestion(line, next);     // don't merge the naming edit into the add history event
          pendingQuestionAdd = null;
        } else editor.replaceLine(line, next);
        /* Option entry is a list. Choosing the type lands in its first option; Enter moves to the next
           option that still carries its placeholder name, and Enter on the LAST option adds the next
           one (up to 8) and lands in it. */
        if(kind === 'qtype' && (value === 'chips' || value === 'rank')) openOption(line, 0);
        if(kind === 'opt' && enterJustPressed()){
          const options = parse(next).questions[0]?.options || [], j = +el.dataset.opt + 1;
          if(j < options.length && PLACEHOLDER_OPTION.test(options[j])) openOption(line, j);
          else if(j === options.length && options.length < 8) addAndOpenOption(line);
        }
        if(kind === 'addopt') addAndOpenOption(line, false);
      }
    },
  });

  const ws = initWorkspace({
    workspace: $('workspace'), tab: $('railtab'),
    preview: $('preview'), zoomHost: $('zoomctl'),
    initialCollapsed: true, collapsedLabel: 'Edit source', collapsedAriaLabel: 'Edit source', expandedLabel: 'Hide source',
    onCollapseChange(){ clearTimeout(hashTimer); hashTimer = setTimeout(writeHash, 100); },
  });

  function writeHash(){
    if(!shouldPersist()) return;
    const state = {t: editor.getText()};
    Object.assign(state, ws.railHash());
    writeHashState(targetHashState(state, transient ? inbound.meta : null));
  }
  /* One list, two places: #warns in the source rail, and (only where that rail is collapsed with no way to open it, the
     phone layout, decided in gauge/style.css) a copy under the hint, filled from the same array in the same call. */
  function renderWarnings(){
    const warnings = model ? model.warnings : [];
    renderWarningList($('warns'), warnings);
    renderWarningList($('warnsmirrorlist'), warnings);
    $('warnsmirrorhead').textContent = 'The source has ' + warnings.length + (warnings.length === 1 ? ' warning:' : ' warnings:');
    $('warnsmirror').hidden = !warnings.length;
  }
  let booted = false;
  function doRefresh(){
    if(!booted) return;   // nothing is drawn or saved before the start-up text is in the editor
    const text = editor.getText();
    model = parse(text);
    syncAppearance(model);
    const pv = $('preview');
    let out;
    if(!model.questions.length){
      out = '<p class="placeholder">' + (text.trim()
        ? 'No questions yet. Write one, for example “Weeks to migrate billing :: range weeks”.'
        : 'Type a question or load an example.') + '</p>';
    } else if(view === 'form' || view === 'participant'){
      out = '<div class="formpreview">' + renderForm(model, {editable: view === 'form'}) + '</div>';
    } else {
      const stats = sessionStats(model, sampleResponses(model));
      // the PREVIEW carries the narrow width (<520 ⇒ phone relayout); exports never do
      out = renderOverlay(model, stats, ctx(), {width: narrowWidth(pv), edit: true, sample: true}) + sampleReceipt(stats);
    }
    paint(out, REVEAL); lastOut = out;
    $('revealhead').textContent = '';
    renderWarnings();
    $('startbtn').disabled = !model.questions.length;
    if(!transient && shouldPersist()){
      if(activeSaved === null && rememberSource('gauge-src', text)) $('saveerror').textContent = '';   // a draft the browser will not keep is said in the status note
      if(activeSaved !== null){
        const list = loadSaved('gauge-saved');
        if(list[activeSaved]){
          list[activeSaved].src = text;
          $('saveerror').textContent = storeSaved('gauge-saved', list) ? '' : 'The saved question set did not update.';
        }
      }
    }
    clearTimeout(hashTimer);
    hashTimer = setTimeout(writeHash, 400);
  }
  const refresh = rafBatched(doRefresh);
  /* Appearance: the eight palettes and custom colours, written into the source; with none, the page's own colours */
  syncAppearance = wireAppearance({editor, refresh, plain: true, configRe: /^(title|names|palette|accent|paper|ink|verdict)\s*:/i, getModel: () => model});

  /* view toggle */
  function setView(v){
    view = v;
    for(const el of document.querySelectorAll('#zoomctl, #copypng, .stage .action-disclosure, .stage .actions .method')) el.hidden = v !== 'reveal';
    $('viewparticipant').classList.toggle('on', v === 'participant');
    $('viewparticipant').setAttribute('aria-pressed', String(v === 'participant'));
    $('viewhint').textContent = v === 'form' ? 'Select a question to edit its text. Use the type and unit controls to change the answer.' :
      v === 'participant' ? 'This is the participant form. Practice answers are not saved or sent.' :
      'Sample responses show how the results look.';
    $('viewform').classList.toggle('on', v === 'form');
    $('viewreveal').classList.toggle('on', v === 'reveal');
    $('viewform').setAttribute('aria-pressed', String(v === 'form'));
    $('viewreveal').setAttribute('aria-pressed', String(v === 'reveal'));
    lastOut = '';
    refresh();
  }
  $('viewform').addEventListener('click', () => setView('form'));
  $('viewparticipant').addEventListener('click', () => setView('participant'));
  $('viewreveal').addEventListener('click', () => setView('reveal'));
  wireFormEvents($('preview'));

  /* Ask your own: replace the document with one blank question, through the editor so Undo
     brings the previous one back, then land in the question text with the placeholder
     selected. A saved question set that was open is let go first — the blank must not be
     written into it. File > New leads here too. */
  function askYourOwn(){
    if(activeSaved !== null){ activeSaved = null; renderSaved(); }
    editor.setText(BLANK);
    setView('form');
    const line = parse(BLANK).questions[0].srcLine;
    void composeEip.openAt({kind: 'qtext', line}, {timeout: 1500});
  }
  $('askbtn').addEventListener('click', askYourOwn);

  /* examples */
  provide({blank: askYourOwn, examples: EXAMPLES.map(ex => ({name: ex.name, pick: () => editor.setText(ex.src)}))});
  mountAssistantItems({tool: 'gauge', editor});

  function leaveImport(text){
    transient = false;
    $('handoffstrip').hidden = true;
    history.replaceState(null, '', location.pathname);
    editor.setText(text || '');
  }
  function renderSaved(){
    renderSavedDisclosure($('savedrow'), loadSaved('gauge-saved'), {
      activeIndex: activeSaved, noun: 'question set',
      onLoad: (m, i) => { activeSaved = i; leaveImport(m.src); },
      onDelete: (m, i) => {
        if(!confirm('Delete saved question set “' + m.name + '”? This cannot be undone.')) return;
        const list = loadSaved('gauge-saved'); list.splice(i, 1);
        if(!storeSaved('gauge-saved', list)){ $('saveerror').textContent = 'The saved question set was not deleted.'; return; }
        const next = savedSelectionAfterDelete(activeSaved, i);
        if(next.restoreCurrent){
          let current = ''; try{ current = localStorage.getItem('gauge-src') || ''; }catch(e){}
          activeSaved = null; leaveImport(current);
        }else activeSaved = next.activeIndex;
        $('saveerror').textContent = ''; renderSaved();
      },
      onSave: () => {
      if(transient){ saveIncoming(); return; }
      const text = editor.getText(); if(!parse(text).questions.length) return;
      const list = loadSaved('gauge-saved');
      list.push({name: displayTitle(parse(text), 'Question set ' + (list.length + 1)).slice(0, 28), src: text});
      if(!storeSaved('gauge-saved', list)){ $('saveerror').textContent = 'The question set was not saved.'; return; }
      activeSaved = list.length - 1; $('saveerror').textContent = ''; renderSaved();
      },
    });
  }
  renderSaved();
  function saveIncoming(){
    if(!transient) return;
    const text = editor.getText(), list = loadSaved('gauge-saved');
    const name = displayTitle(parse(text), 'Imported question set').slice(0, 28);
    if(!storeSaved('gauge-saved', [...list, {name, src: text}])){
      $('saveerror').textContent = 'This browser did not save the draft.'; return;
    }
    activeSaved = list.length;
    $('saveerror').textContent = '';
    leaveImport(text); renderSaved();
  }
  $('saveimport').addEventListener('click', saveIncoming);
  $('returncurrent').addEventListener('click', () => {
    let text = ''; try{ text = localStorage.getItem('gauge-src') || ''; }catch(e){}
    activeSaved = null; leaveImport(text);
  });

  /* exports (sample reveal) */
  const svgString = () => (model && model.questions.length)
    ? sealed(renderOverlay(model, sessionStats(model, sampleResponses(model)), nat(), {sample: true})) : null;
  const slug = () => (model ? displayTitle(model, 'gauge') : 'gauge').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  wireExports({
    buttons: {dlsvg: $('dlsvg'), dlpng: $('dlpng'), copypng: $('copypng'), copymd: $('copymd')},
    getSvg: svgString,
    getMarkdown: () => (model && model.questions.length)
      ? sampleMarkdownSummary(model, sessionStats(model, sampleResponses(model))) : null,
    slug,
  });

  /* start session */
  $('startbtn').addEventListener('click', async () => {
    if(!model || !model.questions.length) return;
    const btn = $('startbtn');
    btn.disabled = true;
    btn.textContent = 'Starting';
    const id = randomHex(16), key = randomHex(16);
    const r = await relay.create(id, await sha256hex(key), model.names);
    if(!r.ok){
      btn.disabled = false;
      btn.textContent = 'Start session';
      $('starterr').textContent = (r.status === 429
        ? 'Too many sessions started. Wait 1 minute and try again.'
        : 'The server did not respond. No session was created. The preview still works. Check your connection and try again.');
      $('starterr').hidden = false;
      return;
    }
    await writeHashState({t: editor.getText(), id, key});   // the reload must not beat the async write
    location.reload();   // boot re-routes into console mode
  });

  /* theme + narrow/wide bucket flips re-render through the same loop */
  function rerender(){ lastOut = ''; refresh(); }
  onThemeChange(rerender); onFont(rerender);
  watchNarrowBucket($('preview'), rerender);

  /* boot */
  const invalidImport = hash && Object.prototype.hasOwnProperty.call(hash, 'x') && !inbound;
  let text = inbound ? inbound.text : (!invalidImport && hash && typeof hash.t === 'string' ? hash.t : '');
  const linked = text !== '';
  if(inbound){
    $('handofftitle').textContent = 'Draft from Map' + (inbound.meta.label ? ' · ' + inbound.meta.label : '');
    if(inbound.meta.returnTo){
      $('returnsource').href = inbound.meta.returnTo;
      $('returnsource').hidden = false;
    }
    $('handoffstrip').hidden = false;
  }
  mountRecentSave({getState:()=>({t:editor.getText(),e:ws.collapsed()?0:1}),note:'Questions only. The tool does not save live sessions or responses.'});
  if(hash) ws.restoreRail(hash.e);
  const workURL=new URL(location.href),workId=workURL.searchParams.get('work');
  if(workId){
    workURL.searchParams.delete('work');history.replaceState(history.state,'',workURL.pathname+workURL.search+workURL.hash);
    if(!hash){
      const list=loadSaved('gauge-saved'),index=list.findIndex(item=>workToken(item)===workId);
      if(index>=0){activeSaved=index;text=list[index].src;renderSaved();}
      else $('saveerror').textContent='This saved question set no longer exists.';
    }
  }
  if(!text){ try{ text = localStorage.getItem('gauge-src') || ''; }catch(e){} }
  if(!linked) unreadableLink(!!text);
  await houseFontOrTimeout(300);
  booted = true;
  if(text){ editor.setText(text); adoptExample(() => editor.getText(), EXAMPLES.map(ex => ex.src), linked); }
  else if(!autoloadExample(() => editor.setText(EXAMPLES[0].src), () => editor.getText(), EXAMPLES.map(ex => ex.src))) refresh();
}

/* ---------- mode routing ---------- */
(async function boot(){
  const hash = await readHashState();
  const mode = hash && hash.id ? (hash.key ? 'console' : 'participant') : 'compose';
  document.body.dataset.mode = mode;
  $('compose').hidden = mode !== 'compose';
  $('participant').hidden = mode !== 'participant';
  $('console').hidden = mode !== 'console';
  if(mode === 'compose') return initCompose(hash);
  withdraw();   // participants and the console see the title alone: no File, no Share
  const {initConsole, initParticipant} = await import('./session.js');
  const deps = {model: parse(hash.t || ''), text: hash.t || '', relay, ctx, nat, sealed, onFont, $, wireFormEvents};
  if(mode === 'console') initConsole({...deps, id: hash.id, key: hash.key});
  else initParticipant({...deps, id: hash.id});
})();

import {wireSyntaxTry} from '../assets/syntax-try.js';
