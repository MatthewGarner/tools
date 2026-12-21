# Product principles

**Tools** helps people work through difficult problems and decisions. **Volvelle**
is the independent visual language for expressing that thinking wherever they work.
Someone can leave with one figure, work privately in a note, or develop a decision
in Tools. The host owns the document. Energy has its own specialist destination.

## Decide what to build

Start with a sentence about a person, their starting point and the result they need.
Include what they can take away. Keep that outcome unchanged during implementation
unless the goal genuinely changes. Record why if it does.

Before adding a concept, control, destination or store, ask what the existing one
cannot do. A view changes how a figure reads. A different calculation needs an
explanation. A new workflow needs a distinct job. Follow [editor ownership](ARCHITECTURE.md#tools-and-volvelle)
and keep one full editor for each task.

Protect the shortest useful path. Someone who needs a figure can copy it immediately.
Reveal deeper analysis when it helps. Name the action and its consequence in the
person's language. Choosing a product or learning syntax should never be a
prerequisite for a visual task.

Ask what this change lets us combine, retire or avoid. If we started today, would
we organise it this way? Preserve existing capabilities and the meaning of saved
work. A simplification that hides the only route to a capability is a regression.

## Protect trust

- Explain the answer. Show the inputs, their sources and units, the objective,
  assumptions, working, limits and what could change the conclusion.
- Preserve meaning across visual edits, source, automation and every host. Ranges
  stay ranges. Label live values, pins and independent copies. Expose missing or
  stale evidence. A tie cannot trigger a unique recommendation.
- Make mistakes recoverable. Preview consequential changes, preserve the last
  valid work on failure and offer undo or recovery. Keep private work local and
  transfers explicit. Follow [saving and recovery](ARCHITECTURE.md#saving-and-recovery).

## Judge the experience

For substantial changes compare the complete task with the existing experience.
Use an unfamiliar example alongside the tutorial. Include relevant direct, search,
note and return journeys. Record any trade-off and why it is worthwhile.

| Dimension | What to look for |
| --- | --- |
| Usefulness | Can someone finish and use the result, including a case beyond the demo? |
| Clarity | Can they predict the next action, explain the answer and correct a mistake? |
| Coherence | Are names, capabilities, units and saving rules consistent at every step? |
| Craft | Is the important information legible and reachable with difficult content, on phones, by keyboard and in the host? |
| Performance | How long until the real result appears and responds to the first edit? |

Report against each original outcome. Use **Delivered and verified**, **Delivered
but unverified**, **Partially delivered** or **Outstanding**. Name the evidence
and what it cannot establish. A scripted journey proves the path works. Claims
about ease of use need observation. Keep open outcomes in the roadmap.

When a failure reveals a recurring pattern, fix it at the shared source and add
the smallest check that would have caught it. Put the reasoning beside the owner.
See [testing](docs/agent/TESTING.md) and [release](docs/agent/RELEASE.md).
