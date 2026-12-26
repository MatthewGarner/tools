# Writing

Read this before changing any text a person sees: headings, labels, hints, errors,
result sentences, Method sections and catalogue descriptions.

The text should read like good technical writing by a person. Clear first, then
warm. It sounds like Matt explaining the tool to a colleague: direct, British, a
bit dry, and happy to say "you".

## Sentences

- Put one idea in each sentence, but join sentences that belong together. Several
  short ones in a row read like a parts list. Vary the length.
- Use contractions. "You can't", "it's", "doesn't".
- Talk to the reader. "Drag a bar to change its length", not "The tool changes the
  length when a bar is dragged". Name the tool only when it does something surprising.
- Say what something is before what it isn't. One caveat, once, where it matters.
- Explain a term the first time it appears on a page, in a few words:
  "P85 lead time (85 in 100 items finish faster)".
- Use British spelling and numerals. "Artefact" is our word, not the reader's. Say
  "chart", "map" or "roadmap".

## Structure

- A Method section over about 150 words needs subheadings. Each one says what the
  reader will learn: "What a WIP limit can and can't do", not "WIP".
- Use a list for things that are parallel, such as views or settings, with the name
  in bold first. Use prose for an argument.
- Keep the order: what it's for, how to read it, how it works, limits, references.
- Tools, article embeds, Volvelle and Obsidian show the same figures, so a figure's names
  are written once: `CONDITIONS` in `bets/format.js`, `LABELS` in `case/labels.js`.
  `dev/shared-names.test.mjs` fails if one is typed out again. When you rename something a
  figure shows, do the same for that tool. No test reads sentences, so when you reword an
  explanation, look for the same idea in `volvelle/` and `dev/volvelle-markdown/`.
- Call a control by the label on the screen. If the button says **Price a batch**,
  the Method doesn't call it "the batch view".
- One thing has one name across the page, its export and the catalogue.

## Warmth and fun

Good places: catalogue descriptions, the opening line of a Method section, example
content, empty states and the end of a workshop. One light touch per section is plenty.

Keep it plain in: errors, warnings, anything about losing or sharing work, result
sentences, limits, `aria-label` text and anything printed on an export.

A joke has to carry the point. "Prioritisation scores are guesses wearing a suit"
earns its place because it explains why the tool exists. If a line still works with
the joke removed, and says the same thing, remove the joke.

## Avoid

- Slogans that restate the sentence before, and "it's not X, it's Y" for effect.
- "Honest", "genuinely", "simply" and "actually" used for emphasis.
- Claims stronger than the model supports. Keep "can", "about" and "on average".

## When you rewrite

Keep every fact, number, source, link and limit. Check the claim against the engine,
not the old sentence. Update tests that quote the text in the same commit, and look
at any golden before accepting it. Catalogue descriptions live in
`assets/suite-catalog.js` and `lab/dist/shared/catalog.js`; run `npm run sync` after.

| Before | After |
| --- | --- |
| No WIP limit prevents this. The tool shows a warning. | No limit, high or low, will fix that. You'll see a warning when it happens. |
| Keep a level steady when the instrument shows an earlier level. | Keep the water level steady when the reading you get is already out of date. |
| Drag the middle to move the item without a change in length. | Drag the middle to move the whole item. |
