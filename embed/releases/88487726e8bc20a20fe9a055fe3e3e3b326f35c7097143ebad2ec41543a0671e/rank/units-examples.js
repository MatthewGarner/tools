/* Pounds-and-weeks examples (loaded with the mode, not with the page): [name, value a year, weeks, needs] as typed (strings, kept as the source of truth).
   UNITS_EXAMPLES[0] opens the mode; a node test holds its story: the plan pulls in a zero-value prerequisite,
   some items are settled in, a pair is contested, one is settled out, and the plan as written is honestly at risk. */
export const UNITS_EXAMPLES = [
  {name: 'Lantern roadmap, 28 weeks', cap: 28, items: [
    ['Sync engine rewrite',  '£0',          '6-8',  ''],
    ['Offline reading',      '£150k-£320k', '5-8',  'Sync engine rewrite'],
    ['Resume position',      '£60k-£110k',  '2-3',  ''],
    ['Reading reminders',    '£40k-£90k',   '3-4',  ''],
    ['Club challenges',      '£50k-£160k',  '6-10', ''],
    ['Home widget',          '£45k-£150k',  '6-9',  ''],
    ['Onboarding redesign',  '£30k-£70k',   '8-12', ''],
  ]},
  {name: 'Ops backlog, 24 weeks', cap: 24, items: [
    ['Standardise build images',  '£0',          '3-5', ''],
    ['Containerise services',     '£10k-£30k',   '5-8', 'Standardise build images'],
    ['Autoscaling for peak days', '£160k-£340k', '4-7', 'Containerise services'],
    ['Alert noise reduction',     '£30k-£60k',   '3-5', ''],
    ['Cloud cost reporting',      '£25k-£55k',   '2-3', ''],
    ['Access control audit',      '£40k-£90k',   '5-7', ''],
    ['Disaster recovery drills',  '£60k-£140k',  '8-12', ''],
  ]},
];

/* The mode's "Start your own": three rows with a deliberate spread, one zero-value enabler and a need, so the plan
   rule shows itself the moment you land. Names are obviously yours to replace. */
export const UNITS_STARTER = {cap: 10, items: [
  ['Your first initiative',  '£40k-£90k', '3-5', ''],
  ['Your second initiative', '£0',        '2-3', ''],
  ['Your third initiative',  '£60k-£150k', '4-6', 'Your second initiative'],
]};
