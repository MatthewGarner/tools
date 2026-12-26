/* Console + participant DOM wiring. All rendering/stats come from the pure modules. */
import {sessionStats, markdownSummary, mergeFinal, delphiStats, countLabel, verdictOf, delphiVerdictOf, orderLines, countNoun, discussionLine, receiptTitle} from './engine.js';
import {resolveVerdict} from '../assets/verdict-core.js';   // `verdict:` — the console headline must agree with the artefact band
import {fermiHandoff, fermiHandoffIssue} from './handoff.js';
import {handoffHref, handoffMeta} from '../assets/handoff.js';
import {renderForm, collectValues} from './render-form.js';
import {renderOverlay, overlayWidth} from './render-overlay.js';
import {startPoll, readable, randomHex} from './relay-client.js';
import {wireExports, announceExport} from '../assets/exports.js';
import {onThemeChange} from '../assets/app-common.js';
import {paintMetrics} from '../assets/verdict.js';
import {encodeHash} from '../assets/series.js';
import {watchNarrowBucket} from '../assets/narrow-width.js';
import {mountChange} from '../assets/change.js';
import {convergeParts} from './converge.js';
import {schemaFingerprint, draftKey, encodeDraft, decodeDraft} from './draft.js';
import {tryClipboardWrite, requestLock} from './safety.js';
import {esc} from '../assets/svg.js';
import {displayTitle} from './parse.js';

const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
export async function reviewGroup(model,first,second,round){
  const [{reviewBrief},{groupBrief}]=await Promise.all([import('../assets/workshop-review.js'),import('./brief.js')]);
  reviewBrief(groupBrief(model,first,second,round),
    t=>handoffHref('/case/',{t,e:0},handoffMeta('gauge','workshop-judgement','','/gauge/')));
}

const ENDED = 'This session has ended. A session lasts 24 hours.';

/* The SVG carries the verdict. The text receipt below is its accessible counterpart. */
const setHead = el => { if(el) el.textContent = ''; };
const resultReceipt = (stats, delphi = null) => '<section class="result-receipt" data-result-receipt aria-label="Text summary of results"><ol>' +
  stats.map((s, i) => {
    const d = delphi?.[i];
    const state = d ? d.headline : s.headline;
    const n = d ? d.n : s.n;
    return '<li><strong>' + esc(s.question.text) + '</strong><span>' + n + ' response' + (n === 1 ? '' : 's') + ' · ' + esc(state) + '</span></li>';
  }).join('') + '</ol></section>';
const discussionQueue = (stats, delphi = null) => {
  const discuss = stats.map((s, i) => ({s, i, d: delphi?.[i]})).filter(({s}) => s.discuss);
  const insufficient = stats.filter(s => s.n < 2).length;
  const lead = discuss[0];
  const copy = insufficient
    ? insufficient + ' question' + (insufficient === 1 ? ' has' : 's have') + ' fewer than 2 responses. This is not enough to assess agreement.'
    : lead ? 'Choose the order of discussion before you open round 2.'
    : 'No question needs discussion. Check who has not responded and check the assumptions before you commit.';
  return '<p class="discussion-queue">' + discussionLine(discuss.length) + ' · ' + esc(copy) + '</p>';
};
/* Copy order: one row per revealed ranking with at least two answers (one answer is
   not a pooled order). The text is the pooled order, one option per line. */
const rankCopy = stats => {
  const rows = stats.map((s, i) => ({s, i})).filter(({s}) => s.question.type === 'rank' && s.n >= 2 && s.order);
  if(!rows.length) return '';
  const btn = (i, camp, text, label) => '<button type="button" class="rc-btn" data-copy-order="' + i + '"' +
    (camp == null ? '' : ' data-camp="' + camp + '"') + ' aria-label="' + esc(label) + '">' + text + '</button>';
  return '<div class="rank-copy" data-rank-copy>' + rows.map(({s, i}) => {
    const q = esc(s.question.text);
    /* a split room offers the pooled order and each camp's own — and says which is which */
    const buttons = s.camps.length
      ? btn(i, null, 'Copy pooled order', 'Copy pooled order for question ' + (i + 1)) +
        s.camps.map((c, k) => btn(i, k, 'Copy the order of the ' + c.size, 'Copy the order of the ' + c.size + ' people in the ' + (k ? 'second' : 'first') + ' cluster for question ' + (i + 1))).join('')
      : btn(i, null, 'Copy order', 'Copy order for question ' + (i + 1));
    return '<div class="rc-row"><span class="rc-q">' + (i + 1) + '. ' + q + '</span><span class="rc-btns">' + buttons +
      '</span><span class="rc-note" role="status"></span></div>';
  }).join('') + '</div>';
};
const wiredCopy = new WeakSet();
const wireCopyOrder = (el, getStats) => {
  if(wiredCopy.has(el)) return;
  wiredCopy.add(el);
  el.addEventListener('click', async e => {
    const btn = e.target.closest('[data-copy-order]');
    if(!btn) return;
    const s = getStats()[+btn.dataset.copyOrder];
    if(!s || !s.order) return;
    const camp = btn.dataset.camp === undefined ? null : +btn.dataset.camp;
    const text = orderLines(s, camp);
    const row = btn.closest('.rc-row'), note = row.querySelector('.rc-note');
    const label = btn.dataset.label || (btn.dataset.label = btn.textContent);
    row.querySelector('.rc-fallback')?.remove();
    const copied = await tryClipboardWrite(navigator.clipboard, text);
    if(!copied){
      const ta = document.createElement('textarea');
      ta.className = 'rc-fallback';
      ta.readOnly = true;
      ta.rows = s.order.length;
      ta.value = text;
      ta.setAttribute('aria-label', 'Order, one option per line');
      row.appendChild(ta);
      ta.focus();
      ta.select();
    }
    btn.textContent = copied ? 'Copied' : 'Select order to copy';
    /* a copied order that the room did not agree on must not travel as a decision */
    note.textContent = copied ? (s.discuss ? 'Copied. The group did not agree on this order.' : 'Copied.') : '';
    clearTimeout(btn.__t);
    btn.__t = setTimeout(() => { btn.textContent = label; note.textContent = ''; }, copied && s.discuss ? 5000 : 1800);
  });
};
const paintResult = (el, svg, stats, delphi = null) => {
  wireCopyOrder(el, () => el.__stats);
  el.__stats = stats;
  el.innerHTML = svg + discussionQueue(stats, delphi) + rankCopy(stats) + '<details class="receipt-disclosure"><summary>' +
    receiptTitle(stats.length) + '</summary>' + resultReceipt(stats, delphi) + '</details>';
};
/* Honest console counts: the responses actually in (the same max the overlay
   header prints), the questions asked, and which round is on screen. */
const consoleCounts = (model, stats, delphi) => {
  const n = Math.max(0, ...stats.map(s => s.n));
  const q = model.questions.length;
  return [n + ' ' + countNoun(model, n) + ' in',
    q + ' question' + (q === 1 ? '' : 's'),
    delphi ? 'Delphi round 2' : ''];
};
const showOverlay = (el, headEl, model, responses, ctx, metEl) => {
  const stats = sessionStats(model, responses);
  paintResult(el, renderOverlay(model, stats, ctx(), {width: overlayWidth(el)}), stats);
  setHead(headEl);
  if(metEl) paintMetrics(metEl, displayTitle(model), consoleCounts(model, stats, false));
};
/* width only on screen (overlayWidth of the host element) — export paths omit it */
const delphiSvg = (model, r1, r2, ctx, width) =>
  renderOverlay(model, sessionStats(model, mergeFinal(r1, r2)), ctx(),
    {delphi: delphiStats(model, r1, r2), round1: sessionStats(model, r1), width});
/* the answers slide from round 1 to round 2, once, when round 2 is revealed in front of the reader */
const converge = (el, model, r1, ctx) => mountChange(el).play(convergeParts(model,
  renderOverlay(model, sessionStats(model, r1), ctx(), {width: overlayWidth(el)}), el.querySelector('svg')));
const setDelphiHead = (headEl, model, r1, r2, metEl) => {
  setHead(headEl);
  if(metEl) paintMetrics(metEl, displayTitle(model),
    consoleCounts(model, sessionStats(model, mergeFinal(r1, r2)), true));
};
const delphiMd = (model, r1, r2) =>
  markdownSummary(model, sessionStats(model, mergeFinal(r1, r2)), delphiStats(model, r1, r2));
const slugOf = model => displayTitle(model, 'gauge').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const sessionStatus = ($, text) => { $('csessionstatus').textContent = text; };

export function initConsole({model, text, relay, ctx, nat, sealed, onFont, $, id, key}){
  $('ctitle').textContent = displayTitle(model);
  let joinUrl = '';   // filled when the encode lands (~1ms) — the copy button reads the variable, never a stale capture
  $('copylink').disabled = true;
  encodeHash({t: text, id}).then(s => {
    joinUrl = location.origin + location.pathname + '#' + s;
    $('joinlink').value = joinUrl;
    $('copylink').disabled = false;
  }).catch(() => {
    $('joinlink').value = 'The join link is not ready. Reload the page and try again.';
  });
  $('copylink').addEventListener('click', async () => {
    if(!joinUrl) return;
    $('copylink').disabled = true;
    const copied = await tryClipboardWrite(navigator.clipboard, joinUrl);
    $('copylink').disabled = false;
    if(!copied){
      $('joinlink').focus();
      $('joinlink').select();
    }
    $('copylink').textContent = copied ? 'Copied' : 'Select link to copy';
    announceExport(copied ? 'Link copied. Paste it to the group.' : 'Copy blocked. The link is selected. Copy it by hand.', $('linkstatus'));
    setTimeout(() => { $('copylink').textContent = 'Copy'; }, 1800);
  });

  const counters = model.questions.map((q, i) => {
    const li = document.createElement('li');
    li.textContent = (i + 1) + '. ' + q.text + ': ';
    const b = document.createElement('b');
    b.textContent = '0';
    li.appendChild(b);
    li.append(' answered');
    $('cquestions').appendChild(li);
    return b;
  });

  let responses = null, responses2 = null, round = 1, poll2 = null;

  function renderCounts(data){
    $('ccount').textContent = countLabel(round, data);
    if(!(responses2 || (round === 1 && responses)))
      $('crole').textContent = 'Facilitator, gathering answers' + (round === 2 ? ' · round 2' : '') +
        ' · ' + plural(round === 2 ? (data.count2 || 0) : (data.count || 0), 'response');
    const answered = round === 2 ? data.answered2 : data.answered;
    (answered || []).forEach((n, i) => { if(counters[i]) counters[i].textContent = String(n); });
  }
  function showResults(resp){
    responses = resp;
    poll.stop();
    $('creveal').disabled = true;
    $('creveal').textContent = 'Revealed and locked';
    $('crevealactions').hidden = true;
    sessionStatus($, '');
    $('cquestions').hidden = true;
    $('ccount').hidden = true;
    showOverlay($('coverlay'), $('chead'), model, responses, ctx, $('cmetrics'));
    $('cexports').hidden = false;
    $('cround2wrap').hidden = false;
    $('cendarea').hidden = false;
    $('crole').textContent = 'Facilitator, round 1 · ' + plural(Math.max(0, ...sessionStats(model, responses).map(s => s.n)), 'response') + ' · revealed and locked';
    refreshHandoff();
    requestAnimationFrame(() => { $('coverlay').tabIndex = -1; $('coverlay').focus(); });
  }
  function showResults2(r1resp, r2resp, live = false){
    responses = r1resp;
    responses2 = r2resp;
    if(poll2) poll2.stop();
    $('creveal').disabled = true;
    $('creveal').textContent = 'Round 2 revealed and locked';
    $('crevealactions').hidden = true;
    sessionStatus($, '');
    $('cquestions').hidden = true;
    $('ccount').hidden = true;
    const ds = delphiStats(model, responses, responses2);
    paintResult($('coverlay'), delphiSvg(model, responses, responses2, ctx, overlayWidth($('coverlay'))),
      sessionStats(model, mergeFinal(responses, responses2)), ds);
    if(live) converge($('coverlay'), model, responses, ctx);
    setDelphiHead($('chead'), model, responses, responses2, $('cmetrics'));
    refreshHandoff();
    $('cendarea').hidden = false;
    $('crole').textContent = 'Facilitator, round 2 · ' + plural(Math.max(0, ...sessionStats(model, mergeFinal(responses, responses2)).map(s => s.n)), 'response') + ' · revealed and locked';
    requestAnimationFrame(() => { $('coverlay').tabIndex = -1; $('coverlay').focus(); });
  }

  const mkPoll = () => startPoll({
    tick: async () => readable(await relay.status(id)),
    onUpdate(r){
      if(r.status === 404){
        $('ccount').textContent = ENDED;
        $('creveal').disabled = true;
        return false;
      }
        sessionStatus($, '');
      const waiting = round === 2;   // round 2 was already open here, so its reveal is news
      if(round === 1 && r.data.round === 2){
        /* console reloaded mid-round-2: restore state from the relay */
        round = 2;
        responses = r.data.responses || responses;
        if(responses) showOverlay($('coverlay'), $('chead'), model, responses, ctx, $('cmetrics'));
        $('cexports').hidden = false;
        $('cround2wrap').hidden = true;
        $('cendarea').hidden = false;
        $('cquestions').hidden = false;
        $('ccount').hidden = false;
        $('crevealactions').hidden = false;
        $('creveal').disabled = false;
        $('creveal').textContent = 'Reveal round 2';
      }
      renderCounts(r.data);
      if(round === 2){
        if(r.data.revealed2){ showResults2(r.data.responses, r.data.responses2, waiting); return false; }
        return true;
      }
      if(r.data.revealed){ showResults(r.data.responses); return false; }   // stop at reveal
      return true;
    },
    onError(){ sessionStatus($, 'Reconnecting…'); },
  });
  const poll = mkPoll();
  /* Reveal, round transition and deletion all mutate the same relay session.
     One shared lock prevents conflicting or duplicated requests. */
  const actionRequests = requestLock([$('creveal'), $('cround2'), $('cend')]);

  /* two-step reveal: arm, then commit (works for whichever round is live) */
  let armed = false, armTimer = null;
  $('creveal').addEventListener('click', async () => {
    if(round === 2 ? responses2 : responses) return;
    const label = round === 2 ? 'Reveal round 2' : 'Reveal to the group';
    if(!armed){
      armed = true;
      $('creveal').textContent = 'Click again to reveal and lock';
      armTimer = setTimeout(() => {
        armed = false;
        $('creveal').textContent = label;
      }, 4000);
      return;
    }
    clearTimeout(armTimer);
    armed = false;
    const attempt = await actionRequests.run(() => relay.reveal(id, key));
    if(!attempt.started) return;
    const r = attempt.value;
    if(!r.ok){
      $('creveal').textContent = label;
      sessionStatus($, r.status === 404 ? ENDED : 'Reveal failed. Try again.');
      return;
    }
    renderCounts(r.data);
    if(round === 2) showResults2(r.data.responses, r.data.responses2, true);
    else showResults(r.data.responses);
  });

  /* Delphi round 2: same two-step arm as reveal/end */
  let r2Armed = false, r2Timer = null;
  $('cround2').addEventListener('click', async () => {
    if(round === 2) return;
    if(!r2Armed){
      r2Armed = true;
      $('cround2').textContent = 'Click again to open round 2';
      r2Timer = setTimeout(() => {
        r2Armed = false;
        $('cround2').textContent = 'Open round 2 (Delphi)';
      }, 4000);
      return;
    }
    clearTimeout(r2Timer);
    const attempt = await actionRequests.run(() => relay.round2(id, key));
    if(!attempt.started) return;
    const r = attempt.value;
    if(!r.ok){
      r2Armed = false;
      $('cround2').textContent = 'Open round 2 (Delphi)';
      sessionStatus($, r.status === 404 ? ENDED : 'Round 2 did not open. Try again.');
      return;
    }
    round = 2;
    $('cround2wrap').hidden = true;
    $('crole').textContent = 'Facilitator, gathering answers · round 2';
    $('cquestions').hidden = false;
    $('ccount').hidden = false;
    counters.forEach(b => { b.textContent = '0'; });
    $('ccount').textContent = 'Round 2 is open. Tell the group to revise and submit again.';
    $('creveal').disabled = false;
    $('creveal').textContent = 'Reveal round 2';
    $('crevealactions').hidden = false;
    poll2 = mkPoll();
  });

  $('groupbrief').onclick=()=>responses&&reviewGroup(model,responses,responses2,round);

  function currentHandoff(issue = false){
    if(responses2){
      const stats = sessionStats(model, mergeFinal(responses, responses2));
      const delphi = delphiStats(model, responses, responses2);
      return issue ? fermiHandoffIssue(model, stats, delphi) : fermiHandoff(model, stats, delphi);
    }
    const stats = responses ? sessionStats(model, responses) : [];
    return issue ? fermiHandoffIssue(model, stats) : responses ? fermiHandoff(model, stats) : null;
  }
  function refreshHandoff(){
    const h = currentHandoff();
    $('tofermi').hidden = !h;
    const note = h ? '' : currentHandoff(true);
    $('fermiDraftNote').hidden = !(h || note);
    $('fermiDraftNote').textContent = note ||
      'A group range is an elicited assumption. It is not a calibrated 90% belief. Fermi asks you to restate or adopt every range before it runs.';
  }
  $('tofermi').addEventListener('click', async () => {
    const h = currentHandoff();
    if(!h) return;
    const href = await handoffHref('/fermi/', h,
      /* Never embed a facilitator key from the live-session URL in a Fermi
         link that may be copied. The return stays useful without widening
         access to the source session. */
      handoffMeta('gauge', 'range-estimate', displayTitle(model, 'Group estimates'), '/gauge/'));
    if(href) location.href = href;
    else sessionStatus($, 'This result is too large to open in Fermi. Export it.');
  });

  wireExports({
    buttons: {dlsvg: $('dlsvg2'), dlpng: $('dlpng2'), copypng: $('copypng2'), copymd: $('copymd2')},
    status: $('exportstatus2'),
    getSvg: () => sealed(responses2 ? delphiSvg(model, responses, responses2, nat)
      : responses ? renderOverlay(model, sessionStats(model, responses), nat()) : null),
    getMarkdown: () => responses2 ? delphiMd(model, responses, responses2)
      : responses ? markdownSummary(model, sessionStats(model, responses)) : null,
    slug: () => slugOf(model) + (responses2 ? '-delphi' : ''),
  });

  /* end session early: same two-step arm; deletes the relay entry, exports stay usable */
  let endArmed = false, endTimer = null;
  $('cend').addEventListener('click', async () => {
    if(!endArmed){
      endArmed = true;
      $('cend').textContent = 'Click again to delete the responses';
      endTimer = setTimeout(() => {
        endArmed = false;
        $('cend').textContent = 'End session now';
      }, 4000);
      return;
    }
    clearTimeout(endTimer);
    const attempt = await actionRequests.run(() => relay.end(id, key));
    if(!attempt.started) return;
    const r = attempt.value;
    if(!r.ok && r.status !== 404){
      endArmed = false;
      $('cend').textContent = 'End session now';
      sessionStatus($, 'The session did not end. Try again.');
      return;
    }
    $('cend').disabled = true;
    $('cend').textContent = 'Session ended';
    sessionStatus($, 'The server has deleted the responses. Exports still work in this tab.');
  });

  const repaint = () => {
    if(responses2){
      const ds = delphiStats(model, responses, responses2);
      paintResult($('coverlay'), delphiSvg(model, responses, responses2, ctx, overlayWidth($('coverlay'))),
        sessionStats(model, mergeFinal(responses, responses2)), ds);
    }
    else if(responses) showOverlay($('coverlay'), $('chead'), model, responses, ctx, $('cmetrics'));
  };
  onThemeChange(repaint); onFont(repaint);
  watchNarrowBucket($('coverlay'), repaint);   // phone rotation / resize re-lays-out
}

export function initParticipant({model, relay, ctx, onFont, $, id, wireFormEvents}){
  $('ptitle').textContent = displayTitle(model);
  $('pform').innerHTML = renderForm(model);
  wireFormEvents($('pform'));

  let pid = null;
  try{ pid = localStorage.getItem('gauge-pid-' + id); }catch(e){}
  if(!pid){
    pid = randomHex(16);
    try{ localStorage.setItem('gauge-pid-' + id, pid); }catch(e){}
  }

  let lastResponses = null, lastDelphi = null;
  const fingerprint = schemaFingerprint(model);
  let participantRound = 1, editRevision = 0, applyingDraft = false, locked = false;
  const syncRoundState = data => {
    activateRound(data.round);
    locked = data.round === 2 ? !!data.revealed2 : !!data.revealed;
    for(const control of $('pform').querySelectorAll('input, button')) control.disabled = locked;
    $('psubmit').disabled = locked;
    $('psubmit').textContent = locked ? 'Responses locked' : data.round === 2 ? 'Submit round 2' : 'Submit';
    $('pintro').textContent = locked
      ? 'Round ' + participantRound + ' is revealed and locked. You cannot change answers in this round. Select View results to check for a new round.'
      : data.round === 2 ? 'Round 2 is open. Revise your answers or keep them. Kept answers carry forward.'
      : 'Answer privately. Nobody sees your answers until the facilitator reveals them all together, and you can edit them until then.';
  };

  const readFields = () => [...$('pform').querySelectorAll('input[data-part]')].map(el => ({
    q: +el.closest('.q').dataset.q,
    part: el.dataset.part,
    opt: el.dataset.opt !== undefined ? +el.dataset.opt : undefined,
    value: el.value,
    touched: el.dataset.touched === '1',
  }));
  const readName = () => {
    const el = $('pform').querySelector('[data-name]');
    return el ? el.value : '';
  };
  const storedDraft = round => {
    try{
      return decodeDraft(localStorage.getItem(draftKey(id, round, fingerprint)), round, fingerprint);
    }catch(e){
      return null;
    }
  };
  const writeDraft = (round, fields = readFields(), name = readName()) => {
    try{
      localStorage.setItem(draftKey(id, round, fingerprint),
        encodeDraft({round, fingerprint, fields, name}));
    }catch(e){}
  };
  const applyDraft = draft => {
    if(!draft) return false;
    applyingDraft = true;
    const fields = new Map(draft.fields.map(f =>
      [f.q + ':' + f.part + ':' + (f.opt === undefined ? '' : f.opt), f]));
    for(const el of $('pform').querySelectorAll('input[data-part]')){
      const q = +el.closest('.q').dataset.q;
      const key = q + ':' + el.dataset.part + ':' +
        (el.dataset.opt === undefined ? '' : +el.dataset.opt);
      const field = fields.get(key);
      if(!field) continue;
      el.value = field.value;
      el.dispatchEvent(new Event('input', {bubbles: true}));
      /* wireFormEvents marks probability sliders touched on every input; put
         the persisted semantic state back after refreshing its output. */
      el.dataset.touched = field.touched ? '1' : '0';
    }
    const name = $('pform').querySelector('[data-name]');
    if(name) name.value = draft.name;
    applyingDraft = false;
    editRevision = 0;
    return true;
  };
  /* A round-2 draft wins on an untouched reload. If the relay response arrives
     after typing begins, the live (newer) form is carried forward instead. */
  const activateRound = next => {
    if(next !== 2 || participantRound === 2) return;
    const live = {fields: readFields(), name: readName()};
    const nextDraft = storedDraft(2);
    participantRound = 2;
    if(nextDraft && editRevision === 0) applyDraft(nextDraft);
    else writeDraft(2, live.fields, live.name);
  };

  /* chips wiring: steppers (±5, clamped so the question total can't exceed 100) and
     a live "N left" remainder that reddens off 100. Wrong sums are surfaced by
     collectValues/markErrors on submit, exactly like range errors. */
  const chipSum = qEl => [...qEl.querySelectorAll('input[data-part="chip"]')]
    .reduce((s, el) => s + (+el.value || 0), 0);
  $('pform').addEventListener('click', e => {
    const btn = e.target.closest('.chipstep');
    if(!btn) return;
    const qEl = btn.closest('.q'), input = btn.closest('.chiprow').querySelector('input[data-part="chip"]');
    const others = chipSum(qEl) - (+input.value || 0);
    input.value = Math.max(0, Math.min(100 - others, (+input.value || 0) + 5 * +btn.dataset.dir));
    input.dispatchEvent(new Event('input', {bubbles: true}));
  });
  $('pform').addEventListener('input', e => {
    if(e.target.dataset.part !== 'chip') return;
    const qEl = e.target.closest('.q'), left = qEl.querySelector('.chipsleft');
    const sum = chipSum(qEl);
    if(left){ left.textContent = String(100 - sum); left.classList.toggle('over', sum !== 100); }
  });
  applyDraft(storedDraft(1));
  $('pform').addEventListener('input', () => {
    if(applyingDraft) return;
    editRevision++;
    writeDraft(participantRound);
  });
  /* One load-time check chooses the authoritative round; participants still do
     not poll, and results remain explicitly on-demand. */
  const roundReady = relay.status(id).then(r => {
    if(r.ok) syncRoundState(r.data);
    return r;
  });
  /* back at the page after a reveal: one throttled status read (not a poll), then say what is true */
  let lastLook = Date.now();
  const lookAgain = async () => {
    if(document.visibilityState === 'hidden' || Date.now() - lastLook < 3000) return;
    lastLook = Date.now();
    const wasLocked = locked, wasRound = participantRound, r = await relay.status(id);
    if(!r.ok) return;
    syncRoundState(r.data);
    if(locked !== wasLocked || participantRound !== wasRound) say('');   // the old "Submitted — you can edit…" / "Not revealed yet" no longer holds
  };
  window.addEventListener('focus', lookAgain);
  document.addEventListener('visibilitychange', lookAgain);
  function markErrors(errors){
    for(const qEl of $('pform').querySelectorAll('.q[data-q]')){
      const err = errors.find(e => e.q === +qEl.dataset.q);
      const line = qEl.querySelector('.qerr');
      if(line){ line.hidden = !err; line.textContent = err ? err.msg : ''; }
      qEl.classList.toggle('haserr', !!err);
    }
  }
  const say = (msg, tone) => {
    const el = $('pstatus');
    el.textContent = msg;
    el.classList.toggle('ok', tone === 'ok');
    el.classList.toggle('err', tone === 'err');
  };

  $('psubmit').addEventListener('click', async () => {
    const btn = $('psubmit');
    if(btn.disabled) return;
    btn.disabled = true;
    await roundReady;
    if(locked) return;
    const {values, errors, answered} = collectValues(model, readFields());
    markErrors(errors);
    $('perr').hidden = true;
    if(errors.length){ btn.disabled = false; return; }
    if(!answered){
      $('perr').textContent = 'Answer at least one question before you submit.';
      $('perr').hidden = false;
      btn.disabled = false;
      return;
    }
    const payload = {participantId: pid, values};
    if(model.names){
      const name = ($('pform').querySelector('[data-name]') || {value: ''}).value.trim();
      if(!name){
        $('perr').textContent = 'This session asks for your name.';
        $('perr').hidden = false;
        btn.disabled = false;
        return;
      }
      payload.name = name;
    }
    const r = await relay.submit(id, payload);
    btn.disabled = false;
    if(r.ok){
      say('✓ Submitted. You can edit your answers until the facilitator reveals them.', 'ok');
      btn.textContent = '✓ Submitted';
      setTimeout(() => { if(!locked) btn.textContent = 'Update answers'; }, 1600);
    }
    else if(r.status === 409){
      syncRoundState({round: participantRound, revealed: true, revealed2: participantRound === 2});
      say('Responses are locked for this round. Select View results to check for a new round.', 'err');
    }
    else if(r.status === 404) say(ENDED, 'err');
    else say('Submit failed. No answer was lost. Check your connection and select Submit again.', 'err');
  });

  /* single on-demand GET — participants never poll */
  $('pview').addEventListener('click', async () => {
    const r = await relay.status(id);
    if(r.status === 404) return say(ENDED);
    if(!r.ok) return say('The server did not respond. Try again.');
    syncRoundState(r.data);
    if(!r.data.revealed)
      return say('Not revealed yet. ' + r.data.count + ' response' + (r.data.count === 1 ? '' : 's') + ' so far.');
    if(r.data.round === 2 && r.data.revealed2){
      const news = !lastDelphi;
      lastDelphi = {r1: r.data.responses, r2: r.data.responses2};
      lastResponses = null;
      say('');
      const ds = delphiStats(model, lastDelphi.r1, lastDelphi.r2);
      paintResult($('presult'), delphiSvg(model, lastDelphi.r1, lastDelphi.r2, ctx, overlayWidth($('presult'))),
        sessionStats(model, mergeFinal(lastDelphi.r1, lastDelphi.r2)), ds);
      if(news) converge($('presult'), model, lastDelphi.r1, ctx);
      setDelphiHead($('phead'), model, lastDelphi.r1, lastDelphi.r2);
      return;
    }
    lastResponses = r.data.responses;
    lastDelphi = null;
    say(r.data.round === 2
      ? 'Round 2 is open. The round 1 spread is below. Revise your answers above and select Submit again, or keep them. Kept answers carry forward.'
      : '');
    showOverlay($('presult'), $('phead'), model, lastResponses, ctx);
  });

  const repaint = () => {
    if(lastDelphi){
      const ds = delphiStats(model, lastDelphi.r1, lastDelphi.r2);
      paintResult($('presult'), delphiSvg(model, lastDelphi.r1, lastDelphi.r2, ctx, overlayWidth($('presult'))),
        sessionStats(model, mergeFinal(lastDelphi.r1, lastDelphi.r2)), ds);
      setDelphiHead($('phead'), model, lastDelphi.r1, lastDelphi.r2);
    }
    else if(lastResponses) showOverlay($('presult'), $('phead'), model, lastResponses, ctx);
  };
  onThemeChange(repaint); onFont(repaint);
  watchNarrowBucket($('presult'), repaint);   // phone rotation / resize re-lays-out
}
