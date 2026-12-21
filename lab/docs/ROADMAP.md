# Thinking Lab roadmap

Updated 21 December 2026. This is the working plan for improving the suite, incorporating Matthew’s portfolio review and the subsequent cutting decisions. Update it as implementation and feedback change the plan; earlier delivery records describe what shipped at the time.

## Finding experiments

Implemented 21 December 2026, awaiting publication. The Lab identifies its experimental subset and links to the full Tools catalogue. [Delivery evidence](ROADMAP-DELIVERY.md#finding-experiments)

## Teams on phones

Implemented 14 December 2026, awaiting publication. The first capability can be moved without scrolling past setup. [Delivery evidence](ROADMAP-DELIVERY.md#teams-on-phones)

## House face (built, not published)

The Lab interface uses the tool pages' DM Sans and control shapes on every route, the gallery and About; Newsreader is kept for the lede, Guide, Method and long-form reading, About and the gallery's intro and card descriptions. Built on branch `worktree-lab-brand`; exports and article embeds are unchanged and listed in the delivery notes as still carrying their own typefaces.

## Workplace models

Matthew approved shipping six new models and two Teams extensions on 3 October, starting from the latest main. Implementation and evidence are tracked in [Workplace models](WORKPLACE-MODELS.md). This authorisation supersedes the earlier pause on new experiments. The release includes the current article-view standard and personal saved-work integration.

## Regular personal use

Matthew approved this next pass on 3 October, starting from the latest main. No new tools or cross-tool workflows are included.

| Work | Status | Completion criterion |
|---|---|---|
| Find and resume work | Implemented — [evidence](REGULAR-WORK-DELIVERY.md) | The catalogue exposes existing local work with clear distinctions between editable work, saved copies and comparison baselines; origin boundaries remain explicit. |
| Alternatives comparison | Implemented — [evidence](REGULAR-WORK-DELIVERY.md) | Compare options against individual criteria and constraints, keeping reasons and unknowns visible and requesting review when the basis changes. |
| Working controls and space | Implemented — [evidence](REGULAR-WORK-DELIVERY.md) | Consistent New, My work, Undo, save status and export meanings; compact Lab headers make working surfaces visible sooner on desktop and phone. |
| Intervention test attempts | Implemented — [evidence](REGULAR-WORK-DELIVERY.md) | Dated attempts retain their original expectations, subsequent observations and review decisions through source changes, Undo and export. |
| Catalogue access | Implemented — [evidence](REGULAR-WORK-DELIVERY.md) | Explicit local favourites and useful search vocabulary make frequently used tools easy to find. |

The 3 October audit corrected catalogue resume in Constraint playground and
Analogy workshop; the fix is implemented and awaiting release ([evidence](REGULAR-WORK-DELIVERY.md)).

Published starting point: 24 experiments. The 2 October release had 17 active experiences, two archived models and five earlier scaffolds. Target: approximately 17 distinct experiences, achieved by retiring two prototypes and absorbing five standalone tools. The roadmap is delivered and published as of 2 October 2026. The table links each completed change to its evidence. Pause new experiments while Matthew reviews the improved collection.

## Build order

| Order | Work | Status | Completion criterion |
|---|---|---|---|
| 1 | Retire Local wins (M08) and the current Exploration versus delivery (M03) from the main bench | Published 2 Oct — [evidence](ROADMAP-DELIVERY.md#retirement-and-predictions) | Gallery and primary navigation distinguish active tools from archived prototypes; existing links, source and saved work remain accessible. |
| 2 | Correct Predictions (M09) | Published 2 Oct — [evidence](ROADMAP-DELIVERY.md#retirement-and-predictions) | Sharing, update speed and noise are independently controlled. Matched comparisons hold other assumptions constant, so common information is not confused with fast reactions. |
| 3 | Deepen Reliability (M11) | Published 2 Oct — [evidence](ROADMAP-DELIVERY.md#reliability-comparison) | The existing BESS scenario supports comparing proposed improvements, explaining their dependencies, and capturing a decision with assumptions and evidence still needed. |
| 4 | Combine Reframing (S01) and Questions (S11) | Published 2 Oct — [evidence](ROADMAP-DELIVERY.md#reframing-and-questions) | A situation leads to questions, alternative frames and different possible actions in one workspace, with progressive prompts and meaningful connections between cards. |
| D | Align the whole suite with Matthew’s personal website | Published 2 Oct — [evidence](ROADMAP-DELIVERY.md#personal-website-design-language) | All routes, canvases, charts and controls use the website’s fonts and palette, extended consistently for model states. Desktop and phone journeys remain usable. |
| 5 | Bring Three Answers (S06) and Disagreement (S12) into an alternatives workspace based on Objections (S07) | Published 2 Oct — [evidence](ROADMAP-DELIVERY.md#alternatives-consolidation) | Generating options, responding to concerns and reconciling proposals are entry points into the same comparison of mechanisms, benefits, costs and assumptions. |
| 6 | Combine Possibility Mixer (S02) and Territory (S08) | Published 2 Oct — [evidence](ROADMAP-DELIVERY.md#mixer-and-territory) | Generation and coverage mapping use the same collection of ideas; moving between them retains context. |
| 7 | Make Family Tree (S10) a shared capability | Published 2 Oct — [evidence](ROADMAP-DELIVERY.md#shared-idea-ancestry) | Scaffolds retain branches, parent ideas, reasons for change and source snapshots without requiring a separate destination. |

The earlier roadmap is published. The approved regular-use pass above is implemented; its pull request carries verification and publication status.

## What we are cutting

**Local wins:** the invented payoff table carries too much of the lesson. Stop polishing this version. Revisit only with a substantially better way to construct and challenge causal relationships, costs and incentives.

**Exploration versus delivery:** allocating generic effort invites optimisation of abstract coefficients. A future replacement should centre on choosing hypotheses, experiments and delivery bets, showing what each teaches and when it changes a decision. A replacement is not currently queued.

Three Answers, Disagreement, Questions, Territory and Family Tree lose their standalone status only when their useful capabilities and existing work have a functioning home. Consolidation is not permission to delete them first.

**Intervention Ladder (S05) is retained as Intervention workbench:** its focused pass now connects explicit causal relationships to expected observations, rival explanations and compared tests. The six intervention types remain optional prompts. Reframing explores interpretations; this workbench designs a test of a proposed relationship. The collection stays at 17.

## Reliability depth pass

Build on the existing dependency canvas and BESS example rather than adding a duplicate scenario. Compare several improvements, including redundancy, component improvements, simpler dependencies and fallback arrangements. Make any cost or effort assumptions explicit and editable; do not imply calibrated investment advice.

Explain why an improvement works through the dependencies it changes or retains. Clarify what the availability figures refer to; do not silently introduce repair times, switching behaviour or other dynamics absent from the model. Capture the decision, critical assumptions and unanswered questions alongside the comparison.

Success: a ten-minute session helps Matthew prepare a real product discussion and produces a better question or a changed decision.

## Subsequent improvements

The retained improvements below are delivered. Priorities guided worthwhile investment; Delay was deliberately maintained without adding scenarios.

| Priority | Experiment | Worthwhile next change |
|---|---|---|
| High · Published | Flexibility (M04) | Trace blocked choices to promises and their acceptance times; compare commitment policies × price notice on matched days. Published 2 Oct — [evidence](ROADMAP-DELIVERY.md#flexibility-promises-and-information). |
| High · Published | Commitment spiral (M01) | Focused one-lever comparison at two start weeks, with selectable mechanism traces and the full controls retained progressively. Published 2 Oct — [evidence](ROADMAP-DELIVERY.md#commitment-intervention-timing). |
| High · Published | Teams (M02) | Editable demand, serial routes and effort; saved arrangements replay under the same workload and assumptions. Published 2 Oct — [evidence](ROADMAP-DELIVERY.md#teams-workloads-and-arrangements). |
| High · Published | Constraints (S03) | Practical alternatives retain counterfactual sources, branches and individual fit reviews against real limits. Published 2 Oct — [evidence](ROADMAP-DELIVERY.md#constraints-practical-adaptations). |
| High · Published | Analogy (S04) | Explicit target interactions, conditions and failure points feed independent adaptations with relationship responses, source records and branching. Published 2 Oct — [evidence](ROADMAP-DELIVERY.md#analogy-relationships-and-adaptations). |
| High · Published | Scenes (S09) | Independent person, information and timing variations retain ancestry, contextual fit reviews and a comparison leading to a chosen rehearsal. Published 2 Oct — [evidence](ROADMAP-DELIVERY.md#scenes-context-and-intervention-fit). |
| Medium · Published | Knowledge (M07) | Several coaching periods, finite shared time, temporary absences and editable demand support matched resilience comparisons. Published 2 Oct — [evidence](ROADMAP-DELIVERY.md#knowledge-coaching-and-resilience). |
| Medium · Published | Exceptions (M06) | Independent effort estimates and finite quarter budgets expose named core work displaced by exception obligations; impossible policies are marked infeasible. Published 2 Oct — [evidence](ROADMAP-DELIVERY.md#exceptions-capacity-and-displaced-work). |
| Medium · Published | Adoption (M12) | Matched-degree networks, hub and custom connections, equal-size pilot placements and per-person comparisons expose who adopts and why. Published 2 Oct — [evidence](ROADMAP-DELIVERY.md#adoption-networks-and-pilot-placement). |
| Retain · Published | Intervention workbench (S05) | Explicit causal relationships, contextual reviews and branched interventions support comparing tests against rival explanations. Published 2 Oct — [evidence](ROADMAP-DELIVERY.md#interventions-causal-hypotheses-and-tests). |
| Selective · Published | Accuracy (M10) | Three decision contexts vary trigger direction and error consequences while replaying the same allocations under matched assumptions. Published 2 Oct — [evidence](ROADMAP-DELIVERY.md#accuracy-decision-contexts). |
| Maintain · Reviewed | Delay (M05) | Steering, delayed observation and matched feedback-rule comparison remain distinct and useful. No new scenario needed; browser and mechanism checks passed 2 Oct — [evidence](ROADMAP-DELIVERY.md#delay-maintenance-review). |

## Rules for each increment

- Organise entry points around the question someone wants to explore. Reveal detail progressively; avoid making a large form the price of entry.
- Moving, connecting, assigning or sequencing must change the reasoning. Retain labelled keyboard, click and touch alternatives, usable scrolling and focus through edits.
- Preserve routes and stored-work formats. Consolidation must retain original material, alternatives, ancestry, Undo and portable exports; verify migration with existing saved examples before retiring an entry point.
- Carry an idea’s context and source when moving it between tools. Keep shared changes limited to what their actual consumers need.
- Use exposed, challengeable mechanisms and matched scenarios. Test consequential mechanism changes and exercise changed journeys in the actual app on desktop and phone.

Update an item to **In progress**, **Implemented**, **Published** or **Deferred** as appropriate. Implemented means the relevant checks passed; Published means deployment succeeded. Record the date and a link to delivery evidence with completed work. Record Matthew’s feedback and any changed decision here, keeping one current plan rather than appending competing roadmaps.

## Findings affecting the plan

2 October: the corrected Predictions model confirms that noiseless shared and separate estimates are identical when their starting values and update rates match. Keep this counterexample visible. A single noise sample must not become another predetermined lesson; users can replay other samples. Old saves are retained separately because correcting the mechanism changes their results.

2 October: Reliability comparisons need a shared definition of a successful service request. Added that definition to the model and each saved design; withhold gains across different definitions. Effort remains an editable assumption rather than a computed recommendation. The fallback example explicitly includes its own measurement dependency. These changes deepen the existing static model without claiming to simulate switching or repair.

2 October: question inversion should not manufacture an opposite to an interrogative sentence. New branches retain their parent and ask the user to name the premise being challenged. The combined Reframing board connects questions to frames as opening or challenging them, with detail opened progressively. Question-to-frame and frame-to-frame creation retain source snapshots; this is the first concrete use of shared ancestry intent, without prematurely retiring Family Tree.

Next: deliver the approved regular-personal-use pass above; retain the published consolidation evidence below.

2 October: Matthew prioritised matching his personal website before further consolidation, and authorised extending that language where the tools need it. The website repo supplies Oswald/Newsreader, warm paper and purple, and charcoal/lime dark mode. Add shared semantic colours for model states, retain the useful working geometry, and make this the foundation for remaining roadmap work.

2 October: the alternatives consolidation now keeps one collection across generation, concerns and opposing proposals. A comparison can show up to four options at a time without deleting the rest. Borrowed benefits and branches retain snapshots; source changes request review without rewriting prior reasoning. Copying earlier workspaces preserves an unchanged source record and leaves original saved bytes alone. Criteria stay visible in a compact, expandable summary so comparison is reached sooner.

2 October: Mixer and Territory now use one collection, with generation and coverage as views. Any two dimensions can form a map; gap notes survive switching or transposing axes. Moving or renaming a classification requests a fit review while preserving written mechanisms and original ingredients. Gap-led candidates retain the note that prompted them. Legacy captures only gain placements from exact, unambiguous label matches. Territory copies retain partial placements and full-length writing; dimensions still holding concepts or notes cannot be deleted silently.

2 October: Family Tree’s generation view, parking, branching and deliberate two-parent combinations now live in Alternatives and Mixer through shared snapshot and rendering helpers. Alternatives accepts all 24 concepts from an earlier tree, including original parent wording, reasons, ingredients, parked status and comparison selection; its collection limit is now 32. Reframing exposes an explicit reason for branching and the full source record. Branch snapshots are flat, so deep histories do not recursively inflate each new child. Oversized derived work is rejected before replacing saved work. The remaining scaffold passes will apply this capability to their own meaningful variations.

2 October: Flexibility’s useful counterfactual is local feasibility at actual stock and time. Releasing a promise in the explorer must not pretend to rewind earlier energy use or refund revenue. The explorer identifies all smallest release sets and distinguishes joint constraints from physical impossibility. Perfect one-hour price notice is an explicit experimental condition, with an exposed preparation rule shared by both commitment policies; future offers stay hidden. Day 2 changes the open policy’s result, while day 14 changes neither policy. Keep these counterexamples instead of implying that extra information always changes a decision. Full historical branching is unnecessary for this increment; existing whole-day replays remain the way to change earlier actions.

2 October: Commitment timing must vary only the chosen lever, including when other future policies are already scheduled. The new focused view freezes that reference and preserves the custom course separately. Its causal trace shows computed intermediate quantities without claiming to decompose the total effect. Capacity is explicitly the following week’s consequence of ending fatigue. Equal start weeks agree; under lighter demand an earlier reduction in promises loses useful output. Keep declined work beside output, and keep detailed policy construction available below the first view.

2 October: Teams’ editable presets preserve their exact seeded jobs. Saved arrangements freeze membership and names, while active demand and shared assumptions re-evaluate every arrangement together. Keep unfinished work beside completed-only lead time. Requested effort versus full-period capacity is a diagnostic, not evidence that capacity is usable at the right moment. Headcount and specialist skills remain fixed; this pass makes workload hypotheses challengeable without implying calibrated staffing advice.

2 October: returning a constraint to the board is not itself a feasibility check. Constraints now separates the useful principle from the imagined condition and compares several practical adaptations against all recorded limits. Fit is an explained judgement, not a score. Changed wording invalidates the old verdict when reviewed; new limits remain visibly unchecked, and removed limits keep their source record. This gives ancestry a specific job: preserve why a practical variation arose and what it assumed.

2 October: Analogy needs a target interaction in its own terms, not only a verdict on the source sentence. Conditions and failure points now travel into saved adaptations, which explicitly keep, redesign or omit each relationship. Different sources can inform alternatives in the same comparison. Their source records stay fixed; trying a changed mapping creates a new branch with undecided responses. This preserves a useful contrast with Constraints: Analogy tests borrowed relationships, while Constraints tests adaptations against actual limits.

2 October: Scenes fit judgements belong to a particular scene and intervention version, not to an idea in the abstract. Branches retain original wording; later context changes preserve the verdict but flag it for review. The comparison exposes person, information and placement, while a changed action is labelled as a different version. Copying an intervention to a new scene resets its review. Keep choosing a rehearsal distinct from claiming that a hypothesis has been validated.

2 October: Knowledge now tests several ways to distribute the same requested coaching time. Concurrent periods share finite person-time; teaching uses knowledge available at the start of the week, so relay learning takes time. Two backups beat one in the default absence scenario, but that ranking reverses when the specialist stays. Preserve that counterexample and the no-benefit cost of coaching already proficient people. Pinned plans retain starting skills and assignments while demand and absence remain shared; differing starting skills are explicitly flagged.

2 October: Exceptions needs independent effort estimates, not a silent conversion of value points into days. A finite quarter must fit before settlement; otherwise neither value nor core progress is earned. Core work progresses through a named queue, while its value remains unpriced. Both automatic rules exceed the default budget, so their comparison reports the first infeasible quarter rather than an impossible winning total. With enough spare capacity, upkeep displaces no available core work. Earlier saved accounting remains intact until an explicit capacity replay.

2 October: Adoption needs to distinguish partner mix from partner count. The new mixed ring holds every person’s degree at five, yet the same three pilots produce a different cascade from the dense groups. Equal totals can also hide disjoint adopters, so compare identities at the same round. Hub/custom networks may change degree and the comparison exposes changed assumptions. Isolated people get no coordination utility; repeating cycles retain their phase instead of being presented as stable outcomes.

2 October: Intervention workbench earns a separate place by moving from classification to causal test design. Explicit directed links retain conditions, timing, rival explanations and observations; changing step order changes layout only. Earlier arrows migrate as blank suggested hypotheses, not evidence. Branches and context-review snapshots retain prior reasoning, while changed relationships or tests request review. Keep six intervention types as optional prompts and distinguish choosing a test from validating its claim.

2 October: Accuracy needs different decision consequences, not a larger forecasting simulator. Three contexts now include a low-side investigation trigger and opposite loss asymmetries. The same swap improves opportunity decisions but worsens capacity decisions at identical accuracy. Pinned allocations replay under the selected context; switching preserves positions and Undo restores custom assumptions. Delay’s direct steering and matched rule replay remain clear, so its mechanism and scope are retained.

## Completion review

All build-order and subsequent-improvement requirements have delivery evidence. The 2 October catalogue had 17 active experiences (10 models, 7 scaffolds), 2 archived models and 5 consolidated scaffolds. All 24 original routes remain; the 26 pages retain the shared website theme and valid local assets/links. The suite passed 246 tests at that point. Each changed journey has desktop/phone and portable-work evidence in [Roadmap delivery](ROADMAP-DELIVERY.md). Final publication succeeded at 20:33 UK on 2 October 2026, release 0.20.0. The next milestone is Matthew’s review, not another expansion pass.
