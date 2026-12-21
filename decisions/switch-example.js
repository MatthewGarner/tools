// The evening example after adding a second uncertain option in Tools.
export const eveningNote=`\`\`\`volvelle-decision
title: Should we open in the evening?
currency: £
Choose
  Extend hours
    Outcome
      Success (p=60% live [[#success]]): 900
      Otherwise (p=rest): -100
  Keep hours: 300
  Friday only
    Success (p=80% live [[#friday-demand]]): 800
    Otherwise (p=rest): 0
\`\`\`

\`\`\`volvelle-metrics
id: friday-demand
title: Friday demand
Chance = 0.8
\`\`\`

\`\`\`volvelle-metrics
id: success
title: Every evening
Chance = 0.6
\`\`\`
`;
