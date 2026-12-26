/* What each part of a decision brief is called. The page, its drawings, decks and Markdown, Volvelle's figure and the
   Obsidian form all read these, so a name changes in one place. The keys are the source format and never change. */
export const LABELS = Object.freeze({
  title: 'Title', headline: 'Headline', verdict: 'Verdict', question: 'Question', status: 'Status',
  decision: 'What was decided', unresolved: 'Still unresolved', owner: 'Decision owner', date: 'Decision date',
  'review-by': 'Review by', constraints: 'Constraints', reconsider: 'What changes the choice',
  basis: 'Basis', detail: 'Detail', qualification: 'Limits', assumptions: 'Still assumed', url: 'Link',
  value: 'Expected value or outcome', requires: 'What must be true', downside: 'Main downside',
  change: 'What changed', implication: 'Implication', previous: 'Link to the earlier version',
});
const REVIEW = Object.freeze({label: 'Review title', date: 'Review date'});
const NAME = Object.freeze({claim: 'Reason', option: 'Option'});
export const labelFor = (key, kind) => (kind === 'review' && REVIEW[key]) || (key === 'label' && NAME[kind]) || LABELS[key];
/* the rows of an option and of a dated review, in reading order */
export const OPTION_ROWS = ['value', 'requires', 'downside', 'reconsider'].map(key => [LABELS[key], key]);
export const REVIEW_ROWS = ['change', 'implication', 'decision'].map(key => [LABELS[key], key]);
