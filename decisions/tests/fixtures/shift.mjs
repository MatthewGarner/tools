import {markdownBlock} from '../../../assets/markdown-block.js';

// A local rota needs a fallback when short. The agency quote was locked at
// two hours. A third option has three possible waits and no follow-up choice.
export const shift=[
 markdownBlock('volvelle-decision',`min: hours
Choose
  Local
    Ready (p=25% live [[#ready]]): 1
    Short (p=rest)
      Reserve: 6
      Overtime: 8
  Agency: 2 pinned [[#agency]]
  Outsource
    Fast (p=25%): 1
    Ordinary (p=25%): 3
    Long (p=rest): 6`),
 markdownBlock('volvelle-metrics',`id: ready
Ratio = Count / Total
Count = 9 days
Total = 10 days`),
 markdownBlock('volvelle-metrics',`id: agency
Cover = 10 hours`)
].join('\n\n');
