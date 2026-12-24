# Thinking Lab design language

Matthew’s [personal website](https://www.matthewgarner.me) is the reference. Source inspected 2 October 2026: `website/site/src/styles/global.css` and `BaseLayout.astro`; the live site confirmed the same fonts and colours. The website repository itself is unchanged.

Oswald carries headings and prominent numbers. Newsreader carries only the lede directly under the page h1, the Guide panel, Method and other long-form reading sections (`class="reading"`), About, and the gallery's intro and card descriptions. DM Sans (`--ui`, declared in `assets/identity-lab.css`, the same face and files as the tool pages) carries everything inside the work area: controls, labels, values, table and grid cells, section and card intros, hints, captions, instructions, dialog text, status lines, chart text and the user's own writing. Small labels are sentence case, never tracked capitals. Controls take the tool pages' shapes: square, 1px `--line-strong` border, weight 500, hover inverts to ink, 2px accent focus ring; disclosures are button-shaped with a + that becomes a minus; view and mode switches are one segmented group with the active segment filled ink; the accent fill is for the one main action. Monospace is for code and literals the user copies. A different typeface is acceptable only where the user can configure it, never in the core interface. Fonts are served locally, with their licences in `dist/shared/fonts`. Keep the working surface immediate: editorial typography should not turn a model into a long introduction.

| Role | Light | Dark |
|---|---|---|
| Paper | `#faf8f2` | `#24212c` |
| Ink | `#24212c` | `#f4f0e6` |
| Heading | `#24212c` | `#e4ddef` |
| Muted text | `#686170` | `#bdb5c8` |
| Accent | `#594278` | `#d6ec79` |
| Surface | `#eee9f3` | `#35303e` |
| Rules | `#c9c2d1` | `#62596d` |

`dist/shared/theme.css` owns these website tokens and their extensions: warm card surfaces, sage for available/supporting states, ochre for commitments or uncertainty, rose for failures, and contrasting text on filled controls. Use the same roles in SVGs and legends. Colour alone must not identify a series or state: keep labels, outlines, dashed lines and text explanations. Never refer to a fixed accent colour in instructions; light and dark themes differ.

`dist/shared/design.css` supplies the common finish; route styles own interaction geometry. Cards resemble paper with restrained corners and thin rules. Reserve movement and layered edges for useful interaction feedback. Avoid decorative shadows, gradients and route-specific palettes. Keep useful diagrams, controls and comparisons rather than introducing imagery for its own sake.

Appearance starts from the system setting and follows the user’s saved choice across the suite. It updates CSS tokens without rerendering the model or changing saved work. Its separate key is `thinking-lab:appearance`. Load `appearance.js` in the head, shared base styles first and shared design styles after route styles.

`dist/shared/surface.css` loads last on every experiment and sets the page surface: one paper background, hairlines between sections instead of boxes, the result row first, serif section headings and result numbers, and one filled button for the main action. A box is for something the person can pick up or type in. Add an experiment's exceptions there, scoped by `data-lab-tool`, and link it after `visual-type.css` in a new experiment. The gallery has its own `gallery.css` and follows the same rules.

For subsequent changes: use these tokens, retain 18px body text and 16px ordinary controls where geometry allows, and inspect real desktop and phone journeys in both appearances. Chart coordinate systems and dense canvas metadata need individual judgement. Preserve visible focus, labelled controls, reduced motion and tactile interactions with keyboard/click alternatives.
