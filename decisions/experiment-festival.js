// Independent example. The venue fee changes the whole outdoor option.
// A report describes the complete test, whatever the sample size.
export const festivalNote=`# Where should we hold the festival?

The hall offers a guaranteed £400. The outdoor stage could earn more, but we have to book it before we know how many people will come. A waitlist check takes one day. A survey takes four. Each day of delay costs £10 in lost publicity.

\`\`\`volvelle-metrics
id: hire
title: Outdoor hire
Hire = -1600 £
\`\`\`

\`\`\`volvelle-decision
title: Festival booking
Choose a venue
  Outdoor stage: -1600 live [[#hire]]
    Attendance
      Quiet (p=25%): 200
      Steady (p=45%): 1800
      Full (p=rest): 4200
  Small hall: 400
  Cancel: 0
\`\`\``;

const rows=(quiet,steady,full)=>[
 {outcome:'Quiet',probabilities:quiet},
 {outcome:'Steady',probabilities:steady},
 {outcome:'Full',probabilities:full}
];
export const festivalTests=[
 {name:'Waitlist check',n:30,setup:20,perUnit:2,days:1,
  reports:['Below target','On target'],conditionals:rows([.9,.1],[.6,.4],[.15,.85])},
 {name:'Ticket survey',n:100,setup:10,perUnit:1,days:4,
  reports:['Weak','Mixed','Strong'],conditionals:rows([.85,.13,.02],[.1,.8,.1],[.03,.15,.82])}
];
