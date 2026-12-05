/* The "Start your own" skeleton: a valid, warning-free frame with the content
   left to you. Kept DOM-free so dev/starter.test.mjs can parse it through the
   real parser and prove it stays clean as the DSL moves. The due date is generated
   when a plan is started (four weeks out), so a new plan is never already overdue. */
import {addDays} from './dates.js';

export const STARTER_DAYS_TO_ANSWER = 28;

export const starterFor = today => `title: Your plan

decision main-question:
  question: The question you have to answer
  signal: What you would measure
  owner: Who owns it
  answer-by: ${addDays(today, STARTER_DAYS_TO_ANSWER)}

NOW
  Workstream: What you do either way
  Workstream: What only makes sense if the answer is yes [if main-question]`;

/* the skeleton at a fixed reference day, for the parse gate and the audit documents */
export const STARTER = starterFor('2027-01-04');
