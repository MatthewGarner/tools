// These are ordinary authored calculations. Their notes can be edited, copied
// and read independently. No special case in the decision engine or reader.
import {markdownBlock} from '../../assets/markdown-block.js';
const metric=source=>markdownBlock('volvelle-metrics',source);
const choice=source=>markdownBlock('volvelle tree',source);
const journey=[
 choice(`title: Cycle or catch the bus?
min: minutes
Choose
  Bus
    Roads
      Clear (p=55% live [[#clear]]): 15 live [[#fast]]
      Traffic (p=rest): 45 live [[#slow]]
  Cycle: 27 live [[#cycle]]`),
 metric('id: clear\ntitle: Clear roads\nChance = 0.55'),
 metric('id: wait\ntitle: Bus wait\nWait = 5 minutes'),
 metric('id: cycle\ntitle: Recent cycle trips\nCycle = 27 minutes'),
 ...['fast','slow'].map((id,i)=>metric(`id: ${id}
title: ${i?'In traffic':'On clear roads'}
Journey = Ride + Wait
Ride = ${i?40:10} minutes
Wait = 5 minutes live [[#wait]]`))
];

const rollout=[
 choice(`title: How far should we roll out?
currency: £
Choose
  Full launch
    Retention
      Strong (p=60% live [[#renewal]]): 48000 live [[#strong]]
      Weak (p=rest): -24000 live [[#weak]]
  Small launch
    Retention
      Strong (p=60% live [[#renewal]]): 14000 live [[#small-strong]]
      Weak (p=rest): -4000 live [[#small-weak]]
  Wait: 0`),
 metric('id: renewal\ntitle: Strong retention\nChance = 0.6'),
 metric('id: members\ntitle: Paid members\nMembers = Readers * Conversion\nReaders = 10000 people\nConversion = 0.08'),
 metric('id: sample\ntitle: Small launch reach\nReach = Members * Share\nMembers = 800 people live [[#members]]\nShare = 0.25'),
 ...['','small-'].flatMap((size,j)=>[
  metric(`id: ${size}setup
title: ${j?'Small':'Full'} launch cost
Setup = ${j?10000:48000} £`),
  ...['strong','weak'].map((state,i)=>metric(`id: ${size}${state}
title: ${j?'Small':'Full'} launch · ${state} retention
Surplus = Contribution - Setup
Contribution = Members * Margin
Members = ${j?'200 people live [[#sample]]':'800 people live [[#members]]'}
Margin = ${i?30:120} £/people live [[#${state}-rate]]
Setup = ${j?10000:48000} £ live [[#${size}setup]]`))
 ]),
 ...['strong','weak'].map((state,i)=>metric(`id: ${state}-rate
title: ${i?'Weak':'Strong'} retention · per member
Margin = ${i?30:120} £/people`))
];
// Weekend cover opens by default. Its two readings are the ranges to try first.
export const coverNote=[metric(`id: busy
title: Ten recent Saturdays
Busy share = Busy / Observed
Busy = 6 days
Observed = 10 days`),choice(`title: Weekend cover
Hire?
  Book cover: -500
    Demand
      Busy (p=30% live [[#busy]]): 2000
      Quiet (p=rest): 100
  Rotate: 250
  Wait: 100`)].join('\n\n')+'\n';
export const coverRanges=[{id:'busy',row:'Busy',low:2,high:8},{id:'busy',row:'Observed',low:10,high:20}];
export const examples={
 '#commute':{name:'Morning commute',goal:26,question:'Check traffic first?',measure:'Journey time',
  price:1,test:'Traffic check',quick:['wait','Wait',2],secondary:['wait','Wait',0,20],note:journey.join('\n\n')+'\n'},
 '#rollout':{name:'Reading circles',goal:20000,question:'Run a pilot first?',measure:'First-year contribution',
  price:2000,test:'Renewal pilot',quick:['renewal','Chance',.35],secondary:['members','Conversion',.02,.12,'Sign-up rate'],note:rollout.join('\n\n')+'\n'}
};
