// Generate the no-script paths into the same catalogue used for search.
// Collection labels explain the job. The shell's historic names stay searchable.
export const TOOLS_DOOR = {
  groups: [
    {title:'Compare options', tools:[
      ['product:rank', 'Choose what fits the time you have.'],
      ['product:tree'],
    ]},
    {title:'Explain the plan', tools:[
      ['product:roadmap', 'Show what comes next and what it depends on.'],
      ['product:timeline', 'Show likely dates alongside fixed commitments.'],
      ['product:case', 'Record a decision and the reasons for it.'],
    ]},
    {title:'Think together', tools:[
      ['product:gauge', 'Estimate privately, then explore where you disagree.'],
      ['product:premortem', 'Imagine the plan failed. What went wrong?'],
    ]},
  ],
  more: [
    ['product:fermi', 'Estimate a quantity from its parts.'],
    ['product:bets', 'Compare stakes, odds and payoffs.'],
    ['product:duel', 'Rank a long list two items at a time.'],
    ['product:why', 'Connect a goal to possible solutions.'],
    ['product:map', 'Find the assumptions most worth testing.'],
    ['product:wardley', 'Decide what to build or buy.'],
    ['product:paths', 'Find what depends on each answer.'],
    ['product:proxy', 'See how chasing a target could hurt the goal.'],
  ],
  links: [
    ['Start a multi-part decision','/decisions/'],
    ['Workshops','/explore/?type=workshop'],
    ['Models','/explore/?type=model'],
    ['Workbenches','/explore/?type=workbench'],
    ['Energy','https://energy.matthewgarner.me/'],
  ],
};
