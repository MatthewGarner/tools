/* The "Start your own" skeleton: a valid, warning-free frame with the content
   left to you. Kept DOM-free so dev/starter.test.mjs can parse it through the
   real parser and prove it stays clean as the DSL moves. */
export const STARTER = `title: Your pressure test
outcome: The outcome you actually want
proxy: The measure under pressure
action: What you are about to do
mode: optimise

intended-theory:
  mechanism: How you think the action produces the outcome

protects:
  - What must not get worse

failure-theory concern:
  mechanism: How the same action could harm what you are protecting
  harmed-outcome: What must not get worse
  guardrail: What you would watch
  basis: speculative-concern
  weaken-with: What result would put the concern to bed`;
